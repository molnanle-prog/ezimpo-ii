const { PDFDocument, degrees } = require('pdf-lib');

/**
 * [Standalone PDF Normalizer]
 * Bakes rotation and CropBox into a clean MediaBox for downstream engine compatibility.
 * This is used to fix files that look correct in viewers but fail in imposition engines.
 */
const normalizePdf = async (buffer) => {
    const warnings = [];
    try {
        const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const destDoc = await PDFDocument.create();
        const pageCount = srcDoc.getPageCount();

        for (let i = 0; i < pageCount; i++) {
            const srcPage = srcDoc.getPage(i);
            const { width: srcW, height: srcH } = srcPage.getSize();
            const rotation = (srcPage.getRotation().angle % 360 + 360) % 360;
            
            const crop = srcPage.getCropBox();
            // Use CropBox if it exists, otherwise use full page size
            const embedRect = crop ? {
                left: crop.x,
                bottom: crop.y,
                right: crop.x + crop.width,
                top: crop.y + crop.height
            } : {
                left: 0,
                bottom: 0,
                right: srcW,
                top: srcH
            };

            const bakedW = embedRect.right - embedRect.left;
            const bakedH = embedRect.top - embedRect.bottom;

            // Visual dimensions after baking rotation
            const isSwapped = rotation === 90 || rotation === 270;
            const visualW = isSwapped ? bakedH : bakedW;
            const visualH = isSwapped ? bakedW : bakedH;

            const newPage = destDoc.addPage([visualW, visualH]);
            const embedded = await destDoc.embedPage(srcPage, embedRect);

            // Calculate translation for rotation baking
            let tx = 0, ty = 0;
            if (rotation === 0) {
                tx = 0; ty = 0;
            } else if (rotation === 90) {
                tx = 0; ty = visualH;
            } else if (rotation === 180) {
                tx = visualW; ty = visualH;
            } else if (rotation === 270) {
                tx = visualW; ty = 0;
            }

            newPage.drawPage(embedded, {
                x: tx,
                y: ty,
                rotate: degrees(-rotation)
            });
            
            // Normalize all boxes to the new page size
            newPage.setMediaBox(0, 0, visualW, visualH);
            newPage.setCropBox(0, 0, visualW, visualH);
        }

        const pdfBytes = await destDoc.save({ useObjectStreams: false });
        return { data: pdfBytes, warnings };
    } catch (e) {
        console.error("[NormalizeStandalone] Critical Error:", e);
        // Fallback: return original buffer if transformation fails but load was okay
        return { data: buffer, warnings: [`정규화 실패 (원본 유지): ${e.message}`] };
    }
};

module.exports = { normalizePdf };
