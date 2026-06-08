const { ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { processPdfSequence } = require('./pdfUtility/engine');

/**
 * Registers PDF Utility specific handlers (Modularized v2.0.0)
 * @param {import('electron').BrowserWindow} mainWindow 
 * @param {string} TEMP_DIR 
 * @param {Function} resolveBinaryPath 
 * @param {string} SECURE_TOKEN 
 */
function registerPdfUtilityHandlers(mainWindow, TEMP_DIR, resolveBinaryPath, licensePath, ensureSafePath) {
    // 기존 핸들러 제거 후 재등록
    ipcMain.removeHandler('open-folder');
    ipcMain.handle('open-folder', async (event, { folderPath }) => {
        try {
            try { await fs.promises.mkdir(folderPath, { recursive: true }); } catch (e) {}
            await shell.openPath(folderPath);
            return { success: true };
        } catch (e) { return { success: false, error: e.message }; }
    });

    ipcMain.removeHandler('save-pdf-and-open');
    ipcMain.handle('save-pdf-and-open', async (event, { pdfData, fileName }) => {
        try {
            const desktopPath = path.join(os.homedir(), 'Desktop', 'EzImpo_Output');
            try { await fs.promises.mkdir(desktopPath, { recursive: true }); } catch (e) {}
            const safeName = fileName.replace(/[\\\/]/g, '_');
            const outputPath = path.join(desktopPath, `${Date.now()}_${safeName}`);
            await fs.promises.writeFile(outputPath, Buffer.from(pdfData));
            await shell.showItemInFolder(outputPath);
            return { success: true, path: outputPath };
        } catch (e) { return { success: false, error: e.message }; }
    });

    // 핵심 병합 엔진 연동 (Native Engine v2 도입)
    ipcMain.removeHandler('merge-pdfs-native');
    ipcMain.handle('merge-pdfs-native', async (event, options) => {
        try {
            const { sequence, targetPath, openFolder } = options;
            
            // [MOD] 네이티브 엔진 및 QPDF 경로 주입
            const qpdfPath = resolveBinaryPath('qpdf.exe');
            const enginePath = resolveBinaryPath('EzImpoEngine.exe');

            // [SECURITY] 필수 바이너리가 없는 경우 명확한 에러 반환
            if (!qpdfPath || !enginePath) {
                const missing = [];
                if (!qpdfPath) missing.push('qpdf.exe');
                if (!enginePath) missing.push('EzImpoEngine.exe');
                throw new Error(`필수 실행 파일이 누락되었습니다: ${missing.join(', ')}\n프로그램을 다시 설치하거나 백신 실시간 감시를 확인해 주세요.`);
            }

            const engineOptions = {
                ...options,
                TEMP_DIR,
                qpdfPath,
                enginePath,
                licensePath: licensePath,
                ensureSafePath
            };

            // 핵심 로직 처리 (이제 결과 파일의 경로를 반환받음)
            const resultOutputPath = await processPdfSequence(sequence, engineOptions, (index, total) => {
                const progress = Math.round((index / total) * 100);
                event.sender.send('merge-progress', { 
                    status: `설정 적용 중 (${index + 1}/${total})...`, 
                    progress 
                });
            });

            // 결과 파일 결정 및 이동
            let finalPath = targetPath;
            if (!finalPath) {
                finalPath = path.join(TEMP_DIR, `utility_output_${Date.now()}.pdf`);
            }

            // 파일 이동 또는 복사
            if (resultOutputPath !== finalPath) {
                await fs.promises.copyFile(resultOutputPath, finalPath);
                try { await fs.promises.unlink(resultOutputPath); } catch(e) {}
            }
            
            // [SAFETY] 메인 임포즈로 전송(shouldLoad=true)하는 경우에는 절대로 폴더를 열지 않음
            if (openFolder === true && !options.shouldLoad) {
                shell.showItemInFolder(finalPath);
            }
            
            event.sender.send('merge-progress', { status: '완료!', progress: 100 });
            return { success: true, path: finalPath };
        } catch (error) {
            console.error('[MergeNative] Native Engine Error:', error);
            return { success: false, error: error.message };
        }
    });
}

module.exports = { registerPdfUtilityHandlers };
