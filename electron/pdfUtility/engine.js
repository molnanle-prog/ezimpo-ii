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
    const { TEMP_DIR, qpdfPath, enginePath, authToken } = options;
    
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
            const tempPdf = await PDFDocument.create();
            let img;
            if (ext === 'png') img = await tempPdf.embedPng(imgData);
            else img = await tempPdf.embedJpg(imgData);
            
            const page = tempPdf.addPage([img.width, img.height]);
            page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
            
            const pdfBytes = await tempPdf.save();
            const tempPath = path.join(TEMP_DIR, `img_temp_${JOB_ID}_${i}.pdf`);
            fs.writeFileSync(tempPath, pdfBytes);
            
            tempImagePdfs.push(tempPath);
            pathToPdfMap[p] = tempPath;
        } else {
            pathToPdfMap[p] = p;
        }
    }

    // 2. QPDF를 사용하여 모든 입력 파일을 하나의 Mega-PDF로 병합 (메모리 효율적)
    // 각 파일이 Mega-PDF의 어디서 시작하는지 기록
    const inputOrder = uniqueSourcePaths;
    const pageOffsets = {};
    let currentOffset = 0;

    // 페이지 수 확인을 위한 헬퍼
    const getPageCount = (pdfPath) => new Promise((resolve) => {
        execFile(qpdfPath, ['--show-npages', pdfPath], (err, stdout) => {
            if (err) resolve(0);
            else resolve(parseInt(stdout.trim()) || 0);
        });
    });

    for (const p of inputOrder) {
        pageOffsets[p] = currentOffset;
        const count = await getPageCount(pathToPdfMap[p]);
        currentOffset += count;
    }

    // QPDF 병합 실행
    await new Promise((resolve, reject) => {
        const inputs = inputOrder.map(p => pathToPdfMap[p]);
        const args = ['--empty', '--pages', ...inputs, '--', megaInputPath];
        execFile(qpdfPath, args, (err) => {
            if (err) reject(new Error(`QPDF Merge Failed: ${err.message}`));
            else resolve();
        });
    });

    // 3. 네이티브 엔진용 JobTicket 생성
    const jobTicket = {
        inputPath: megaInputPath,
        outputPath: outputPath,
        authToken: authToken,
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
            jobTicket.sheets.push({ paperWidth: bW, paperHeight: bH, items: [] });
            continue;
        }

        // 원본 페이지 정보 (Mega-PDF 기준)
        const megaPageIndex = pageOffsets[item.path] + item.pageIndex;
        
        // [OPTIMIZATION] 프론트엔드에서 전달된 정밀 메타데이터 사용 (qpdf 호출 최소화)
        const sW = item.originalWidth || 210; // mm
        const sH = item.originalHeight || 297; // mm
        const rotation = item.originalRotation || 0;

        const totalRot = (rotation + (item.rotation || 0)) % 360;
        const isRotated90 = (totalRot === 90 || totalRot === 270);
        const visualSW = isRotated90 ? sH : sW;
        const visualSH = isRotated90 ? sW : sH;

        // 여백 계산 (Mirror 적용)
        let curMLeft = mLeft;
        let curMRight = mRight;
        if (isMirrorMargin && i % 2 === 1) [curMLeft, curMRight] = [curMRight, curMLeft];

        // 분할 처리 (Split)
        if (item.split && item.split !== 'none') {
            const bleed = parseFloat(item.bleed || 0);
            const addSplitSheet = (sx, sy, sw, sh) => {
                const sheet = { paperWidth: sw, paperHeight: sh, items: [] };
                sheet.items.push({
                    sourcePageIndex: megaPageIndex,
                    x: -sx, y: -sy, // 원점 보정
                    width: sW, height: sH,
                    rotation: totalRot,
                    stretch: true, // 유틸리티는 이미 계산된 좌표계 사용
                    clip: { x: 0, y: 0, width: sw, height: sh } // 사실상 시트 크기로 클립
                });
                jobTicket.sheets.push(sheet);
            };

            if (item.split === 'horizontal') {
                const halfH = visualSH / 2;
                addSplitSheet(0, halfH - bleed, visualSW, halfH + bleed); // Top
                addSplitSheet(0, 0, visualSW, halfH + bleed);             // Bottom
            } else if (item.split === 'vertical') {
                const halfW = visualSW / 2;
                addSplitSheet(0, 0, halfW + bleed, visualSH);             // Left
                addSplitSheet(halfW - bleed, 0, halfW + bleed, visualSH); // Right
            } else if (item.split === 'saddle') {
                const halfW = visualSW / 2;
                addSplitSheet(halfW - bleed, 0, halfW + bleed, visualSH); // Right
                addSplitSheet(0, 0, halfW + bleed, visualSH);             // Left
            }
            continue;
        }

        // 일반 페이지 처리
        let contentW = tW > 0 ? tW : visualSW;
        let contentH = tH > 0 ? tH : visualSH;

        if (isFixedSize) {
            contentW = Math.max(1, contentW - curMLeft - curMRight);
            contentH = Math.max(1, contentH - mTop - mBottom);
        }

        let finalW = isFixedSize ? (tW > 0 ? tW : visualSW) : (contentW + curMLeft + curMRight);
        let finalH = isFixedSize ? (tH > 0 ? tH : visualSH) : (contentH + mTop + mBottom);

        let scale = 1.0;
        if (isAutoScale) {
            scale = Math.min(contentW / visualSW, contentH / visualSH);
            if (!isFixedSize && scale > 1.0) scale = 1.0;
        }

        const scaledW = visualSW * scale;
        const scaledH = visualSH * scale;
        const dx = curMLeft + (contentW - scaledW) / 2;
        const dy = mBottom + (contentH - scaledH) / 2;

        jobTicket.sheets.push({
            paperWidth: finalW,
            paperHeight: finalH,
            items: [{
                sourcePageIndex: megaPageIndex,
                x: dx,
                y: dy,
                width: scaledW,
                height: scaledH,
                rotation: totalRot,
                stretch: true
            }]
        });
    }

    // 5. 네이티브 엔진 실행
    fs.writeFileSync(ticketPath, JSON.stringify(jobTicket, null, 2));

    await new Promise((resolve, reject) => {
        execFile(enginePath, [ticketPath], { cwd: path.dirname(enginePath) }, (err, stdout, stderr) => {
            if (err) reject(new Error(`Native Engine Failed: ${stderr || stdout || err.message}`));
            else resolve();
        });
    });

    // 6. 정리
    try {
        fs.unlinkSync(megaInputPath);
        fs.unlinkSync(ticketPath);
        tempImagePdfs.forEach(f => fs.unlinkSync(f));
    } catch(e) {}

    return outputPath;
}

module.exports = { processPdfSequence };
