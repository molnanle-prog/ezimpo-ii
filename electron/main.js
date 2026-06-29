delete process.env.ELECTRON_RUN_AS_NODE;
const electron = require('electron');
const { app, BrowserWindow, ipcMain, screen, shell, dialog, protocol, net } = electron;
const path = require('path');
const fs = require('fs');
const { exec, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { PDFDocument, rgb, degrees, PDFName } = require('pdf-lib');
const chokidar = require('chokidar');
const { normalizePdf, canonicalizePdf, isAlreadyCanonical, hasCanonicalMarker } = require('../pdfNormalizer_standalone');
const { registerPdfUtilityHandlers } = require('./pdfUtilityHandlers');
const { sanitizeFileName, ensureSafePath } = require('./pathUtils');
const { renderPdfPageToPng } = require('./pdfiumRenderer');
const sharp = require('sharp');

// [SECURITY] Native Engine Handshake Token removed. Delegating to local license file.

// Register Custom Protocol
if (process.defaultApp) {
    if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('ezimpo', process.execPath, [path.resolve(process.argv[1])]);
    }
} else {
    app.setAsDefaultProtocolClient('ezimpo');
}
const licenseFactory = require('./licenseFactory');
const PdfInspector = require('./pdfInspector');
let pdfInspector;

app.commandLine.appendSwitch('js-flags', '--max-old-space-size=16384 --expose-gc');
app.commandLine.appendSwitch('force-gpu-mem-available-mb', '8192');
app.commandLine.appendSwitch('disable-gpu-memory-buffer-video-frames');

const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');

if (isDev) {
    const devUserDataPath = path.join(app.getPath('appData'), 'ezimpo-studio-dev');
    app.setPath('userData', devUserDataPath);
}

const os = require('os'); // Added for homedir
// [FIX] 누구의 PC에서든 바탕화면의 [public] 폴더를 자동으로 찾도록 수정
const TARGET_ROOT = path.join(os.homedir(), 'Desktop', 'public');
const foundFilesMap = new Map();
const TEMP_DIR = path.join(app.getPath('temp'), 'ezimpo_studio');
const BIN_DIR = path.join(app.getPath('userData'), 'bin');
const WINDOW_STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');
const USER_FONTS_DIR = path.join(process.cwd(), 'user_fonts');

// const DEBUG_BYPASS_KEY = "EZ-DEBUG-MODE";

let mainWindow;
let rasterizerWindow;
let isManualUpdateCheck = false;
let lastLoadedFilePath = null; // [DEBUG] Tracking for sidebar debug tools

const initDirs = async () => {
    try {
        await fs.promises.mkdir(TEMP_DIR, { recursive: true });
        await fs.promises.mkdir(BIN_DIR, { recursive: true });
        await syncBinaries(); // [v3.7.1] 바이너리 자가 치유 실행
        await fs.promises.mkdir(USER_FONTS_DIR, { recursive: true });
        console.log("[Fonts] User fonts directory verified at:", USER_FONTS_DIR);
    } catch (e) {
        console.error("[InitDirs] Error:", e);
    }
};

const cleanupTempDir = async () => {
    try {
        try { await fs.promises.access(TEMP_DIR); } catch { return; }
        const entries = await fs.promises.readdir(TEMP_DIR);
        for (const entry of entries) {
            try {
                const entryPath = path.join(TEMP_DIR, entry);
                const stat = await fs.promises.stat(entryPath);
                if (stat.isFile()) {
                    await fs.promises.unlink(entryPath);
                }
            } catch (e) {
                // ignore locked files
            }
        }
        console.log("[Cleanup] Temp directory cleared.");
    } catch (e) {
        console.warn("[Cleanup] Failed to clean temp dir:", e);
    }
};

const syncBinaries = async () => {
    const required = ['EzImpoEngine.exe', 'qpdf.exe', 'fix-qdf.exe', 'qpdf30.dll', 'zlib-flate.exe'];
    for (const f of required) {
        try {
            const resPath = path.join(process.resourcesPath, 'bin', f);
            const userPath = path.join(BIN_DIR, f);
            
            let resStat = null;
            try { resStat = await fs.promises.stat(resPath); } catch (e) { continue; }
            
            let needsCopy = true;
            try {
                const userStat = await fs.promises.stat(userPath);
                if (resStat.size === userStat.size) needsCopy = false;
            } catch (e) { }

            if (needsCopy) {
                await fs.promises.copyFile(resPath, userPath);
                console.log(`[BinarySync] ${f} deployed to userData.`);
            }
        } catch (e) {
            console.error(`[BinarySync] Failed to sync ${f}:`, e);
        }
    }
};

const resolveBinaryPath = (fileName) => {
    if (isDev) {
        const devBinPaths = [
            path.join(process.cwd(), 'electron', 'bin', fileName),
            path.join(process.cwd(), 'public', 'bin', fileName),
            path.join(TARGET_ROOT, 'bin', fileName)
        ];
        for (const p of devBinPaths) {
            if (fs.existsSync(p)) return p;
        }
    }
    
    // [SECURITY] 윈도우 보안 정책(AppLocker 등) 대응을 위해 userData 실행 권장
    const userDataPath = path.join(BIN_DIR, fileName);
    if (fs.existsSync(userDataPath)) return userDataPath;

    const resourcePath = path.join(process.resourcesPath, 'bin', fileName);
    if (fs.existsSync(resourcePath)) return resourcePath;

    return null;
};

// Initialize PDF Inspector with resolved path
pdfInspector = new PdfInspector(resolveBinaryPath('qpdf.exe'));

// [MOVED] sanitizeFileName and ensureSafePath moved to ./pathUtils.js

function createWindows() {
    let windowState = { width: 1600, height: 1000, x: undefined, y: undefined, isMaximized: false };
    try {
        if (fs.existsSync(WINDOW_STATE_FILE)) {
            const data = JSON.parse(fs.readFileSync(WINDOW_STATE_FILE, 'utf8'));
            if (data && typeof data === 'object') {
                if (data.width && data.height) { windowState.width = data.width; windowState.height = data.height; }
                if (data.x !== undefined && data.y !== undefined) { windowState.x = data.x; windowState.y = data.y; }
                if (data.isMaximized) windowState.isMaximized = true;
            }
        }
    } catch (e) { }

    mainWindow = new BrowserWindow({
        width: windowState.width,
        height: windowState.height,
        x: windowState.x,
        y: windowState.y,
        minWidth: 1024, minHeight: 768,
        frame: false,
        backgroundColor: '#18181b',
        show: false, // Revert to false to prevent black flash
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(app.getAppPath(), 'electron', 'preload.js'),
            sandbox: true, // [SECURITY] 렌더러 샌드박스 활성화
            webSecurity: false,
            spellcheck: false, // [SECURITY] 오타 교정 기능 비활성화 (보안 위험 감소)
        }
    });

    // [NEW] PDF 유틸리티 핸들러 등록 (v2.0 Native 연동)
    registerPdfUtilityHandlers(mainWindow, TEMP_DIR, resolveBinaryPath, licenseFactory.getLicensePath(), ensureSafePath);

    if (windowState.isMaximized) mainWindow.maximize();

    // Notify renderer of initial maximization state
    mainWindow.webContents.on('did-finish-load', () => {
        mainWindow.webContents.send('window-state-change', mainWindow.isMaximized());
    });

    mainWindow.on('maximize', () => mainWindow.webContents.send('window-state-change', true));
    mainWindow.on('unmaximize', () => mainWindow.webContents.send('window-state-change', false));

    // mainWindow.webContents.openDevTools(); // Disable for now

    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
        console.error('Failed to load:', errorCode, errorDescription);
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https:') || url.startsWith('http:')) {
            shell.openExternal(url);
            return { action: 'deny' };
        }
        return { action: 'allow' };
    });

    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (isDev && input.key === 'F12' && input.type === 'keyDown') {
            mainWindow.webContents.toggleDevTools();
        }
    });

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
        setTimeout(() => { try { licenseFactory.sendBeacon(); } catch (e) { } }, 3000);
    });

    mainWindow.on('close', () => {
        try {
            if (!mainWindow) return;
            const bounds = mainWindow.getBounds();
            const isMaximized = mainWindow.isMaximized();
            const stateToSave = { width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y, isMaximized };
            fs.writeFileSync(WINDOW_STATE_FILE, JSON.stringify(stateToSave));
        } catch (e) { }
    });

    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
    } else {
        const appPath = app.getAppPath();
        const possiblePaths = [
            path.join(appPath, 'dist', 'index.html'),
            path.join(appPath, 'index.html')
        ];

        const foundPath = possiblePaths.find(p => fs.existsSync(p));

        if (foundPath) {
            mainWindow.loadFile(foundPath).catch(e => {
                dialog.showErrorBox('Load Error', `Failed to load:\n${e.message}\nPath: ${foundPath}`);
            });
        } else {
            let rootFiles = [];
            try { rootFiles = fs.readdirSync(appPath); } catch (e) { rootFiles = [`Error: ${e.message}`]; }

            dialog.showErrorBox('Startup Error',
                `Could not find index.html.\n\nSearched:\n${possiblePaths.join('\n')}\n\nFiles in app root:\n${rootFiles.join('\n')}`
            );
        }
    }

    rasterizerWindow = new BrowserWindow({
        show: false, // [PRODUCTION] 이제 정상 작동하므로 다시 숨김
        width: 800, height: 600,
        webPreferences: { 
            nodeIntegration: true, 
            contextIsolation: false, 
            backgroundThrottling: false, 
            offscreen: false // [STABILITY] 폰트 로드 안정성을 위해 실제 윈도우 사용
        }
    });
    // [DEBUG] 개발자 도구를 열어 로그를 확인할 수 있게 함
    // rasterizerWindow.webContents.openDevTools({ mode: 'detach' });

    // [SECURITY] Prevent rasterizer from navigating away or opening windows
    rasterizerWindow.webContents.on('will-navigate', (event) => {
        event.preventDefault();
    });
    rasterizerWindow.webContents.setWindowOpenHandler(() => {
        return { action: 'deny' };
    });

    rasterizerWindow.loadFile(path.join(app.getAppPath(), 'electron', 'rasterizer.html'));

    // [STABILITY] Rasterizer 프로세스 비정상 종료(OOM 등) 감지
    rasterizerWindow.webContents.on('render-process-gone', (event, details) => {
        console.error(`[Main] Rasterizer process gone: ${details.reason}`);
        // 현재 실행 중인 모든 최적화 작업에 대해 에러 이벤트를 발생시킬 수 있도록 전역 상태 관리가 필요할 수 있으나,
        // 현재는 프로세스가 사라지면 타임아웃 Watchdog이 이를 감지하여 에러를 반환하게 됩니다.
        // 향후 필요한 경우 여기에 전역 작업 취소 로직을 추가할 수 있습니다.
    });
}

let utilityWindow = null;
ipcMain.on('open-pdf-utility', (event, initialTab) => {
    if (utilityWindow) {
        utilityWindow.focus();
        return;
    }

    // [MODIFIED] 메인 창의 크기와 위치를 완벽하게 복제합니다.
    const mainBounds = mainWindow.getBounds();
    const isMainMaximized = mainWindow.isMaximized();

    utilityWindow = new BrowserWindow({
        width: mainBounds.width,
        height: mainBounds.height,
        x: mainBounds.x,
        y: mainBounds.y,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(app.getAppPath(), 'electron', 'preload.js'),
            sandbox: true,
            webSecurity: false,
        },
        resizable: true,
        minWidth: 800,
        minHeight: 600,
        show: false
    });

    if (isMainMaximized) {
        utilityWindow.maximize();
    }

    utilityWindow.once('ready-to-show', () => {
        utilityWindow.show();
    });

    const baseUrl = isDev ? 'http://localhost:5173' : `file://${path.join(app.getAppPath(), 'dist', 'index.html')}`;
    const utilityUrl = `${baseUrl}?mode=utility${initialTab ? `&tab=${initialTab}` : ''}`;
    
    utilityWindow.loadURL(utilityUrl);

    utilityWindow.on('closed', () => {
        utilityWindow = null;
    });
});

ipcMain.on('close-pdf-utility', () => {
    if (utilityWindow) {
        utilityWindow.close();
    }
});

ipcMain.on('send-to-main-window', (event, { filePath, width, height }) => {
    if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('open-external-file', { filePath, width, height });
        mainWindow.focus(); // 전송 후 메인 창을 앞으로 불러오기
    }
});

