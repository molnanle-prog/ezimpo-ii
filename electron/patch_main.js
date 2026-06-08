const fs = require('fs');
const mainPath = 'c:/Users/CEO/Desktop/ezimpo-II/electron/main.js';
let content = fs.readFileSync(mainPath, 'utf8');

content = content.replace(
  "const required = ['EzImpoEngine.exe', 'qpdf.exe', 'fix-qdf.exe', 'qpdf30.dll', 'zlib-flate.exe'];",
  "const required = ['EzImpoEngine.exe', 'pdfcpu.exe'];"
);

content = content.replaceAll("resolveBinaryPath('qpdf.exe')", "resolveBinaryPath('pdfcpu.exe')");
content = content.replaceAll("qpdfPath", "pdfcpuPath");

content = content.replace(
  "const args = ['--empty', '--pages', ...files, '--', ...safeRipArgs, effectiveOut];",
  "const args = ['merge', effectiveOut, ...files];"
);

content = content.replace(
  "execFile(pdfcpuPath, ['--empty', '--pages', safePath, '1-z', '--', '--decrypt', '--linearize', repairPath]",
  "execFile(pdfcpuPath, ['optimize', safePath, repairPath]"
);

content = content.replace(
  "execFile(pdfcpuPath, ['--show-npages', inputToProcess], { maxBuffer: 100 * 1024 * 1024 }, (err, stdout) => {",
  "execFile(pdfcpuPath, ['info', '-j', inputToProcess], { maxBuffer: 100 * 1024 * 1024 }, (err, stdout) => {"
);

content = content.replace(
  `if (err && err.code !== 1 && !stdout) return reject(new Error("PDF 페이지 수를 읽을 수 없습니다. 파일이 심각하게 손상되었습니다."));\n                resolve(parseInt(stdout.trim()));`,
  `if (err && err.code !== 1 && !stdout) return reject(new Error("PDF 페이지 수를 읽을 수 없습니다. 파일이 심각하게 손상되었습니다."));\n                try { const info = JSON.parse(stdout); resolve(info.infos[0].pageCount); } catch(e) { reject(e); }`
);

content = content.replace(
  "execFile(pdfcpuPath, ['--empty', '--pages', inputPath, String(pageIndex), '--', tempExtractPath]",
  "execFile(pdfcpuPath, ['trim', '-pages', String(pageIndex), inputPath, tempExtractPath]"
);

content = content.replace(
  "execFile(pdfcpuPath, ['--empty', '--pages', safePath, String(pageIndex), '--', TEMP_EXTRACT]",
  "execFile(pdfcpuPath, ['trim', '-pages', String(pageIndex), safePath, TEMP_EXTRACT]"
);

const startCheck = content.indexOf("ipcMain.handle('check-pdf'");
const endCheck = content.indexOf("ipcMain.handle('fix-pdf'");
if (startCheck > -1 && endCheck > -1) {
    const checkPdfNew = `ipcMain.handle('check-pdf', async (event, filePath) => {
    try {
        const safePath = await ensureSafePath(filePath);
        const buffer = fs.readFileSync(safePath);
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        let hasRotation = false;
        let isLargePage = false;
        const pages = pdfDoc.getPages();
        for (const page of pages) {
            const rot = page.getRotation().angle;
            const mb = page.getMediaBox();
            if (rot !== 0) hasRotation = true;
            if (mb.x !== 0 || mb.y !== 0) hasRotation = true;
            if (mb.width > 2000 || mb.height > 2000) isLargePage = true;
        }
        return { success: true, needsRepair: false, hasRotation, isLargePage };
    } catch (e) {
        return { success: true, needsRepair: true, hasRotation: false, isLargePage: false };
    }
});\n\n`;
    content = content.substring(0, startCheck) + checkPdfNew + content.substring(endCheck);
}

content = content.replace(
  "execFile(pdfcpuPath, ['--repair-file', safePath, outPath]",
  "execFile(pdfcpuPath, ['optimize', safePath, outPath]"
);

content = content.replace(
  "const args = ['--decrypt', `--password=\${password}`, safePath, outPath];",
  "const args = password ? ['decrypt', '-upw', password, '-opw', password, safePath, outPath] : ['decrypt', safePath, outPath];"
);

content = content.replace(
  "execFile(pdfcpuPath, ['--empty', '--pages', safePath, '1-z', '--', '--decrypt', repairPath]",
  "execFile(pdfcpuPath, ['optimize', safePath, repairPath]"
);

fs.writeFileSync('c:/Users/CEO/Desktop/ezimpo-II/electron/main_patched.js', content);
console.log("Patched successfully to main_patched.js");
