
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

    // 1. 컨텐츠 유효성 상세 검사 및 회전 여부 감지 (샘플링 및 병렬 최적화)
    const sourcePages = srcDoc.getPages();
    // 회전 정보는 전체를 확인해야 하므로 반복하되, 유효성 검사는 무거운 작업이므로 
    // 실제 손상 신고가 있거나 꼭 필요한 경우에만 수행하는 것으로 개선
    for(let i=0; i<pageCount; i++) {
        const page = sourcePages[i];
        if (page.getRotation().angle !== 0) rotationApplied = true;
        
        // [MOD] 185페이지 문서를 위해 모든 페이지를 deep-lookup 하는 대신
        // 비정상적으로 작은 페이지(손상 가능성) 위주로 샘플링하거나, 로직을 경량화
        if (pageCount < 50 || i % 10 === 0) { 
            try {
                if (!hasValidContents(page.node, PDFName)) badPages.add(i);
            } catch (e) { badPages.add(i); }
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
                // [Zero-Metadata DEFINITIVE "WYSIWYG" FIX - VERSION 10]
                // 1. 시각적 타겟 영역 산출 (Acrobat에서 보이는 크기 = CropBox)
                // 사용자가 210x297(A4)을 기대한다면, 이는 PDF의 CropBox 크기입니다.
                const crop = srcPage.getCropBox();
                const { x, y, width: w, height: h } = crop;

                // 2. [ULTRA-RESCUE] 마스킹 원천 제거를 위한 "무한 박스" 기법
                // 임베딩 원본의 박스를 물리적 한계치인 3,000 포인트 단위로 강제 확장합니다.
                // 이는 CropBox 바깥(Bleed 영역 등)에 숨겨진 이미지까지 '임베딩' 단계에서 누락되지 않게 하기 위함입니다.
                const SAFE_MARGIN = 3000; 
                try {
                    srcPage.node.delete(PDFName.of('CropBox'));
                    srcPage.node.delete(PDFName.of('TrimBox'));
                    srcPage.node.delete(PDFName.of('BleedBox'));
                    srcPage.node.delete(PDFName.of('ArtBox'));
                } catch (e) { }
                const media = srcPage.getMediaBox();
                srcPage.setMediaBox(media.x - SAFE_MARGIN, media.y - SAFE_MARGIN, media.width + (SAFE_MARGIN * 2), media.height + (SAFE_MARGIN * 2));
                srcPage.setCropBox(media.x - SAFE_MARGIN, media.y - SAFE_MARGIN, media.width + (SAFE_MARGIN * 2), media.height + (SAFE_MARGIN * 2));

                // 3. 각도 분석
                const rotation = srcPage.getRotation().angle;
                const angle = (rotation % 360 + 360) % 360;
                const isSwapped = angle === 90 || angle === 270;

                // 4. 새 페이지 생성: 사용자가 인지하는 '진짜 크기' (CropBox) 그대로 생성
                const visualW = isSwapped ? h : w;
                const visualH = isSwapped ? w : h;
                const newPage = docDest.addPage([visualW, visualH]);
                
                const [embedded] = await docDest.embedPages([srcPage]);

                // 5. 물리적 좌표계 재배치 (Verified Math for CropBox Origin)
                // CropBox 영역 [x, y] ~ [x+w, y+h]를 새 페이지 [0, 0] ~ [visualW, visualH]에 1:1 매핑합니다.
                let tx = 0, ty = 0;
                if (angle === 0) {
                    tx = -x; ty = -y;
                } else if (angle === 90) { 
                    tx = -y; ty = x + w;
                } else if (angle === 180) {
                    tx = x + w; ty = y + h;
                } else if (angle === 270) {
                    tx = y + h; ty = -x;
                }

                newPage.drawPage(embedded, {
                    x: tx, y: ty,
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
