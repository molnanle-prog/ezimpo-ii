const { PDFDocument, degrees } = require('pdf-lib');
const fs = require('fs');

const mmToUnits = 72 / 25.4;

/**
 * PDF 여백 및 크기 조정 핵심 로직 (v1.9.40)
 */
async function processPdfSequence(sequence, options, onProgress) {
    const mergedPdf = await PDFDocument.create();

    // 옵션값 명시적 추출
    const opt = options || {};
    const tW = parseFloat(opt.targetWidth || 0) * mmToUnits;
    const tH = parseFloat(opt.targetHeight || 0) * mmToUnits;
    const isAutoScale = opt.isAutoScale !== false;
    const isFixedSize = opt.isFixedSize === true;
    const isMirrorMargin = opt.isMirrorMargin === true;
    
    const mTop = parseFloat(opt.marginTop || 0) * mmToUnits;
    const mBottom = parseFloat(opt.marginBottom || 0) * mmToUnits;
    const mLeft = parseFloat(opt.marginLeft || 0) * mmToUnits;
    const mRight = parseFloat(opt.marginRight || 0) * mmToUnits;
    
    // [FIX: MEMORY LEAK & OOM 방지]
    // 1. 동일한 파일 반복 로드 방지
    // 2. 개별 임베드 시 폰트/이미지 등 리소스가 중복 복사되어 용량이 기하급수적으로 폭발하는 현상 방지
    const srcPdfCache = {};
    const embeddedPagesCache = {}; // path -> 임베드된 페이지 배열

    // 고유한 파일 경로만 추출하여 미리 로드하고 모든 페이지를 한 번에 임베드 (리소스 완벽 공유)
    const uniquePaths = [...new Set(sequence.filter(item => item.type !== 'blank').map(item => item.path))];
    for (const p of uniquePaths) {
        if (onProgress) onProgress(0, sequence.length); // 준비 단계 표시
        const data = await fs.promises.readFile(p);
        const ext = p.split('.').pop().toLowerCase();

        if (ext === 'pdf') {
            const srcPdf = await PDFDocument.load(data, { ignoreEncryption: true });
            srcPdfCache[p] = srcPdf;
            
            // 해당 문서의 모든 페이지를 하나씩 임베드하여 내용이 없는 빈 페이지(Missing Contents) 에러 우회
            const allPages = srcPdf.getPages();
            const embedded = [];
            for (let j = 0; j < allPages.length; j++) {
                try {
                    const page = allPages[j];
                    // 빈 페이지(내용 없음)인 경우 pdf-lib가 저장(save) 단계에서 에러를 발생시키므로 
                    // 무조건 눈에 보이지 않는 아주 작은 사각형을 캔버스 바깥에 그려 강제로 유효한 Contents 스트림을 보장합니다.
                    page.drawRectangle({ x: -1000, y: -1000, width: 1, height: 1 });

                    const [embPage] = await mergedPdf.embedPages([page]);
                    embedded.push(embPage);
                } catch (err) {
                    if (err.name === 'MissingPageContentsEmbeddingError' || (err.message && err.message.includes('missing Contents'))) {
                        embedded.push(null); // 최후의 보루: 그래도 실패하면 null
                    } else {
                        throw err;
                    }
                }
            }
            embeddedPagesCache[p] = embedded;
        } else if (['jpg', 'jpeg', 'png'].includes(ext)) {
            // 이미지 파일 처리
            let img;
            if (ext === 'png') img = await mergedPdf.embedPng(data);
            else img = await mergedPdf.embedJpg(data);
            
            embeddedPagesCache[p] = [{ 
                isImage: true, 
                img, 
                width: img.width, 
                height: img.height 
            }];
        }
    }

    for (let i = 0; i < sequence.length; i++) {
        const item = sequence[i];
        if (onProgress) onProgress(i, sequence.length);

        if (item.type === 'blank') {
            const bW = parseFloat(item.width || 210) * mmToUnits;
            const bH = parseFloat(item.height || 297) * mmToUnits;
            mergedPdf.addPage([bW, bH]);
            continue;
        }

        const emb = embeddedPagesCache[item.path][item.pageIndex];
        
        let sW, sH, rotation;
        if (emb && emb.isImage) {
            sW = emb.width;
            sH = emb.height;
            rotation = 0;
        } else {
            const srcPdf = srcPdfCache[item.path];
            const srcPage = srcPdf.getPage(item.pageIndex);
            const size = srcPage.getSize();
            sW = size.width;
            sH = size.height;
            rotation = srcPage.getRotation().angle;
        }

        const totalRot = (rotation + (item.rotation || 0)) % 360;

        const visualSW = (totalRot === 90 || totalRot === 270) ? sH : sW;
        const visualSH = (totalRot === 90 || totalRot === 270) ? sW : sH;

        // 분할 처리 (Split)
        if (item.split && item.split !== 'none') {
            const bleed = parseFloat(item.bleed || 0) * mmToUnits;
            const drawSplit = (sx, sy, sw, sh) => {
                const newPage = mergedPdf.addPage([sw, sh]);
                if (emb) newPage.drawPage(emb, { x: -sx, y: -sy, width: sW, height: sH, rotate: degrees(totalRot) });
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

        // 여백 및 사이즈 결정
        let curMLeft = mLeft;
        let curMRight = mRight;
        if (isMirrorMargin && i % 2 === 1) [curMLeft, curMRight] = [curMRight, curMLeft];

        // 1. 컨텐츠가 그려질 영역(Content Area) 결정
        let contentW = tW > 0 ? tW : visualSW;
        let contentH = tH > 0 ? tH : visualSH;

        if (isFixedSize) {
            contentW = Math.max(1, contentW - curMLeft - curMRight);
            contentH = Math.max(1, contentH - mTop - mBottom);
        }

        // 2. 최종 페이지 크기(Final Page Size) 결정
        let finalW = isFixedSize ? (tW > 0 ? tW : visualSW) : (contentW + curMLeft + curMRight);
        let finalH = isFixedSize ? (tH > 0 ? tH : visualSH) : (contentH + mTop + mBottom);

        const newPage = mergedPdf.addPage([finalW, finalH]);
        
        // 3. 스케일 계산 (확장 모드에서는 원본보다 커지지 않도록 1.0으로 제한)
        let scaleX = contentW / visualSW;
        let scaleY = contentH / visualSH;
        if (isAutoScale) {
            let scale = Math.min(scaleX, scaleY);
            // [FIX] 가산 방식(확장)일 때는 이미지를 키우지 않고 원본 크기(1.0)를 유지함
            if (!isFixedSize && scale > 1.0) scale = 1.0;
            scaleX = scale; scaleY = scale;
        }

        const scaledW = visualSW * scaleX;
        const scaledH = visualSH * scaleY;
        
        // 4. 좌표 계산 (하단 및 중앙 정렬)
        let dx = curMLeft + (contentW - scaledW) / 2;
        let dy = mBottom + (contentH - scaledH) / 2;

        // 5. 회전 보정
        if (totalRot === 90) dx += (sH * scaleX);
        else if (totalRot === 180) { dx += (sW * scaleX); dy += (sH * scaleY); }
        else if (totalRot === 270) dy += (sW * scaleY);

        const drawOptions = { 
            x: dx, y: dy, 
            width: sW * scaleX, height: sH * scaleY, 
            rotate: degrees(totalRot) 
        };

        if (emb) {
            if (emb.isImage) {
                newPage.drawImage(emb.img, drawOptions);
            } else {
                newPage.drawPage(emb, drawOptions);
            }
        }
    }

    return await mergedPdf.save();
}

module.exports = { processPdfSequence };
