const { PDFDocument, degrees } = require('pdf-lib');
const fs = require('fs');

const mmToUnits = 72 / 25.4;

/**
 * PDF 여백 및 크기 조정 핵심 로직 (v1.9.2+)
 * - 빈 페이지(Missing Contents) 완벽 대응
 * - 분할(Split) 로직 통합
 */
async function processPdfSequence(sequence, options, onProgress) {
    const mergedPdf = await PDFDocument.create();
    const pdfCache = new Map();

    const tW = Number(options.targetWidth || 0) * mmToUnits;
    const tH = Number(options.targetHeight || 0) * mmToUnits;
    const isAutoScale = options.isAutoScale;
    
    const mTop = Number(options.marginTop || 0) * mmToUnits;
    const mBottom = Number(options.marginBottom || 0) * mmToUnits;
    const mLeft = Number(options.marginLeft || 0) * mmToUnits;
    const mRight = Number(options.marginRight || 0) * mmToUnits;

    for (let i = 0; i < sequence.length; i++) {
        const item = sequence[i];
        if (onProgress) onProgress(i, sequence.length);

        if (item.type === 'blank') {
            const bW = Number(item.width || 210) * mmToUnits;
            const bH = Number(item.height || 297) * mmToUnits;
            mergedPdf.addPage([bW, bH]);
            continue;
        }

        // PDF 캐싱
        if (!pdfCache.has(item.path)) {
            const data = fs.readFileSync(item.path);
            pdfCache.set(item.path, await PDFDocument.load(data, { ignoreEncryption: true }));
        }
        const srcPdf = pdfCache.get(item.path);
        const srcPage = srcPdf.getPage(item.pageIndex);
        
        // [v1.9.3] 임베딩 로직 최적화 및 안정화
        let emb = null;
        try {
            const [tempEmb] = await mergedPdf.embedPages([srcPage]);
            emb = tempEmb;
        } catch (e) {
            console.warn(`[v1.9.3] Embedding error at index ${i}:`, e.message);
        }

        const { width: sW, height: sH } = srcPage.getSize();
        const rotation = srcPage.getRotation().angle;
        const totalRot = (rotation + (item.rotation || 0)) % 360;

        const visualSW = (totalRot === 90 || totalRot === 270) ? sH : sW;
        const visualSH = (totalRot === 90 || totalRot === 270) ? sW : sH;

        // 분할(Split) 로직 처리
        if (item.split && item.split !== 'none') {
            const bleed = (item.bleed || 0) * mmToUnits;
            const drawSplit = (sx, sy, sw, sh) => {
                const newPage = mergedPdf.addPage([sw, sh]);
                if (emb) {
                    newPage.drawPage(emb, { 
                        x: -sx, y: -sy, 
                        width: sW, height: sH, 
                        rotate: degrees(totalRot) 
                    });
                }
            };

            if (item.split === 'horizontal') {
                const halfH = visualSH / 2;
                drawSplit(0, halfH - bleed, visualSW, halfH + bleed);
                drawSplit(0, 0, visualSW, halfH + bleed);
            } else if (item.split === 'vertical') {
                const halfW = visualSW / 2;
                drawSplit(0, 0, halfW + bleed, visualSH);
                drawSplit(halfW - bleed, 0, halfW + bleed, visualSH);
            } else if (item.split === 'saddle') {
                const halfW = visualSW / 2;
                drawSplit(halfW - bleed, 0, halfW + bleed, visualSH);
                drawSplit(0, 0, halfW + bleed, visualSH);
            }
            continue;
        }

        // 일반 페이지 (여백/크기 조정) 로직
        let curMLeft = mLeft;
        let curMRight = mRight;

        if (options.isMirrorMargin && i % 2 === 1) {
            const temp = curMLeft;
            curMLeft = curMRight;
            curMRight = temp;
        }

        // [v1.9.4] 가로/세로 혼합 문서 대응: 타겟 사이즈가 있을 때만 적용하며, 페이지 방향에 맞춰 자동으로 스왑
        let baseW = Number(options.targetWidth || 0) * mmToUnits;
        let baseH = Number(options.targetHeight || 0) * mmToUnits;

        if (baseW > 0 && baseH > 0) {
            const isTargetLandscape = baseW > baseH;
            const isPageLandscape = visualSW > (visualSH + 0.1); // 미세 오차 허용
            if (isTargetLandscape !== isPageLandscape) {
                // 타겟 사이즈의 가로/세로를 현재 페이지 방향에 맞게 전환
                const temp = baseW;
                baseW = baseH;
                baseH = temp;
            }
        } else {
            // 타겟 사이즈가 없으면 원본 사이즈 그대로 사용
            baseW = visualSW;
            baseH = visualSH;
        }
        
        let fW, fH, contentW, contentH;
        if (options.isFixedSize) {
            fW = baseW; fH = baseH;
            contentW = baseW - curMLeft - curMRight;
            contentH = baseH - mTop - mBottom;
        } else {
            contentW = baseW; contentH = baseH;
            fW = contentW + curMLeft + curMRight;
            fH = contentH + mTop + mBottom;
        }

        const newPage = mergedPdf.addPage([fW, fH]);
        const finalVisibleSW = (totalRot === 90 || totalRot === 270) ? sH : sW;
        const finalVisibleSH = (totalRot === 90 || totalRot === 270) ? sW : sH;
        
        let scaleX = Number(contentW / finalVisibleSW);
        let scaleY = Number(contentH / finalVisibleSH);
        
        if (isAutoScale && tW > 0 && tH > 0) {
            const scale = Math.min(scaleX, scaleY);
            scaleX = scale; scaleY = scale;
        }

        const scaledContentW = finalVisibleSW * scaleX;
        const scaledContentH = finalVisibleSH * scaleY;
        
        const offsetX = curMLeft + (contentW - scaledContentW) / 2;
        const offsetY = mBottom + (contentH - scaledContentH) / 2;

        if (emb) {
            // [v1.9.5] 정밀한 좌표 및 회전 변환 로직
            const rad = (totalRot * Math.PI) / 180;
            const cos = Math.abs(Math.cos(rad));
            const sin = Math.abs(Math.sin(rad));

            // 회전 후의 컨텐츠 크기 (보정용)
            const rotW = sW * scaleX * cos + sH * scaleY * sin;
            const rotH = sW * scaleX * sin + sH * scaleY * cos;

            let dx = offsetX;
            let dy = offsetY;

            // pdf-lib의 drawPage는 (0,0) 기준 회전이므로 방향에 따른 좌표 보정 필요
            if (totalRot === 90) {
                dx += (sH * scaleX);
            } else if (totalRot === 180) {
                dx += (sW * scaleX);
                dy += (sH * scaleY);
            } else if (totalRot === 270) {
                dy += (sW * scaleY);
            }

            // [Tolerance] 0.1mm 미만의 차이는 무시하여 1:1 비율 유지
            const finalScaleX = Math.abs(scaleX - 1) < 0.001 ? 1 : scaleX;
            const finalScaleY = Math.abs(scaleY - 1) < 0.001 ? 1 : scaleY;

            newPage.drawPage(emb, { 
                x: dx, y: dy, 
                width: sW * finalScaleX, height: sH * finalScaleY, 
                rotate: degrees(totalRot) 
            });
        }
    }

    return await mergedPdf.save();
}

module.exports = { processPdfSequence };
