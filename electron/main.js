delete process.env.ELECTRON_RUN_AS_NODE;
const electron = require('electron');
const { app, BrowserWindow, ipcMain, screen, shell, dialog, protocol, net } = electron;
const path = require('path');
const fs = require('fs');
const { exec, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { PDFDocument, rgb, degrees, PDFName } = require('pdf-lib');
const chokidar = require('chokidar');
const { normalizePdf } = require('../pdfNormalizer_standalone');
const { registerPdfUtilityHandlers } = require('./pdfUtilityHandlers');

/** 
 * [SECURITY] Obfuscated Handshake Token Generator
 * 문자열 검색을 통한 토큰 유출을 방지하기 위해 분할 생성합니다.
 */
const _getHk = () => {
    const p1 = "EzImpo_Secure";
    const p2 = "Handshake";
    const p3 = "Token_v3_X9Z";
    return `${p1}_${p2}_${p3}`;
};
const SECURE_TOKEN = _getHk();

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

app.commandLine.appendSwitch('js-flags', '--max-old-space-size=16384');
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

const initDirs = () => {
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
    if (!fs.existsSync(BIN_DIR)) fs.mkdirSync(BIN_DIR, { recursive: true });
    if (!fs.existsSync(USER_FONTS_DIR)) {
        try {
            fs.mkdirSync(USER_FONTS_DIR, { recursive: true });
            console.log("[Fonts] User fonts directory created at:", USER_FONTS_DIR);
        } catch (e) { console.error("[Fonts] Failed to create user fonts dir:", e); }
    }
};

const cleanupTempDir = () => {
    try {
        if (fs.existsSync(TEMP_DIR)) {
            const entries = fs.readdirSync(TEMP_DIR);
            for (const entry of entries) {
                try {
                    const entryPath = path.join(TEMP_DIR, entry);
                    if (fs.statSync(entryPath).isFile()) {
                        fs.unlinkSync(entryPath);
                    }
                } catch (e) {
                    // ignore locked files
                }
            }
            console.log("[Cleanup] Temp directory cleared.");
        }
    } catch (e) {
        console.warn("[Cleanup] Failed to clean temp dir:", e);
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
    
    // [SECURITY] 배포 환경 리소스를 최우선으로 확인하여 외부 바이너리 주입 방지
    const resourcePath = path.join(process.resourcesPath, 'bin', fileName);
    if (fs.existsSync(resourcePath)) return resourcePath;

    const userDataPath = path.join(BIN_DIR, fileName);
    if (fs.existsSync(userDataPath)) return userDataPath;
    return null;
};

// Initialize PDF Inspector with resolved path
pdfInspector = new PdfInspector(resolveBinaryPath('qpdf.exe'));

/**
 * [NEW] 비-ASCII(한글 등) 경로가 외부 실행파일에서 문제를 일으키지 않도록
 * 안전한 임시 경로(ASCII)로 복사하고 해당 경로를 반환합니다.
 */
/**
 * [SECURITY] 파일명에서 경로 탐색 문자 및 위험한 문자를 제거합니다.
 */
const sanitizeFileName = (name) => {
    if (typeof name !== 'string') return '';
    // 경로 구분자(\, /), 널 문자(\0), 맨 앞의 점(.) 등을 제거하여 상위 디렉토리 접근 차단
    return name.replace(/[\\\/]/g, '').replace(/\0/g, '').replace(/^\.+/g, '');
};

const ensureSafePath = async (filePath) => {
    if (!filePath) return filePath;
    const isOnlyAscii = /^[\x00-\x7F]*$/.test(filePath);
    if (isOnlyAscii) return filePath;

    try {
        const ext = path.extname(filePath);
        const safeName = `tmp_safe_${Date.now()}_${Math.random().toString(36).substring(7)}${ext}`;
        const safePath = path.join(TEMP_DIR, safeName);

        await fs.promises.copyFile(filePath, safePath);
        console.log(`[SafePath] Path converted: ${path.basename(filePath)} -> ${safeName}`);
        return safePath;
    } catch (e) {
        console.error("[SafePath] Failed to create safe copy:", e);
        return filePath; // 실패 시 원본이라도 반환
    }
};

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

    // [NEW] PDF 유틸리티 핸들러 등록
    registerPdfUtilityHandlers(mainWindow, TEMP_DIR);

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
        show: false, width: 200, height: 200,
        webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, offscreen: true }
    });

    // [SECURITY] Prevent rasterizer from navigating away or opening windows
    rasterizerWindow.webContents.on('will-navigate', (event) => {
        event.preventDefault();
    });
    rasterizerWindow.webContents.setWindowOpenHandler(() => {
        return { action: 'deny' };
    });

    rasterizerWindow.loadFile(path.join(app.getAppPath(), 'electron', 'rasterizer.html'));
}

