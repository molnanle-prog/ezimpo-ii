const fs = require('fs');
const pdfjsPath = require.resolve('pdfjs-dist/legacy/build/pdf.js');
const pdfjsLib = require(pdfjsPath);

const filePath = "C:\\Users\\CEO\\Documents\\카카오톡 받은 파일\\2026 농촌교육농장 교사양성 심화과정-내지(발주).pdf";

async function checkPage() {
    console.log("Loading:", filePath);
    const buffer = fs.readFileSync(filePath);
    const pdf = await pdfjsLib.getDocument({ 
        data: new Uint8Array(buffer), 
        disableFontFace: true 
    }).promise;
    
    for (const i of [1, 31, 32, 33, 34]) {
        if (i > pdf.numPages) continue;
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1.0 });
        console.log(`Page ${i} Viewport at scale 1.0: width=${vp.width}, height=${vp.height}`);
    }
}
checkPage().catch(console.error);