function handleCustomProtocol(urlStr) {
    try {
        const urlObj = new URL(urlStr);
        if (urlObj.protocol === 'ezimpo:') {
            const filePath = urlObj.searchParams.get('path');
            if (filePath && mainWindow && mainWindow.webContents) {
                mainWindow.webContents.send('open-external-file', filePath);
            }
        }
    } catch (e) {
        console.error("Protocol Parse Error:", e);
    }
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }
        const url = commandLine.find(arg => arg.startsWith('ezimpo://'));
        if (url) {
            handleCustomProtocol(url);
        }
    });

    // [FIX] 3번 문제: 메인 창 종료 시 백그라운드 프로세스 잔류 방지 (좀비 프로세스 해결)
    app.on('window-all-closed', () => {
        console.log("[Cleanup] All windows closed. Quitting app...");
        app.quit();
    });

    // [SECURITY v3.6.8] File Integrity & Anti-Debugging
    function checkIntegrity() {
        try {
            const enginePath = resolveBinaryPath('EzImpoEngine.exe');
            if (!enginePath || !fs.existsSync(enginePath)) {
                console.error("[SECURITY] Core engine missing.");
                return false;
            }
            
            // [ANTI-DEBUG] Detect if the process is being debugged
            if (process.env.ELECTRON_IS_DEV !== '1') {
                const isDebugging = require('electron').app.commandLine.hasSwitch('remote-debugging-port') || 
                                   require('electron').app.commandLine.hasSwitch('inspect');
                if (isDebugging) {
                    console.error("[SECURITY] Debugger detected.");
                    return false;
                }
            }
            
            // [FILE-SIZE-CHECK] Simple check for tampering
            const stats = fs.statSync(enginePath);
            if (stats.size < 1000000) { // 엔진 파일이 너무 작으면 변조로 의심
                console.error("[SECURITY] Engine file possibly tampered.");
                return false;
            }
            
            return true;
        } catch (e) { return true; } // 실패 시 보수적으로 허용
    }

    if (!checkIntegrity() && process.env.ELECTRON_IS_DEV !== '1') {
        app.quit();
    }

    app.whenReady().then(async () => {

        // [SECURITY] Register custom protocol to safely load local resources with webSecurity enabled
        protocol.handle('ezimpo-file', (request) => {
            const url = request.url.replace('ezimpo-file://', '');
            try {
                // Decode URI to handle spaces and special characters, then normalize for the OS
                const decodedPath = decodeURIComponent(url);
                const filePath = path.normalize(decodedPath.startsWith('/') ? decodedPath.substring(1) : decodedPath);
                
                // [SAFETY] Potential secondary validation: Ensure the path is within allowed folders or is a PDF/Image
                // For now, we allow reading local files as needed by the application (Standard Electron pattern)
                return net.fetch(pathToFileURL(filePath).toString());
            } catch (e) {
                console.error("[Protocol] Failed to serve file:", e);
                return new Response("Not Found", { status: 404 });
            }
        });

        await initDirs();
        await cleanupTempDir(); // Clean up on startup
        createWindows();

        // [FIX] 개발 환경에서 자가 서명 인증서로 인한 TLS 핸드셰이크 오류(unknown certificate) 해결
        electron.session.defaultSession.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
            if (isDev && (url.startsWith('https://localhost') || url.startsWith('https://127.0.0.1'))) {
                event.preventDefault();
                callback(true);
            } else {
                callback(false);
            }
        });

        // Handle cold start protocol
        const url = process.argv.find(arg => arg.startsWith('ezimpo://'));
        if (url) {
            // setTimeout to wait for mainWindow completely loaded
            setTimeout(() => { handleCustomProtocol(url); }, 3000);
        }

        // --- Auto Updater Logic ---
        try {
            const { autoUpdater } = require('electron-updater');

            // 조용히 업데이트 확인으로 시작합니다.
            autoUpdater.autoDownload = false;
            setTimeout(() => {
                if (!isDev) {
                    autoUpdater.checkForUpdates();
                }
            }, 5000);

            ipcMain.handle('check-for-updates', (event, isManual) => {
                isManualUpdateCheck = isManual;
                if (!isDev) {
                    return autoUpdater.checkForUpdates();
                }
                return null;
            });

            autoUpdater.on('update-available', (info) => {
                if (mainWindow && mainWindow.webContents) {
                    mainWindow.webContents.send('update-status-changed', { isAvailable: true });
                }
                dialog.showMessageBox({
                    type: 'info',
                    title: '업데이트 확인',
                    message: `새로운 버전(${info.version})이 출시되었습니다. 지금 업데이트 하시겠습니까?`,
                    buttons: ['예 (다운로드 시작)', '아니오 (나중에)'],
                    defaultId: 0,
                    cancelId: 1
                }).then(result => {
                    if (result.response === 0) {
                        autoUpdater.downloadUpdate();
                    }
                });
            });

            autoUpdater.on('update-not-available', () => {
                if (isManualUpdateCheck) {
                    dialog.showMessageBox({ title: '업데이트 확인', message: '현재 최신 버전을 사용 중입니다.' });
                }
            });

            autoUpdater.on('error', (err) => {
                console.error('Update error:', err);
                if (isManualUpdateCheck) {
                    dialog.showErrorBox('업데이트 오류', '업데이트를 확인하는 중 오류가 발생했습니다: ' + err.message);
                }
            });

            autoUpdater.on('update-downloaded', () => {
                dialog.showMessageBox({
                    type: 'info',
                    title: '업데이트 완료',
                    message: '업데이트 파일이 다운로드되었습니다. 지금 설치를 위해 프로그램을 재시작하시겠습니까?',
                    buttons: ['예', '아니오'],
                    defaultId: 0,
                    cancelId: 1
                }).then(result => {
                    if (result.response === 0) {
                        autoUpdater.quitAndInstall();
                    }
                });
            });

        } catch (e) {
            console.warn('[Updater] Failed to initialize autoUpdater:', e.message);
        }

        // [STABILITY] 프로그램 종료 시 임시 파일 강제 정화
        app.on('will-quit', () => {
            console.log("[Cleanup] App is quitting. Cleaning up...");
            cleanupTempDir();
        });
    });
}




// ... (Helper functions: scanDirectoryRecursively, getIntersection, mergePdfFiles kept same) ...
const scanDirectoryRecursively = (dir, depth = 0) => {
    if (depth > 5) return;
    try {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'Windows') continue;
                scanDirectoryRecursively(fullPath, depth + 1);
            } else if (entry.isFile()) {
                foundFilesMap.set(entry.name.toLowerCase(), fullPath);
            }
        }
    } catch (e) { }
};

const getIntersection = (r1, r2) => {
    if (!r1 || !r2) return null;
    const x1 = Math.max(r1.x, r2.x);
    const y1 = Math.max(r1.y, r2.y);
    const x2 = Math.min(r1.x + r1.width, r2.x + r2.width);
    const y2 = Math.min(r1.y + r1.height, r2.y + r2.height);
    if (x2 <= x1 || y2 <= y1) return null;
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
};

