const fs = require('fs');
const path = require('path');
const pdfjsPath = require.resolve('pdfjs-dist/legacy/build/pdf.js');
const pdfjsLib = require(pdfjsPath);

const filePath = "C:\\Users\\CEO\\Documents\\카카오톡 받은 파일\\2026 농촌교육농장 교사양성 심화과정-내지(발주).pdf";

async function trace() {
    try {
        console.log("Loading:", filePath);
        const buffer = fs.readFileSync(filePath);
        console.log("File loaded:", buffer.length, "bytes");
        const pdf = await pdfjsLib.getDocument({ 
            data: new Uint8Array(buffer), 
            disableFontFace: true 
        }).promise;
        
        console.log("PDF Pages:", pdf.numPages);
        
        for (let i = 1; i <= pdf.numPages; i+=1) {
            console.log(`Parsing Page ${i}...`);
            try {
                const page = await pdf.getPage(i);
                // getOperatorList forces pdf.js to evaluate all objects in the page contents
                const opList = await page.getOperatorList();
                console.log(`- Page ${i} OK, ops: ${opList.fnArray.length}`);
            } catch (err) {
                console.error(`!!! FAILED AT PAGE ${i} !!!`, err.message || err.name || err);
            }
        }
        console.log("Test finished.");
    } catch(e) {
        console.error("Global Error:", e);
    }
}
trace();
