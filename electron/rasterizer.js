
const { ipcRenderer } = require('electron');
const path = require('path');
const fs = require('fs');
const { PDFDocument, rgb, degrees } = require('pdf-lib');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');
const { pathToFileURL } = require('url');

const pdfjs = pdfjsLib.default || pdfjsLib;

// PDF.js 설정 (폰트 및 워커 경로 안정화)
try {
    // [FIX] require.resolve 대신 __dirname 기준 상대 경로 사용 (설치 후 경로 이탈 방지)
    const pdfjsDistDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
    
    // 워커 설정 (성능 및 안정성을 위해 min 버전 사용 가능 여부 체크)
    const workerPath = path.join(pdfjsDistDir, 'build', 'pdf.worker.min.js');
    const legacyWorkerPath = path.join(pdfjsDistDir, 'legacy', 'build', 'pdf.worker.js');
    
    if (fs.existsSync(workerPath)) {
        pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
    } else if (fs.existsSync(legacyWorkerPath)) {
        pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(legacyWorkerPath).href;
    }
    
    // 폰트 및 CMap 경로 설정 (폰트 깨짐 방지의 핵심)
    pdfjs.GlobalWorkerOptions.cMapUrl = pathToFileURL(path.join(pdfjsDistDir, 'cmaps')).href + '/';
    pdfjs.GlobalWorkerOptions.cMapPacked = true;
    pdfjs.GlobalWorkerOptions.standardFontDataUrl = pathToFileURL(path.join(pdfjsDistDir, 'standard_fonts')).href + '/';
    
    console.log("[Rasterizer] PDF.js Resources initialized successfully.");
} catch (e) { 
    console.error("[Rasterizer] Resource Init Failed:", e); 
}

// [SINGLE IMAGE ENGINE]
// 타일링을 절대 사용하지 않고, 캔버스 크기를 조절하여 단일 이미지로 만듭니다.
async function renderPageAsSingleImage(page, targetDpi, useWatermark = false) {
    let scale = targetDpi / 72.0;
    
    // [Safety Limit] 8192px (안전한 텍스처 크기)
    // 이 크기를 넘어가면 배율을 줄여서라도 '한 장'으로 만듭니다.
    const MAX_DIMENSION = 8192; 
    
    const baseVp = page.getViewport({ scale: 1 });
    const projectedW = baseVp.width * scale;
    const projectedH = baseVp.height * scale;
    
    if (projectedW > MAX_DIMENSION || projectedH > MAX_DIMENSION) {
        const ratioW = MAX_DIMENSION / projectedW;
        const ratioH = MAX_DIMENSION / projectedH;
        scale *= Math.min(ratioW, ratioH);
        console.warn(`[Rasterizer] Page too large, downscaling to single texture limit (${MAX_DIMENSION}px).`);
    }

    // [CRITICAL] rotation: 0 강제 (3.5.0 호환성 복구)
    // 래스터화 시에는 PDF의 회전 태그를 무시하고, 이미지를 '보이는 그대로(Visual)' 0도 캔버스에 그립니다.
    const viewport = page.getViewport({ scale, rotation: 0 });
    const width = Math.floor(viewport.width);
    const height = Math.floor(viewport.height);

    const singlePageDoc = await PDFDocument.create();
    const newPage = singlePageDoc.addPage([viewport.width / scale, viewport.height / scale]); 

    let canvas = null;
    try {
        console.time(`[Rasterizer-Page] Render ${width}x${height}`);
        if (!width || !height || width <= 0 || height <= 0 || isNaN(width) || isNaN(height)) {
            throw new Error(`잘못된 페이지 해상도 계산 오류: ${width}x${height}`);
        }

        canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
        if (!ctx) {
            throw new Error(`메모리 초과로 캔버스(${width}x${height}) 생성에 실패했습니다.`);
        }
        
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        const renderTask = page.render({ canvasContext: ctx, viewport }).promise;
        const timeoutTask = new Promise((_, reject) => setTimeout(() => reject(new Error("이미지 렌더링 시간 초과 (60초 한계 도달)")), 60000));
        await Promise.race([renderTask, timeoutTask]);
        
        console.time(`[Rasterizer-Page] Encode`);
        const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        if (!blob) throw new Error("이미지 데이터 변환(Blob)에 실패했습니다. 파일 용량 한계일 수 있습니다.");
        
        const buffer = await blob.arrayBuffer();
        const jpgImage = await singlePageDoc.embedJpg(buffer);

        newPage.drawImage(jpgImage, {
            x: 0,
            y: 0,
            width: newPage.getWidth(),
            height: newPage.getHeight()
        });
        console.timeEnd(`[Rasterizer-Page] Encode`);
        console.timeEnd(`[Rasterizer-Page] Render ${width}x${height}`);

    } catch (e) {
        console.error("Render failed", e);
        newPage.drawText("Render Error", { x: 50, y: 50, size: 24, color: rgb(1, 0, 0) });
    } finally {
        if(canvas) { canvas.width = 0; canvas.height = 0; canvas = null; }
    }

    if (useWatermark) {
        const w = newPage.getWidth();
        const h = newPage.getHeight();
        const stepX = 150, stepY = 150, size = 40;
        const heartPath = "M 50 25 C 50 0 0 0 0 35 C 0 65 50 100 50 100 C 50 100 100 65 100 35 C 100 0 50 0 50 25";
        
        for (let px = 30; px < w; px += stepX) {
            for (let py = 30; py < h; py += stepY) {
                const offsetX = (Math.floor(py / stepY) % 2 === 0) ? 0 : stepX / 2;
                newPage.drawSvgPath(heartPath, {
                    x: px + offsetX - (size/2), y: py - (size/2),
                    scale: size / 100, color: rgb(1, 0.75, 0.8), opacity: 0.2, rotate: degrees(15),
                });
            }
        }
        newPage.drawText('REVIEW ONLY - DO NOT PRINT', { x: w/2 - 120, y: h/2, size: 20, color: rgb(0,0,0), opacity: 0.15, rotate: degrees(45) });
    }

    return singlePageDoc;
}

