
import { PDFDocument, PDFName, PDFDict, PDFArray, PDFStream, rgb, degrees } from 'pdf-lib';
import type { PDFName as PDFNameClass } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';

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

// 이미지 래스터화 (손상된 페이지 복구용) - "Absolute Texture" 방식
const rasterizePageToDest = async (pdfJsDoc: PDFDocumentProxy, pageIdx: number, destDoc: PDFDocument, initialDpi: number, onStatusUpdate?: (msg: string) => void) => {
    let page;
    try {
        page = await pdfJsDoc.getPage(pageIdx + 1);
        let scale = initialDpi / 72.0;
        const CRASH_THRESHOLD_PIXELS = 120 * 1024 * 1024;
        
        // 1. [절대적 원본 추출] 회전이 적용되지 않은 Raw Viewport를 가져옵니다.
        // rotation: 0을 강제하여 PDF 내부의 회전 태그를 무시하고 실제 저장된 이미지 방향을 얻습니다.
        const originalRotation = page.rotate; // 원본 회전값 백업 (예: 90)
        
        try {
            const baseViewport = page.getViewport({ scale: 1, rotation: 0 }); // rotation: 0 중요
            const projectedPixels = (baseViewport.width * scale) * (baseViewport.height * scale);
            if (projectedPixels > CRASH_THRESHOLD_PIXELS) {
                const ratio = Math.sqrt(CRASH_THRESHOLD_PIXELS / projectedPixels);
                scale *= ratio;
                onStatusUpdate?.(`초대형 페이지(${pageIdx + 1}p) 해상도 자동 조정.`);
            }
        } catch (e) {}

        const viewport = page.getViewport({ scale, rotation: 0 }); // rotation: 0 강제
        
        const width = Math.floor(viewport.width);
        const height = Math.floor(viewport.height);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error("Context failed");

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        
        const blob = await new Promise<Blob|null>(res => canvas.toBlob(res, 'image/jpeg', 0.85));
        if(!blob) throw new Error("Blob failed");

        const buffer = await blob.arrayBuffer();
        const jpgImage = await destDoc.embedJpg(buffer);
        
        // 2. [페이지 생성] 원본(Raw) 크기로 페이지를 만듭니다.
        const pdfPageWidth = viewport.width / scale;
        const pdfPageHeight = viewport.height / scale;
        const newPage = destDoc.addPage([pdfPageWidth, pdfPageHeight]);

        // 3. [텍스처 부착] 이미지를 그대로 그립니다. (회전 없음)
        newPage.drawImage(jpgImage, { x: 0, y: 0, width: pdfPageWidth, height: pdfPageHeight });
        
        // 4. [회전 태그 복구] 원본에 있던 회전값을 메타데이터로 붙여줍니다.
        // 이렇게 하면 뷰어는 회전된 상태로 보여주지만, 실제 데이터는 회전되지 않은 상태로 유지되어
        // 나중에 "회전 끄기" 기능을 사용할 수 있게 됩니다.
        newPage.setRotation(degrees(originalRotation));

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
  pdfjsPaths: { cMapUrl: string; standardFontDataUrl: string }
): Promise<{ blob: Blob; rasterizedPages: number[]; isProblematic: boolean }> => {
    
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
        return { blob: new Blob([cleanBuffer], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true };
    }

    const pageCount = srcDoc.getPageCount();
    if (pageCount === 0) {
        return { blob: new Blob([cleanBuffer], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true };
    }

    // ========================================================================
    // [전략: 원본 보존 최우선]
    // 1. copyPages를 사용하여 가능한 모든 페이지를 원본 그대로(회전값 포함) 가져옵니다.
    // 2. 오류가 있는 페이지만 선별적으로 래스터화하되, 위에서 정의한 '비파괴적 방식'을 사용합니다.
    // ========================================================================
    
    onStatusUpdate('PDF 페이지 구조 복제 및 무결성 확보...');
    const docDest = await PDFDocument.create();
    const rasterizedPages: number[] = [];
    const badPages = new Set<number>();

    // 1. 컨텐츠 유효성 검사
    const pages = srcDoc.getPages();
    for(let i=0; i<pageCount; i++) {
        try {
            if (!hasValidContents(pages[i].node, PDFName)) {
                badPages.add(i);
            }
        } catch (e) { 
            badPages.add(i);
        }
    }

    // 2. 정상 페이지 일괄 복제 (Bulk Copy)
    try {
        const allIndices = srcDoc.getPageIndices();
        const validIndices = allIndices.filter(i => !badPages.has(i));
        
        if (validIndices.length > 0) {
            const copiedPages = await docDest.copyPages(srcDoc, validIndices);
            
            let copyPtr = 0;
            for (let i = 0; i < pageCount; i++) {
                if (badPages.has(i)) {
                    continue; // 불량 페이지는 건너뜀 (나중에 채움)
                } else {
                    docDest.addPage(copiedPages[copyPtr]);
                    copyPtr++;
                }
            }
        }
    } catch (copyError) {
        console.warn("Bulk copy failed, falling back to manual embedding.", copyError);
        return { blob: new Blob([cleanBuffer], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true };
    }

    // 3. 불량 페이지 복구 (이미지 변환)
    if (badPages.size > 0) {
        onStatusUpdate('손상된 페이지 이미지 복구 중...');
        let pdfJsDoc: PDFDocumentProxy | null = null;
        try {
            pdfJsDoc = await pdfjs.getDocument({ 
                data: cleanBuffer, 
                disableRange: true, disableStream: true,
                cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true, standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
            }).promise;

            // 순서 재조합을 위해 새로운 문서 생성
            const finalDoc = await PDFDocument.create();
            const goodPages = await finalDoc.copyPages(docDest, docDest.getPageIndices());
            let goodPtr = 0;

            for (let i = 0; i < pageCount; i++) {
                if (badPages.has(i)) {
                    // [핵심] 래스터화 시에도 회전 정보를 분리하여 저장
                    await rasterizePageToDest(pdfJsDoc, i, finalDoc, 300, onStatusUpdate);
                    rasterizedPages.push(i + 1);
                } else {
                    if (goodPtr < goodPages.length) {
                        finalDoc.addPage(goodPages[goodPtr]);
                        goodPtr++;
                    }
                }
            }
            const saved = await finalDoc.save({ useObjectStreams: false });
            return { blob: new Blob([saved], { type: 'application/pdf' }), rasterizedPages, isProblematic: false };

        } catch (e) {
            console.error("Recovery failed", e);
        }
    }

    try {
        const finalBytes = await docDest.save({ useObjectStreams: false });
        return { blob: new Blob([finalBytes], { type: 'application/pdf' }), rasterizedPages, isProblematic: false };
    } catch (saveError) {
        return { blob: new Blob([cleanBuffer], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true };
    }
};
