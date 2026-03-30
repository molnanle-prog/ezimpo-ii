
const { PDFDocument, PDFName } = require('pdf-lib');
const fs = require('fs');

async function inspectPdf(filePath) {
    try {
        const data = fs.readFileSync(filePath);
        const pdfDoc = await PDFDocument.load(data, { ignoreEncryption: true });
        const pages = pdfDoc.getPages();
        console.log(`--- PDF Metadata Inspection ---`);
        console.log(`File: ${filePath}`);
        console.log(`Total Pages: ${pages.length}\n`);

        pages.forEach((page, i) => {
            console.log(`[Page ${i + 1}]`);
            const mediaBox = page.getMediaBox();
            const cropBox = page.getCropBox();
            const rotation = page.getRotation().angle;
            
            console.log(`- MediaBox: [${mediaBox.x}, ${mediaBox.y}, ${mediaBox.width}, ${mediaBox.height}]`);
            console.log(`- CropBox:  [${cropBox.x}, ${cropBox.y}, ${cropBox.width}, ${cropBox.height}]`);
            console.log(`- Rotation: ${rotation} degrees`);

            // Check for other boxes manually
            const boxes = ['TrimBox', 'BleedBox', 'ArtBox'];
            boxes.forEach(boxName => {
                const box = page.node.get(PDFName.of(boxName));
                if (box) {
                    console.log(`- ${boxName}: Found (${box.toString()})`);
                } else {
                    console.log(`- ${boxName}: Not set`);
                }
            });
            console.log('');
        });
    } catch (err) {
        console.error('Error inspecting PDF:', err.message);
    }
}

const targetPath = process.argv[2];
if (targetPath) {
    inspectPdf(targetPath);
} else {
    console.error('No file path provided.');
}
