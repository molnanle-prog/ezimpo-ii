const { processPdfSequence } = require('./electron/pdfUtility/engine');
const { PDFDocument } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

async function test() {
    // 1. Create a dummy PDF 145x194
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([145 * 2.83465, 194 * 2.83465]);
    page.drawText('Test Image', { x: 50, y: 50, size: 30 });
    const dummyBytes = await pdf.save();
    
    const dummyPath = path.join(__dirname, 'tmp', 'dummy.pdf');
    if (!fs.existsSync(path.join(__dirname, 'tmp'))) {
        fs.mkdirSync(path.join(__dirname, 'tmp'));
    }
    fs.writeFileSync(dummyPath, dummyBytes);

    // 2. Setup sequence and options
    const sequence = [{
        path: dummyPath,
        pageIndex: 0,
        rotation: 0,
        type: 'page'
    }];

    const options = {
        targetWidth: 0,
        targetHeight: 0,
        isAutoScale: true,
        isFixedSize: false,
        marginTop: 10,
        marginBottom: 0,
        marginLeft: 0,
        marginRight: 0
    };

    // 3. Process
    console.log("Running engine with Expand mode...");
    const mergedBytes = await processPdfSequence(sequence, options);
    const outPath = path.join(__dirname, 'tmp', 'out_expand.pdf');
    fs.writeFileSync(outPath, mergedBytes);

    const outPdf = await PDFDocument.load(mergedBytes);
    const outPage = outPdf.getPage(0);
    const { width, height } = outPage.getSize();
    console.log(`Expand mode output size: ${width / 2.83465} x ${height / 2.83465}`);

    // Fixed size mode
    options.isFixedSize = true;
    console.log("Running engine with Fixed mode...");
    const mergedBytes2 = await processPdfSequence(sequence, options);
    const outPath2 = path.join(__dirname, 'tmp', 'out_fixed.pdf');
    fs.writeFileSync(outPath2, mergedBytes2);

    const outPdf2 = await PDFDocument.load(mergedBytes2);
    const outPage2 = outPdf2.getPage(0);
    const { width: w2, height: h2 } = outPage2.getSize();
    console.log(`Fixed mode output size: ${w2 / 2.83465} x ${h2 / 2.83465}`);
}

test().catch(console.error);