const mergePdfFiles = async (inputs, output, options = {}) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) throw new Error("QPDF 엔진을 찾을 수 없습니다.");
    
    const BATCH_SIZE = 50;
    const cwd = path.dirname(qpdfPath);
    
    const runQpdf = (files, out, isFinal = false) => new Promise((resolve, reject) => {
        // [Unicode Support] Non-ASCII 경로 대응을 위해 ASCII 전용 임시 경로를 먼저 사용합니다.
        const isOutputSafe = /^[\x00-\x7F]*$/.test(out);
        let effectiveOut = out;
        let isTempOut = false;
        
        if (!isOutputSafe) {
            const tempOut = path.join(TEMP_DIR, `m_safe_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);
            effectiveOut = tempOut;
            isTempOut = true;
        }

        // [Safe-RIP / Vector-X] 최종 병합 단계에서 구형 장비 호환성 옵션 적용
        const safeRipArgs = (isFinal && options.safeRip) ? [
            '--flatten-annotations=all',
            '--object-streams=disable',
            '--force-version=1.4'
        ] : [];

        const args = ['--empty', '--pages', ...files, '--', ...safeRipArgs, effectiveOut];
        execFile(qpdfPath, args, { cwd, maxBuffer: 100 * 1024 * 1024, windowsHide: true }, async (err, stdout, stderr) => {
            // [FIX] 종료 코드 1은 경고이므로 성공으로 간주합니다.
            const isRealError = err && err.code !== 1;
            if (isRealError) {
                const rawError = stderr || stdout || err.message;
                if (isTempOut && fs.existsSync(effectiveOut)) { try { fs.unlinkSync(effectiveOut); } catch(e){} }
                
                if (rawError.includes('Permission denied')) {
                    reject(new Error(`[파일 열림 오류]\n저장하려는 파일이 다른 프로그램(PDF 뷰어 등)에서 열려 있습니다.\n파일을 닫고 다시 시도해주세요.\n\n경로: ${out}`));
                } else {
                    reject(new Error(rawError));
                }
            } else {
                if (isTempOut) {
                    try {
                        // 임시 파일에서 최종 경로로 복사 (이후 원본 삭제)
                        await fs.promises.copyFile(effectiveOut, out);
                        await fs.promises.unlink(effectiveOut);
                        resolve();
                    } catch (copyErr) {
                        if (fs.existsSync(effectiveOut)) { try { fs.unlinkSync(effectiveOut); } catch(e){} }
                        if (copyErr.code === 'EPERM' || copyErr.code === 'EBUSY') {
                            reject(new Error(`[파일 열림 오류]\n저장하려는 파일이 다른 프로그램에서 열려 있습니다.`));
                        } else {
                            reject(new Error(`파일 저장 실패: ${copyErr.message}`));
                        }
                    }
                } else {
                    resolve();
                }
            }
        });
    });

    if (inputs.length <= BATCH_SIZE) {
        await runQpdf(inputs, output, true);
    } else {
            const intermediates = [];
            try {
                let batchIdx = 0;
                const files = [...inputs];
                while (files.length > 0) {
                    const batch = files.splice(0, BATCH_SIZE);
                    const tmpName = path.join(TEMP_DIR, `merge_batch_${Date.now()}_${batchIdx++}.pdf`);
                    await runQpdf(batch, tmpName, false);
                    intermediates.push(tmpName);
                }
                await mergePdfFiles(intermediates, output, options);
            } finally {
                intermediates.forEach(f => { try { fs.unlinkSync(f); } catch (e) { } });
            }
    }
};

// ... (License IPCs kept same) ...
ipcMain.handle('license-get-info', async () => {
    const result = await licenseFactory.verifyLicense();
    const machineId = await licenseFactory.getMachineId();
    if (result.isValid && result.data) {
        return {
            ...result.data,
            status: 'active',
            licenseKey: result.data.key,
            machineId: machineId,
            expiryDate: result.data.expiry
        };
    }
    return { status: 'trial', licenseKey: '', machineId: machineId, company: '', userName: '', contact: '' };
});

ipcMain.handle('license-get-machine-id', async () => {
    return await licenseFactory.getMachineId();
});
ipcMain.handle('license-verify', async (event, { key, company, pin, userName, contact, forceMove }) => {
    return await licenseFactory.activateLicense(key, company, userName, pin, contact, forceMove);
});

ipcMain.handle('license-deactivate', async () => {
    // [NEW] 로컬 라이선스 파일을 삭제하고 서버 비콘 전송 (필요시 서버 통신 추가 가능)
    const success = licenseFactory.deleteLicenseFile();
    return { success };
});
ipcMain.handle('license-check-status-and-version', async (event, { key }) => {
    // if (isDev && key === DEBUG_BYPASS_KEY) {
    //     const currentVersion = app ? app.getVersion() : "3.6.2";
    //     return { success: true, licenseValid: true, currentVersion, latestVersion: "3.6.2" };
    // }
    return await licenseFactory.checkStatusAndVersion(key);
});
ipcMain.handle('license-reset', async () => { return licenseFactory.deleteLicenseFile(); });
ipcMain.handle('save-identity', async (event, { company, userName }) => { return { success: true }; });
ipcMain.handle('license-request-purchase', async (event, { company, depositor, contact }) => { return await licenseFactory.requestPurchase(company, depositor, contact); });

// [NEW] 원격 기술 지원 관련 핸들러
ipcMain.handle('remote-support-status', async () => {
    try {
        // [GAS 연동] 서버에서 원격 지원 On/Off 상태를 가져옵니다.
        // 현재는 라이선스 팩토리의 checkStatusAndVersion을 활용하거나 별도 API를 호출할 수 있습니다.
        const response = await licenseFactory.checkStatusAndVersion('REMOTE_CHECK');
        return {
            enabled: response.success && response.notice && response.notice.includes('REMOTE_ON'),
            message: response.notice || "현재는 원격 지원 시간이 아닙니다."
        };
    } catch (e) {
        return { enabled: false, message: "서버 연결 오류" };
    }
});

ipcMain.handle('launch-remote-support', async () => {
    try {
        const platform = os.platform();
        if (platform === 'win32') {
            // [FIX] Windows 10/11 모두에서 확실하게 실행되는 URI 방식
            await shell.openExternal('ms-quick-assist:');
            return { success: true };
        } else {
            return { success: false, error: 'Windows 전용 기능입니다.' };
        }
    } catch (e) {
        return { success: false, error: e.message };
    }
});



// [NEW] Standalone PDF Normalizer (pdf-lib based)
// 회전 메타데이터를 물리적으로 박제하고 CropBox를 동기화합니다.
ipcMain.handle('normalize-pdf-standalone', async (event, { filePath }) => {
    try {
        let actualPath = filePath;
        console.log(`[NormalizeStandalone] Input request path: "${filePath}"`);
        
        const exists = fs.existsSync(actualPath);
        if (!exists) {
            console.error(`[NormalizeStandalone] Path does not exist: "${actualPath}"`);
            return { success: false, error: `파일을 찾을 수 없습니다: ${actualPath}` };
        }

        const safeInputPath = await ensureSafePath(actualPath);
        const buffer = await fs.promises.readFile(safeInputPath);
        
        console.log(`[NormalizeStandalone] Processing: ${path.basename(actualPath)}`);

        if (await isAlreadyCanonical(buffer)) {
            console.log(`[NormalizeStandalone] Already canonical — skipping rewrite`);
            lastLoadedFilePath = actualPath;
            return { success: true, outputPath: actualPath, warnings: [], alreadyCanonical: true };
        }

        const { data, warnings, alreadyCanonical } = await canonicalizePdf(buffer);
        
        // [FIX] 한글 등 비-ASCII 캐릭터가 임시 경로에 섞여 엔진 오류를 유발하는 것을 방지하기 위해 파일명을 추상화합니다.
        const safeOutputName = `snorm_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`;
        const outputPath = path.join(TEMP_DIR, safeOutputName);
        await fs.promises.writeFile(outputPath, data);
        
        // 정규화에 사용된 임시 파일 삭제
        if (safeInputPath !== actualPath) {
            try { await fs.promises.unlink(safeInputPath); } catch (e) {}
        }
        
        console.log(`[NormalizeStandalone] Normalization success: ${outputPath}`);
        lastLoadedFilePath = outputPath; // [SYNC] Update global path to the clean version
        return { success: true, outputPath, warnings, alreadyCanonical: !!alreadyCanonical };
    } catch (e) {
        console.error("[NormalizeStandalone] Failed:", e);
        return { success: false, error: e.message };
    }
});
// [DEBUG] 정규화 결과물을 직접 확인팀기 위한 임시 저장 기능
ipcMain.handle('save-debug-pdf', async (event, { sourcePath, defaultName }) => {
    try {
        if (!fs.existsSync(sourcePath)) return { success: false, error: "Source file not found" };
        
        const { filePath, canceled } = await dialog.showSaveDialog({
            title: '정규화 디버그 파일 저장',
            defaultPath: defaultName || 'normalized_debug.pdf',
            filters: [{ name: 'PDF Documents', extensions: ['pdf'] }]
        });

        if (canceled || !filePath) return { success: false, cancelled: true };

        await fs.promises.copyFile(sourcePath, filePath);
        return { success: true, path: filePath };
    } catch (e) {
        console.error("[DebugSave] Failed:", e);
        return { success: false, error: e.message };
    }
});

// [DEBUG] 현재 로드된 파일의 실제 전체 경로를 반환합니다.
ipcMain.handle('get-last-loaded-path', async () => {
    return { path: lastLoadedFilePath };
});

ipcMain.handle('process-imposition-chunk', async (event, { chunkIndex, layouts, originalFilePath, originalFileName, assets, settings, licenseInfo }) => {
    try {
        const exeName = 'EzImpoEngine.exe';
        const targetExe = resolveBinaryPath(exeName);
        const outputPath = path.join(TEMP_DIR, `result_chunk_${chunkIndex}.pdf`);
        if (targetExe) {
            const engineDir = path.dirname(targetExe);
            const fontAssetsPaths = {};
            const isAutoRotateEnabled = settings ? (settings.enableAutoRotate === true) : false;

            let finalInputPath = await ensureSafePath(originalFilePath);

            // [FIX] 3.7.0/3.6.9에서 검증된 정규화(Bake) 로직 적용
            // 원본 모드(Lossless) 내보내기 시 PDF 회전 메타데이터가 엔진 결과에 영향을 주지 않도록 물리적으로 고정합니다.
            if (settings && settings.targetDpi === 'original') {
                try {
                    const buffer = await fs.promises.readFile(finalInputPath);
                    const { data } = await normalizePdf(buffer);
                    const normalizedPath = path.join(TEMP_DIR, `norm_export_${Date.now()}.pdf`);
                    await fs.promises.writeFile(normalizedPath, data);
                    finalInputPath = normalizedPath;
                } catch (e) {
                    console.error("[Export Normalization Failed]", e);
                }
            }

            const jobTicket = {
                inputPath: finalInputPath,
                outputPath: outputPath,
                licensePath: licenseFactory.getLicensePath(), // [SECURITY] 로컬 라이선스 파일 경로를 넘겨 네이티브 검증 수행
                contentRotation: settings ? (settings.contentRotation || 0) : 0, 
                rotatePage1: settings ? (settings.rotatePage1 === true) : false, 
                autoRotate: false, // [THE PERFECT LIE] 엔진 자체 자동 회전 기능을 완전히 끕니다. (JS에서 처리)
                impositionMode: settings ? settings.mode : 'STEP_AND_REPEAT',
                showCropMarks: false, 
                ShowCropMarks: false, 
                DrawMarks: false,     
                fonts: fontAssetsPaths,
                sheets: []
            };

            const fontMap = { 
                'NotoSansKR': { regular: 'NotoSansKR-Regular.ttf', bold: 'NotoSansKR-Bold.ttf' }, 
                'Pretendard': { regular: 'Pretendard-Regular.ttf', bold: 'Pretendard-Bold.ttf' }, 
                'NanumSquare': { regular: 'NanumSquare-R.ttf', bold: 'NanumSquare-B.ttf' }, 
                'NanumGothic': { regular: 'NanumGothic-Light.ttf', bold: 'NanumGothic-Bold.ttf' }, 
                'SpoqaHanSansNeo': { regular: 'SpoqaHanSansNeo-Regular.ttf', bold: 'SpoqaHanSansNeo-Bold.ttf' }, 
                'GmarketSans': { regular: 'GmarketSansTTF-Medium.ttf', bold: 'GmarketSansTTF-Bold.ttf' }, 
                'NanumMyeongjo': { regular: 'NanumMyeongjo.ttf', bold: 'NanumMyeongjo-Bold.ttf' }, 
                'RobotoMono': { regular: 'RobotoMono-Regular.ttf', bold: 'RobotoMono-Bold.ttf' } 
            };
            const usedFamilies = new Set();
            if (settings.numbering && settings.numbering.enabled) usedFamilies.add(settings.numbering.fontFamily);
            if (settings.pageNumbering && settings.pageNumbering.enabled) usedFamilies.add(settings.pageNumbering.fontFamily);
            usedFamilies.add('NotoSansKR');

            usedFamilies.forEach(familyId => {
                const map = fontMap[familyId];
                
                const resolveAndCopyFont = (fileName) => {
                    if (!fileName) return null;
                    // 검색 우선순위:
                    // 1. 엔진 실행 파일 폴더
                    // 2. BIN_DIR (userData/bin)
                    // 3. 바탕화면 ezimpo_fonts (사용자 폴더)
                    // 4. 바탕화면 public/fonts (개발 환경)
                    // 5. 앱 리소스 fonts (배포 환경)
                    const searchPaths = [
                        path.join(engineDir, fileName),
                        path.join(BIN_DIR, fileName),
                        path.join(USER_FONTS_DIR, fileName),
                        path.join(TARGET_ROOT, 'fonts', fileName),
                        path.join(process.resourcesPath, 'fonts', fileName),
                        path.join(app.getAppPath(), 'public', 'fonts', fileName),
                        path.join(app.getAppPath(), 'dist', 'fonts', fileName)
                    ];

                    for (const p of searchPaths) {
                        if (fs.existsSync(p)) return p;
                    }
                    return null;
                };

                if (map) {
                    const regPath = resolveAndCopyFont(map.regular);
                    if (regPath) fontAssetsPaths[familyId] = regPath;
                    if (map.bold) {
                        const boldPath = resolveAndCopyFont(map.bold);
                        if (boldPath) fontAssetsPaths[familyId + "_Bold"] = boldPath;
                    }
                } else {
                    // [NEW] User-added font (not in map)
                    // familyId itself is the filename or font name
                    const fontPath = resolveAndCopyFont(familyId);
                    if (fontPath) fontAssetsPaths[familyId] = fontPath;
                }
            });
            jobTicket.fonts = fontAssetsPaths;

            layouts.forEach(layout => {
                const sheet = { paperWidth: layout.paperWidth, paperHeight: layout.paperHeight, items: [], marks: [], texts: [] };
                layout.slots.forEach((slot, c) => {
                    const { trimBox, contentBox, pageNumber, rotation, isRotated, twoPageLayout, TwoPageLayout, cropMarkFlags, bleedClipBox, numberingValue, centerMarkX } = slot;
                    const spreadData = twoPageLayout || TwoPageLayout;
                    let hasItem = false;
                    const slotCenterX = trimBox.x + trimBox.width / 2;
                    const slotCenterY = trimBox.y + trimBox.height / 2;
                    let targetX = contentBox.x;
                    let targetY = contentBox.y;
                    let targetW = contentBox.width;
                    let targetH = contentBox.height;

                    const effectiveRotation = (rotation !== undefined) ? rotation : (isRotated ? 180 : 0);

                    if (pageNumber && !spreadData) {
                        const isBlank = !!settings.skipBlankMarks && !!slot.isBlank;
                        if (!isBlank) {
                            hasItem = true;
                            const item = {
                                ...slot,
                                originalSize: { width: targetW, height: targetH },
                                scaleX: 1.0, 
                                scaleY: 1.0,
                                sourcePageIndex: pageNumber - 1,
                                x: targetX,
                                y: targetY,
                                width: targetW,
                                height: targetH,
                                rotation: effectiveRotation,
                                isTwoPageItem: false,
                                stretch: true,
                                keepRatio: false,
                                aspectRatioMode: 'None',
                                showCropMarks: false
                            };
                            if (bleedClipBox) item.clip = { x: bleedClipBox.x, y: bleedClipBox.y, width: bleedClipBox.width, height: bleedClipBox.height };
                            sheet.items.push(item);
                        }
                    } else if (spreadData) {
                        hasItem = true;
                        const isOriginal = settings && settings.targetDpi === 'original';
                        const slides = spreadData.slides || spreadData.Slides || [];
                        slides.forEach(slide => {
                            const sSourcePage = slide.sourcePage || slide.SourcePage;
                            // [REFINED] 2P 모드에서도 빈 페이지 제외 옵션이 켜져 있으면 데이터를 완전히 생략합니다.
                            if (!!settings.skipBlankMarks && settings.blankPageIndices && settings.blankPageIndices.includes(sSourcePage)) {
                                return;
                            }
                            const sBox = slide.box || slide.Box;
                            const sClipBox = slide.clipBox || slide.ClipBox;
                            const sRotation = slide.rotation !== undefined ? slide.rotation : slide.Rotation;

                             const item = {
                                ...slot,
                                originalSize: { width: sBox.width, height: sBox.height },
                                scaleX: 1.0, 
                                scaleY: 1.0,
                                source: isOriginal ? 'pdf' : 'raster',
                                sourcePageIndex: sSourcePage - 1,
                                x: sBox.x,
                                y: sBox.y,
                                width: sBox.width,
                                height: sBox.height,
                                rotation: (sRotation !== undefined) ? sRotation : effectiveRotation,
                                isTwoPageItem: true,
                                stretch: true,
                                keepRatio: false,
                                aspectRatioMode: 'None',
                                showCropMarks: false
                            };
                            let finalClip = null;
                            if (sClipBox && bleedClipBox) {
                                finalClip = getIntersection(sClipBox, bleedClipBox);
                            } else if (sClipBox) finalClip = sClipBox;
                            else if (bleedClipBox) finalClip = bleedClipBox;
                            if (finalClip) item.clip = { x: finalClip.x, y: finalClip.y, width: finalClip.width, height: finalClip.height };
                            sheet.items.push(item);

                            // [FIX] 2P 상하배치 외곽선 내보내기 마크 추가
                            if (settings && settings.twoPageBorderEnabled) {
                                const bThick = settings.twoPageBorderThickness || 0.1;
                                const bColor = settings.twoPageBorderColor || { c: 0, m: 0, y: 0, k: 100 };
                                sheet.marks.push({
                                    type: "Rect",
                                    x1: sBox.x,
                                    y1: sBox.y,
                                    width: sBox.width,
                                    height: sBox.height,
                                    thickness: bThick,
                                    color: bColor
                                });
                            }
                        });
                    }

                    const mOff = settings.cropMarkOffset || 3;
                    const mLen = 3;
                    // [REFINED] 빈 페이지 판별 로직 (데이터 존재 여부 + 명시적 옵션 체크)
                    const hasContent = !!(hasItem || spreadData);
                    const isExplicitBlank = settings.blankPageIndices && pageNumber && settings.blankPageIndices.includes(pageNumber);
                    const isBlankSlot = !hasContent || isExplicitBlank;
                    const shouldSkipMarks = settings && !!settings.skipBlankMarks && isBlankSlot;

                    if (cropMarkFlags && !shouldSkipMarks) {
                        const { x, y, width, height } = trimBox;

                        if (cropMarkFlags.top) { 
                            const avail = (slot.distTop !== undefined && slot.distTop !== null) ? (slot.distTop - (mOff * 2)) : mLen;
                            const actLen = Math.max(0, Math.min(mLen, avail));
                            if (actLen > 0) {
                                sheet.marks.push({ type: "Line", x1: x, y1: y - mOff, x2: x, y2: y - mOff - actLen, thickness: 0.2 }); 
                                sheet.marks.push({ type: "Line", x1: x + width, y1: y - mOff, x2: x + width, y2: y - mOff - actLen, thickness: 0.2 }); 
                            }
                        }
                        if (cropMarkFlags.bottom) { 
                            const avail = (slot.distBottom !== undefined && slot.distBottom !== null) ? (slot.distBottom - (mOff * 2)) : mLen;
                            const actLen = Math.max(0, Math.min(mLen, avail));
                            if (actLen > 0) {
                                sheet.marks.push({ type: "Line", x1: x, y1: y + height + mOff, x2: x, y2: y + height + mOff + actLen, thickness: 0.2 }); 
                                sheet.marks.push({ type: "Line", x1: x + width, y1: y + height + mOff, x2: x + width, y2: y + height + mOff + actLen, thickness: 0.2 }); 
                            }
                        }
                        if (cropMarkFlags.left) { 
                            const avail = (slot.distLeft !== undefined && slot.distLeft !== null) ? (slot.distLeft - (mOff * 2)) : mLen;
                            const actLen = Math.max(0, Math.min(mLen, avail));
                            if (actLen > 0) {
                                sheet.marks.push({ type: "Line", x1: x - mOff, y1: y, x2: x - mOff - actLen, y2: y, thickness: 0.2 }); 
                                sheet.marks.push({ type: "Line", x1: x - mOff, y1: y + height, x2: x - mOff - actLen, y2: y + height, thickness: 0.2 }); 
                            }
                        }
                        if (cropMarkFlags.right) { 
                            const avail = (slot.distRight !== undefined && slot.distRight !== null) ? (slot.distRight - (mOff * 2)) : mLen;
                            const actLen = Math.max(0, Math.min(mLen, avail));
                            if (actLen > 0) {
                                sheet.marks.push({ type: "Line", x1: x + width + mOff, y1: y, x2: x + width + mOff + actLen, y2: y, thickness: 0.2 }); 
                                sheet.marks.push({ type: "Line", x1: x + width + mOff, y1: y + height, x2: x + width + mOff + actLen, y2: y + height, thickness: 0.2 }); 
                            }
                        }
                    }
                    if (centerMarkX != null && !shouldSkipMarks) {
                        const yTop = trimBox.y; const yBottom = trimBox.y + trimBox.height;
                        sheet.marks.push({ type: "Line", x1: centerMarkX, y1: yTop - mOff, x2: centerMarkX, y2: yTop - mOff - mLen, thickness: 0.2 });
                        sheet.marks.push({ type: "Line", x1: centerMarkX, y1: yBottom + mOff, x2: centerMarkX, y2: yBottom + mOff + mLen, thickness: 0.2 });
                    }
                    if (settings && settings.numbering && settings.numbering.enabled && numberingValue !== null) {
                        const nb = settings.numbering;
                        const nStr = (nb.prefix || '') + String(numberingValue).padStart(nb.digits, '0') + (nb.suffix || '');
                        nb.positions.forEach(pos => {
                            if (pos.enabled) {
                                const fSize = pos.fontSize || nb.fontSize;
                                let tx = slotCenterX + pos.x; let ty = slotCenterY + pos.y;
                                if (isRotated) { tx = slotCenterX - pos.x; ty = slotCenterY - pos.y; }
                                sheet.texts.push({ content: nStr, x: tx, y: ty, fontSize: fSize, fontFamily: nb.fontFamily, isBold: nb.bold, color: nb.color, rotation: (pos.rotation || 0) + (isRotated ? 180 : 0), align: pos.align });
                            }
                        });
                    }
                });
                if (settings && settings.showJobInfo && licenseInfo && licenseInfo.status === 'active') {
                    if (layout.sheetNum % 2 !== 0) {
                        const textX = 40; const textY = 5.5;
                        const hasCollision = layout.slots.some(slot => { const { x, y, width, height } = slot.trimBox; return (textX >= x && textX <= x + width && textY >= y && textY <= y + height); });
                        if (!hasCollision) {
                            const displayFileName = originalFileName || path.basename(originalFilePath);
                            const jobTitle = `작업명 : ${displayFileName.replace(/\.pdf$/i, '')}`;
                            sheet.texts.push({ content: jobTitle, x: textX, y: textY, fontSize: 8, fontFamily: 'NotoSansKR', isBold: false, color: { c: 0, m: 0, y: 0, k: 100 }, align: 'L' });
                        }
                    }
                }
                if (settings && settings.pageNumbering && settings.pageNumbering.enabled) {
                    const pn = settings.pageNumbering;
                    layout.slots.forEach(slot => {
                        const { pageNumber, trimBox, isRotated, rotation } = slot;
                        if (!pageNumber) return;

                        const logicalIndex = (settings.mode === 'STEP_AND_REPEAT') ? (layout.sheetNum || 1) : pageNumber;
                        const startAt = pn.startAtPage || 1;
                        if (logicalIndex < startAt) return;

                        const excludeStr = pn.excludePages || '';
                        const isExcluded = excludeStr.split(',').map(s => parseInt(s.trim())).includes(pageNumber);
                        if (isExcluded) return;

                        const startVal = pn.pageStartingNumber || 1;
                        const displayNum = (logicalIndex - startAt) + startVal;

                        let formatToUse = pn.format || '{page}';
                        if (displayNum % 2 === 0 && pn.formatEven && pn.formatEven.trim() !== '') {
                            formatToUse = pn.formatEven;
                        }

                        const textContent = formatToUse.replace(/{page}/g, displayNum).replace(/{total}/g, settings.sourcePageCount);
                        const offX = pn.offsetX || 0, offY = pn.offsetY || 0;
                        const fsPt = pn.fontSize || 10;
                        const fsImm = fsPt * (25.4 / 72);

                        const { x, y, width, height } = trimBox;
                        let px = x + width / 2 + offX; 
                        let py = pn.position.includes('top') ? y + offY + (fsImm / 2) : y + height - offY - (fsImm / 2);
                        let align = 'C';

                        const isRightPage = pageNumber % 2 !== 0;
                        if (pn.position.includes('outside')) {
                            px = isRightPage ? x + width - offX : x + offX;
                            align = isRightPage ? 'R' : 'L';
                        } else if (pn.position.includes('inside')) {
                            px = isRightPage ? x + offX : x + width - offX;
                            align = isRightPage ? 'L' : 'R';
                        }

                        const effectiveRotation = (rotation !== undefined) ? rotation : (isRotated ? 180 : 0);
                        if (effectiveRotation === 180) {
                            px = x + width - (px - x);
                            py = y + height - (py - y);
                        } else if (effectiveRotation === 90) {
                            const dx = px - (x + width / 2);
                            const dy = py - (y + height / 2);
                            px = (x + width / 2) - dy;
                            py = (y + height / 2) + dx;
                        } else if (effectiveRotation === 270) {
                            const dx = px - (x + width / 2);
                            const dy = py - (y + height / 2);
                            px = (x + width / 2) + dy;
                            py = (y + height / 2) - dx;
                        }

                        let pColor = { c: 0, m: 0, y: 0, k: 100 };
                        if (pn.color === 'white') pColor = { c: 0, m: 0, y: 0, k: 0 };
                        else if (pn.color === 'gray') pColor = { c: 0, m: 0, y: 0, k: 50 };

                        sheet.texts.push({
                            content: textContent,
                            x: Number(px.toFixed(4)),
                            y: Number(py.toFixed(4)),
                            fontSize: fsPt,
                            fontFamily: pn.fontFamily || 'NotoSansKR',
                            isBold: pn.bold || false,
                            color: pColor,
                            rotation: effectiveRotation,
                            align: align
                        });
                    });
                }
                if (licenseInfo && licenseInfo.status !== 'active') {
                    const cX = sheet.paperWidth / 2; const cY = sheet.paperHeight / 2;
                    [-24, 0, 24].forEach(off => { sheet.texts.push({ content: "TRIAL VERSION", x: cX, y: cY + off, fontSize: 40, fontFamily: 'Arial', isBold: true, color: { c: 0, m: 100, y: 100, k: 0 }, align: 'C', opacity: 0.2 }); });
                }
                jobTicket.sheets.push(sheet);
            });
            const ticketPath = path.join(TEMP_DIR, `ticket_${chunkIndex}.json`);
            fs.writeFileSync(ticketPath, JSON.stringify(jobTicket, null, 2));
            const timeoutMs = 300000; // 5 minutes
            await new Promise((resolve, reject) => {
                execFile(targetExe, [ticketPath], { cwd: engineDir, timeout: timeoutMs, maxBuffer: 50 * 1024 * 1024 }, (error, stdout, stderr) => {
                    if (finalInputPath !== originalFilePath) { try { fs.unlinkSync(finalInputPath); } catch (e) { } }
                    try { fs.unlinkSync(ticketPath); } catch (e) { }
                    
                    if (error) {
                        let errMsg = stderr || stdout || error.message;
                        if (error.code === 'ETIMEDOUT') {
                            errMsg = `엔진 응답 없음: 5분 동안 작업 진행이 감지되지 않아 중단되었습니다. (Stall Detected)\n파일이 너무 크거나 복잡한지 확인해주세요.`;
                        }
                        return reject(new Error(errMsg));
                    }
                    if (!fs.existsSync(outputPath)) return reject(new Error("엔진 처리 결과 파일이 생성되지 않았습니다. (Output missing)"));
                    resolve();
                });
            });
        } else { throw new Error("네이티브 엔진 파일(EzImpoEngine.exe)을 찾을 수 없습니다."); }
        return { success: true, path: outputPath };
    } catch (e) { return { success: false, error: e.message }; }
});

// [HOT FOLDER] Watch Directory
let hotFolderWatcher = null;
ipcMain.handle('start-hot-folder', (event, folderPath) => {
    if (hotFolderWatcher) hotFolderWatcher.close();
    if (!folderPath || !fs.existsSync(folderPath)) return { success: false, error: 'Invalid path' };

    hotFolderWatcher = chokidar.watch(folderPath, {
        ignored: /(^|[\/\\])\../,
        persistent: true,
        depth: 0,
        awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 100 }
    });

    hotFolderWatcher.on('add', filePath => {
        if (filePath.toLowerCase().endsWith('.pdf') && mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('hot-folder-new-file', filePath);
        }
    });
    return { success: true, path: folderPath };
});

ipcMain.handle('stop-hot-folder', () => {
    if (hotFolderWatcher) {
        hotFolderWatcher.close();
        hotFolderWatcher = null;
    }
    return { success: true };
});

ipcMain.handle('read-file-buffer', async (event, filePath) => {
    try {
        const safePath = await ensureSafePath(filePath);
        const buffer = await fs.promises.readFile(safePath);
        // 임시 파일인 경우 삭제 (원본 유지를 위해)
        if (safePath !== filePath) {
            try { await fs.promises.unlink(safePath); } catch (e) { }
        }
        return { success: true, buffer };
    } catch (e) {
        console.error(`[Main] read-file-buffer failed for ${filePath}:`, e);
        return { success: false, error: e.message, code: e.code };
    }
});

// [NEW] PDFium Rescue (Force Restore)
// [NEW] 파일 저장 대화상자
ipcMain.handle('show-save-dialog', async (event, defaultName) => {
    const { filePath, canceled } = await dialog.showSaveDialog({
        title: '변환된 파일 저장',
        defaultPath: defaultName || 'fixed_file.pdf',
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
    });
    return { filePath, canceled };
});

const pdfSessions = {};

ipcMain.handle('image-to-pdf-start', async (event, targetPath) => {
    try {
        const { PDFDocument } = require('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        const sessionId = `sess_${Date.now()}`;
        pdfSessions[sessionId] = { doc: pdfDoc, path: targetPath };
        return sessionId;
    } catch (e) {
        console.error("[ImageToPdfStart] Error:", e);
        throw e;
    }
});

ipcMain.handle('image-to-pdf-add', async (event, sessionId, imgData) => {
    try {
        const session = pdfSessions[sessionId];
        if (!session) throw new Error("Image-to-PDF session not found or expired.");
        
        const buffer = Buffer.from(imgData.buffer);
        let image;
        if (imgData.type === 'image/jpeg') {
            image = await session.doc.embedJpg(buffer);
        } else {
            image = await session.doc.embedPng(buffer);
        }
        
        // 페이지 추가 (원본 포인트 사이즈 사용 - 72dpi 기준)
        const page = session.doc.addPage([imgData.width, imgData.height]);
        page.drawImage(image, {
            x: 0, y: 0,
            width: imgData.width,
            height: imgData.height,
        });
        return true;
    } catch (e) {
        console.error("[ImageToPdfAdd] Error:", e);
        throw e;
    }
});

ipcMain.handle('image-to-pdf-finalize', async (event, sessionId) => {
    try {
        const session = pdfSessions[sessionId];
        if (!session) throw new Error("Image-to-PDF session not found or expired.");
        
        const pdfBytes = await session.doc.save();
        fs.writeFileSync(session.path, pdfBytes);
        const savedPath = session.path;
        delete pdfSessions[sessionId];
        
        return { success: true, path: savedPath };
    } catch (e) {
        console.error("[ImageToPdfFinalize] Error:", e);
        if (pdfSessions[sessionId]) delete pdfSessions[sessionId];
        return { success: false, error: e.message };
    }
});

ipcMain.handle('flatten-pdf', async (event, filePath, targetPath) => {
    const webContents = event.sender;
    const TEMP_ID = `flatten_${Date.now()}`;
    const pageFiles = [];
    const qpdfPath = resolveBinaryPath('qpdf.exe');

    try {
        const safePath = await ensureSafePath(filePath);
        const repairPath = path.join(TEMP_DIR, `repair_${TEMP_ID}_base.pdf`);
        let inputToProcess = safePath;

        // 0. 초력(Aggressive Pre-Repair): 구조적 수동 재건
        // QPDF의 --empty --pages 방식을 사용하면 손상된 헤더/크로스레퍼런스를 무시하고 유효한 페이지만 추출하여 새 파일을 만듭니다.
        try {
            webContents.send('flatten-progress', { current: 0, total: 100, stage: 'repairing' });
            await new Promise((res, rej) => {
                // --empty --pages 는 가장 강력한 수리 방식 중 하나입니다.
                execFile(qpdfPath, ['--empty', '--pages', safePath, '1-z', '--', '--decrypt', '--linearize', repairPath], { maxBuffer: 100 * 1024 * 1024 }, (err) => {
                    // [FIX] 종료 코드 1(경속)은 성공으로 간주
                    if (err && err.code !== 1) return rej(err);
                    res();
                });
            });
            if (fs.existsSync(repairPath) && fs.statSync(repairPath).size > 0) {
                inputToProcess = repairPath;
                console.log("[Flatten] Pre-repair successful, using rebuilt PDF.");
            }
        } catch (repairErr) {
            console.warn("[Flatten] Pre-repair failed, proceeding with original (might be partially readable):", repairErr.message);
        }
        
        // 1. 페이지 수 확인
        const pageCount = await new Promise((resolve, reject) => {
            execFile(qpdfPath, ['--show-npages', inputToProcess], { maxBuffer: 100 * 1024 * 1024 }, (err, stdout) => {
                // [FIX] 종료 코드 1이어도 stdout이 있으면 페이지 수 파싱 시도
                if (err && err.code !== 1 && !stdout) return reject(new Error("PDF 페이지 수를 읽을 수 없습니다. 파일이 심각하게 손상되었습니다."));
                resolve(parseInt(stdout.trim()));
            });
        });

        // 2. 각 페이지별 개별 렌더링 (PDFium)
        for (let i = 1; i <= pageCount; i++) {
            if (webContents.isDestroyed()) break;
            webContents.send('flatten-progress', { current: i, total: pageCount, stage: 'rendering' });
            
            const pageOutputPath = path.join(TEMP_DIR, `${TEMP_ID}_p${i}.pdf`);
            const res = await renderSinglePageToPdf(inputToProcess, i, pageOutputPath);
            if (res.success) {
                pageFiles.push(pageOutputPath);
            } else {
                throw new Error(`Page ${i} 처리 실패: ${res.error}`);
            }
        }

        // 3. QPDF 병합
        webContents.send('flatten-progress', { current: pageCount, total: pageCount, stage: 'merging' });
        const finalOutputPath = targetPath || path.join(TEMP_DIR, `flattened_${Date.now()}.pdf`);
        
        // [REFINED] Improved merge logic with Unicode & Batching support
        await mergePdfFiles(pageFiles, finalOutputPath);

        // 4. 임시 페이지 파일 삭제
        pageFiles.forEach(f => { try { fs.unlinkSync(f); } catch(e){} });
        if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch(e){} }
        if (repairPath && fs.existsSync(repairPath)) { try { fs.unlinkSync(repairPath); } catch(e){} }

        return { success: true, path: finalOutputPath };
    } catch (e) {
        pageFiles.forEach(f => { try { fs.unlinkSync(f); } catch(e){} });
        if (repairPath && fs.existsSync(repairPath)) { try { fs.unlinkSync(repairPath); } catch(e){} }
        return { success: false, error: e.message };
    }
});

// [Helper] 단일 페이지 PDFium 렌더링 함수 분리 (안정성 강화)
async function renderSinglePageToPdf(inputPath, pageIndex, outputPath) {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    const tempExtractPath = outputPath.replace('.pdf', '_extract.pdf');
    
    return new Promise(async (resolve) => {
        try {
            // 1. QPDF로 해당 페이지만 단독 추출 (1-page PDF 생성)
            // 이를 통해 Chromium이 전체 파일의 오류 때문에 뒤쪽 페이지를 못 읽는 문제를 방지합니다.
            await new Promise((res, rej) => {
                execFile(qpdfPath, ['--empty', '--pages', inputPath, String(pageIndex), '--', tempExtractPath], { maxBuffer: 100 * 1024 * 1024 }, (err) => {
                    if (err && err.code !== 1) return rej(err);
                    res();
                });
            });

            const hiddenWin = new BrowserWindow({
                show: false,
                width: 1200, height: 1600,
                backgroundColor: '#ffffff',
                webPreferences: { 
                    plugins: true,
                    offscreen: true // 성능 및 화면 캡처 안정성 향상
                }
            });
            
            // 2. 단독 추출된 1페이지짜리 파일을 로드
            const url = `file://${tempExtractPath.replace(/\\/g, '/')}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
            
            // [Fix] PDF 뷰어의 배경색이 어두울 경우 캡처 시 검은색으로 나올 수 있으므로 
            // 강제로 흰색 배경을 주입합니다 (크롬 내부 PDF 뷰어용)
            hiddenWin.webContents.on('did-finish-load', () => {
                hiddenWin.webContents.insertCSS('body { background-color: white !important; }');
            });

            hiddenWin.loadURL(url);
            
            // 복잡한 파일 대응을 위해 2.5초 대기
            setTimeout(async () => {
                try {
                    if (hiddenWin.isDestroyed()) return;
                    // 이제 문서가 1페이지뿐이므로 pageRanges는 항상 '1'입니다.
                    const pdfBuffer = await hiddenWin.webContents.printToPDF({
                        pageRanges: '1',
                        printBackground: true,
                        margins: { marginType: 'none' }
                    });
                    fs.writeFileSync(outputPath, pdfBuffer);
                    hiddenWin.destroy();
                    
                    // 추출용 임시 파일 삭제
                    try { fs.unlinkSync(tempExtractPath); } catch(e){}
                    
                    resolve({ success: true });
                } catch (e) {
                    if (tempExtractPath) { try { fs.unlinkSync(tempExtractPath); } catch(e){} }
                    if (!hiddenWin.isDestroyed()) hiddenWin.destroy();
                    resolve({ success: false, error: e.message });
                }
            }, 2500);
        } catch (e) {
            if (tempExtractPath && fs.existsSync(tempExtractPath)) { try { fs.unlinkSync(tempExtractPath); } catch(e){} }
            resolve({ success: false, error: `페이지 추출 실패: ${e.message}` });
        }
    });
}

