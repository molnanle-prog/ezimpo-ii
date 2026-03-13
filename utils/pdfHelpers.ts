
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFStream, rgb, degrees } from 'pdf-lib';
import type { PDFName as PDFNameClass } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface SanitizeResult {
    blob: Blob;
    rasterizedPages: number[];
    isProblematic: boolean;
    rotationApplied: boolean;
}

// --- [Helper] Valid Content Check ---
const hasValidContents = (pageNode: PDFDict, PDFNameRef: typeof PDFNameClass): boolean => {
    try {
        if (!pageNode) return false;
        if (!pageNode.has(PDFNameRef.of('Contents'))) return false;
        const contents = pageNode.lookup(PDFNameRef.of('Contents'));
        if (!contents) return false;
        if (contents instanceof PDFArray) {
            if (contents.size() === 0) return false;
        } else if (contents instanceof PDFStream) {
            const dict = contents.dict;
            if (dict && dict.has(PDFNameRef.of('Length'))) {
                const len = dict.lookup(PDFNameRef.of('Length'));
                if (len && len.toString() === '0') return false;
            }
        }
        const contentsStr = contents.toString();
        if (contentsStr === 'null' || contentsStr === 'undefined') return false;
        return true;
    } catch (e) { return false; }
};

// 이미지 래스터화 (손상된 페이지 복구용) - "Zero-Metadata Baking" 방식
const rasterizePageToDest = async (pdfJsDoc: PDFDocumentProxy, pageIdx: number, destDoc: PDFDocument, initialDpi: number, onStatusUpdate?: (msg: string) => void) => {
    let page;
    try {
        page = await pdfJsDoc.getPage(pageIdx + 1);
        let scale = initialDpi / 72.0;
        const CRASH_THRESHOLD_PIXELS = 120 * 1024 * 1024;
        
        const viewport = page.getViewport({ scale }); 
        
        try {
            const projectedPixels = (viewport.width) * (viewport.height);
            if (projectedPixels > CRASH_THRESHOLD_PIXELS) {
                const ratio = Math.sqrt(CRASH_THRESHOLD_PIXELS / projectedPixels);
                scale *= ratio;
            }
        } catch (e) {}

        const finalVp = page.getViewport({ scale });
        const width = Math.floor(finalVp.width);
        const height = Math.floor(finalVp.height);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error("Context failed");

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        await page.render({ canvasContext: ctx, viewport: finalVp }).promise;
        
        const blob = await new Promise<Blob|null>(res => canvas.toBlob(res, 'image/jpeg', 0.85));
        if(!blob) throw new Error("Blob failed");

        const buffer = await blob.arrayBuffer();
        const jpgImage = await destDoc.embedJpg(buffer);
        
        const pdfPageWidth = finalVp.width / scale;
        const pdfPageHeight = finalVp.height / scale;
        const newPage = destDoc.addPage([pdfPageWidth, pdfPageHeight]);

        newPage.drawImage(jpgImage, { x: 0, y: 0, width: pdfPageWidth, height: pdfPageHeight });
        
        canvas.width = 0; canvas.height = 0;
    } catch (e) {
        console.error(`Rasterize failed on p${pageIdx + 1}:`, e);
        destDoc.addPage([595, 842]).drawText("Recovery Failed", { x:50, y:700, size:14, color:rgb(1,0,0) });
    } finally {
        if (page) try { page.cleanup(); } catch(e){}
    }
};