let utilityWindow = null;
ipcMain.on('open-pdf-utility', (event, initialTab) => {
    if (utilityWindow) {
        utilityWindow.focus();
        return;
    }

    // [NEW] 창 크기 저장 및 복원 로직
    const boundsFile = path.join(app.getPath('userData'), 'utility-bounds.json');
    let savedBounds = { width: 1800, height: 1280 };
    
    try {
        if (fs.existsSync(boundsFile)) {
            savedBounds = JSON.parse(fs.readFileSync(boundsFile, 'utf8'));
        }
    } catch (err) {
        console.error('Failed to load utility bounds:', err);
    }

    const mainBounds = mainWindow.getBounds();
    const x = Math.round(mainBounds.x + (mainBounds.width - savedBounds.width) / 2);
    const y = Math.round(mainBounds.y + (mainBounds.height - savedBounds.height) / 2);

    utilityWindow = new BrowserWindow({
        width: savedBounds.width,
        height: savedBounds.height,
        x: x,
        y: y,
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
        resizable: true, // 사용자가 조절 가능하도록 허용
        minWidth: 800,
        minHeight: 600,
        show: false // [NEW] 처음 로딩 시 깜빡임 방지
    });

    // 창 크기 변경 시 저장
    const saveBounds = () => {
        if (!utilityWindow) return;
        const b = utilityWindow.getBounds();
        fs.writeFileSync(boundsFile, JSON.stringify({ width: b.width, height: b.height }));
    };

    utilityWindow.on('resize', saveBounds);
    utilityWindow.on('resized', saveBounds); // Windows에서 크기 조절 완료 시 명시적으로 저장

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

ipcMain.on('send-to-main-window', (event, filePath) => {
    if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('open-external-file', filePath);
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
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }
        const url = commandLine.find(arg => arg.startsWith('ezimpo://'));
        if (url) {
            handleCustomProtocol(url);
        }
    });

    // [SECURITY v3.6.8] File Integrity & Anti-Debugging
    function checkIntegrity() {
        try {
            const enginePath = path.join(engineDir, targetExe);
            if (!fs.existsSync(enginePath)) {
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

    app.whenReady().then(() => {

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

        initDirs();
        cleanupTempDir(); // Clean up on startup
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

const mergePdfFiles = async (inputs, output) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (qpdfPath) {
        const BATCH_SIZE = 50;
        const cwd = path.dirname(qpdfPath);
        const runQpdf = (files, out) => new Promise((resolve, reject) => {
            const args = ['--empty', '--pages', ...files, '--', out];
            execFile(qpdfPath, args, { cwd }, (err, stdout, stderr) => {
                if (err) {
                    const rawError = stderr || stdout || err.message;
                    if (rawError.includes('Permission denied')) {
                        reject(new Error(`[파일 열림 오류]\n저장하려는 파일이 다른 프로그램(PDF 뷰어 등)에서 열려 있습니다.\n파일을 닫고 다시 시도해주세요.\n\n경로: ${out}`));
                    } else {
                        reject(new Error(rawError));
                    }
                }
                else resolve();
            });
        });
        if (inputs.length <= BATCH_SIZE) {
            await runQpdf(inputs, output);
        } else {
            const intermediates = [];
            let batchIdx = 0;
            const files = [...inputs];
            while (files.length > 0) {
                const batch = files.splice(0, BATCH_SIZE);
                const tmpName = path.join(TEMP_DIR, `merge_batch_${Date.now()}_${batchIdx++}.pdf`);
                await runQpdf(batch, tmpName);
                intermediates.push(tmpName);
            }
            await mergePdfFiles(intermediates, output);
            intermediates.forEach(f => { try { fs.unlinkSync(f); } catch (e) { } });
        }
    } else {
        const finalDoc = await PDFDocument.create();
        for (const chunk of inputs) {
            const chunkBytes = await fs.promises.readFile(chunk);
            const chunkDoc = await PDFDocument.load(chunkBytes);
            const copiedPages = await finalDoc.copyPages(chunkDoc, chunkDoc.getPageIndices());
            copiedPages.forEach(p => finalDoc.addPage(p));
        }
        const savedBytes = await finalDoc.save();
        await fs.promises.writeFile(output, savedBytes);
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
        const { data, warnings } = await normalizePdf(buffer);
        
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
        return { success: true, outputPath, warnings };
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

            const safeInputPath = await ensureSafePath(originalFilePath);
            const jobTicket = {
                inputPath: safeInputPath,
                outputPath: outputPath,
                authToken: SECURE_TOKEN, // [SECURITY] 방어 토큰 (은닉됨)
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
                    const slotCenterX = trimBox.x + trimBox.width / 2;
                    const slotCenterY = trimBox.y + trimBox.height / 2;
                    let targetX = contentBox.x;
                    let targetY = contentBox.y;
                    let targetW = contentBox.width;
                    let targetH = contentBox.height;

                    // [FIX] renderer에서 계산해온 finalRotation(자동회전+원본회전+시트회전)을 최우선 적용
                    const effectiveRotation = (rotation !== undefined) ? rotation : (isRotated ? 180 : 0);

                    if (pageNumber && !spreadData) {
                            const item = {
                                ...slot, // [NEW] renderer의 모든 스케일 및 비율 관련 속성 전달
                                // [THE PERFECT LIE] 이미 usePdfExport에서 스왑된 너비/높이가 들어옵니다.
                                // 엔진에게 원본도 이 크기(targetW/H)와 똑같다고 말하여 축소 로직을 회피합니다.
                                originalSize: { width: targetW, height: targetH },
                                scaleX: 1.0, 
                                scaleY: 1.0,
                                
                                sourcePageIndex: pageNumber - 1,
                                SourcePageIndex: pageNumber - 1, // [NEW] 별칭 지원
                                x: targetX,
                                X: targetX, // [NEW] 별칭 지원
                                y: targetY,
                                Y: targetY, // [NEW] 별칭 지원
                                width: targetW,
                                Width: targetW, // [NEW] 별칭 지원
                                height: targetH,
                                Height: targetH, // [NEW] 별칭 지원
                                rotation: effectiveRotation,
                                Rotation: effectiveRotation, // [NEW] 별칭 지원
                                isTwoPageItem: false,
                                IsTwoPageItem: false, // [NEW] 별칭 지원
                                stretch: true, // 무조건 채우기 강제
                            // scaleX/Y가 위에서 오버라이드 됨
                            keepRatio: false,
                            aspectRatioMode: 'None',
                            showCropMarks: false, // [FIX] 개별 아이템의 자동 재단선 방지
                            ShowCropMarks: false  // [FIX] 대문자 버전 지원
                        };
                        if (bleedClipBox) item.clip = { x: bleedClipBox.x, y: bleedClipBox.y, width: bleedClipBox.width, height: bleedClipBox.height };
                        sheet.items.push(item);
                    } else if (spreadData) {
                        const isOriginal = settings && settings.targetDpi === 'original';
                        const slides = spreadData.slides || spreadData.Slides || [];
                        slides.forEach(slide => {
                            // slide property casing normalization
                            const sSourcePage = slide.sourcePage || slide.SourcePage;
                            const sBox = slide.box || slide.Box;
                            const sClipBox = slide.clipBox || slide.ClipBox;
                            const sRotation = slide.rotation !== undefined ? slide.rotation : slide.Rotation;

                            const itemRotation = (sRotation !== undefined) ? sRotation : effectiveRotation;
                            const bw = sBox.width;
                            const bh = sBox.height;

                            const item = {
                                ...slot, // [NEW] renderer의 모든 속성 전달
                                // [THE PERFECT LIE] 원본 크기를 targetW/H와 동일하게 속임
                                originalSize: { width: bw, height: bh },
                                scaleX: 1.0, 
                                scaleY: 1.0,

                                source: isOriginal ? 'pdf' : 'raster', // [FIX] 원본 내보내기 시 벡터 보존
                                sourcePageIndex: sSourcePage - 1,
                                SourcePageIndex: sSourcePage - 1,
                                x: sBox.x,
                                X: sBox.x,
                                y: sBox.y,
                                Y: sBox.y,
                                width: sBox.width,
                                Width: sBox.width,
                                height: sBox.height,
                                Height: sBox.height,
                                rotation: (sRotation !== undefined) ? sRotation : effectiveRotation,
                                Rotation: (sRotation !== undefined) ? sRotation : effectiveRotation, 
                                isTwoPageItem: true,
                                IsTwoPageItem: true,
                                stretch: true, // 무조건 채우기 강제
                                // scaleX/Y가 위에서 오버라이드 됨
                                keepRatio: false,
                                aspectRatioMode: 'None',
                                showCropMarks: false, // [FIX] 개별 아이템의 자동 재단선 방지
                                ShowCropMarks: false  // [FIX] 대문자 버전 지원
                            };
                            let finalClip = null;
                            if (sClipBox && bleedClipBox) {
                                finalClip = getIntersection(sClipBox, bleedClipBox);
                                if (!finalClip) finalClip = { x: 0, y: 0, width: 0, height: 0 };
                            } else if (sClipBox) finalClip = sClipBox;
                            else if (bleedClipBox) finalClip = bleedClipBox;
                            if (finalClip) item.clip = { x: finalClip.x, y: finalClip.y, width: finalClip.width, height: finalClip.height };
                            sheet.items.push(item);
                            if (settings.twoPageBorderEnabled) {
                                const bx = sBox.x;
                                const by = sBox.y;
                                const bw = sBox.width;
                                const bh = sBox.height;
                                const bt = Math.max(0.1, settings.twoPageBorderThickness);
                                const bc = settings.twoPageBorderColor ? { ...settings.twoPageBorderColor } : { c: 0, m: 0, y: 0, k: 100 };
                                const bcStr = `cmyk(${bc.c},${bc.m},${bc.y},${bc.k})`; // [FIX] 엔진 호환을 위한 문자열 형식 추가
                                
                                // [FIX] 2P 외각선: 모서리 빈틈 방지를 위한 '상호 교차(Extended Overlap)' 로직 적용
                                const btPt = bt * 2.8346;
                                const baseMark = { thickness: btPt, Thickness: btPt, color: bc, Color: bcStr };
                                
                                const xCenterL = bx - bt / 2, xCenterR = bx + bw + bt / 2;
                                const yCenterT = by - bt / 2, yCenterB = by + bh + bt / 2;
                                sheet.marks.push({ type: "Line", x1: xCenterL - btPt/2, y1: yCenterT, x2: xCenterR + btPt/2, y2: yCenterT, ...baseMark });
                                sheet.marks.push({ type: "Line", x1: xCenterL - btPt/2, y1: yCenterB, x2: xCenterR + btPt/2, y2: yCenterB, ...baseMark });
                                sheet.marks.push({ type: "Line", x1: xCenterL, y1: yCenterT - btPt/2, x2: xCenterL, y2: yCenterB + btPt/2, ...baseMark });
                                sheet.marks.push({ type: "Line", x1: xCenterR, y1: yCenterT - btPt/2, x2: xCenterR, y2: yCenterB + btPt/2, ...baseMark });
                            }
                        });
                    }

                    // [EZIMPO STANDARD] 렌더러와 동일한 실시간 클리핑(Clipping) 로직 적용
                    const mOff = settings.cropMarkOffset || 3;
                    const mLen = 3;
                    const hGap = settings.gutterHorizontal || 0;
                    const vGap = settings.gutterVertical || 0;
                    const bGap = settings.bindingGutter || 0;

                        if (cropMarkFlags) {
                            const { x, y, width, height } = trimBox;
                            const totalC = slot.totalCols ?? 1;
                            const totalR = slot.totalRows ?? 1;

                            // 상하 재단선 (세로줄)
                            if (cropMarkFlags.top) { 
                                const avail = (slot.distTop !== undefined && slot.distTop !== null) ? (slot.distTop - (mOff * 2)) : mLen;
                                const actLen = Math.max(0, Math.min(mLen, avail));
                                if (actLen > 0) {
                                    sheet.marks.push({ type: "Line", x1: x, y1: y - mOff, x2: x, y2: y - mOff - actLen, X1: x, Y1: y - mOff, X2: x, Y2: y - mOff - actLen, thickness: 0.2, Thickness: 0.2 }); 
                                    sheet.marks.push({ type: "Line", x1: x + width, y1: y - mOff, x2: x + width, y2: y - mOff - actLen, X1: x + width, Y1: y - mOff, X2: x + width, Y2: y - mOff - actLen, thickness: 0.2, Thickness: 0.2 }); 
                                }
                            }
                            if (cropMarkFlags.bottom) { 
                                const avail = (slot.distBottom !== undefined && slot.distBottom !== null) ? (slot.distBottom - (mOff * 2)) : mLen;
                                const actLen = Math.max(0, Math.min(mLen, avail));
                                if (actLen > 0) {
                                    sheet.marks.push({ type: "Line", x1: x, y1: y + height + mOff, x2: x, y2: y + height + mOff + actLen, X1: x, Y1: y + height + mOff, X2: x, Y2: y + height + mOff + actLen, thickness: 0.2, Thickness: 0.2 }); 
                                    sheet.marks.push({ type: "Line", x1: x + width, y1: y + height + mOff, x2: x + width, y2: y + height + mOff + actLen, X1: x + width, Y1: y + height + mOff, X2: x + width, Y2: y + height + mOff + actLen, thickness: 0.2, Thickness: 0.2 }); 
                                }
                            }
                            
                            // 좌우 재단선 (가로줄)
                            if (cropMarkFlags.left) { 
                                const avail = (slot.distLeft !== undefined && slot.distLeft !== null) ? (slot.distLeft - (mOff * 2)) : mLen;
                                const actLen = Math.max(0, Math.min(mLen, avail));
                                if (actLen > 0) {
                                    sheet.marks.push({ type: "Line", x1: x - mOff, y1: y, x2: x - mOff - actLen, y2: y, X1: x - mOff, Y1: y, X2: x - mOff - actLen, Y2: y, thickness: 0.2, Thickness: 0.2 }); 
                                    sheet.marks.push({ type: "Line", x1: x - mOff, y1: y + height, x2: x - mOff - actLen, y2: y + height, X1: x - mOff, Y1: y + height, X2: x - mOff - actLen, Y2: y + height, thickness: 0.2, Thickness: 0.2 }); 
                                }
                            }
                            if (cropMarkFlags.right) { 
                                const avail = (slot.distRight !== undefined && slot.distRight !== null) ? (slot.distRight - (mOff * 2)) : mLen;
                                const actLen = Math.max(0, Math.min(mLen, avail));
                                if (actLen > 0) {
                                    sheet.marks.push({ type: "Line", x1: x + width + mOff, y1: y, x2: x + width + mOff + actLen, y2: y, X1: x + width + mOff, Y1: y, X2: x + width + mOff + actLen, Y2: y, thickness: 0.2, Thickness: 0.2 }); 
                                    sheet.marks.push({ type: "Line", x1: x + width + mOff, y1: y + height, x2: x + width + mOff + actLen, y2: y + height, X1: x + width + mOff, Y1: y + height, X2: x + width + mOff + actLen, Y2: y + height, thickness: 0.2, Thickness: 0.2 }); 
                                }
                            }
                        }
                    if (centerMarkX != null) {
                        const yTop = trimBox.y; const yBottom = trimBox.y + trimBox.height;
                        sheet.marks.push({ type: "Line", x1: centerMarkX, y1: yTop - mOff, x2: centerMarkX, y2: yTop - mOff - mLen, X1: centerMarkX, Y1: yTop - mOff, X2: centerMarkX, Y2: yTop - mOff - mLen, thickness: 0.2, Thickness: 0.2 });
                        sheet.marks.push({ type: "Line", x1: centerMarkX, y1: yBottom + mOff, x2: centerMarkX, y2: yBottom + mOff + mLen, X1: centerMarkX, Y1: yBottom + mOff, X2: centerMarkX, Y2: yBottom + mOff + mLen, thickness: 0.2, Thickness: 0.2 });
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
            await new Promise((resolve, reject) => {
                execFile(targetExe, [ticketPath], { cwd: engineDir }, (error, stdout, stderr) => {
                    if (safeInputPath !== originalFilePath) { try { fs.unlinkSync(safeInputPath); } catch (e) { } }
                    if (error) return reject(new Error(`Engine Error: ${stderr || stdout || error.message}`));
                    if (!fs.existsSync(outputPath)) return reject(new Error("Output missing"));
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
                execFile(qpdfPath, ['--empty', '--pages', safePath, '1-z', '--', '--decrypt', '--linearize', repairPath], (err) => {
                    if (err) return rej(err);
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
            execFile(qpdfPath, ['--show-npages', inputToProcess], (err, stdout) => {
                if (err) return reject(new Error("PDF 페이지 수를 읽을 수 없습니다. 파일이 심각하게 손상되었습니다."));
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
        
        await new Promise((resolve, reject) => {
            // qpdf --empty --pages p1.pdf p2.pdf ... -- out.pdf
            const args = ['--empty', '--pages', ...pageFiles, '--', finalOutputPath];
            execFile(qpdfPath, args, (err) => {
                if (err) return reject(err);
                resolve();
            });
        });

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
                execFile(qpdfPath, ['--empty', '--pages', inputPath, String(pageIndex), '--', tempExtractPath], (err) => {
                    if (err) return rej(err);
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

ipcMain.handle('rescue-pdf-page', async (event, filePath, pageIndex) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    const TEMP_EXTRACT = path.join(TEMP_DIR, `rescue_extract_${Date.now()}.pdf`);
    
    try {
        const safePath = await ensureSafePath(filePath);
        
        // 1. QPDF로 해당 페이지만 단독 추출
        await new Promise((res, rej) => {
            execFile(qpdfPath, ['--empty', '--pages', safePath, String(pageIndex), '--', TEMP_EXTRACT], (err) => {
                if (err) return rej(err);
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
            execFile(targetExe, [], (error, stdout, stderr) => {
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
        // [UPGRADED] JSON 기반 정밀 분석: 회전, 박스 크기, 구조적 무결성을 한 번에 확인
        execFile(qpdfPath, ['--json', '--json-key=pages', safePath], { cwd }, (error, stdout, stderr) => {
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
            
            let hasRotation = false;
            let isLargePage = false;
            let needsRepair = !!error;
            let pages = null; // [FIX] Define in outer scope to avoid ReferenceError

            if (!error && stdout) {
                try {
                    pages = JSON.parse(stdout);
                    
                    // [DEBUG] Raw metadata investigation
                    if (pages && pages.length > 0) {
                        console.log(`[CheckPDF-Raw] First Page Boxes: ${JSON.stringify({
                            rotate: pages[0].rotate,
                            media: pages[0].mediabox,
                            crop: pages[0].cropbox,
                            trim: pages[0].trimbox
                        })}`);
                    }

                    const LARGE_THRESHOLD = 5000; // 약 1.7m (현수막/도면 허용)
                    const OFFSET_THRESHOLD = 0.5; // 0.5pt 이상의 오프셋은 '이동 메타'로 간주

                    if (Array.isArray(pages)) {
                        pages.forEach((pg, idx) => {
                            // 1. 회전 체크
                            if (pg.rotate && pg.rotate !== 0) {
                                console.log(`[CheckPDF] Page ${idx+1}: Rotation detected (${pg.rotate} deg)`);
                                hasRotation = true;
                            }
                            
                            // 2. 모든 박스(Media, Crop, Trim, Art, Bleed) 전수 조사
                            const boxes = [
                                { name: 'mediabox', data: pg.mediabox },
                                { name: 'cropbox', data: pg.cropbox },
                                { name: 'trimbox', data: pg.trimbox },
                                { name: 'artbox', data: pg.artbox },
                                { name: 'bleedbox', data: pg.bleedbox }
                            ];

                            boxes.forEach(b => {
                                if (b.data && Array.isArray(b.data) && b.data.length >= 4) {
                                    const [x, y, x2, y2] = b.data;
                                    
                                    // 오프셋 감지: 원점이 0,0이 아니면 정규화 필요
                                    if (Math.abs(x) > OFFSET_THRESHOLD || Math.abs(y) > OFFSET_THRESHOLD) {
                                        console.log(`[CheckPDF] Page ${idx+1}: Non-zero origin detected in ${b.name} [${x}, ${y}]`);
                                        hasRotation = true; 
                                    }

                                    // 크기 체크 (Large Page)
                                    const width = Math.abs(x2 - x);
                                    const height = Math.abs(y2 - y);
                                    if (width > LARGE_THRESHOLD || height > LARGE_THRESHOLD) {
                                        console.log(`[CheckPDF] Page ${idx+1}: Large page detected (${Math.round(width)}x${Math.round(height)})`);
                                        isLargePage = true;
                                    }
                                }
                            });
                        });
                    }
                } catch (e) {
                    console.error("[CheckPDF] JSON Parse Error:", e);
                    needsRepair = true;
                }
            }

            // [DEBUG] Track last loaded file for sidebar tools
            lastLoadedFilePath = filePath;

            resolve({ 
                success: true, 
                needsRepair, 
                hasRotation, 
                isLargePage,
                pages: pages || []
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
        // [FIX] --repair-file 을 사용하여 손상된 구조를 최대한 복구합니다.
        execFile(qpdfPath, [safePath, '--replace-input', '--repair-file'], (error) => {
             // --replace-input을 사용했으므로 safePath가 수정됨
             if (fs.existsSync(safePath)) {
                 fs.renameSync(safePath, outPath);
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
        
        execFile(qpdfPath, args, { cwd }, (error, stdout, stderr) => {
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
            
            if (!error && fs.existsSync(outPath)) {
                // 성공: 암호가 없거나, 제공된 암호가 맞거나, 암호화되지 않은 경우
                resolve({ success: true, decrypted: true, path: outPath });
            } else {
                const errStr = stderr || stdout || "";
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

ipcMain.handle('merge-pdfs-native', async (event, options) => {
    try {
        const { sequence, targetPath, openFolder } = options;
        if (!sequence || !Array.isArray(sequence)) throw new Error("Invalid sequence data");

        const { PDFDocument, degrees } = require('pdf-lib');
        const mergedPdf = await PDFDocument.create();
        const documentCache = new Map();

        event.sender.send('merge-progress', { status: '페이지 조합 중...', progress: 10 });

        for (let i = 0; i < sequence.length; i++) {
            const item = sequence[i];
            event.sender.send('merge-progress', { 
                status: `진행 중: ${i + 1} / ${sequence.length}`, 
                progress: 10 + (i / sequence.length) * 80 
            });

            if (item.type === 'blank') {
                const mmToUnits = 2.8346;
                const tW = (options.targetWidth || 0) * mmToUnits;
                const tH = (options.targetHeight || 0) * mmToUnits;
                const mTop = (options.marginTop || 0) * mmToUnits;
                const mBottom = (options.marginBottom || 0) * mmToUnits;
                const mLeft = (options.marginLeft || 0) * mmToUnits;
                const mRight = (options.marginRight || 0) * mmToUnits;

                let fW, fH;
                if (tW > 0 && tH > 0) {
                    fW = tW;
                    fH = tH;
                } else {
                    const prevPage = mergedPdf.getPageCount() > 0 ? mergedPdf.getPages()[mergedPdf.getPageCount() - 1] : null;
                    const size = prevPage ? prevPage.getSize() : { width: 595, height: 841 }; // A4 Default
                    fW = size.width + mLeft + mRight;
                    fH = size.height + mTop + mBottom;
                }
                mergedPdf.addPage([fW, fH]);
                continue;
            }

            if (item.type === 'page' && item.path) {
                if (!documentCache.has(item.path)) {
                    const fileBuffer = await fs.promises.readFile(item.path);
                    const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
                    
                    pdf.getPages().forEach((p, idx) => {
                        // 원본 각도를 읽고 0으로 리셋은 하되, 규격(Size)은 건드리지 않습니다.
                        // 나중에 drawPage 시 intrinsicRot를 다시 고려합니다.
                        p.setRotation(degrees(0));
                    });

                    const copied = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                    const embedded = await mergedPdf.embedPages(pdf.getPages());
                    documentCache.set(item.path, { copied, embedded });
                }

                const cached = documentCache.get(item.path);
                if (item.pageIndex >= 0 && item.pageIndex < cached.copied.length) {
                    const sourcePage = cached.copied[item.pageIndex];
                    const emb = cached.embedded[item.pageIndex];
                    
                    // [CRITICAL] 원본의 태생적 회전 각도를 읽습니다.
                    // pdf-lib은 0도로 리셋해도 내부 비트맵은 원본 각도를 기억하므로 이를 명시적으로 합산해야 합니다.
                    const intrinsicRot = sourcePage.getRotation().angle;
                    const userRot = (item.rotation || 0) % 360;
                    const totalRot = (intrinsicRot + userRot) % 360;

                    const isIntrinsicRotated90 = intrinsicRot === 90 || intrinsicRot === 270;
                    const isTotalRotated90 = totalRot === 90 || totalRot === 270;

                    // 시각적 크기는 '원본 고유 각도'가 반영된 상태로 계산합니다.
                    const mediaBox = sourcePage.getMediaBox();
                    const originX = mediaBox.x || 0;
                    const originY = mediaBox.y || 0;
                    const sW = mediaBox.width;  // 물리적 너비
                    const sH = mediaBox.height; // 물리적 높이
                    
                    const visualSW = isIntrinsicRotated90 ? sH : sW;
                    const visualSH = isIntrinsicRotated90 ? sW : sH;

                    if (item.split && item.split !== 'none') {
                        const bleed = (options.centerBleed || 0) * mmToUnits;
                        
                        const drawSplit = (sx, sy, sw, sh) => {
                            let fW = tW > 0 ? tW : sw + mLeft + mRight;
                            let fH = tH > 0 ? tH : sh + mTop + mBottom;
                            const newPage = mergedPdf.addPage([fW, fH]);
                            
                            let scale = 1.0;
                            // [CRITICAL] 최종 합산 각도(totalRot)에 따라 슬롯에 들어갈 내용물의 '보여지는 크기'를 결정합니다.
                            const finalVisibleSW = isTotalRotated90 ? sh : sw;
                            const finalVisibleSH = isTotalRotated90 ? sw : sh;

                            if (tW > 0 && tH > 0 && isAutoScale) {
                                scale = Math.min(tW / finalVisibleSW, tH / finalVisibleSH); 
                            }

                            const scaledContentW = finalVisibleSW * scale;
                            const scaledContentH = finalVisibleSH * scale;

                            const offsetX = tW > 0 ? (tW - scaledContentW) / 2 : mLeft;
                            const offsetY = tH > 0 ? (tH - scaledContentH) / 2 : mBottom;

                            // [FIX] 모든 좌표는 '합산된 최종 각도(totalRot)'를 원점으로 계산합니다.
                            let dx = offsetX - (sx * scale) - (originX * scale);
                            let dy = offsetY - (sy * scale) - (originY * scale);

                            // 최종 합산 각도에 따른 pdf-lib 원점 보정 (내용물 방향 결정)
                            if (totalRot === 90) dx += (sH * scale);
                            else if (totalRot === 180) { dx += (sW * scale); dy += (sH * scale); }
                            else if (totalRot === 270) dy += (sW * scale);

                            newPage.drawPage(emb, { 
                                x: dx, y: dy, 
                                width: sW * scale, height: sH * scale, 
                                rotate: degrees(totalRot) 
                            });
                        };

                        if (item.split === 'horizontal') {
                            const halfH = visualSH / 2;
                            drawSplit(0, halfH - bleed, visualSW, halfH + bleed); // Top
                            drawSplit(0, 0, visualSW, halfH + bleed);             // Bottom
                        } else if (item.split === 'vertical') {
                            const halfW = visualSW / 2;
                            drawSplit(0, 0, halfW + bleed, visualSH);             // Left
                            drawSplit(halfW - bleed, 0, halfW + bleed, visualSH); // Right
                        } else if (item.split === 'saddle') {
                            const halfW = visualSW / 2;
                            drawSplit(halfW - bleed, 0, halfW + bleed, visualSH); // Right
                            drawSplit(0, 0, halfW + bleed, visualSH);             // Left
                        }
                    } else {
                        // NORMAL PAGE (NO SPLIT)
                        let fW = tW > 0 ? tW : visualSW + mLeft + mRight;
                        let fH = tH > 0 ? tH : visualSH + mTop + mBottom;
                        const newPage = mergedPdf.addPage([fW, fH]);

                        // [CRITICAL] 일반 페이지도 최종 합산 각도에 따른 시각적 크기(V-W, V-H)를 계산하여 배율 결정
                        const finalVisibleSW = isTotalRotated90 ? visualSH : visualSW;
                        const finalVisibleSH = isTotalRotated90 ? visualSW : visualSH;

                        let scale = 1.0;
                        if (tW > 0 && tH > 0 && isAutoScale) {
                            scale = Math.min(tW / finalVisibleSW, tH / finalVisibleSH);
                        }

                        const scaledContentW = finalVisibleSW * scale;
                        const scaledContentH = finalVisibleSH * scale;

                        const offsetX = tW > 0 ? (tW - scaledContentW) / 2 : mLeft;
                        const offsetY = tH > 0 ? (tH - scaledContentH) / 2 : mBottom;

                        // [FIX] 최종 합산 각도를 기준으로 모든 좌표 오프셋 결정
                        let dx = offsetX - (originX * scale);
                        let dy = offsetY - (originY * scale);

                        if (totalRot === 90) dx += (sH * scale);
                        else if (totalRot === 180) { dx += (sW * scale); dy += (sH * scale); }
                        else if (totalRot === 270) dy += (sW * scale);

                        newPage.drawPage(emb, { 
                            x: dx, y: dy, 
                            width: sW * scale, height: sH * scale, 
                            rotate: degrees(totalRot) 
                        });
                    }
                }
            }
        }

        const finalBytes = await mergedPdf.save({ useObjectStreams: false });
        let finalPath = targetPath || path.join(TEMP_DIR, `edited_${Date.now()}.pdf`);
        
        // Deduplicate path if exists
        if (fs.existsSync(finalPath)) {
            const dir = path.dirname(finalPath);
            const ext = path.extname(finalPath);
            const base = path.basename(finalPath, ext);
            let attempt = 1;
            while (fs.existsSync(finalPath)) {
                finalPath = path.join(dir, `${base}_(${attempt})${ext}`);
                attempt++;
            }
        }

        await fs.promises.writeFile(finalPath, finalBytes);
        if (openFolder) shell.showItemInFolder(finalPath);
        event.sender.send('merge-progress', { status: '완료!', progress: 100 });
        return { success: true, path: finalPath };
    } catch (e) {
        console.error("Merge Failed:", e);
        return { success: false, error: e.message };
    }
});

// [End of Smart Hybrid Flatten Cleanup]

ipcMain.handle('get-pdfjs-paths', async () => {
    try {
        const pdfjsPath = path.join(__dirname, '../node_modules/pdfjs-dist');
        return {
            success: true,
            workerSrc: pathToFileURL(path.join(pdfjsPath, 'build/pdf.worker.min.js')).href,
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
        const savedBytes = await pdfDoc.save({ useObjectStreams: false });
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

ipcMain.handle('merge-pdf-chunks', async (event, chunkPaths, defaultFileName) => { const { filePath } = await dialog.showSaveDialog(mainWindow, { title: 'PDF 저장', defaultPath: defaultFileName, filters: [{ name: 'PDF Files', extensions: ['pdf'] }] }); if (!filePath) return { success: false, cancelled: true }; let targetPath = filePath; let attempt = 0; const maxAttempts = 20; while (true) { try { await mergePdfFiles(chunkPaths, targetPath); shell.showItemInFolder(targetPath); return { success: true, filePath: targetPath, renamed: attempt > 0 }; } catch (e) { const errStr = e.message || ''; const isLocked = errStr.includes('Permission denied') || errStr.includes('EBUSY') || errStr.includes('파일 열림 오류'); if (isLocked && attempt < maxAttempts) { attempt++; const dir = path.dirname(filePath); const ext = path.extname(filePath); const name = path.basename(filePath, ext); targetPath = path.join(dir, `${name}_${attempt}${ext}`); console.log(`[Auto-Rename] Target locked. Retrying with: ${targetPath}`); continue; } else { return { success: false, error: e.message }; } } break; } });

// [UPDATED] create-optimized-pdf accepts pagesToProcess argument
ipcMain.handle('create-optimized-pdf', async (event, { filePath, dpi, quality, pagesToProcess }) => {
    if (dpi === 'original' && !pagesToProcess) return { success: true, path: filePath };
    try {
        const jobId = Date.now().toString();
        const optimizedPath = path.join(TEMP_DIR, `optimized_${jobId}.pdf`);

        // 1. Send Request
        rasterizerWindow.webContents.send('start-optimization-bulk', { jobId, pdfPath: filePath, dpi, quality, tempDir: TEMP_DIR, pagesToProcess });

        // 2. Wait Response
        const result = await new Promise((resolve) => {
            const handler = (event, res) => { resolve(res); };
            ipcMain.once(`optimization-complete-${jobId}`, handler);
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