// [Helper] QPDF 1페이지 추출 (미리보기용)
async function extractSinglePagePdf(inputPath, pageIndex) {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    const tempExtractPath = path.join(TEMP_DIR, `prev_extract_${Date.now()}_p${pageIndex}.pdf`);
    await new Promise((res, rej) => {
        execFile(qpdfPath, ['--empty', '--pages', inputPath, String(pageIndex), '--', tempExtractPath], { maxBuffer: 100 * 1024 * 1024 }, (err) => {
            if (err && err.code !== 1) return rej(err);
            res();
        });
    });
    return tempExtractPath;
}

async function getPageVisualSizePt(pdfPath) {
    const { PDFDocument } = require('pdf-lib');
    const buf = fs.readFileSync(pdfPath);
    const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    const page = doc.getPage(0);
    const mb = page.getMediaBox();
    const cb = page.getCropBox() || mb;
    const rot = page.getRotation().angle;
    const w = cb.width;
    const h = cb.height;
    if (rot === 90 || rot === 270) return { width: h, height: w };
    return { width: w, height: h };
}

/** Chromium printToPDF — PDFium 합성(투명·SMask·그림자) */
async function printExtractedPageToPdf(singlePagePdfPath) {
    const outPath = path.join(TEMP_DIR, `prev_print_${Date.now()}.pdf`);
    const hiddenWin = new BrowserWindow({
        show: false,
        width: 800,
        height: 600,
        backgroundColor: '#ffffff',
        webPreferences: { plugins: true, offscreen: true, backgroundThrottling: false }
    });
    try {
        hiddenWin.webContents.on('did-finish-load', () => {
            hiddenWin.webContents.insertCSS('html,body{background:#fff!important;margin:0!important;padding:0!important;}');
        });
        await hiddenWin.loadURL(`file:///${singlePagePdfPath.replace(/\\/g, '/')}#toolbar=0&navpanes=0&scrollbar=0`);
        await new Promise((r) => setTimeout(r, 2500));
        // PDF 자체 페이지 크기 사용 — pageSize 강제 지정 시 letterbox/회색 여백 유발 가능
        const pdfBuffer = await hiddenWin.webContents.printToPDF({
            pageRanges: '1',
            printBackground: true,
            margins: { marginType: 'none' }
        });
        fs.writeFileSync(outPath, pdfBuffer);
        return { success: true, path: outPath };
    } catch (e) {
        return { success: false, error: e.message };
    } finally {
        if (!hiddenWin.isDestroyed()) hiddenWin.destroy();
    }
}

