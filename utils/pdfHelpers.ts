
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
    pdfjsPaths: any,
    originalPath?: string // [NEW] 원본 경로 추가 (엔진 호출용)
): Promise<SanitizeResult> => {
    const rasterizedPages: number[] = [];
    let rotationApplied = false;

    // [NEW] Electron 환경인 경우 네이티브 엔진(C#)을 이용한 고정밀 정규화 우선 시도
    const electronAPI = (window as any).electronAPI;
    if (electronAPI && electronAPI.normalizePdfNative && originalPath) {
        try {
            onStatusUpdate('네이티브 엔진 기반 고정밀 벡터 정규화 중...');
            const res = await electronAPI.normalizePdfNative({ 
                filePath: originalPath, 
                options: { outlineFonts: true } 
            });
            
            if (res.success && res.outputPath) {
                const readRes = await electronAPI.readFileBuffer(res.outputPath);
                if (readRes.success) {
                    onStatusUpdate('네이티브 정규화 완료 (CMYK/벡터 보존)');
                    return { 
                        blob: new Blob([readRes.buffer], { type: 'application/pdf' }), 
                        rasterizedPages: [], 
                        isProblematic: false, 
                        // [CRITICAL FIX] 네이티브 엔진은 물리적 회전 박제(Baking)를 수행하지 않습니다!
                        // 따라서 메타데이터 회전이 그대로 살아있으므로, 프론트엔드가 자체적으로 needsSwap 연산을 할 수 있도록 false를 유지해야 합니다.
                        rotationApplied: false,
                        tempPath: res.outputPath // path 정보 유지
                    } as any;
                }
            }
        } catch (nativeErr) {
            console.error("[NativeSanitize] Failed, falling back to JS:", nativeErr);
        }
    }

    // --- [Fallback] 기존 JS 기반 물리적 박제 (Baking) ---
    try {
        onStatusUpdate('고급 메타데이터 정규화 엔진 가동...');
        const docDest = await PDFDocument.create();
        const docSrc = await PDFDocument.load(cleanBuffer, { ignoreEncryption: true });
        
        // ... (existing JS baking logic continues)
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
            
            const vp = pdfjsPage.getViewport({ scale: 1.0 });
            const w = vp.width;
            const h = vp.height;

            const crop = srcPage.getCropBox();

            const embedRect = {
                left: crop.x,
                bottom: crop.y,
                right: crop.x + crop.width,
                top: crop.y + crop.height
            };

            const rotation = (srcPage.getRotation().angle % 360 + 360) % 360;
            const visualW = w;
            const visualH = h;
            
            const newPage = docDest.addPage([visualW, visualH]);
            
            newPage.setMediaBox(0, 0, visualW, visualH);
            newPage.setCropBox(0, 0, visualW, visualH);
            newPage.setTrimBox(0, 0, visualW, visualH);
            newPage.setBleedBox(0, 0, visualW, visualH);
            newPage.setArtBox(0, 0, visualW, visualH);
            
            const embedded = await docDest.embedPage(srcPage, embedRect);

            const bakedW = embedRect.right - embedRect.left;
            const bakedH = embedRect.top - embedRect.bottom;
            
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
