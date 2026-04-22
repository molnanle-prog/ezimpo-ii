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
            pdfCache.set(item.path, await PDFDocument.load(data));
        }
        const srcPdf = pdfCache.get(item.path);
        const srcPage = srcPdf.getPage(item.pageIndex);
        
        // [v1.9.2] 사전 구조 검사: 내용(Contents)이 없는 페이지인지 확인
        let emb = null;
        try {
            if (srcPage.node.Contents()) {
                const [tempEmb] = await mergedPdf.embedPages([srcPage]);
                emb = tempEmb;
            } else {
                console.log(`[v1.9.2] Empty page detected at index ${i}, skipping content.`);
            }
        } catch (e) {
            console.warn(`[v1.9.2] Embedding error at index ${i}:`, e.message);
            emb = null;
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

        const baseW = Number(tW > 0 ? tW : visualSW);
        const baseH = Number(tH > 0 ? tH : visualSH);
        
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
            let dx = offsetX;
            let dy = offsetY;
            let originX = 0;
            let originY = 0;

            if (totalRot === 90) originY = sH;
            else if (totalRot === 180) { originX = sW; originY = sH; }
            else if (totalRot === 270) originX = sW;

            dx = offsetX - (originX * scaleX);
            dy = offsetY - (originY * scaleY);

            if (totalRot === 90) dy += (sW * scaleY);
            else if (totalRot === 180) { dx += (sW * scaleX); dy += (sH * scaleY); }
            else if (totalRot === 270) dx += (sH * scaleX);

            newPage.drawPage(emb, { 
                x: dx, y: dy, 
                width: sW * scaleX, height: sH * scaleY, 
                rotate: degrees(totalRot) 
            });
        }
    }

    return await mergedPdf.save();
}

module.exports = { processPdfSequence };