/** 미리보기 PNG 유효성 — 빈/단색(흰 화면) 거부 */
async function validatePreviewPngResult(result) {
    if (!result?.success || !result.buffer) return false;
    const buf = Buffer.isBuffer(result.buffer) ? result.buffer : Buffer.from(result.buffer);
    const len = buf.length;
    const w = result.pixelWidth || 0;
    const h = result.pixelHeight || 0;
    if (w < 64 || h < 64) return false;
    const minBytes = Math.max(40000, Math.floor(w * h * 0.015));
    if (len < minBytes) return false;
    try {
        const stats = await sharp(buf).stats();
        const mean = stats.channels.reduce((s, c) => s + c.mean, 0) / stats.channels.length;
        const stdev = stats.channels.reduce((s, c) => s + c.stdev, 0) / stats.channels.length;
        if (mean > 252 && stdev < 4) return false;
    } catch (_) {}
    return true;
}

/** CDP 스크린샷 — capturePage 실패 시 폴백 */
async function captureViaCDP(webContents, clipW, clipH) {
    const dbg = webContents.debugger;
    if (!dbg.isAttached()) dbg.attach('1.3');
    try {
        await dbg.sendCommand('Page.enable');
        const metrics = await dbg.sendCommand('Page.getLayoutMetrics');
        const cssW = metrics.cssContentSize?.width || metrics.contentSize?.width || clipW;
        const cssH = metrics.cssContentSize?.height || metrics.contentSize?.height || clipH;
        const shot = await dbg.sendCommand('Page.captureScreenshot', {
            format: 'png',
            fromSurface: true,
            captureBeyondViewport: false,
            clip: { x: 0, y: 0, width: cssW, height: cssH, scale: 1 }
        });
        const buffer = Buffer.from(shot.data, 'base64');
        return { buffer, pixelWidth: Math.round(cssW), pixelHeight: Math.round(cssH) };
    } finally {
        if (dbg.isAttached()) dbg.detach();
    }
}

