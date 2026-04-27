const { processPdfSequence } = require('./electron/pdfUtility/engine');
const { PDFDocument } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

async function test() {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([145 * 2.83465, 194 * 2.83465]);
    page.drawText('Test Image', { x: 50, y: 50, size: 30 });
    const dummyBytes = await pdf.save();
    
    const dummyPath = path.join(__dirname, 'tmp', 'dummy.pdf');
    if (!fs.existsSync(path.join(__dirname, 'tmp'))) {
        fs.mkdirSync(path.join(__dirname, 'tmp'));
    }
    fs.writeFileSync(dummyPath, dummyBytes);

    const sequence = [{
        path: dummyPath,
        pageIndex: 0,
        rotation: 0,
        type: 'page'
    }];

    const options = {
        targetWidth: 151,  // The user's settings!
        targetHeight: 200,
        isAutoScale: true,
        isFixedSize: false,
        marginTop: 10,
        marginBottom: 0,
        marginLeft: 0,
        marginRight: 0
    };

    console.log("Running engine with User settings...");
    const mergedBytes = await processPdfSequence(sequence, options);
    const outPdf = await PDFDocument.load(mergedBytes);
    const outPage = outPdf.getPage(0);
    const { width, height } = outPage.getSize();
    console.log(`User settings output size: ${width / 2.83465} x ${height / 2.83465}`);
}

test().catch(console.error);
