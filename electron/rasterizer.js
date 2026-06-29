const { ipcRenderer } = require('electron');
const path = require('path');
const fs = require('fs');
const { PDFDocument, rgb, degrees } = require('pdf-lib');
const { pathToFileURL } = require('url');

let pdfjs;

// PDF.js 설정 (폰트 및 워커 경로 안정화)
async function initPdfjs() {
    if (pdfjs) return;
    try {
        const pdfjsLib = await import('pdfjs-dist/build/pdf.mjs');
        pdfjs = pdfjsLib.default || pdfjsLib;

        const pdfjsDistDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
        const minWorkerPath = path.join(pdfjsDistDir, 'build', 'pdf.worker.min.mjs');
        const workerPath = path.join(pdfjsDistDir, 'build', 'pdf.worker.mjs');
        
        if (fs.existsSync(minWorkerPath)) {
            pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(minWorkerPath).href;
        } else {
            pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
        }
        
        pdfjs.GlobalWorkerOptions.cMapUrl = pathToFileURL(path.join(pdfjsDistDir, 'cmaps')).href + '/';
        pdfjs.GlobalWorkerOptions.cMapPacked = true;
        pdfjs.GlobalWorkerOptions.standardFontDataUrl = pathToFileURL(path.join(pdfjsDistDir, 'standard_fonts')).href + '/';
        
        console.log("[Rasterizer] PDF.js Resources initialized successfully.");
    } catch (e) { 
        console.error("[Rasterizer] Resource Init Failed:", e); 
    }
}

// [SINGLE IMAGE ENGINE]
// 타일링을 절대 사용하지 않고, 캔버스 크기를 조절하여 단일 이미지로 만듭니다.
async function renderPageAsSingleImage(page, targetDpi, useWatermark = false) {
    await initPdfjs();
    const scale = targetDpi / 72.0;
    const MAX_DIMENSION = 8192; 
    
    const viewport = page.getViewport({ scale, rotation: 0 });
    const width = Math.floor(viewport.width);
    const height = Math.floor(viewport.height);

    const singlePageDoc = await PDFDocument.create();
    const newPage = singlePageDoc.addPage([viewport.width / scale, viewport.height / scale]); 

    // [STABILITY] 실제 DOM에 캔버스를 추가하여 브라우저 엔진이 리소스를 우선 할당하게 함
    let canvas = document.getElementById('output-canvas');
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'output-canvas';
        document.body.appendChild(canvas);
    }
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: true });
    
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    console.log(`[Rasterizer] Rendering Page at ${width}x${height}...`);

    // [FIX] intent: 'print'와 함께 오버프린트 및 폰트 강제 렌더링 설정
    const renderContext = {
        canvasContext: ctx,
        viewport: viewport,
        intent: 'print',
        annotationMode: 2, // 인쇄 모드 주석
    };

    await page.render(renderContext).promise;

    // [WATERMARK]
    if (useWatermark) {
        ctx.save();
        ctx.font = 'bold 40px sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.textAlign = 'center';
        ctx.translate(width/2, height/2);
        ctx.rotate(-Math.PI / 4);
        ctx.fillText('EzImpo TRIAL', 0, 0);
        ctx.restore();
    }

    // JPEG로 변환 (용량이 너무 작으면 에러 발생)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
    const buffer = Buffer.from(base64Data, 'base64');
    
    if (buffer.length < 50000 && width > 500) { 
        console.warn(`[Rasterizer] Warning: Rendered image size is suspiciously small (${buffer.length} bytes).`);
    }

    const jpgImage = await singlePageDoc.embedJpg(buffer);
    newPage.drawImage(jpgImage, {
        x: 0, y: 0,
        width: newPage.getWidth(),
        height: newPage.getHeight()
    });

    return singlePageDoc;
}

