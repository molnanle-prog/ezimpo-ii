delete process.env.ELECTRON_RUN_AS_NODE;
const electron = require('electron');
const { app, BrowserWindow, ipcMain, screen, shell, dialog } = electron;
const path = require('path');
const fs = require('fs');
const { exec, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { PDFDocument, rgb, degrees, PDFName } = require('pdf-lib');
const chokidar = require('chokidar');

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
        // 1. Check project local bin
        const devBinPaths = [
            path.join(process.cwd(), 'electron', 'bin', fileName),
            path.join(process.cwd(), 'public', 'bin', fileName),
            path.join(TARGET_ROOT, 'bin', fileName) // [NEW] Check Desktop public folder for binaries
        ];
        for (const p of devBinPaths) {
            if (fs.existsSync(p)) return p;
        }
    }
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
            sandbox: false,
            webSecurity: false,
            spellcheck: false,
        }
    });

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

    app.whenReady().then(() => {
        initDirs();
        cleanupTempDir(); // Clean up on startup
        createWindows();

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
            ...result.data, // [NEW] 데이터 전체 전달 (pinLen, contact 등 포함)
            status: 'active',
            licenseKey: result.data.key,
            machineId: machineId,
            expiryDate: result.data.expiry
        };
    }
    return { status: 'trial', licenseKey: '', machineId: machineId, company: '', userName: '', contact: '' };
});
ipcMain.handle('license-verify', async (event, { key, company, pin, userName, contact }) => {
    const result = await licenseFactory.activateLicense(key, company, userName, pin, contact);
    if (result.success) {
        const verifyRes = await licenseFactory.verifyLicense();
        if (verifyRes.isValid) return { valid: true, data: verifyRes.data };
    }
    return { valid: false, msg: result.msg || "인증 처리 중 오류가 발생했습니다." };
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

// [NATIVE ENGINE NORMALIZATION]
// [NEW] 원본 PDF의 CMYK 및 벡터 데이터를 보존하며 정규화(0,0 좌표계)를 수행하도록 엔진을 호출합니다.
ipcMain.handle('normalize-pdf-native', async (event, { filePath, options }) => {
    try {
        const exeName = 'EzImpoEngine.exe';
        const targetExe = resolveBinaryPath(exeName);
        if (!targetExe) throw new Error("Native Engine not found");

        const outputPath = path.join(TEMP_DIR, `normalized_${Date.now()}.pdf`);
        const safeInputPath = await ensureSafePath(filePath);

        const jobTicket = {
            mode: "NORMALIZE", // [NEW] 정규화 전전용 모드
            inputPath: safeInputPath,
            outputPath: outputPath,
            authToken: "EzImpo_Secure_Handshake_Token_v3_X9Z",
            preserveCmyk: true,
            outlineFonts: options?.outlineFonts || true, // [NEW] 전문가용 윤곽선 처리 활성화
            coordinateNormalization: true,
            sheets: [] // 정규화 모드에서는 시트 정보 불필요
        };

        const ticketPath = path.join(TEMP_DIR, `normalize_ticket_${Date.now()}.json`);
        await fs.promises.writeFile(ticketPath, JSON.stringify(jobTicket, null, 2), 'utf8');

        return new Promise((resolve, reject) => {
            const engineDir = path.dirname(targetExe);
            execFile(targetExe, [ticketPath], { cwd: engineDir }, (err, stdout, stderr) => {
                if (err) {
                    console.error("[NativeNormalize] Engine Error:", stderr || stdout || err.message);
                    reject(err);
                } else {
                    resolve({ success: true, outputPath });
                }
            });
        });
    } catch (e) {
        console.error("[NativeNormalize] Failed:", e);
        return { success: false, error: e.message };
    }
});

// [NATIVE ENGINE PROCESS]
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
                authToken: "EzImpo_Secure_Handshake_Token_v3_X9Z", // [SECURITY] 방어 토큰
                contentRotation: 0, // [FIX] 개별 아이템에서 이미 계산됨 (중복 방지)
                rotatePage1: false, // [FIX] 프론트엔드(usePdfExport)에서 이미 180도 가산됨 (중복 방지)
                autoRotate: false, // [FIX] 개별 아이템에서 이미 계산됨 (중복 방지)
                impositionMode: settings ? settings.mode : 'STEP_AND_REPEAT',
                showCropMarks: false, // [FIX] 엔진의 자동 재단선을 끄고 JS에서 직접 그린 Marks만 사용
                ShowCropMarks: false, // [FIX] 대문자 버전 지원 (엔진 케이스 대응)
                DrawMarks: false,     // [FIX] 추가적인 재단선 방지 플래그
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
                    const { trimBox, contentBox, pageNumber, rotation, isRotated, twoPageLayout, cropMarkFlags, bleedClipBox, numberingValue, centerMarkX } = slot;
                    const slotCenterX = trimBox.x + trimBox.width / 2;
                    const slotCenterY = trimBox.y + trimBox.height / 2;
                    let targetX = contentBox.x;
                    let targetY = contentBox.y;
                    let targetW = contentBox.width;
                    let targetH = contentBox.height;

                    // [FIX] renderer에서 계산해온 finalRotation(자동회전+원본회전+시트회전)을 최우선 적용
                    const effectiveRotation = (rotation !== undefined) ? rotation : (isRotated ? 180 : 0);

                    if (pageNumber && !twoPageLayout) {
                        const item = {
                            ...slot, // [NEW] renderer의 모든 스케일 및 비율 관련 속성 전달
                            originalSize: slot.originalSize || { width: trimBox.width, height: trimBox.height },
                            scaleX: slot.scaleX,
                            scaleY: slot.scaleY,
                            
                            sourcePageIndex: pageNumber - 1,
                            x: targetX,
                            y: targetY,
                            width: targetW,
                            height: targetH,
                            rotation: effectiveRotation,
                            Rotation: effectiveRotation, // [NEW] 별칭 지원
                            isTwoPageItem: false,
                            stretch: slot.forceStretch || false,
                            // scaleX/Y가 위에서 오버라이드 됨
                            keepRatio: slot.keepRatio !== false,
                            aspectRatioMode: slot.aspectRatioMode || 'Meet',
                            showCropMarks: false, // [FIX] 개별 아이템의 자동 재단선 방지
                            ShowCropMarks: false  // [FIX] 대문자 버전 지원
                        };
                        if (bleedClipBox) item.clip = { x: bleedClipBox.x, y: bleedClipBox.y, width: bleedClipBox.width, height: bleedClipBox.height };
                        sheet.items.push(item);
                    } else if (twoPageLayout) {
                        const isOriginal = settings && settings.targetDpi === 'original';
                        twoPageLayout.slides.forEach(slide => {
                            const item = {
                                ...slot, // [NEW] renderer의 모든 속성 전달
                                originalSize: slot.originalSize || { width: trimBox.width, height: trimBox.height },
                                scaleX: slot.scaleX,
                                scaleY: slot.scaleY,

                                source: isOriginal ? 'pdf' : 'raster', // [FIX] 원본 내보내기 시 벡터 보존
                                sourcePageIndex: slide.sourcePage - 1,
                                x: slide.box.x,
                                y: slide.box.y,
                                width: slide.box.width,
                                height: slide.box.height,
                                rotation: effectiveRotation,
                                Rotation: effectiveRotation, 
                                isTwoPageItem: true,
                                stretch: slot.forceStretch || false,
                                // scaleX/Y가 위에서 오버라이드 됨
                                keepRatio: slot.keepRatio !== false,
                                aspectRatioMode: slot.aspectRatioMode || 'Meet',
                                showCropMarks: false, // [FIX] 개별 아이템의 자동 재단선 방지
                                ShowCropMarks: false  // [FIX] 대문자 버전 지원
                            };
                            let finalClip = null;
                            if (slide.clipBox && bleedClipBox) {
                                finalClip = getIntersection(slide.clipBox, bleedClipBox);
                                if (!finalClip) finalClip = { x: 0, y: 0, width: 0, height: 0 };
                            } else if (slide.clipBox) finalClip = slide.clipBox;
                            else if (bleedClipBox) finalClip = bleedClipBox;
                            if (finalClip) item.clip = { x: finalClip.x, y: finalClip.y, width: finalClip.width, height: finalClip.height };
                            sheet.items.push(item);
                            if (settings.twoPageBorderEnabled) {
                                const bx = slide.box.x;
                                const by = slide.box.y;
                                const bw = slide.box.width;
                                const bh = slide.box.height;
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
                        const { pageNumber, trimBox, contentBox, rotation, isRotated, twoPageLayout } = slot;
                        const effectiveRotation = (rotation !== undefined) ? rotation : (isRotated ? 180 : 0);

                        // [Support 2P Mode] Loop through individual slides if they exist, otherwise use the slot's main page
                        const pagesToRender = twoPageLayout
                            ? twoPageLayout.slides.map(s => ({ pNum: s.sourcePage, box: s.box }))
                            : (pageNumber ? [{ pNum: pageNumber, box: contentBox }] : []);

                        pagesToRender.forEach(({ pNum, box }) => {
                            const logicalIndex = (settings.mode === 'STEP_AND_REPEAT') ? layout.sheetNum : pNum;
                            const startAt = pn.startAtPage || 1;
                            if (logicalIndex >= startAt) {
                                const isExcluded = pn.excludePages.split(',').map(s => parseInt(s.trim())).includes(pNum);
                                if (!isExcluded) {
                                    const startVal = pn.pageStartingNumber || 1;
                                    const displayNum = (logicalIndex - startAt) + startVal;

                                    let formatToUse = pn.format;
                                    if (displayNum % 2 === 0 && pn.formatEven && pn.formatEven.trim() !== '') {
                                        formatToUse = pn.formatEven;
                                    }

                                    const textContent = formatToUse.replace(/{page}/g, displayNum).replace(/{total}/g, settings.sourcePageCount);
                                    const offX = pn.offsetX, offY = pn.offsetY;

                                    // [SYNC] Robust Anchor Mapping: Use box center as pivot, matching PreviewCanvas.tsx logic
                                    const slotRad = (effectiveRotation * Math.PI) / 180;
                                    const boxCenterX = box.x + box.width / 2;
                                    const boxCenterY = box.y + box.height / 2;

                                    // 1. Initial 0-deg position relative to box (image) boundaries
                                    let lx = boxCenterX;
                                    let ly = pn.position.includes('top') ? box.y + offY : box.y + box.height - offY;
                                    let align = 'C';

                                    const isRightPage = pNum % 2 !== 0;
                                    if (pn.position.includes('outside')) {
                                        lx = isRightPage ? box.x + box.width - offX : box.x + offX;
                                        align = isRightPage ? 'R' : 'L';
                                    } else if (pn.position.includes('inside')) {
                                        lx = isRightPage ? box.x + offX : box.x + box.width - offX;
                                        align = isRightPage ? 'L' : 'R';
                                    }

                                    // 2. Rotate the anchor point around the box center
                                    const dx = lx - boxCenterX;
                                    const dy = ly - boxCenterY;
                                    const tx = boxCenterX + dx * Math.cos(slotRad) - dy * Math.sin(slotRad);
                                    const ty = boxCenterY + dx * Math.sin(slotRad) + dy * Math.cos(slotRad);

                                    sheet.texts.push({
                                        content: textContent,
                                        x: tx,
                                        y: ty,
                                        fontSize: pn.fontSize,
                                        fontFamily: pn.fontFamily,
                                        isBold: pn.bold,
                                        color: pn.color === 'black' ? { c: 0, m: 0, y: 0, k: 100 } : (pn.color === 'white' ? { c: 0, m: 0, y: 0, k: 0 } : { c: 0, m: 0, y: 0, k: 50 }),
                                        rotation: effectiveRotation, // Text rotates with content
                                        align: align
                                    });
                                }
                            }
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
                data: buffer // [IMPORTANT] Send buffer for FontFace in renderer
            };
        }));
        return { success: true, fonts };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('add-user-fonts', async () => {
    console.log("[Fonts] add-user-fonts handler started");
    try {
        // [FIX] C:\Windows\Fonts는 특수 폴더이므로 일부 환경에서 파일이 안 보일 수 있음.
        // 모든 파일(*) 필터를 맨 위로 올리고 noResolveAliases 옵션 추가.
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
        
        console.log("[Fonts] Requesting showOpenDialog with All-Files first...");
        const result = await dialog.showOpenDialog(options);
        console.log("[Fonts] showOpenDialog returned. Canceled:", result.canceled);

        if (result.canceled) return { success: false, cancelled: true };

        if (!fs.existsSync(USER_FONTS_DIR)) {
            fs.mkdirSync(USER_FONTS_DIR, { recursive: true });
        }

        const addedFiles = [];
        for (const filePath of result.filePaths) {
            try {
                const fileName = path.basename(filePath);
                const destPath = path.join(USER_FONTS_DIR, fileName);
                console.log(`[Fonts] Copying ${filePath} to ${destPath}`);
                await fs.promises.copyFile(filePath, destPath);
                addedFiles.push(fileName);
            } catch (copyErr) {
                console.error(`[Fonts] Failed to copy ${filePath}:`, copyErr);
            }
        }

        return { success: true, addedCount: addedFiles.length };
    } catch (e) {
        console.error("[Fonts] Error in add-user-fonts handler:", e);
        return { success: false, error: e.message };
    }
});

ipcMain.handle('add-user-fonts-by-paths', async (event, filePaths) => {
    console.log("[Fonts] add-user-fonts-by-paths handler started", filePaths);
    try {
        if (!Array.isArray(filePaths)) return { success: false, error: 'Invalid input' };

        if (!fs.existsSync(USER_FONTS_DIR)) {
            fs.mkdirSync(USER_FONTS_DIR, { recursive: true });
        }

        const addedFiles = [];
        for (const filePath of filePaths) {
            const ext = path.extname(filePath).toLowerCase();
            if (['.ttf', '.otf', '.ttc'].includes(ext)) {
                try {
                    const fileName = path.basename(filePath);
                    const destPath = path.join(USER_FONTS_DIR, fileName);
                    await fs.promises.copyFile(filePath, destPath);
                    addedFiles.push(fileName);
                } catch (copyErr) {
                    console.error(`[Fonts] Failed to copy ${filePath}:`, copyErr);
                }
            }
        }
        return { success: true, addedCount: addedFiles.length };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('open-fonts-folder', async () => {
    try {
        const winFontsPath = process.env.WINDIR ? path.join(process.env.WINDIR, 'Fonts') : 'C:\\Windows\\Fonts';
        console.log("[Fonts] Opening system fonts folder:", winFontsPath);
        // [FIX] shell.openExternal or shell.openPath to open explorer
        await shell.openPath(winFontsPath);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('delete-user-fonts', async (event, fileNames) => {
    try {
        if (!Array.isArray(fileNames)) return { success: false, error: 'Invalid input' };
        
        let deletedCount = 0;
        for (const fileName of fileNames) {
            const fullPath = path.join(USER_FONTS_DIR, fileName);
            if (fs.existsSync(fullPath)) {
                await fs.promises.unlink(fullPath);
                deletedCount++;
            }
        }
        return { success: true, deletedCount };
    } catch (e) {
        return { success: false, error: e.message };
    }
});
ipcMain.handle('load-dev-asset', async (event, { type, fileName }) => { if (type === 'bin') { const sourcePath = foundFilesMap.get(fileName.toLowerCase()); if (sourcePath) { const destPath = path.join(BIN_DIR, fileName); fs.copyFileSync(sourcePath, destPath); return { success: true, buffer: fs.readFileSync(destPath) }; } } const filePath = foundFilesMap.get(fileName.toLowerCase()); if (filePath) { try { return { success: true, buffer: await fs.promises.readFile(filePath), fullPath: filePath }; } catch (e) { return { success: false, error: e.message }; } } return { success: false, error: 'File not found' }; });
ipcMain.handle('deploy-native-engine', async (event, { id, fileName, buffer }) => { try { const destPath = path.join(BIN_DIR, fileName); fs.writeFileSync(destPath, Buffer.from(buffer)); return { success: true }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('check-native-engine', async () => { const required = ['EzImpoEngine.exe', 'qpdf.exe', 'fix-qdf.exe', 'qpdf30.dll', 'zlib-flate.exe']; const missing = []; for (const f of required) { if (!resolveBinaryPath(f)) { if (f === 'qpdf30.dll') { if (!resolveBinaryPath('qpdf29.dll')) missing.push(f); } else { missing.push(f); } } } return { success: missing.length === 0, missing }; });
ipcMain.handle('test-native-engine', async (event, exeName) => { try { const targetExe = resolveBinaryPath(exeName); if (!targetExe) return { success: false, error: 'Executable not found on disk' }; return new Promise((resolve) => { execFile(targetExe, [], (error, stdout, stderr) => { resolve({ success: true, output: stdout || stderr, path: targetExe }); }); }); } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('get-pdfjs-paths', async () => { try { const pdfjsDistDir = path.dirname(require.resolve('pdfjs-dist/package.json')); const workerPath = path.join(pdfjsDistDir, 'legacy', 'build', 'pdf.worker.js'); if (!fs.existsSync(workerPath)) { throw new Error('pdf.worker.js not found in pdfjs-dist package.'); } return { success: true, workerSrc: pathToFileURL(workerPath).href, cMapUrl: pathToFileURL(path.join(pdfjsDistDir, 'cmaps')).href + '/', standardFontDataUrl: pathToFileURL(path.join(pdfjsDistDir, 'standard_fonts')).href + '/' }; } catch (e) { return { success: false, error: e.message }; } });
ipcMain.handle('check-pdf', async (event, filePath) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) return { success: true, needsRepair: false };
    const safePath = await ensureSafePath(filePath);
    const cwd = path.dirname(qpdfPath);
    return new Promise((resolve) => {
        execFile(qpdfPath, ['--check', safePath], { cwd }, (error) => {
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
            // [FIX] qpdf exit code 3은 단순 경고(Warnings)이므로 출력에는 지장이 없는 경우가 많음.
            // exit code 2(Errors)일 때만 실제 결함으로 간주하도록 완화.
            const exitCode = error ? error.code : 0;
            resolve({ success: true, needsRepair: exitCode === 2 });
        });
    });
});
ipcMain.handle('fix-pdf', async (event, filePath) => {
    const fixQdfPath = resolveBinaryPath('fix-qdf.exe');
    const outPath = path.join(TEMP_DIR, `fixed_${path.basename(filePath).replace(/[^\x00-\x7F]/g, 'non_ascii')}`);
    if (!fixQdfPath) return { success: true, path: filePath };
    const safePath = await ensureSafePath(filePath);
    const cwd = path.dirname(fixQdfPath);
    return new Promise((resolve) => {
        execFile(fixQdfPath, [safePath, outPath], { cwd }, (error) => {
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
            resolve({ success: true, path: error ? filePath : outPath });
        });
    });
});
ipcMain.handle('open-path', async (event, filePath) => {
    try {
        const { shell } = require('electron');
        if (fs.existsSync(filePath)) {
            // [FIX] shell.showItemInFolder to open explorer and highlight
            shell.showItemInFolder(filePath);
            return { success: true };
        }
        return { success: false, error: 'File not found' };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

ipcMain.handle('open-file', async (event, filePath) => {
    try {
        const { shell } = require('electron');
        if (fs.existsSync(filePath)) {
            // [NEW] shell.openPath to execute/run the file with default app
            await shell.openPath(filePath);
            return { success: true };
        }
        return { success: false, error: 'File not found' };
    } catch (e) {
        return { success: false, error: e.message };
    }
});
ipcMain.handle('decrypt-pdf', async (event, filePath, password = '') => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) {
        // [FIX] Distinguish between missing engine and encryption
        return { success: false, error: "ENGINE_NOT_FOUND", message: "PDF 처리 엔진(qpdf.exe)을 찾을 수 없습니다." };
    }
    const safePath = await ensureSafePath(filePath);
    const cwd = path.dirname(qpdfPath);
    const isEncrypted = await new Promise(resolve => {
        execFile(qpdfPath, ['--is-encrypted', safePath], { cwd }, (error) => {
            if (!error) resolve(true); else resolve(false);
        });
    });
    if (!isEncrypted) {
        if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
        return { success: true, decrypted: false, path: filePath };
    }
    const outPath = path.join(TEMP_DIR, `decrypted_${Date.now()}_tmp.pdf`);
    return new Promise((resolve) => {
        const args = ['--decrypt', `--password=${password}`, safePath, outPath];
        execFile(qpdfPath, args, { cwd }, (error, stdout, stderr) => {
            if (safePath !== filePath) { try { fs.unlinkSync(safePath); } catch (e) { } }
            if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
                resolve({ success: true, decrypted: true, path: outPath });
            } else {
                console.warn("[Decrypt] QPDF failed:", stderr);
                resolve({ success: false, error: "Decryption failed or password incorrect" });
            }
        });
    });
});
ipcMain.handle('save-temp-pdf', async (event, buffer) => { try { const tempPath = path.join(TEMP_DIR, `corrected_${Date.now()}.pdf`); await fs.promises.writeFile(tempPath, Buffer.from(buffer)); return { success: true, path: tempPath }; } catch (e) { return { success: false, error: e.message }; } });

// [Optimization] Move PDF parsing out of the browser renderer to bypass V8 memory limits for huge files
ipcMain.handle('normalize-pdf-rotation', async (event, filePath) => {
    try {
        const outPath = path.join(TEMP_DIR, `normalized_${Date.now()}.pdf`);
        const pdfBytes = await fs.promises.readFile(filePath);
        const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
        const newDoc = await PDFDocument.create();

        const sourcePages = srcDoc.getPages();

        // [FIX] 빈 페이지(/Contents 없음)가 포함된 경우 embedPages가 실패하는 문제 해결
        const embeddedPages = [];
        for (const page of sourcePages) {
            const hasContents = page.node.get(PDFName.of('Contents')) !== undefined;
            if (hasContents) {
                const [embedded] = await newDoc.embedPages([page]);
                embeddedPages.push(embedded);
            } else {
                embeddedPages.push(null);
            }
        }

        for (let i = 0; i < sourcePages.length; i++) {
            const sourcePage = sourcePages[i];
            const embeddedPage = embeddedPages[i];
            const size = sourcePage.getSize();
            const rotation = sourcePage.getRotation();

            const newPage = newDoc.addPage(
                rotation.angle === 90 || rotation.angle === 270 ? [size.height, size.width] : [size.width, size.height]
            );

            if (embeddedPage) {
                let x = 0;
                let y = 0;
                if (rotation.angle === 90) x = size.width;
                else if (rotation.angle === 180) { x = size.width; y = size.height; }
                else if (rotation.angle === 270) y = size.height;

                newPage.drawPage(embeddedPage, {
                    x,
                    y,
                    rotate: degrees(-rotation.angle),
                });
            }
        }

        const savedBytes = await newDoc.save({ useObjectStreams: false });
        await fs.promises.writeFile(outPath, savedBytes);
        return { success: true, path: outPath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// [Optimization] Offload memory-heavy PDF merging to Node.js backend
ipcMain.handle('merge-pdfs-native', async (event, options) => {
    try {
        const { files, mode, layoutMode, repeatMode, insertBlankPage, blankPageCount, activeTab, splitMode, centerBleed, pageRange, targetPage, insertCount } = options;
        if (!files || files.length === 0) throw new Error("No files provided for merge.");

        const mergedPdf = await PDFDocument.create();
        const loadedPdfs = [];
        const copiedPagesMap = [];
        const embeddedPagesMap = [];

        for (let i = 0; i < files.length; i++) {
            event.sender.send('merge-progress', { status: `${files[i].name} 구조 해석 중... (${i + 1}/${files.length})`, progress: ((i + 1) / files.length) * 20 });

            const fileBuffer = await fs.promises.readFile(files[i].path);
            const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
            loadedPdfs.push(pdf);

            const indices = pdf.getPageIndices();
            const copied = await mergedPdf.copyPages(pdf, indices);
            if (files[i].rotation !== 0) {
                for (const page of copied) {
                    const existing = page.getRotation().angle;
                    page.setRotation(degrees(existing + files[i].rotation));
                }
            }
            copiedPagesMap.push(copied);

            if (layoutMode !== 'default') {
                const embedded = [];
                for (const page of pdf.getPages()) {
                    const hasContents = page.node.get(PDFName.of('Contents')) !== undefined;
                    if (hasContents) {
                        const [emb] = await mergedPdf.embedPages([page]);
                        embedded.push(emb);
                    } else {
                        embedded.push(null);
                    }
                }
                embeddedPagesMap.push(embedded);
            }
        }

        let pendingPage = null;

        const processPage = (fileIndex, pageIndex) => {
            if (layoutMode === 'default') {
                const page = copiedPagesMap[fileIndex][pageIndex];
                mergedPdf.addPage(page);
            } else {
                const emb = embeddedPagesMap[fileIndex][pageIndex];
                const fileInfo = files[fileIndex];
                const sourceDoc = loadedPdfs[fileIndex];
                const userRotation = fileInfo.rotation;

                if (!pendingPage) {
                    pendingPage = { emb, fileIndex, pageIndex, rotation: userRotation, srcPage: sourceDoc.getPages()[pageIndex] };
                } else {
                    const p1 = pendingPage;
                    const p2 = { emb, fileIndex, pageIndex, rotation: userRotation, srcPage: sourceDoc.getPages()[pageIndex] };

                    const getDim = (embObj, rot, srcPage) => {
                        const srcRot = srcPage.getRotation().angle;
                        const totalRot = (srcRot + rot) % 360;
                        const isSideways = totalRot === 90 || totalRot === 270;
                        return {
                            w: isSideways ? embObj.height : embObj.width,
                            h: isSideways ? embObj.width : embObj.height,
                            rot: totalRot
                        };
                    };

                    const d1 = getDim(p1.emb, p1.rotation, p1.srcPage);
                    const d2 = getDim(p2.emb, p2.rotation, p2.srcPage);

                    let canvasW, canvasH;
                    if (layoutMode === 'horizontal') {
                        canvasW = d1.w + d2.w;
                        canvasH = Math.max(d1.h, d2.h);
                    } else { // vertical
                        canvasW = Math.max(d1.w, d2.w);
                        canvasH = d1.h + d2.h;
                    }

                    const page = mergedPdf.addPage([canvasW, canvasH]);

                    const draw = (embObj, d, x, y) => {
                        let drawOpts = { x, y, width: embObj.width, height: embObj.height, rotate: degrees(d.rot) };

                        if (d.rot === 90) {
                            drawOpts.x += d.w;
                        } else if (d.rot === 180) {
                            drawOpts.x += d.w;
                            drawOpts.y += d.h;
                        } else if (d.rot === 270) {
                            drawOpts.y += d.h;
                        }

                        if (layoutMode === 'horizontal') {
                            drawOpts.y += (canvasH - d.h) / 2;
                        } else {
                            drawOpts.x += (canvasW - d.w) / 2;
                        }
                        page.drawPage(embObj, drawOpts);
                    };

                    if (layoutMode === 'horizontal') {
                        draw(p1.emb, d1, 0, 0);
                        draw(p2.emb, d2, d1.w, 0);
                    } else {
                        draw(p2.emb, d2, 0, 0);
                        draw(p1.emb, d1, 0, d2.h);
                    }
                    pendingPage = null;
                }
            }
        };

        const flushPendingPage = () => {
            if (pendingPage) {
                const page = copiedPagesMap[pendingPage.fileIndex][pendingPage.pageIndex];
                mergedPdf.addPage(page);
                pendingPage = null;
            }
        };

        if (activeTab === 'combine' || !activeTab) {
            if (mode === 'merge') {
                for (let i = 0; i < files.length; i++) {
                    event.sender.send('merge-progress', { status: `${files[i].name} 병합 중... (${i + 1}/${files.length})`, progress: 20 + ((i + 1) / files.length) * 80 });
                    const indices = loadedPdfs[i].getPageIndices();

                    for (const idx of indices) {
                        processPage(i, idx);
                    }

                    if (insertBlankPage && i < files.length - 1) {
                        const lastPageSize = copiedPagesMap[i][indices[indices.length - 1]].getSize();
                        if (layoutMode === 'default') {
                            for (let b = 0; b < blankPageCount; b++) mergedPdf.addPage([lastPageSize.width, lastPageSize.height]);
                        } else {
                            flushPendingPage();
                            for (let b = 0; b < blankPageCount; b++) mergedPdf.addPage([lastPageSize.width, lastPageSize.height]);
                        }
                    }
                }
            } else if (mode === 'interleave') {
                if (files.length < 2) throw new Error('교차 병합을 위해서는 최소 2개의 파일이 필요합니다.');

                let maxPages = 0;
                if (repeatMode === 'front') maxPages = loadedPdfs[1].getPageCount();
                else if (repeatMode === 'back') maxPages = loadedPdfs[0].getPageCount();
                else maxPages = Math.max(...loadedPdfs.map(p => p.getPageCount()));

                for (let i = 0; i < maxPages; i++) {
                    event.sender.send('merge-progress', { status: `페이지 교차 병합 중... (${i + 1}/${maxPages})`, progress: 20 + ((i + 1) / maxPages) * 80 });
                    for (let j = 0; j < files.length; j++) {
                        const pageCount = loadedPdfs[j].getPageCount();
                        let sourcePageIndex = i;

                        if (j === 0 && repeatMode === 'front' && pageCount === 1) sourcePageIndex = 0;
                        else if (j === 1 && repeatMode === 'back' && pageCount === 1) sourcePageIndex = 0;

                        if (sourcePageIndex < pageCount) processPage(j, sourcePageIndex);
                    }
                }
            } else if (mode === 'reverse') {
                for (let i = 0; i < files.length; i++) {
                    event.sender.send('merge-progress', { status: `${files[i].name} 역순 처리 중... (${i + 1}/${files.length})`, progress: 20 + ((i + 1) / files.length) * 80 });
                    const indices = loadedPdfs[i].getPageIndices().reverse();
                    for (const idx of indices) processPage(i, idx);
                }
            }
        } else if (activeTab === 'split') {
            const bleedPoints = (centerBleed || 0) * 2.83465;

            for (let i = 0; i < files.length; i++) {
                event.sender.send('merge-progress', { status: `${files[i].name} 나누기 처리 중...`, progress: 20 + ((i + 1) / files.length) * 80 });
                const pdf = loadedPdfs[i];
                const pages = pdf.getPages();

                const embedded = await mergedPdf.embedPages(pages);
                
                for (let pIdx = 0; pIdx < pages.length; pIdx++) {
                    const emb = embedded[pIdx];
                    const { width, height } = pages[pIdx].getSize();
                    
                    if (splitMode === 'vertical') {
                        const halfH = height / 2;
                        const bleed = (options.centerBleed || 0) * 2.8346;

                        // Top Page
                        const pageTop = mergedPdf.addPage([width, halfH + bleed]);
                        pageTop.setMediaBox(0, 0, width, halfH + bleed);
                        pageTop.setCropBox(0, 0, width, halfH + bleed);
                        pageTop.drawPage(emb, { x: 0, y: -(halfH - bleed), width: width, height: height });

                        // Bottom Page
                        const pageBottom = mergedPdf.addPage([width, halfH + bleed]);
                        pageBottom.setMediaBox(0, 0, width, halfH + bleed);
                        pageBottom.setCropBox(0, 0, width, halfH + bleed);
                        pageBottom.drawPage(emb, { x: 0, y: 0, width: width, height: height });
                    } else {
                        const halfW = width / 2;
                        const bleed = (options.centerBleed || 0) * 2.8346;

                        // Left Page
                        const pageLeft = mergedPdf.addPage([halfW + bleed, height]);
                        pageLeft.setMediaBox(0, 0, halfW + bleed, height);
                        pageLeft.setCropBox(0, 0, halfW + bleed, height);
                        pageLeft.drawPage(emb, { x: 0, y: 0, width: width, height: height });

                        // Right Page
                        const pageRight = mergedPdf.addPage([halfW + bleedPoints, height]);
                        pageRight.setMediaBox(0, 0, halfW + bleedPoints, height);
                        pageRight.setCropBox(0, 0, halfW + bleedPoints, height);
                        
                        pageRight.drawPage(emb, { 
                            x: -(halfW - bleedPoints), 
                            y: 0, 
                            width: width, 
                            height: height 
                        });
                    }
                }
            }

            // [Feature] Saddle-Stitch De-imposition Re-ordering Logic
            if (activeTab === 'split' && splitMode === 'saddle') {
                const allSplitPages = mergedPdf.getPages();
                let totalSplit = allSplitPages.length;
                
                // [FIX] Ensure N is a multiple of 4 (Padding with blank pages if needed)
                const remainder = totalSplit % 4;
                if (remainder !== 0) {
                    const paddingCount = 4 - remainder;
                    const lastSize = allSplitPages[totalSplit - 1].getSize();
                    for (let p = 0; p < paddingCount; p++) {
                        mergedPdf.addPage([lastSize.width, lastSize.height]);
                    }
                    totalSplit += paddingCount;
                }

                // Create a new document to hold the sorted results
                const sortedPdf = await PDFDocument.create();
                const S = totalSplit / 4;
                
                // Re-sort based on logical order (1, 2, 3, ...)
                // Logical Page 2i+1, 2i+2 -> allSplitPages[4i+1], allSplitPages[4i+2] (for i=0~S-1)
                // Logical Page N-2i-1, N-2i -> allSplitPages[4i+3], allSplitPages[4i+0] (for i=S-1~0)
                
                const targetIndices = [];
                // Phase 1: Forward (Pages 1, 2, 3, 4, ... up to half)
                for (let i = 0; i < S; i++) {
                    targetIndices.push(4 * i + 1);
                    targetIndices.push(4 * i + 2);
                }
                // Phase 2: Backward (Remaining half from center to ends)
                for (let i = S - 1; i >= 0; i--) {
                    targetIndices.push(4 * i + 3);
                    targetIndices.push(4 * i + 0);
                }

                // Copy pages in the new logical order
                const pagesToCopy = mergedPdf.getPages();
                const copiedPages = await sortedPdf.copyPages(mergedPdf, targetIndices);
                for (const page of copiedPages) {
                    sortedPdf.addPage(page);
                }

                // IMPORTANT: Use the sorted PDF for the final save
                event.sender.send('merge-progress', { status: '파일 저장 중...', progress: 100 });
                const finalBytes = await sortedPdf.save({ useObjectStreams: false });
                
                let finalPath = path.join(TEMP_DIR, `saddle_split_${Date.now()}.pdf`);
                if (options.targetPath) {
                    let targetPath = options.targetPath;
                    const dir = path.dirname(targetPath);
                    const ext = path.extname(targetPath);
                    const base = path.basename(targetPath, ext);
                    let attempt = 0;
                    while (fs.existsSync(targetPath)) {
                        attempt++;
                        targetPath = path.join(dir, `${base}_${attempt}${ext}`);
                    }
                    finalPath = targetPath;
                }

                await fs.promises.writeFile(finalPath, finalBytes);

                if (options.openFolder && fs.existsSync(finalPath)) {
                    shell.showItemInFolder(finalPath);
                }

                return { success: true, path: finalPath };
            }
        } else if (activeTab === 'edit') {
            const parseRanges = (str, max) => {
                const results = new Set();
                if (!str) return results;
                str.split(',').forEach(part => {
                    if (part.includes('-')) {
                        const [start, end] = part.split('-').map(n => parseInt(n.trim()));
                        if (start && end) {
                            for (let i = start; i <= Math.min(end, max); i++) results.add(i - 1);
                        }
                    } else {
                        const val = parseInt(part.trim());
                        if (val) results.add(val - 1);
                    }
                });
                return results;
            };

            for (let i = 0; i < files.length; i++) {
                const pdf = loadedPdfs[i];
                const pageCount = pdf.getPageCount();
                const targetIndices = pageRange ? parseRanges(pageRange, pageCount) : new Set(pdf.getPageIndices());

                const copied = copiedPagesMap[i];
                for (let j = 0; j < pageCount; j++) {
                    // Page selection logic (Only add if pageRange is empty or index is in range)
                    if (!pageRange || targetIndices.has(j)) {
                        mergedPdf.addPage(copied[j]);
                    }
                    
                    // Insert Blank Page at specific position (1-indexed)
                    if (targetPage && j + 1 === targetPage) {
                        const pageSize = copied[j].getSize();
                        for (let b = 0; b < (insertCount || 0); b++) {
                            mergedPdf.addPage([pageSize.width, pageSize.height]);
                        }
                    }
                }
            }
        }

        flushPendingPage();

        event.sender.send('merge-progress', { status: '파일 저장 중...', progress: 100 });
        const pdfBytes = await mergedPdf.save({ useObjectStreams: false });

        let finalPath = path.join(TEMP_DIR, `native_merge_${Date.now()}.pdf`);
        
        if (options.targetPath) {
            let targetPath = options.targetPath;
            const dir = path.dirname(targetPath);
            const ext = path.extname(targetPath);
            const base = path.basename(targetPath, ext);
            
            finalPath = targetPath;
        }

        await fs.promises.writeFile(finalPath, pdfBytes);

        if (options.openFolder && fs.existsSync(finalPath)) {
            shell.showItemInFolder(finalPath);
        }

        return { success: true, path: finalPath };
    } catch (e) {
        console.error("Native Merge Failed:", e);
        return { success: false, error: e.message };
    }
});

// [End of Smart Hybrid Flatten Cleanup]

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
    return await pdfInspector.scan(filePath);
});

// [NEW] QPDF 기반 초고속 네이티브 정규화 (페이지 회전 물리적 고정)
ipcMain.handle('native-normalize-pdf', async (event, { filePath, rotationMap }) => {
    const qpdfPath = resolveBinaryPath('qpdf.exe');
    if (!qpdfPath) return { success: false, error: "QPDF 엔진을 찾을 수 없습니다." };

    const safeInputPath = await ensureSafePath(filePath);
    const outPath = path.join(TEMP_DIR, `native_norm_${Date.now()}.pdf`);
    const cwd = path.dirname(qpdfPath);

    return new Promise((resolve) => {
        // [FIX] 물리적 회전 교정 (Vector-Safe): 
        // QPDF를 사용하여 페이지를 물리적으로 0도로 고정하고 메타데이터를 초기화합니다.
        // 이 과정은 벡터 품질을 100% 유지하면서도 이중 회전 문제를 근본적으로 해결합니다.
        const args = ['--empty', '--pages', safeInputPath, '1-z', '--', '--decrypt', '--linearize', '--object-streams=disable'];
        
        if (rotationMap) {
            Object.entries(rotationMap).forEach(([angle, pages]) => {
                const angleNum = parseInt(angle);
                if (angleNum !== 0 && Array.isArray(pages) && pages.length > 0) {
                    // 회전값을 물리적으로 본문에 박아 0도로 중화시킵니다.
                    args.push(`--rotate=-${angleNum}:${pages.join(',')}`);
                }
            });
        }
        
        args.push(outPath);

        console.log("[NativeNormalize] Running QPDF:", args.join(' '));
        execFile(qpdfPath, args, { cwd }, async (error, stdout, stderr) => {
            if (safeInputPath !== filePath) { try { fs.unlinkSync(safeInputPath); } catch (e) { } }
            
            if (error) {
                console.error("[NativeNormalize] Failed:", stderr || error.message);
                resolve({ success: false, error: stderr || error.message });
            } else if (fs.existsSync(outPath)) {
                // [DEEP METADATA STRIPPING: pdf-lib pass for UI rendering safety]
                try {
                    console.log("[NativeNormalize] Running Deep Metadata Stripping...");
                    const qpdfBytes = await fs.promises.readFile(outPath);
                    const { PDFDocument, PDFName } = require('pdf-lib');
                    
                    const doc = await PDFDocument.load(qpdfBytes, { ignoreEncryption: true });
                    const catalog = doc.catalog;
                    
                    // [EXTREME STRIPPING] 
                    // pdf.js 프리징 및 내보내기 엉킴 방지를 위해 아크로벳/특수 설정 전면 파기
                    const junkKeys = [
                        'StructTreeRoot', 'Metadata', 'PieceInfo', 
                        'ViewerPreferences', 'OCProperties', 'Names', 'Dests', 
                        'Outlines', 'Threads', 'AcroForm', 'OpenAction', 
                        'PageLayout', 'PageMode'
                    ]; 
                    
                    junkKeys.forEach(k => {
                        const key = PDFName.of(k);
                        if (catalog.has(key)) {
                            console.log(`[NativeNormalize] Stripping: ${k}`);
                            catalog.delete(key);
                        }
                    });

                    // [FIX] Force reading direction to L2R if it was specified elsewhere
                    // Many users have issues with R2L (Right-to-Left) metadata causing page swaps.
                    catalog.set(PDFName.of('Direction'), PDFName.of('L2R'));
                    
                    for (const page of doc.getPages()) {
                        page.node.delete(PDFName.of('Annots'));
                        page.node.delete(PDFName.of('StructParents'));
                        page.node.delete(PDFName.of('PieceInfo'));
                    }
                    
                    const cleanBytes = await doc.save({ useObjectStreams: false });
                    await fs.promises.writeFile(outPath, cleanBytes);
                    console.log("[NativeNormalize] Deep Stripping Successful.");
                } catch (cleanErr) {
                    console.error("[NativeNormalize] Deep Stripping Failed, continuing with QPDF output:", cleanErr);
                }

                resolve({ success: true, path: outPath });
            } else {
                resolve({ success: false, error: "출력 파일 생성 실패" });
            }
        });
    });
});

ipcMain.on('window-minimize', () => mainWindow.minimize());
ipcMain.on('window-maximize', () => mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize());
ipcMain.on('window-close', () => app.quit());
ipcMain.on('clear-temp-files', () => { try { if (fs.existsSync(TEMP_DIR)) { fs.readdirSync(TEMP_DIR).forEach(f => { try { fs.unlinkSync(path.join(TEMP_DIR, f)); } catch (e) { } }); } } catch (e) { } });