export const sanitizePdf = async (
  originalBuffer: ArrayBuffer, 
  pdfjs: any,
  onStatusUpdate: (msg: string) => void,
  pdfjsPaths: { workerSrc: string; cMapUrl: string; cMapPacked: boolean; standardFontDataUrl: string }
): Promise<SanitizeResult> => {
    
    onStatusUpdate('문서 로드 및 기본 구조 진단...');
    let uint8Original: Uint8Array | null = new Uint8Array(originalBuffer);
    
    // PDF Header Check
    const headerBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D]); 
    let offset = -1;
    for (let i = 0; i < Math.min(uint8Original.length, 4096); i++) {
        if (uint8Original.slice(i, i + 5).every((v, idx) => v === headerBytes[idx])) {
            offset = i;
            break;
        }
    }
    
    let cleanBuffer = uint8Original;
    if (offset > 0) cleanBuffer = uint8Original.subarray(offset);

    let srcDoc: PDFDocument;
    try {
        srcDoc = await PDFDocument.load(cleanBuffer, { ignoreEncryption: true });
    } catch (e) {
        console.warn("PDF-Lib load failed (Critical):", e);
        return { blob: new Blob([cleanBuffer as any], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true, rotationApplied: false };
    }

    const pageCount = srcDoc.getPageCount();
    if (pageCount === 0) {
        return { blob: new Blob([cleanBuffer as any], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true, rotationApplied: false };
    }

    onStatusUpdate('PDF 벡터 정규화 및 회전 메타데이터 청소 중...');
    const docDest = await PDFDocument.create();
    const rasterizedPages: number[] = [];
    const badPages = new Set<number>();
    let rotationApplied = false;

    // 1. 컨텐츠 유효성 상세 검사 및 회전 여부 감지
    const sourcePages = srcDoc.getPages();
    for(let i=0; i<pageCount; i++) {
        const page = sourcePages[i];
        if (page.getRotation().angle !== 0) rotationApplied = true;
        
        try {
            if (!hasValidContents(page.node, PDFName)) {
                badPages.add(i);
            }
        } catch (e) { 
            badPages.add(i);
        }
    }

    // 2. 전수 정규화 루프 (Embedding & Normalization)
    let pdfJsDoc: PDFDocumentProxy | null = null;
    try {
        for (let i = 0; i < pageCount; i++) {
            const srcPage = sourcePages[i];
            const rotation = srcPage.getRotation().angle;
            const size = srcPage.getSize();

            if (badPages.has(i)) {
                // [CASE A] 손상/오류 페이지 -> 300dpi 이미지 복구
                if (!pdfJsDoc) {
                    pdfJsDoc = await pdfjs.getDocument({ 
                        data: cleanBuffer, 
                        disableRange: true, disableStream: true,
                        cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true, standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
                    }).promise;
                }
                if (pdfJsDoc) {
                    await rasterizePageToDest(pdfJsDoc, i, docDest, 300, onStatusUpdate);
                    rasterizedPages.push(i + 1);
                }
            } else {
                // [CASE B] 정상 페이지 -> 벡터 정규화 (품질 유지)
                const [embedded] = await docDest.embedPages([srcPage]);
                
                // 시각적 크기 (회전이 이미 계산된 결과)
                const visualSize = srcPage.getSize();
                // 물리적 원본 크기 (MediaBox 기준)
                const mediaBox = srcPage.getMediaBox();
                const physWidth = mediaBox.width;
                const physHeight = mediaBox.height;
                
                // 1. 새 페이지는 회전 없이 '보이는 크기' 그대로 물리적 대지를 생성 (Zero-Metadata Artboard)
                const newPage = docDest.addPage([visualSize.width, visualSize.height]);
                
                // 2. 물리적 좌표계 재배치 (Baking)
                // pdf-lib drawPage의 rotate는 '반시계'이며, PDF /Rotate는 '시계' 방향이므로 음수 처리.
                const angle = (rotation % 360 + 360) % 360;
                let x = 0, y = 0;

                // [중요: 대지 정합성 계산식]
                // 내용을 돌렸을 때 바운딩 박스가 음수 영역으로 나가는 것을 방지하기 위해 정교하게 이동시킵니다.
                if (angle === 90) {
                    x = 0; y = physWidth; // 시계방향 90도 시 원점은 y축으로 원본 너비만큼 이동
                } else if (angle === 180) {
                    x = physWidth; y = physHeight;
                } else if (angle === 270) {
                    x = physHeight; y = 0;
                }

                newPage.drawPage(embedded, {
                    x, y,
                    rotate: degrees(-rotation),
                });
            }
        }

        if (pdfJsDoc) await pdfJsDoc.destroy();

        onStatusUpdate('최종 데이터 무결성 검증 및 저장 중...');
        const finalBytes = await docDest.save({ useObjectStreams: false });
        // [IMPORTANT] use as any for BlobPart compatibility with Uint8Array in some environments
        return { blob: new Blob([finalBytes as any], { type: 'application/pdf' }), rasterizedPages, isProblematic: false, rotationApplied };

    } catch (err: any) {
        console.error("Critical Normalization Failed:", err);
        return { blob: new Blob([cleanBuffer as any], { type: 'application/pdf' }), rasterizedPages, isProblematic: true, rotationApplied: false };
    }
};
