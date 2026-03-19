const fs = require('fs');
const { createCanvas } = require('canvas');
const pdfjsPath = require.resolve('pdfjs-dist/legacy/build/pdf.js');
const pdfjsLib = require(pdfjsPath);

class NodeCanvasFactory {
  create(width, height) {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext('2d');
    return { canvas, context };
  }
  reset(canvasAndContext, width, height) {
    canvasAndContext.canvas.width = width;
    canvasAndContext.canvas.height = height;
  }
  destroy(canvasAndContext) {
    canvasAndContext.canvas.width = 0;
    canvasAndContext.canvas.height = 0;
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }
}

const filePath = "C:\\Users\\CEO\\Documents\\카카오톡 받은 파일\\2026 농촌교육농장 교사양성 심화과정-내지(발주).pdf";

async function renderPage() {
    console.log("Loading document...");
    const buffer = fs.readFileSync(filePath);
    const pdf = await pdfjsLib.getDocument({ 
        data: new Uint8Array(buffer), 
        disableFontFace: true,
        standardFontDataUrl: require.resolve('pdfjs-dist/standard_fonts/FoxitSerif.pfb').replace('FoxitSerif.pfb', '')
    }).promise;
    
    const pageNum = 33;
    console.log(`Getting page ${pageNum}...`);
    const page = await pdf.getPage(pageNum);
    
    const viewport = page.getViewport({ scale: 1.0 });
    console.log(`Viewport: ${viewport.width}x${viewport.height}`);
    
    const factory = new NodeCanvasFactory();
    const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    
    console.log("Starting render. Timeout 15s...");
    const renderContext = {
      canvasContext: context,
      viewport: viewport,
      canvasFactory: factory
    };

    const renderTask = page.render(renderContext);
    
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("RENDER TIMEOUT")), 15000));
    
    try {
        await Promise.race([renderTask.promise, timeout]);
        console.log("Render Finished successfully!");
    } catch(err) {
        console.error("Render Error:", err.message || err.name || err);
    }
}
renderPage().catch(console.error);