/** PDFium — 페이지 비율 창 + Fit (SMask·그림자는 pdf.js 불가 → PDFium 필수) */
async function renderPageToPngPdfiumExact(pdfPath, zoomFactor = 1.5) {
    const { width: pageW, height: pageH } = await getPageVisualSizePt(pdfPath);
    const scale = Math.max(0.75, Math.min(zoomFactor || 1.5, 2.5));
    let winW = Math.max(64, Math.min(Math.round(pageW * scale), 4096));
    let winH = Math.max(64, Math.min(Math.round(winW * (pageH / pageW)), 4096));
    if (winH > 4096) {
        winH = 4096;
        winW = Math.max(64, Math.round(winH * (pageW / pageH)));
    }

    const hiddenWin = new BrowserWindow({
        show: false,
        width: winW,
        height: winH,
        backgroundColor: '#ffffff',
        webPreferences: { plugins: true, offscreen: false, backgroundThrottling: false }
    });

    const hideUiCss = `
        html, body { margin:0!important; padding:0!important; overflow:hidden!important; background:#ffffff!important; width:100%!important; height:100%!important; }
        embed, iframe { display:block!important; width:100%!important; height:100%!important; border:none!important; overflow:hidden!important; background:#ffffff!important; }
        ::-webkit-scrollbar { display:none!important; width:0!important; height:0!important; }
    `;

    try {
        hiddenWin.webContents.on('did-finish-load', () => {
            hiddenWin.webContents.insertCSS(hideUiCss);
        });
        const fileUrl = `file:///${pdfPath.replace(/\\/g, '/')}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`;
        await hiddenWin.loadURL(fileUrl);
        await hiddenWin.webContents.insertCSS(hideUiCss);
        await hiddenWin.webContents.setZoomFactor(1);

        const embedReady = await hiddenWin.webContents.executeJavaScript(`(() => new Promise((resolve) => {
            let n = 0;
            const t = setInterval(() => {
                const el = document.querySelector('embed') || document.querySelector('iframe');
                if (el && el.offsetWidth > 8 && el.offsetHeight > 8) { clearInterval(t); resolve(true); return; }
                if (++n > 80) { clearInterval(t); resolve(false); }
            }, 100);
        }))()`);
        if (!embedReady) return { success: false, error: 'PDF embed not ready' };
        await new Promise((r) => setTimeout(r, 2000));

        // 1) capturePage
        try {
            const image = await hiddenWin.webContents.capturePage();
            const size = image.getSize();
            const result = { success: true, buffer: image.toPNG(), pixelWidth: size.width, pixelHeight: size.height, engine: 'pdfium-exact' };
            if (await validatePreviewPngResult(result)) return result;
        } catch (capErr) {
            console.warn('[Preview] capturePage failed:', capErr.message);
        }

        // 2) CDP 스크린샷
        try {
            const cdp = await captureViaCDP(hiddenWin.webContents, winW, winH);
            const result = { success: true, buffer: cdp.buffer, pixelWidth: cdp.pixelWidth, pixelHeight: cdp.pixelHeight, engine: 'pdfium-cdp' };
            if (await validatePreviewPngResult(result)) return result;
        } catch (cdpErr) {
            console.warn('[Preview] CDP capture failed:', cdpErr.message);
        }

        return { success: false, error: 'PDFium capture empty or invalid' };
    } catch (e) {
        return { success: false, error: e.message };
    } finally {
        if (!hiddenWin.isDestroyed()) hiddenWin.destroy();
    }
}

// pdf.js rasterizer — 폴백 (SMask·그림자가 회색 박스로 나올 수 있음)
async function renderPageToPngPdfjs(tempExtractPath, zoomFactor = 1.5) {
    if (!rasterizerWindow || rasterizerWindow.isDestroyed()) {
        throw new Error('Rasterizer window not ready');
    }

    const jobId = `prev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
        const timeoutId = setTimeout(() => {
            ipcMain.removeListener(`preview-render-complete-${jobId}`, handler);
            resolve({ success: false, error: 'Preview render timeout' });
        }, 120000);

        const handler = (event, res) => {
            clearTimeout(timeoutId);
            ipcMain.removeListener(`preview-render-complete-${jobId}`, handler);
            resolve({ ...res, engine: 'pdfjs' });
        };
        ipcMain.once(`preview-render-complete-${jobId}`, handler);

        rasterizerWindow.webContents.send('render-preview-page', {
            jobId,
            pdfPath: tempExtractPath,
            pageIndex: 1,
            scale: zoomFactor
        });
    });
}

// [Helper] 미리보기 PNG — PDFium WASM(정확 크기+SMask) → Chromium PDFium → pdf.js
async function renderPageToPng(inputPath, pageIndex, zoomFactor = 1.5, forcePdfjs = false) {
    const tempExtractPath = await extractSinglePagePdf(inputPath, pageIndex);
    let printedPath = null;
    try {
        if (!forcePdfjs) {
            // 1) PDFium WASM — CropBox×scale 정확 픽셀, letterbox·pdf.js SMask 없음
            try {
                const wasmRes = await renderPdfPageToPng(tempExtractPath, zoomFactor);
                if (await validatePreviewPngResult(wasmRes)) return wasmRes;
                console.warn('[Preview] PDFium WASM invalid or blank');
            } catch (wasmErr) {
                console.warn('[Preview] PDFium WASM failed:', wasmErr.message);
            }

            // 2) Chromium PDFium 캡처 (폴백)
            let pdfiumRes = await renderPageToPngPdfiumExact(tempExtractPath, zoomFactor);
            if (await validatePreviewPngResult(pdfiumRes)) {
                pdfiumRes.engine = 'pdfium-exact';
                return pdfiumRes;
            }
            console.warn('[Preview] PDFium browser capture failed:', pdfiumRes.error);

            // 3) printToPDF 합성 후 PDFium
            const printRes = await printExtractedPageToPdf(tempExtractPath);
            if (printRes.success) {
                printedPath = printRes.path;
                try {
                    const wasmPrinted = await renderPdfPageToPng(printedPath, zoomFactor);
                    if (await validatePreviewPngResult(wasmPrinted)) {
                        wasmPrinted.engine = 'print+pdfium-wasm';
                        return wasmPrinted;
                    }
                } catch (_) {}
                pdfiumRes = await renderPageToPngPdfiumExact(printedPath, zoomFactor);
                if (await validatePreviewPngResult(pdfiumRes)) {
                    pdfiumRes.engine = 'print+pdfium';
                    return pdfiumRes;
                }
            }
        }

        // 4) pdf.js — SMask·그림자 회색 박스 가능 (최후 폴백)
        const jsRes = await renderPageToPngPdfjs(tempExtractPath, zoomFactor);
        if (await validatePreviewPngResult(jsRes)) {
            jsRes.engine = 'pdfjs-fallback';
            return jsRes;
        }
        return jsRes.success ? jsRes : { success: false, error: jsRes.error || 'Preview render failed' };
    } finally {
        try { fs.unlinkSync(tempExtractPath); } catch (_) {}
        if (printedPath) try { fs.unlinkSync(printedPath); } catch (_) {}
    }
}

ipcMain.handle('render-page-preview-png', async (event, { filePath, pageIndex, zoomFactor, preferPdfium }) => {
    try {
        const safePath = await ensureSafePath(filePath);
        const result = await renderPageToPng(safePath, pageIndex, zoomFactor || 1.5, preferPdfium === false);
        if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (_) {} }
        return result;
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('rescue-pdf-page', async (event, filePath, pageIndex) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    const TEMP_EXTRACT = path.join(TEMP_DIR, `rescue_extract_${Date.now()}.pdf`);
    
    try {
        const safePath = await ensureSafePath(filePath);
        
        // 1. QPDF로 해당 페이지만 단독 추출
        await new Promise((res, rej) => {
            execFile(qpdfPath, ['--empty', '--pages', safePath, String(pageIndex), '--', TEMP_EXTRACT], { maxBuffer: 100 * 1024 * 1024 }, (err) => {
                if (err && err.code !== 1) return rej(err);
                res();
            });
        });

        const win = new BrowserWindow({ 
            show: false, 
            width: 1200, height: 1600, 
            backgroundColor: '#ffffff',
            webPreferences: { 
                plugins: true,
                offscreen: true
            } 
        });

        win.webContents.on('did-finish-load', () => {
            win.webContents.insertCSS('body { background-color: white !important; }');
        });

        await win.loadURL(`file://${TEMP_EXTRACT.replace(/\\/g, '/')}#toolbar=0&navpanes=0&scrollbar=0`);
        
        const result = await new Promise((resolve) => {
            setTimeout(async () => {
                try {
                    if (win.isDestroyed()) return resolve({ success: false, error: "Window destroyed" });
                    
                    const pdfBuffer = await win.webContents.printToPDF({
                        printBackground: true,
                        margins: { marginType: 'none' },
                        pageRanges: '1'
                    });
                    
                    win.destroy();
                    resolve({ success: true, buffer: pdfBuffer });
                } catch (e) {
                    if (!win.isDestroyed()) win.destroy();
                    resolve({ success: false, error: e.message });
                }
            }, 3000); 
        });

        // 청소
        try { fs.unlinkSync(TEMP_EXTRACT); } catch(e){}
        if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch(e){} }

        return result;
    } catch (e) { 
        if (fs.existsSync(TEMP_EXTRACT)) { try { fs.unlinkSync(TEMP_EXTRACT); } catch(e){} }
        return { success: false, error: e.message }; 
    }
});

ipcMain.handle('scan-target-directory', async () => { foundFilesMap.clear(); if (fs.existsSync(TARGET_ROOT)) { scanDirectoryRecursively(TARGET_ROOT); return { success: true, count: foundFilesMap.size, root: TARGET_ROOT }; } return { success: false, error: 'Target directory not found' }; });

