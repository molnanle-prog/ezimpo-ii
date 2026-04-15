const { PDFDocument } = require('pdf-lib');
const fs = require('fs');

async function analyzePdf() {
    const filePath = 'C:\\Users\\CEO\\Desktop\\ezimpo 테스트 파일\\1. 2026년 방문요양 평가매뉴얼-101페이지_Perfect_Original.pdf';
    try {
        const fileBuffer = fs.readFileSync(filePath);
        const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
        const pages = pdf.getPages();
        
        console.log(`--- PDF Analysis: ${filePath} ---`);
        console.log(`Total Pages: ${pages.length}`);
        
        pages.forEach((page, i) => {
            if (i < 5) { // 첫 5페이지만 분석
                const rotation = page.getRotation().angle;
                const size = page.getSize();
                const mediaBox = page.getMediaBox();
                const cropBox = page.getCropBox();
                
                console.log(`\nPage ${i + 1}:`);
                console.log(`  Rotation: ${rotation} degrees`);
                console.log(`  Size (reported): ${size.width} x ${size.height}`);
                console.log(`  MediaBox: x=${mediaBox.x}, y=${mediaBox.y}, w=${mediaBox.width}, h=${mediaBox.height}`);
                console.log(`  CropBox: x=${cropBox.x}, y=${cropBox.y}, w=${cropBox.width}, h=${cropBox.height}`);
            }
        });
    } catch (err) {
        console.error('Error analyzing PDF:', err);
    }
}

analyzePdf();
