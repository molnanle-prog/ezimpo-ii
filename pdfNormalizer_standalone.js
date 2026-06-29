const { PDFDocument, degrees, PDFName } = require('pdf-lib');

const CANONICAL_MARKER = 'EzImpoCanonical/v1';

function intersectBox(a, b) {
  const left = Math.max(a.x, b.x);
  const bottom = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || top <= bottom) return { ...a };
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}

function setAllBoxes(page, w, h) {
  page.setMediaBox(0, 0, w, h);
  page.setCropBox(0, 0, w, h);
  try { page.setTrimBox(0, 0, w, h); } catch (_) {}
  try { page.setBleedBox(0, 0, w, h); } catch (_) {}
  try { page.setArtBox(0, 0, w, h); } catch (_) {}
}

function hasCanonicalMarker(keywords) {
  if (!keywords) return false;
  if (Array.isArray(keywords)) return keywords.some((k) => String(k).includes(CANONICAL_MARKER));
  return String(keywords).includes(CANONICAL_MARKER);
}

function isAlreadyCanonical(fileBuffer) {
  try {
    const doc = PDFDocument.load(fileBuffer, { ignoreEncryption: true });
    return doc.then((d) => hasCanonicalMarker(d.getKeywords()));
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * Canonical PDF Gate — Rotate + Crop 물리 bake, 메타 0, 멱등
 */
async function canonicalizePdf(fileBuffer) {
  if (await isAlreadyCanonical(fileBuffer)) {
    return { data: fileBuffer, warnings: [], alreadyCanonical: true };
  }

  const srcDoc = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
  const destDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();
  const warnings = [];

  for (let i = 0; i < srcPages.length; i++) {
    const srcPage = srcPages[i];
    const mediaBox = srcPage.getMediaBox();
    const cropBox = srcPage.getCropBox() || mediaBox;
    const effectiveBox = intersectBox(cropBox, mediaBox);
    const rotationAngle = ((srcPage.getRotation().angle % 360) + 360) % 360;
    const userUnit = (srcPage.node.get(PDFName.of('UserUnit')) || { asNumber: () => 1 }).asNumber?.() || 1;

    if (!srcPage.node.Contents()) {
      try {
        const emptyStream = srcDoc.context.register(srcDoc.context.stream(''));
        srcPage.node.set(PDFName.of('Contents'), emptyStream);
      } catch (_) {}
    }

    const ew = effectiveBox.width * userUnit;
    const eh = effectiveBox.height * userUnit;
    const isRotated90 = rotationAngle === 90 || rotationAngle === 270;
    const pageW = isRotated90 ? eh : ew;
    const pageH = isRotated90 ? ew : eh;

    const newPage = destDoc.addPage([pageW, pageH]);
    newPage.setRotation(degrees(0));

    try {
      const embedRect = {
        left: effectiveBox.x,
        bottom: effectiveBox.y,
        right: effectiveBox.x + effectiveBox.width,
        top: effectiveBox.y + effectiveBox.height,
      };

      const embeddedPage = await destDoc.embedPage(srcPage, embedRect);
      const rotateAngle = -rotationAngle;

      let tx = 0;
      let ty = 0;
      if (rotationAngle === 90) {
        tx = 0;
        ty = ew;
      } else if (rotationAngle === 180) {
        tx = ew;
        ty = eh;
      } else if (rotationAngle === 270) {
        tx = eh;
        ty = 0;
      }

      newPage.drawPage(embeddedPage, {
        x: tx,
        y: ty,
        width: ew,
        height: eh,
        rotate: degrees(rotateAngle),
      });

      setAllBoxes(newPage, pageW, pageH);

      if (rotationAngle !== 0) {
        console.log(`[CanonicalGate] Baked ${rotationAngle}deg + crop on page ${i + 1}`);
      } else if (
        Math.abs(effectiveBox.width - mediaBox.width) > 0.5 ||
        Math.abs(effectiveBox.height - mediaBox.height) > 0.5
      ) {
        console.log(`[CanonicalGate] Baked crop on page ${i + 1}`);
      }
    } catch (e) {
      warnings.push(`Page ${i + 1} Error: ${e.message}`);
    }
  }

  destDoc.setKeywords([CANONICAL_MARKER]);
  destDoc.setProducer('EzImpo Canonical Gate');

  const data = await destDoc.save({ useObjectStreams: false });
  return { data, warnings, alreadyCanonical: false };
}

/** @deprecated alias — canonicalizePdf 사용 */
async function normalizePdf(fileBuffer) {
  return canonicalizePdf(fileBuffer);
}

module.exports = { normalizePdf, canonicalizePdf, isAlreadyCanonical, hasCanonicalMarker, CANONICAL_MARKER };
