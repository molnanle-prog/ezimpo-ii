const { PDFDocument } = require('pdf-lib');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const mmToUnits = 72 / 25.4;

/**
 * PDF 여백 및 크기 조정 핵심 로직 (v2.0 Native Engine Hybrid)
 * [MEMORY FIX] pdf-lib의 대용량 버퍼 할당 문제를 해결하기 위해 
 * QPDF(병합) + EzImpoEngine.exe(렌더링) 하이브리드 방식을 채택함.
 */
async function processPdfSequence(sequence, options, onProgress) {
    const { TEMP_DIR, qpdfPath, enginePath, licensePath } = options;
    
    if (!qpdfPath) throw new Error("QPDF 실행 파일 경로가 유효하지 않습니다 (Received null).");
    if (!enginePath) throw new Error("EzImpo 엔진 실행 파일 경로가 유효하지 않습니다 (Received null).");

    const JOB_ID = `util_${Date.now()}`;
    const megaInputPath = path.join(TEMP_DIR, `mega_input_${JOB_ID}.pdf`);
    const ticketPath = path.join(TEMP_DIR, `ticket_${JOB_ID}.json`);
    const outputPath = path.join(TEMP_DIR, `result_${JOB_ID}.pdf`);

    const opt = options || {};
    const tW = parseFloat(opt.targetWidth || 0); // mm
    const tH = parseFloat(opt.targetHeight || 0); // mm
    const isAutoScale = opt.isAutoScale !== false;
    const isFixedSize = opt.isFixedSize === true;
    const isMirrorMargin = opt.isMirrorMargin === true;

    const mTop = parseFloat(opt.marginTop || 0); // mm
    const mBottom = parseFloat(opt.marginBottom || 0); // mm
    const mLeft = parseFloat(opt.marginLeft || 0); // mm
    const mRight = parseFloat(opt.marginRight || 0); // mm

    // 1. 이미지 파일 처리 및 고유 PDF 목록 생성
    const tempImagePdfs = [];
    const pathToPdfMap = {}; // 원본 경로 -> 변환된/준비된 PDF 경로
    
    const uniqueSourcePaths = [...new Set(sequence.filter(item => item.type !== 'blank').map(item => item.path))];
    
    for (let i = 0; i < uniqueSourcePaths.length; i++) {
        const p = uniqueSourcePaths[i];
        const ext = p.split('.').pop().toLowerCase();
        
        if (['jpg', 'jpeg', 'png'].includes(ext)) {
            // 이미지는 메모리 절약을 위해 개별적으로 PDF로 변환
            const imgData = fs.readFileSync(p);
            const tempPath = path.join(TEMP_DIR, `img_conv_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);
            const pdfBytes = await convertImageToPdf(imgData);
            fs.writeFileSync(tempPath, pdfBytes);
            tempImagePdfs.push(tempPath);
            pathToPdfMap[p] = tempPath; // 이미지 원본 경로 대신 변환된 PDF 경로 저장
        } else {
            pathToPdfMap[p] = p;
        }
    }

    // 2. 비-ASCII 경로 대응을 위한 안전한 임시 경로 확보 (QPDF 입력용)
    const ensureSafePath = options.ensureSafePath || (p => Promise.resolve(p));
    const safeSourcePaths = []; // QPDF 병합에 직접 사용될 ASCII 경로 목록
    const generatedSafePaths = []; // [NEW] 생성된 임시 경로 추적

    for (const p of uniqueSourcePaths) {
        const currentPdfPath = pathToPdfMap[p];
        const safePdfPath = await ensureSafePath(currentPdfPath, TEMP_DIR);
        
        if (safePdfPath !== currentPdfPath) {
            generatedSafePaths.push(safePdfPath);
        }

        // 원본 경로 키를 유지하면서 실제 QPDF가 읽을 수 있는 경로로 업데이트
        pathToPdfMap[p] = safePdfPath;
        safeSourcePaths.push(safePdfPath);
    }

    // 3. 페이지 수 및 오프셋 계산 (정규화된 경로 사용)
    const pageOffsets = {};
    let currentOffset = 0;

    const getPageCount = (pdfPath) => new Promise((resolve) => {
        execFile(qpdfPath, ['--show-npages', pdfPath], { maxBuffer: 100 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
            // [FIX] 종료 코드 1(경고) 이어도 stdout이 있으면 페이지 수 파싱 시도
            if (err && err.code !== 1 && !stdout) {
                console.warn(`[GetPageCount] Failed for ${pdfPath}:`, err.message);
                resolve(0);
            } else {
                resolve(parseInt(stdout?.trim()) || 0);
            }
        });
    });

    for (const p of uniqueSourcePaths) {
        pageOffsets[p] = currentOffset;
        const count = await getPageCount(pathToPdfMap[p]);
        currentOffset += count;
    }

    // 4. QPDF를 사용하여 모든 입력 파일을 하나의 Mega-PDF로 병합
    await new Promise((resolve, reject) => {
        const args = ['--empty', '--pages', ...safeSourcePaths, '--', megaInputPath];
        execFile(qpdfPath, args, { maxBuffer: 100 * 1024 * 1024, windowsHide: true }, (err) => {
            // [FIX] 종료 코드 1(경고)은 성공으로 간주
            const isRealError = err && err.code !== 1;
            if (isRealError) reject(new Error(`QPDF Merge Failed: ${err.message}`));
            else resolve();
        });
    });

    // 3. 네이티브 엔진용 JobTicket 생성
    const jobTicket = {
        inputPath: megaInputPath,
        outputPath: outputPath,
        licensePath: licensePath,
        contentRotation: 0,
        impositionMode: "UTILITY",
        autoRotate: false,
        sheets: []
    };

    // 4. 시퀀스를 시트로 변환
    for (let i = 0; i < sequence.length; i++) {
        if (onProgress) onProgress(i, sequence.length);
        const item = sequence[i];

        if (item.type === 'blank') {
            const bW = parseFloat(item.width || 210);
            const bH = parseFloat(item.height || 297);
            jobTicket.sheets.push({ 
                paperWidth: bW, 
                paperHeight: bH, 
                items: [] 
            });
            continue;
        }

        const megaPageIndex = pageOffsets[item.path] + item.pageIndex;
        
        const sW = item.originalWidth || 210; 
        const sH = item.originalHeight || 297;
        const totalRot = ((item.originalRotation || 0) + (item.rotation || 0)) % 360;
        
        // [CORE FIX] 시각적 크기(Visual Dimensions)를 회전값에 따라 정확히 스왑
        const isRotated90 = (totalRot === 90 || totalRot === 270);
        const visualSW = isRotated90 ? sH : sW;
        const visualSH = isRotated90 ? sW : sH;

        let curMLeft = mLeft;
        let curMRight = mRight;
        if (isMirrorMargin && i % 2 === 1) [curMLeft, curMRight] = [curMRight, curMLeft];

        // [CORE LOGIC] 가로/세로 혼합 문서 지능형 대응
        let finalW, finalH, contentAreaW, contentAreaH;
        let finalRotation = totalRot;

        if (isFixedSize) {
            // [CORE FIX] 시각적 방향(Visual Aspect)을 절대적 기준으로 삼음
            const isSourceLandscape = (item.isSourceLandscape !== undefined) 
                ? item.isSourceLandscape 
                : (visualSW > visualSH);
            const isTargetLandscape = tW > tH;

            let currentTargetW = tW > 0 ? tW : visualSW;
            let currentTargetH = tH > 0 ? tH : visualSH;

            // 시각적 방향과 타겟 방향이 다르면 종이 규격을 스왑
            if (tW > 0 && tH > 0 && isSourceLandscape !== isTargetLandscape) {
                currentTargetW = tH;
                currentTargetH = tW;
            }

            finalW = currentTargetW;
            finalH = currentTargetH;

            // [NEW] 종이 방향이 정해졌다면, 내용은 그 종이에 '똑바로' 안착되어야 함
            const isFinalLandscape = finalW > finalH;
            if (isSourceLandscape === isFinalLandscape) {
                // 시각적 방향과 종이 방향이 일치하면 회전을 제거(0도)하거나 사용자 추가 회전만 반영
                finalRotation = item.rotation || 0;
            } else {
                // 강제로 방향을 틀어야 하는 경우(예: 가로를 세로 종이에)에만 기존 회전 유지
                finalRotation = totalRot;
            }

            contentAreaW = Math.max(1, finalW - curMLeft - curMRight);
            contentAreaH = Math.max(1, finalH - mTop - mBottom);
        } else {
            // 가산 방식 (여백 추가)
            contentAreaW = visualSW;
            contentAreaH = visualSH;
            finalW = visualSW + curMLeft + curMRight;
            finalH = visualSH + mTop + mBottom;
        }

        let scale = 1.0;
        if (isAutoScale) {
            scale = Math.min(contentAreaW / visualSW, contentAreaH / visualSH);
            if (!isFixedSize && scale > 1.0) scale = 1.0;
        }

        const scaledW = visualSW * scale;
        const scaledH = visualSH * scale;
        
        // 원점 계산 (중앙 정렬) — PdfSharp XGraphics는 좌상단 원점, Y↓
        const dx = curMLeft + (contentAreaW - scaledW) / 2;
        const dy = mTop + (contentAreaH - scaledH) / 2;

        jobTicket.sheets.push({
            paperWidth: finalW,
            paperHeight: finalH,
            items: [{
                sourcePageIndex: megaPageIndex,
                x: dx,
                y: dy,
                width: scaledW,
                height: scaledH,
                rotation: finalRotation,
                stretch: true
            }]
        });
    }

    fs.writeFileSync(ticketPath, JSON.stringify(jobTicket, null, 2));

    try {
        await new Promise((resolve, reject) => {
            execFile(enginePath, [ticketPath], { cwd: path.dirname(enginePath), maxBuffer: 50 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
                if (err) reject(new Error(`Native Engine Failed: ${stderr || stdout || err.message}`));
                else resolve();
            });
        });
    } catch (e) {
        console.error("Native Engine Failed:", e);
        throw e;
    } finally {
        // [CLEANUP] 성공/실패 여부와 상관없이 무조건 임시 파일 삭제하여 디스크 폭발 방지
        try {
            if (fs.existsSync(megaInputPath)) fs.unlinkSync(megaInputPath);
            if (fs.existsSync(ticketPath)) fs.unlinkSync(ticketPath);
            tempImagePdfs.forEach(f => {
                if (fs.existsSync(f)) fs.unlinkSync(f);
            });
            generatedSafePaths.forEach(f => {
                if (fs.existsSync(f)) fs.unlinkSync(f);
            });
            console.log(`[Cleanup] All temp files for ${JOB_ID} have been removed.`);
        } catch(e) {
            console.warn("[Cleanup] Failed during finally block:", e);
        }
    }

    return outputPath;
}

module.exports = { processPdfSequence };