ipcMain.handle('scan-user-fonts', async () => {
    try {
        if (!fs.existsSync(USER_FONTS_DIR)) return { success: true, fonts: [] };
        const files = await fs.promises.readdir(USER_FONTS_DIR);
        const fontFiles = files.filter(f => f.toLowerCase().endsWith('.ttf') || f.toLowerCase().endsWith('.otf'));
        const fonts = await Promise.all(fontFiles.map(async f => {
            const fullPath = path.join(USER_FONTS_DIR, f);
            const buffer = await fs.promises.readFile(fullPath);
            return {
                name: path.basename(f, path.extname(f)),
                fileName: f,
                path: fullPath,
                data: buffer
            };
        }));
        return { success: true, fonts };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('add-user-fonts', async () => {
    try {
        const winFontsPath = process.env.WINDIR ? path.join(process.env.WINDIR, 'Fonts') : 'C:\\Windows\\Fonts';
        const options = {
            title: '추가할 폰트 파일 선택',
            defaultPath: winFontsPath,
            filters: [
                { name: '모든 파일', extensions: ['*'] },
                { name: '폰트 파일', extensions: ['ttf', 'otf', 'ttc'] }
            ],
            properties: ['openFile', 'multiSelections', 'noResolveAliases']
        };
        const result = await dialog.showOpenDialog(options);
        if (result.canceled) return { success: false, cancelled: true };
        if (!fs.existsSync(USER_FONTS_DIR)) fs.mkdirSync(USER_FONTS_DIR, { recursive: true });
        const addedFiles = [];
        for (const filePath of result.filePaths) {
            try {
                const fileName = path.basename(filePath);
                const destPath = path.join(USER_FONTS_DIR, fileName);
                await fs.promises.copyFile(filePath, destPath);
                addedFiles.push(fileName);
            } catch (copyErr) { console.error(copyErr); }
        }
        return { success: true, addedCount: addedFiles.length };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('add-user-fonts-by-paths', async (event, filePaths) => {
    try {
        if (!Array.isArray(filePaths)) return { success: false, error: 'Invalid input' };
        if (!fs.existsSync(USER_FONTS_DIR)) fs.mkdirSync(USER_FONTS_DIR, { recursive: true });
        const addedFiles = [];
        for (const filePath of filePaths) {
            const ext = path.extname(filePath).toLowerCase();
            if (['.ttf', '.otf', '.ttc'].includes(ext)) {
                const fileName = path.basename(filePath);
                const destPath = path.join(USER_FONTS_DIR, fileName);
                await fs.promises.copyFile(filePath, destPath);
                addedFiles.push(fileName);
            }
        }
        return { success: true, addedCount: addedFiles.length };
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('open-fonts-folder', async () => {
    try {
        const winFontsPath = process.env.WINDIR ? path.join(process.env.WINDIR, 'Fonts') : 'C:\\Windows\\Fonts';
        await shell.openPath(winFontsPath);
        return { success: true };
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('delete-user-fonts', async (event, fileNames) => {
    try {
        if (!Array.isArray(fileNames)) return { success: false, error: 'Invalid input' };
        let deletedCount = 0;
        for (const fileName of fileNames) {
            // [SECURITY] 파일명 세정화 적용
            const cleanName = sanitizeFileName(fileName);
            if (!cleanName) continue;

            const fullPath = path.join(USER_FONTS_DIR, cleanName);
            if (fs.existsSync(fullPath)) { 
                await fs.promises.unlink(fullPath); 
                deletedCount++; 
            }
        }
        return { success: true, deletedCount };
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('load-dev-asset', async (event, { type, fileName }) => {
    const cleanName = sanitizeFileName(fileName);
    if (!cleanName) return { success: false, error: 'Invalid file name' };

    if (type === 'bin') {
        const sourcePath = foundFilesMap.get(fileName.toLowerCase());
        if (sourcePath) {
            const destPath = path.join(BIN_DIR, fileName);
            fs.copyFileSync(sourcePath, destPath);
            return { success: true, buffer: fs.readFileSync(destPath) };
        }
    }
    const filePath = foundFilesMap.get(fileName.toLowerCase());
    if (filePath) {
        try { return { success: true, buffer: await fs.promises.readFile(filePath), fullPath: filePath }; }
        catch (e) { return { success: false, error: e.message }; }
    }
    return { success: false, error: 'File not found' };
});

ipcMain.handle('deploy-native-engine', async (event, { id, fileName, buffer }) => {
    try {
        const destPath = path.join(BIN_DIR, fileName);
        fs.writeFileSync(destPath, Buffer.from(buffer));
        return { success: true };
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('check-native-engine', async () => {
    const required = ['EzImpoEngine.exe', 'qpdf.exe', 'fix-qdf.exe', 'qpdf30.dll', 'zlib-flate.exe'];
    const missing = [];
    for (const f of required) {
        if (!resolveBinaryPath(f)) {
            if (f === 'qpdf30.dll') { if (!resolveBinaryPath('qpdf29.dll')) missing.push(f); }
            else missing.push(f);
        }
    }
    return { success: missing.length === 0, missing };
});

ipcMain.handle('test-native-engine', async (event, exeName) => {
    try {
        const targetExe = resolveBinaryPath(exeName);
        if (!targetExe) return { success: false, error: 'Executable not found on disk' };
        return new Promise((resolve) => {
            execFile(targetExe, [], { windowsHide: true }, (error, stdout, stderr) => {
                resolve({ success: true, output: stdout || stderr, path: targetExe });
            });
        });
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('open-path', async (event, filePath) => {
    try {
        if (!filePath || typeof filePath !== 'string') return { success: false, error: 'Invalid path' };
        // [SECURITY] 공용 문서, 바탕화면, 앱 데이터 등 허용된 범위 내인지 체크 (최소한의 기본 경로 확인)
        const isSafe = filePath.includes(app.getPath('userData')) || filePath.includes(os.homedir());
        if (!isSafe) {
            console.warn("[Security] open-path blocked for untrusted location:", filePath);
            return { success: false, error: '허용되지 않은 경로입니다.' };
        }

        if (fs.existsSync(filePath)) { shell.showItemInFolder(filePath); return { success: true }; }
        return { success: false, error: 'File not found' };
    } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('open-file', async (event, filePath) => {
    try {
        if (!filePath || typeof filePath !== 'string') return { success: false, error: 'Invalid path' };
        const isSafe = filePath.includes(app.getPath('userData')) || filePath.includes(os.homedir());
        if (!isSafe) {
            console.warn("[Security] open-file blocked for untrusted location:", filePath);
            return { success: false, error: '허용되지 않은 경로입니다.' };
        }

        if (fs.existsSync(filePath)) { await shell.openPath(filePath); return { success: true }; }
        return { success: false, error: 'File not found' };
    } catch (e) { return { success: false, error: e.message }; }
});
ipcMain.handle('check-pdf', async (event, filePath) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) return { success: true, needsRepair: false, hasRotation: false, isLargePage: false };
    
    const safePath = await ensureSafePath(filePath);
    const cwd = path.dirname(qpdfPath);

    return new Promise(resolve => {
        // [ULTRA-SAFE] --show-pages는 상속된(Inherited) 속성(Rotate, MediaBox 등)을 모두 계산해서 출력합니다.
        // JSON 방식보다 상속 문제 해결에 훨씬 강력합니다.
        execFile(qpdfPath, ['--decrypt', '--show-pages', safePath, '--'], { cwd, maxBuffer: 100 * 1024 * 1024, windowsHide: true }, async (error, stdout, stderr) => {
            let hasRotation = false;
            let hasWarnings = false;
            let isLargePage = false;
            let hasComplexTransparency = false;
            let hasNonDefaultCrop = false;
            // [FIX] 종료 코드 1(경고)은 수리가 필요한 상태로 보지 않습니다.
            const isRealError = error && error.code !== 1;
            let needsRepair = isRealError || (stderr && stderr.toLowerCase().includes('error') && !stderr.toLowerCase().includes('warning'));
            let pageCount = 0;

            if (stdout) {
                // [REINFORCED] 전체 출력물을 대상으로 정규표현식 정밀 스캔
                const hasAnyRotation = /rotate\s+([1-9]|-\d)/i.test(stdout);
                const hasAnyOffset = /(mediabox|cropbox|trimbox|bleedbox|artbox)\s+(-?[1-9]|-?0\.[1-9])/i.test(stdout);
                
                // 단순 경고 감지
                hasWarnings = (stderr && stderr.length > 0) || stdout.toLowerCase().includes('warning');

                // 실제 물리적 회전/좌표 문제만 hasRotation으로 판정
                if (hasAnyRotation || hasAnyOffset) {
                    hasRotation = true;
                }

                // 페이지 수 확인
                const pageMatch = stdout.match(/page\s+\d+/g);
                pageCount = pageMatch ? pageMatch.length : 0;
            }

            // [DOUBLE-CHECK] pdf-lib 2차 검사 (회전, 대형 페이지, crop)
            if (pageCount > 0) {
                try {
                    const { PDFDocument: PDFLibDoc } = require('pdf-lib');
                    const fileData = fs.readFileSync(safePath);
                    const pdfDoc = await PDFLibDoc.load(fileData, { ignoreEncryption: true });
                    const pdfPages = pdfDoc.getPages();
                    for (const pg of pdfPages) {
                        if (!hasRotation && pg.getRotation().angle !== 0) hasRotation = true;
                        const mb = pg.getMediaBox();
                        const cb = pg.getCropBox() || mb;
                        if (mb.width > 2000 || mb.height > 2000) isLargePage = true;
                        if (
                            Math.abs(cb.width - mb.width) > 1 ||
                            Math.abs(cb.height - mb.height) > 1 ||
                            Math.abs(cb.x - mb.x) > 1 ||
                            Math.abs(cb.y - mb.y) > 1
                        ) {
                            hasNonDefaultCrop = true;
                        }
                    }
                    const keywords = pdfDoc.getKeywords();
                    if (hasCanonicalMarker(keywords)) {
                        hasRotation = false;
                    }
                } catch (e) {
                    if (!hasRotation) needsRepair = true;
                }
            }

            // 투명도·블렌드·SMask 휴리스틱 (QPDF stdout + 파일 바이너리)
            try {
                const rawScan = fs.readFileSync(safePath);
                const latin = rawScan.toString('latin1');
                if (/\/SMask|\/Mask\b|\/Group\b|\/BM\b|\/Blend|\/Transparency|\/CA\s|\/ca\s/.test(latin)) {
                    hasComplexTransparency = true;
                }
                if (stdout && /\/SMask|\/Group|\/BM/i.test(stdout)) {
                    hasComplexTransparency = true;
                }
            } catch (_) {}

            // 분석 결과가 없거나 에러가 있다면 안전을 위해 수리 필요 판정
            if (pageCount === 0 && !error) needsRepair = true;

            // [CLEANUP] 모든 분석이 끝난 후 파일 삭제 (ENOENT 방지)
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }

            resolve({ 
                success: true, 
                needsRepair, 
                hasRotation, 
                hasWarnings,
                isLargePage,
                hasComplexTransparency,
                hasNonDefaultCrop,
                pages: [] 
            });
        });
    });
});

ipcMain.handle('fix-pdf', async (event, filePath) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) return { success: true, path: filePath };
    
    const safePath = await ensureSafePath(filePath);
    const outPath = path.join(TEMP_DIR, `fixed_${Date.now()}_tmp.pdf`);
    
    return new Promise(resolve => {
        // [FIXED] --replace-input 대신 명시적 출력 경로를 지정하여 원본 파일을 보호합니다.
        execFile(qpdfPath, ['--repair-file', safePath, outPath], { maxBuffer: 100 * 1024 * 1024, windowsHide: true }, (error) => {
             // [FIX] 임시 안전 경로 삭제 (원본이 아닌 경우에만)
             if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }

             if (fs.existsSync(outPath)) {
                 resolve({ success: true, path: outPath });
             } else {
                 resolve({ success: false, error: "Repair failed" });
             }
        });
    });
});

ipcMain.handle('decrypt-pdf', async (event, filePath, password = '') => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) return { success: false, error: "ENGINE_NOT_FOUND" };
    
    const safePath = await ensureSafePath(filePath);
    const cwd = path.dirname(qpdfPath);
    const outPath = path.join(TEMP_DIR, `decrypted_${Date.now()}_tmp.pdf`);

    return new Promise((resolve) => {
        // [LAZY DECRYPT] 
        // 사전 체크 없이 무조건 시도합니다.
        // 비-암호화 파일은 자동으로 통과되어 복사본이 생성됩니다.
        const args = ['--decrypt', `--password=${password}`, safePath, outPath];
        
        execFile(qpdfPath, args, { cwd, maxBuffer: 100 * 1024 * 1024, windowsHide: true }, async (error, stdout, stderr) => {
            // [FIX] 종료 코드 1(경고)도 성공으로 간주
            const isRealError = error && error.code !== 1;
            
            if (!isRealError && fs.existsSync(outPath)) {
                if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
                resolve({ success: true, decrypted: true, path: outPath });
            } else {
                // [AGGRESSIVE FALLBACK 1] PDF-LIB 'Washing' (비실행형 정규화)
                // 사용자가 PDF/X로 저장하면 된다는 힌트를 주었으므로, 구조를 재작성하는 pdf-lib 방식을 시도합니다.
                console.warn("[Decrypt] Normal decrypt failed, attempting PDF-LIB washing...");
                try {
                    const { PDFDocument } = require('pdf-lib');
                    const fileBytes = fs.readFileSync(safePath);
                    const pdfDoc = await PDFDocument.load(fileBytes, { ignoreEncryption: true });
                    const savedBytes = await pdfDoc.save({ useObjectStreams: false });
                    fs.writeFileSync(outPath, savedBytes);
                    
                    if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
                    console.log("[Decrypt] PDF-LIB washing success!");
                    return resolve({ success: true, decrypted: true, path: outPath });
                } catch (libErr) {
                    console.warn("[Decrypt] PDF-LIB washing also failed:", libErr.message);
                }

                // [AGGRESSIVE FALLBACK 2] QPDF Deep Repair
                console.warn("[Decrypt] Attempting QPDF deep repair fallback...");
                const repairPath = path.join(TEMP_DIR, `repair_dec_${Date.now()}.pdf`);
                
                try {
                    await new Promise((res, rej) => {
                        // --empty --pages 방식은 최후의 수단으로 구조를 완전히 재구축합니다.
                        execFile(qpdfPath, ['--empty', '--pages', safePath, '1-z', '--', '--decrypt', repairPath], { maxBuffer: 100 * 1024 * 1024 }, (err) => {
                            if (err && err.code !== 1) return rej(err);
                            res();
                        });
                    });
                    
                    if (fs.existsSync(repairPath)) {
                        if (fs.existsSync(outPath)) { try { fs.unlinkSync(outPath); } catch(e){} }
                        fs.renameSync(repairPath, outPath);
                        if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
                        console.log("[Decrypt] QPDF deep repair success!");
                        return resolve({ success: true, decrypted: true, path: outPath });
                    }
                } catch (repairErr) {
                    console.error("[Decrypt] Aggressive repair also failed:", repairErr.message);
                }

                const errStr = stderr || stdout || "";
                if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
                
                // [CRITICAL] 실제 비밀번호가 필요한 경우에만 특정 에러 코드를 전송
                if (errStr.includes("password required") || errStr.includes("incorrect password")) {
                    resolve({ success: false, error: "PASSWORD_REQUIRED" });
                } else {
                    // 기타 로딩 시의 구조적 오류 등
                    resolve({ success: false, error: "LOAD_FAILED", detail: errStr });
                }
            }
        });
    });
});

ipcMain.handle('save-temp-pdf', async (event, buffer) => {
    try {
        const tempPath = path.join(TEMP_DIR, `temp_${Date.now()}.pdf`);
        await fs.promises.writeFile(tempPath, Buffer.from(buffer));
        lastLoadedFilePath = tempPath; // [SYNC] Update global path tracker
        return { success: true, path: tempPath };
    } catch (e) { return { success: false, error: e.message }; }
});



// [End of Smart Hybrid Flatten Cleanup]

ipcMain.handle('get-pdfjs-paths', async () => {
    try {
        const pdfjsPath = path.join(__dirname, '../node_modules/pdfjs-dist');
        return {
            success: true,
            workerSrc: pathToFileURL(path.join(pdfjsPath, 'build/pdf.worker.min.mjs')).href,
            cMapUrl: pathToFileURL(path.join(pdfjsPath, 'cmaps/')).href,
            standardFontDataUrl: pathToFileURL(path.join(pdfjsPath, 'standard_fonts/')).href
        };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('sanitize-pdf', async (event, filePath) => {
    try {
        const safePath = await ensureSafePath(filePath);
        const outPath = path.join(TEMP_DIR, `sanitized_${Date.now()}_tmp.pdf`);
        const pdfBytes = await fs.promises.readFile(safePath);
        const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
        const savedBytes = await pdfDoc.save(); // [OPTIMIZED] useObjectStreams: false 제거하여 파일 크기 유지
        await fs.promises.writeFile(outPath, savedBytes);

        if (safePath !== filePath) {
            try { await fs.promises.unlink(safePath); } catch (e) { }
        }

        return { success: true, tempPath: outPath };
    } catch (e) {
        console.error(`[Sanitize PDF] Failed in main process for ${filePath}:`, e);
        if (require('fs').existsSync(filePath)) {
            return { success: true, tempPath: filePath };
        }
        return { success: false, error: `파일을 찾을 수 없거나 손상되었습니다: ${e.message}`, code: e.code };
    }
});

ipcMain.handle('merge-pdf-chunks', async (event, chunkPaths, defaultFileName) => { 
    const { filePath } = await dialog.showSaveDialog(mainWindow, { 
        title: 'PDF 저장', 
        defaultPath: defaultFileName, 
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }] 
    }); 
    
    if (!filePath) return { success: false, cancelled: true }; 
    
    let targetPath = filePath; 
    let attempt = 0; 
    const maxAttempts = 20; 
    
    while (true) { 
        try { 
            // [REFINED] Improved merge logic with Unicode, Batching & Safe-RIP support
            await mergePdfFiles(chunkPaths, targetPath, { safeRip: true });
            
            shell.showItemInFolder(targetPath); 
            return { success: true, filePath: targetPath, renamed: attempt > 0 }; 
        } catch (e) { 
            const errStr = e.message || ''; 
            const isLocked = errStr.includes('Permission denied') || errStr.includes('EBUSY') || errStr.includes('파일 열림 오류'); 
            if (isLocked && attempt < maxAttempts) { 
                attempt++; 
                const dir = path.dirname(filePath); 
                const ext = path.extname(filePath); 
                const name = path.basename(filePath, ext); 
                targetPath = path.join(dir, `${name}_${attempt}${ext}`); 
                console.log(`[Auto-Rename] Target locked. Retrying with: ${targetPath}`); 
                continue; 
            } else { 
                return { success: false, error: e.message }; 
            } 
        } 
        break; 
    } 
});

// [UPDATED] create-optimized-pdf accepts pagesToProcess argument
ipcMain.handle('create-optimized-pdf', async (event, { filePath, dpi, quality, pagesToProcess }) => {
    if (dpi === 'original' && !pagesToProcess) return { success: true, path: filePath };
    try {
        const jobId = Date.now().toString();
        const optimizedPath = path.join(TEMP_DIR, `optimized_${jobId}.pdf`);

        // 1. Send Request
        rasterizerWindow.webContents.send('start-optimization-bulk', { jobId, pdfPath: filePath, dpi, quality, tempDir: TEMP_DIR, pagesToProcess });

        // 2. Wait Response with Timeout
        const result = await new Promise((resolve) => {
            let timeoutId;
            const startTime = Date.now();
            const handler = (event, res) => { 
                clearTimeout(timeoutId);
                ipcMain.removeListener(`optimization-progress-${jobId}`, progressHandler);
                const duration = ((Date.now() - startTime) / 1000).toFixed(1);
                console.log(`[Main] Optimization complete for job ${jobId} in ${duration}s. Chunks: ${res.chunkPaths?.length}`);
                resolve(res); 
            };

            const progressHandler = (event, progress) => {
                // Forward progress to all relevant windows
                if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('optimization-progress', progress);
                if (utilityWindow && !utilityWindow.isDestroyed()) utilityWindow.webContents.send('optimization-progress', progress);

                // [WATCHDOG] Reset timeout each time we get progress
                clearTimeout(timeoutId);
                timeoutId = setTimeout(() => {
                    ipcMain.removeListener(`optimization-complete-${jobId}`, handler);
                    ipcMain.removeListener(`optimization-progress-${jobId}`, progressHandler);
                    console.error(`[Main] Optimization WATCHDOG TIMEOUT for job ${jobId} after 300s of inactivity`);
                    resolve({ success: false, error: "이미지 렌더링 시간 초과: 프로그램 메모리가 부족하거나 페이지가 너무 복잡합니다. 해상도를 낮추거나 여백/도련 설정을 확인해주세요." });
                }, 300000); // 5 minutes from LAST progress
            };
            
            // [FIX] 300dpi 대용량 처리 지원: 기본 타임아웃 20분(1,200,000ms)으로 연장
            timeoutId = setTimeout(() => {
                ipcMain.removeListener(`optimization-complete-${jobId}`, handler);
                ipcMain.removeListener(`optimization-progress-${jobId}`, progressHandler);
                console.error(`[Main] Optimization GLOBAL TIMEOUT for job ${jobId} after 1200s`);
                resolve({ success: false, error: "이미지 렌더링 시간 초과: 프로그램 메모리가 부족하거나 작업량이 너무 많습니다. 해상도를 낮추거나 여백/도련 설정을 확인해주세요." });
            }, 1200000);

            ipcMain.once(`optimization-complete-${jobId}`, handler);
            ipcMain.on(`optimization-progress-${jobId}`, progressHandler);
        });

        if (result.success && result.chunkPaths.length > 0) {
            // result.chunkPaths can be objects or strings. Normalize to strings for full merge.
            // If pagesToProcess was used, the caller handles merging. 
            // But if this function is called directly for FULL optimization, we merge all chunks here.
            const paths = result.chunkPaths.map(c => (typeof c === 'string' ? c : c.path));
            await mergePdfFiles(paths, optimizedPath);
            return { success: true, path: optimizedPath };
        } else {
            return { success: false, error: result.error || "Optimization failed" };
        }
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('perform-preflight-scan', async (event, filePath) => {
    // [STABILITY] 초기화 시점에 못 찾았더라도, 실행 시점에 한 번 더 검색 시도 (안정성 강화)
    if (!pdfInspector || !pdfInspector.qpdfPath) {
        const qpath = resolveBinaryPath('qpdf.exe');
        if (qpath) {
            pdfInspector = new PdfInspector(qpath);
        }
    }
    return await pdfInspector.scan(filePath);
});


ipcMain.on('window-minimize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.minimize();
});
ipcMain.on('window-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) {
        if (win.isMaximized()) win.unmaximize();
        else win.maximize();
    }
});
ipcMain.on('window-close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win === mainWindow) app.quit();
    else if (win) win.close();
});
ipcMain.on('clear-temp-files', () => { try { if (fs.existsSync(TEMP_DIR)) { fs.readdirSync(TEMP_DIR).forEach(f => { try { fs.unlinkSync(path.join(TEMP_DIR, f)); } catch (e) { } }); } } catch (e) { } });

// [NEW] PDF 유틸리티 전용: 폴더 열기 핸들러
ipcMain.handle('open-folder', async (event, { folderPath }) => {
    try {
        if (!fs.existsSync(folderPath)) {
            // 폴더가 없으면 생성 시도
            fs.mkdirSync(folderPath, { recursive: true });
        }
        await shell.openPath(folderPath);
        return { success: true };
    } catch (e) {
        console.error("[OpenFolder] Failed:", e);
        return { success: false, error: e.message };
    }
});

// [NEW] PDF 유틸리티 전용: 파일 저장 및 즉시 열기
ipcMain.handle('save-pdf-and-open', async (event, { pdfData, fileName }) => {
    try {
        const desktopPath = path.join(os.homedir(), 'Desktop', 'EzImpo_Output');
        if (!fs.existsSync(desktopPath)) fs.mkdirSync(desktopPath, { recursive: true });
        
        const safeName = fileName.replace(/[\\\/]/g, '_');
        const outputPath = path.join(desktopPath, `${Date.now()}_${safeName}`);
        
        await fs.promises.writeFile(outputPath, Buffer.from(pdfData));
        await shell.showItemInFolder(outputPath); // 파일 선택 상태로 폴더 열기
        
        return { success: true, path: outputPath };
    } catch (e) {
        console.error("[SaveAndOpen] Failed:", e);
        return { success: false, error: e.message };
    }
});

ipcMain.handle('check-utility-binaries', async () => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    const enginePath = resolveBinaryPath('EzImpoEngine.exe');
    return {
        qpdf: !!qpdfPath,
        engine: !!enginePath,
        qpdfPath,
        enginePath
    };
});
