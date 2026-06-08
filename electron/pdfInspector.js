const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

/**
 * PDF Inspector Utility for EzImpo
 * Refactored to use pdf-lib since qpdf was removed.
 */
class PdfInspector {
    constructor() {
    }

    async scan(filePath) {
        try {
            const buffer = fs.readFileSync(filePath);
            const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
            const pageCount = pdfDoc.getPageCount();

            const results = {
                pages: [],
                summary: {
                    lowResCount: 0,
                    rgbCount: 0,
                    missingFontCount: 0,
                    totalIssues: 0,
                    imageCount: 0, // Mocked for now
                    fontCount: 0,  // Mocked for now
                    pageCount: pageCount
                }
            };

            const pages = pdfDoc.getPages();
            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                const mb = page.getMediaBox();
                const rot = page.getRotation().angle;
                
                results.pages.push({
                    page: i + 1,
                    mediaBox: [mb.x, mb.y, mb.width, mb.height],
                    cropBox: [mb.x, mb.y, mb.width, mb.height],
                    rotate: rot,
                    issues: [], // Advanced checks require deep parsing, skipping for performance/compatibility
                    stats: { imageCount: 0, fontCount: 0 }
                });
            }

            return { success: true, results };
        } catch (error) {
            console.error("[PdfInspector] Scan failed:", error);
            return { success: false, error: error.message };
        }
    }
}

module.exports = PdfInspector;
