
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
            return contents.size() > 0;
        }
        if (contents instanceof PDFStream) {
            return contents.getContents().length > 0;
        }
        return true;
    } catch (e) {
        return false;
    }
};

/**
 * [Robust Zero-Metadata Sanitization]
 * PDF의 모든 논리적 오류와 메타데이터 충돌(Rotate, Crop vs Media 등)을 
 * 물리적인 '박제(Baking)' 과정을 통해 초기화합니다.
 */
export const sanitizePdf = async (
    cleanBuffer: ArrayBuffer,
    pdfjs: any,
    onStatusUpdate: (msg: string) => void,
    pdfjsPaths: any
): Promise<SanitizeResult> => {
    const rasterizedPages: number[] = [];
    let rotationApplied = false;

    try {
        onStatusUpdate('고급 메타데이터 정규화 엔진 가동...');
        const docDest = await PDFDocument.create();
        const docSrc = await PDFDocument.load(cleanBuffer, { ignoreEncryption: true });
        
        // [IMPORTANT] PDF.js를 사용하여 시각적으로 정확한 좌표와 회전 상태 추출
        const pdfJsDoc = await pdfjs.getDocument({
            data: new Uint8Array(cleanBuffer),
            disableRange: true, disableStream: true,
            cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
            standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
        }).promise;

        const pageCount = docSrc.getPageCount();
        for (let i = 0; i < pageCount; i++) {
            onStatusUpdate(`페이지 물리적 박제 중 (${i + 1}/${pageCount})...`);
            const srcPage = docSrc.getPage(i);
            const pdfjsPage = await pdfJsDoc.getPage(i + 1);
            
            // PDF.js가 판단한 시각적 뷰포트 (회전이 이미 반영됨)
            const vp = pdfjsPage.getViewport({ scale: 1.0 });
            const w = vp.width;
            const h = vp.height;

            // MediaBox vs CropBox 충돌 분석
            const media = srcPage.getMediaBox();
            const crop = srcPage.getCropBox();

            // [ZERO-METADATA BAKING ENGINE]
            // 단순 도련을 넘어선 좌표 오차(스프레드 등)가 있다면 Crop 영역을 원점으로 하는 새 페이지 생성
            const embedRect = {
                left: crop.x,
                bottom: crop.y,
                right: crop.x + crop.width,
                top: crop.y + crop.height
            };

            // 4. 새 페이지 생성 및 물리적 좌표 박제 (Baking)
            const rotation = (srcPage.getRotation().angle % 360 + 360) % 360;
            const visualW = w;
            const visualH = h;
            
            const newPage = docDest.addPage([visualW, visualH]);
            
            // [Zero-Box STRIPPING & UNIFICATION] 모든 가변 박스를 MediaBox 크기로 명시적 수동 고정
            newPage.setMediaBox(0, 0, visualW, visualH);
            newPage.setCropBox(0, 0, visualW, visualH);
            newPage.setTrimBox(0, 0, visualW, visualH);
            newPage.setBleedBox(0, 0, visualW, visualH);
            newPage.setArtBox(0, 0, visualW, visualH);
            
            // 물리적 추출 (Hard Extraction)
            const embedded = await docDest.embedPage(srcPage, embedRect);

            // 5. 원점 정규화 배치 연산 (회전값에 상관없이 시각적 뷰포트에 꽉 차도록 배치)
            const bakedW = embedRect.right - embedRect.left;
            const bakedH = embedRect.top - embedRect.bottom;
            
            // 회전 시 물리적 크기가 반전되므로 이를 고려한 오프셋 산출
            const isSwapped = rotation === 90 || rotation === 270;
            const contentW = isSwapped ? bakedH : bakedW;
            const contentH = isSwapped ? bakedW : bakedH;
            
            const offsetX = (visualW - contentW) / 2;
            const offsetY = (visualH - contentH) / 2;

            let tx = 0, ty = 0;
            if (rotation === 0) {
                tx = offsetX; ty = offsetY;
            } else if (rotation === 90) { 
                tx = offsetX; ty = visualH - offsetY;
            } else if (rotation === 180) {
                tx = visualW - offsetX; ty = visualH - offsetY;
            } else if (rotation === 270) {
                tx = visualW - offsetX; ty = offsetY;
            }

            newPage.drawPage(embedded, { x: tx, y: ty, rotate: degrees(-rotation) });
        }

        if (pdfJsDoc) await pdfJsDoc.destroy();
        onStatusUpdate('최종 조판용 데이터 저장 중...');
        const finalBytes = await docDest.save({ useObjectStreams: false });
        return { blob: new Blob([finalBytes as any], { type: 'application/pdf' }), rasterizedPages, isProblematic: false, rotationApplied };

    } catch (err: any) {
        console.error("Critical Sanitization Failed:", err);
        return { blob: new Blob([cleanBuffer as any], { type: 'application/pdf' }), rasterizedPages: [], isProblematic: true, rotationApplied: false };
    }
};
