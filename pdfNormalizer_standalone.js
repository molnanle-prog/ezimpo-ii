const { PDFDocument, degrees, PDFName } = require('pdf-lib');

/**
 * PDF Normalizer Standalone Module
 * 
 * 기능: PDF의 물리적 회전 적용, 메타데이터 제거, 벡터 데이터 무손실 보존
 * 사용법: 
 *   const { normalizePdf } = require('./pdfNormalizer');
 *   const result = await normalizePdf(buffer);
 */
async function normalizePdf(fileBuffer) {
  const srcDoc = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
  const destDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();
  const warnings = [];
  
  for (let i = 0; i < srcPages.length; i++) {
    const srcPage = srcPages[i];

    // 1. 박스 정보 및 회전값 추출
    const mediaBox = srcPage.getMediaBox();
    const cropBox = srcPage.getCropBox() || mediaBox;
    const rotationAngle = srcPage.getRotation().angle;
    const userUnit = (srcPage.node.get(PDFName.of('UserUnit')) || { asNumber: () => 1 }).asNumber?.() || 1;

    // 2. Contents 누락 복구 (상속 구조 포함)
    if (!srcPage.node.Contents()) {
      try {
        const emptyStream = srcDoc.context.register(srcDoc.context.stream(''));
        srcPage.node.set(PDFName.of('Contents'), emptyStream);
      } catch (err) {}
    }

    // 3. 새 페이지 크기 결정 (MediaBox 전체 수용)
    const isRotated = rotationAngle === 90 || rotationAngle === 270;
    const newMediaW = (isRotated ? mediaBox.height : mediaBox.width) * userUnit;
    const newMediaH = (isRotated ? mediaBox.width : mediaBox.height) * userUnit;

    const newPage = destDoc.addPage([newMediaW, newMediaH]);
    newPage.setRotation(degrees(0)); // [STRICT] Ensure 0-metadata base

    try {
      // 4. 무손실 임베딩 (MediaBox 전체를 가져와서 잘림 방지)
      const embeddedPage = await destDoc.embedPage(srcPage, {
        left: mediaBox.x,
        bottom: mediaBox.y,
        right: mediaBox.x + mediaBox.width,
        top: mediaBox.y + mediaBox.height,
      });

      // 5. 물리적 회전 좌표 보정 (Acrobat 물리 규격 동기화)
      const mw = mediaBox.width * userUnit;
      const mh = mediaBox.height * userUnit;
      
      let tx = 0, ty = 0;
      if (rotationAngle === 0) {
        tx = 0; ty = 0;
      } else if (rotationAngle === 90) {
        // 90도 회전 시: 원점을 (0, mw)로 이동 후 -90도 회전
        tx = 0; ty = mw;
      } else if (rotationAngle === 180) {
        // 180도 회전 시: 원점을 (mw, mh)로 이동 후 -180도 회전
        tx = mw; ty = mh;
      } else if (rotationAngle === 270) {
        // 270도 회전 시: 원점을 (mh, 0)로 이동 후 -270도 회전
        tx = mh; ty = 0;
      }

      newPage.drawPage(embeddedPage, {
        x: tx,
        y: ty,
        width: mw,
        height: mh,
        rotate: degrees(-rotationAngle),
      });

      // 6. 가상 대지(CropBox) 복구 - 아크로뱃 뷰 동기화
      const relX = (cropBox.x - mediaBox.x) * userUnit;
      const relY = (cropBox.y - mediaBox.y) * userUnit;
      const relW = cropBox.width * userUnit;
      const relH = cropBox.height * userUnit;

      if (rotationAngle === 0) {
        newPage.setCropBox(relX, relY, relW, relH);
      } else if (rotationAngle === 90) {
        newPage.setCropBox(relY, mw - relX - relW, relH, relW);
      } else if (rotationAngle === 180) {
        newPage.setCropBox(mw - relX - relW, mh - relY - relH, relW, relH);
      } else if (rotationAngle === 270) {
        newPage.setCropBox(mh - relY - relH, relX, relH, relW);
      }

      // [ZERO-METADATA GREETING]
      if (rotationAngle !== 0) {
        console.log(`[Normalizer] Baked ${rotationAngle}deg into Page ${i+1}`);
      }

    } catch (e) {
      warnings.push(`Page ${i + 1} Error: ${e.message}`);
    }
  }

  const data = await destDoc.save();
  return { data, warnings };
}

module.exports = { normalizePdf };
