
import { PDFDocument } from 'pdf-lib';

/**
 * Converts an image (File/Blob) to a 1-page PDF (Uint8Array).
 * Supports JPG, PNG, WebP via Canvas conversion.
 * @param file Original File or Blob
 * @param defaultDpi DPI to assume for calculation (default: 300)
 */
export const convertImageToPdf = async (file: File | Blob, defaultDpi: number = 300): Promise<Uint8Array> => {
    const pdfDoc = await PDFDocument.create();

    // 1. Load image and get dimensions
    const img = new Image();
    const url = URL.createObjectURL(file);

    await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
    });
    URL.revokeObjectURL(url);

    const imgWidth = img.naturalWidth;
    const imgHeight = img.naturalHeight;

    // 2. Convert to JPEG regardless of source (for maximum compatibility and transparency handling)
    const canvas = document.createElement('canvas');
    canvas.width = imgWidth;
    canvas.height = imgHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Could not get canvas context");

    // Fill background white (standard for print)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, imgWidth, imgHeight);
    ctx.drawImage(img, 0, 0);

    const jpgBlob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.92));
    if (!jpgBlob) throw new Error("Could not convert image to JPEG");

    const jpgBuffer = await jpgBlob.arrayBuffer();
    const embeddedImage = await pdfDoc.embedJpg(jpgBuffer);

    // 3. Calculate dimensions in PDF points (1/72 inch)
    // We treat the image pixels as being at 'defaultDpi'.
    const widthPts = (imgWidth / defaultDpi) * 72;
    const heightPts = (imgHeight / defaultDpi) * 72;

    const page = pdfDoc.addPage([widthPts, heightPts]);
    page.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: widthPts,
        height: heightPts,
    });

    return await pdfDoc.save();
};
