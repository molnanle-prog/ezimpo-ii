const fs = require('fs');
const sharp = require('sharp');
const { PDFiumLibrary } = require('@hyzyla/pdfium');

let libraryPromise = null;

function getPdfiumLibrary() {
    if (!libraryPromise) {
        libraryPromise = PDFiumLibrary.init();
    }
    return libraryPromise;
}

/** BGRA raw bitmap → PNG (render:'sharp' 문자열은 PNG가 아님) */
async function bgraBitmapToPng({ width, height, data }) {
    return sharp(Buffer.from(data), {
        raw: { width, height, channels: 4 }
    }).png().toBuffer();
}

/** PDFium WASM — CropBox×scale 정확 픽셀 래스터 */
async function renderPdfPageToPng(pdfPath, zoomFactor = 1.5) {
    const lib = await getPdfiumLibrary();
    const buff = fs.readFileSync(pdfPath);
    const document = await lib.loadDocument(buff);
    try {
        const page = document.getPage(0);
        const scale = Math.max(0.75, Math.min(zoomFactor || 1.5, 2.5));
        const rendered = await page.render({
            scale,
            colorSpace: 'BGRA',
            render: bgraBitmapToPng
        });
        const buffer = Buffer.isBuffer(rendered.data) ? rendered.data : Buffer.from(rendered.data);
        return {
            success: true,
            buffer,
            pixelWidth: rendered.width,
            pixelHeight: rendered.height,
            pageWidthPt: rendered.originalWidth,
            pageHeightPt: rendered.originalHeight,
            engine: 'pdfium-wasm'
        };
    } finally {
        document.destroy();
    }
}

module.exports = { renderPdfPageToPng, getPdfiumLibrary };