ipcRenderer.on('start-optimization-bulk', async (event, { jobId, pdfPath, dpi, quality, tempDir, pagesToProcess }) => {
    try {
        await initPdfjs();
        console.log(`[Rasterizer] Starting Visual Capture Optimization: ${pdfPath}`);
        
        // [RE-DEFINE] 실행 파일 위치 기준으로 경로 재설정 (app 변수 오류 해결)
        const pdfjsDistDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
        const cMapUrl = pathToFileURL(path.join(pdfjsDistDir, 'cmaps')).href + '/';
        const standardFontDataUrl = pathToFileURL(path.join(pdfjsDistDir, 'standard_fonts')).href + '/';

        const srcPdf = await pdfjs.getDocument({ 
            url: pathToFileURL(pdfPath).href, 
            disableRange: true, 
            disableStream: true,
            disableFontFace: false, // 브라우저 폰트 로드 허용
            cMapUrl: cMapUrl,
            cMapPacked: true,
            standardFontDataUrl: standardFontDataUrl
        }).promise;
        
        const targetPages = pagesToProcess || Array.from({ length: srcPdf.numPages }, (_, i) => i + 1);
        const useWatermark = (parseInt(dpi) === 150);
        const chunkPaths = [];

        // 화면 구성 초기화 (캔버스만 생성)
        document.body.innerHTML = '<div id="container" style="display:none;"><canvas id="output-canvas"></canvas></div>';
        const canvas = document.getElementById('output-canvas');

        for (const i of targetPages) {
            const page = await srcPdf.getPage(i);
            const scale = dpi / 72.0;
            const viewport = page.getViewport({ scale, rotation: 0 });
            
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d', { alpha: false });
            
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // [CRITICAL] 폰트가 로드될 때까지 대기
            await document.fonts.ready;

            // 1. 렌더링
            await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;

            // 2. 폰트 렌더링 안정화를 위한 최소한의 대기 (200ms)
            await new Promise(r => setTimeout(r, 200));

            // 3. 이미지 데이터 추출
            const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
            const buffer = Buffer.from(dataUrl.split(',')[1], 'base64');
            
            const singlePageDoc = await PDFDocument.create();
            const jpgImage = await singlePageDoc.embedJpg(buffer);
            const newPage = singlePageDoc.addPage([viewport.width / scale, viewport.height / scale]);
            newPage.drawImage(jpgImage, { x: 0, y: 0, width: newPage.getWidth(), height: newPage.getHeight() });

            const chunkPath = path.join(tempDir, `opt_chunk_${jobId}_${i}.pdf`);
            await fs.promises.writeFile(chunkPath, await singlePageDoc.save());
            chunkPaths.push({ pageIndex: i, path: chunkPath });
            
            ipcRenderer.send(`optimization-progress-${jobId}`, { current: chunkPaths.length, total: targetPages.length });
            page.cleanup();
            
            // [MEMORY] 매 페이지 작업 후 가비지 컬렉션 강제 호출 (OOM 방지)
            if (global.gc) {
                global.gc();
            }
        }

        await srcPdf.destroy();
        // [MEMORY] 전체 PDF 객체 파괴 후 다시 한 번 GC
        if (global.gc) global.gc();
        
        ipcRenderer.send(`optimization-complete-${jobId}`, { success: true, chunkPaths });

    } catch (e) {
        console.error("Optimization failed:", e);
        ipcRenderer.send(`optimization-complete-${jobId}`, { success: false, error: e.message });
    }
});

// [NEW] 미리보기 전용 — pdf.js canvas → PNG (스크롤바·비율 깨짐 없음)
ipcRenderer.on('render-preview-page', async (event, { jobId, pdfPath, pageIndex, scale }) => {
    try {
        await initPdfjs();
        const pdfjsDistDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
        const cMapUrl = pathToFileURL(path.join(pdfjsDistDir, 'cmaps')).href + '/';
        const standardFontDataUrl = pathToFileURL(path.join(pdfjsDistDir, 'standard_fonts')).href + '/';

        const srcPdf = await pdfjs.getDocument({
            url: pathToFileURL(pdfPath).href,
            disableRange: true,
            disableStream: true,
            cMapUrl,
            cMapPacked: true,
            standardFontDataUrl
        }).promise;

        const page = await srcPdf.getPage(pageIndex);
        const renderScale = Math.max(0.5, Math.min(scale || 2.0, 3.0));
        const viewport = page.getViewport({ scale: renderScale, rotation: 0 });

        document.body.innerHTML = '<canvas id="output-canvas" style="display:block;"></canvas>';
        const canvas = document.getElementById('output-canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d', { alpha: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await document.fonts.ready;
        await page.render({ canvasContext: ctx, viewport, intent: 'print' }).promise;

        const dataUrl = canvas.toDataURL('image/png');
        const buffer = Buffer.from(dataUrl.split(',')[1], 'base64');

        page.cleanup();
        await srcPdf.destroy();

        ipcRenderer.send(`preview-render-complete-${jobId}`, {
            success: true,
            buffer,
            pixelWidth: canvas.width,
            pixelHeight: canvas.height
        });
    } catch (e) {
        console.error('[Rasterizer] Preview render failed:', e);
        ipcRenderer.send(`preview-render-complete-${jobId}`, { success: false, error: e.message });
    }
});