ipcRenderer.on('start-optimization-bulk', async (event, { jobId, pdfPath, dpi, quality, tempDir, pagesToProcess }) => {
    try {
        console.log(`[Rasterizer] Starting bulk optimization: ${pdfPath}`);
        const data = await fs.promises.readFile(pdfPath);
        const srcPdf = await pdfjs.getDocument({ data, disableRange: true, disableStream: true }).promise;
        
        const useWatermark = (parseInt(dpi) === 150);
        const chunkPaths = [];
        
        // [HYBRID SUPPORT] pagesToProcess가 있으면 해당 페이지만 처리, 없으면 전체 처리
        const targetPages = pagesToProcess || Array.from({ length: srcPdf.numPages }, (_, i) => i + 1);

        console.log(`[Rasterizer] Processing ${targetPages.length} pages...`);

        for (const i of targetPages) {
            // PDF.js uses 1-based indexing
            const page = await srcPdf.getPage(i);
            const pageDoc = await renderPageAsSingleImage(page, dpi, useWatermark);
            
            const chunkPath = path.join(tempDir, `opt_chunk_${jobId}_${i}.pdf`);
            const chunkBytes = await pageDoc.save();
            await fs.promises.writeFile(chunkPath, chunkBytes);
            chunkPaths.push({ pageIndex: i, path: chunkPath }); // Return object with index
            
            // [PROGRESS] Notify main process of progress
            ipcRenderer.send(`optimization-progress-${jobId}`, { current: chunkPaths.length, total: targetPages.length });

            page.cleanup();
            if (global.gc) global.gc();
        }

        await srcPdf.destroy();
        ipcRenderer.send(`optimization-complete-${jobId}`, { success: true, chunkPaths });

    } catch (e) {
        console.error("Optimization failed:", e);
        ipcRenderer.send(`optimization-complete-${jobId}`, { success: false, error: e.message });
    }
});
