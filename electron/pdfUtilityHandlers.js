const { ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { processPdfSequence } = require('./pdfUtility/engine');

/**
 * Registers PDF Utility specific handlers (Modularized v1.9.1)
 * @param {import('electron').BrowserWindow} mainWindow 
 * @param {string} TEMP_DIR 
 */
function registerPdfUtilityHandlers(mainWindow, TEMP_DIR) {
    // 기존 핸들러가 있을 경우 제거 후 재등록 (중복 등록 에러 방지)
    ipcMain.removeHandler('open-folder');
    ipcMain.handle('open-folder', async (event, { folderPath }) => {
        try {
            if (!fs.existsSync(folderPath)) {
                fs.mkdirSync(folderPath, { recursive: true });
            }
            await shell.openPath(folderPath);
            return { success: true };
        } catch (e) {
            console.error("[OpenFolder] Failed:", e);
            return { success: false, error: e.message };
        }
    });

    ipcMain.removeHandler('save-pdf-and-open');
    ipcMain.handle('save-pdf-and-open', async (event, { pdfData, fileName }) => {
        try {
            const desktopPath = path.join(os.homedir(), 'Desktop', 'EzImpo_Output');
            if (!fs.existsSync(desktopPath)) fs.mkdirSync(desktopPath, { recursive: true });
            
            const safeName = fileName.replace(/[\\\/]/g, '_');
            const outputPath = path.join(desktopPath, `${Date.now()}_${safeName}`);
            
            await fs.promises.writeFile(outputPath, Buffer.from(pdfData));
            await shell.showItemInFolder(outputPath);
            
            return { success: true, path: outputPath };
        } catch (e) {
            console.error("[SaveAndOpen] Failed:", e);
            return { success: false, error: e.message };
        }
    });

    // 핵심 병합 엔진 연동
    ipcMain.removeHandler('merge-pdfs-native');
    ipcMain.handle('merge-pdfs-native', async (event, options) => {
        try {
            const { sequence, targetPath, openFolder } = options;
            
            // 핵심 로직은 ./pdfUtility/engine.js에서 처리
            const pdfBytes = await processPdfSequence(sequence, options, (index, total) => {
                const progress = Math.round((index / total) * 100);
                event.sender.send('merge-progress', { 
                    status: `페이지 처리 중 (${index + 1}/${total})...`, 
                    progress 
                });
            });

            // 결과 저장 (targetPath가 없으면 임시 폴더 사용)
            let finalPath = targetPath;
            if (!finalPath) {
                const tempFolder = path.join(os.tmpdir(), 'EzImpo');
                if (!fs.existsSync(tempFolder)) fs.mkdirSync(tempFolder, { recursive: true });
                finalPath = path.join(tempFolder, `output_${Date.now()}.pdf`);
            }

            fs.writeFileSync(finalPath, pdfBytes);
            if (openFolder) shell.showItemInFolder(finalPath);
            
            event.sender.send('merge-progress', { status: '완료!', progress: 100 });
            return { success: true, path: finalPath };
        } catch (error) {
            console.error('[MergeNative] Error:', error);
            return { success: false, error: error.message };
        }
    });
}

module.exports = { registerPdfUtilityHandlers };
