const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  arch: process.arch,
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  onWindowStateChange: (callback) => ipcRenderer.on('window-state-change', (_event, value) => callback(value)),

  // Native Engine APIs
  checkNativeEngine: () => ipcRenderer.invoke('check-native-engine'),
  deployNativeEngine: (data) => ipcRenderer.invoke('deploy-native-engine', data),
  testNativeEngine: (exeName) => ipcRenderer.invoke('test-native-engine', exeName),

  // Dev Resource Loader
  scanTargetDirectory: () => ipcRenderer.invoke('scan-target-directory'),
  loadDevAsset: (data) => ipcRenderer.invoke('load-dev-asset', data),
  getPdfjsPaths: () => ipcRenderer.invoke('get-pdfjs-paths'),

  // PDF Operations
  checkPdf: (filePath) => ipcRenderer.invoke('check-pdf', filePath),
  fixPdf: (filePath) => ipcRenderer.invoke('fix-pdf', filePath),
  sanitizePdf: (filePath) => ipcRenderer.invoke('sanitize-pdf', filePath),
  // [NEW] Decrypt PDF (with password support)
  decryptPdf: (filePath, password) => ipcRenderer.invoke('decrypt-pdf', filePath, password),
  // [NEW] Robust Save-As Flattening Utility
  showSaveDialog: (defaultName) => ipcRenderer.invoke('show-save-dialog', defaultName),
  imageToPdfStart: (targetPath) => ipcRenderer.invoke('image-to-pdf-start', targetPath),
  imageToPdfAdd: (sessionId, imgData) => ipcRenderer.invoke('image-to-pdf-add', sessionId, imgData),
  imageToPdfFinalize: (sessionId) => ipcRenderer.invoke('image-to-pdf-finalize', sessionId),
  onFlattenProgress: (callback) => ipcRenderer.on('flatten-progress', (event, data) => callback(data)),
  rescuePdfPage: (filePath, pageIndex) => ipcRenderer.invoke('rescue-pdf-page', filePath, pageIndex),

  readFileBuffer: (filePath) => ipcRenderer.invoke('read-file-buffer', filePath),
  saveTempPdf: (buffer) => ipcRenderer.invoke('save-temp-pdf', buffer),
  normalizePdfStandalone: (data) => ipcRenderer.invoke('normalize-pdf-standalone', data),
  renderPagePreviewPng: (data) => ipcRenderer.invoke('render-page-preview-png', data),
  saveDebugPdf: (data) => ipcRenderer.invoke('save-debug-pdf', data),
  getLastLoadedPath: () => ipcRenderer.invoke('get-last-loaded-path'),
  mergePdfChunks: (chunkPaths, originalFileName, options) => ipcRenderer.invoke('merge-pdf-chunks', chunkPaths, originalFileName, options),

  // [NEW] Native PDF Merge offloading to prevent Renderer OOM
  mergePdfsNative: (options) => ipcRenderer.invoke('merge-pdfs-native', options),
  onMergeProgress: (callback) => ipcRenderer.on('merge-progress', (_event, data) => callback(data)),

  openPath: (filePath) => ipcRenderer.invoke('open-path', filePath),
  openFile: (filePath) => ipcRenderer.invoke('open-file', filePath),
  clearTempFiles: () => ipcRenderer.send('clear-temp-files'),

  // Optimize PDF (Rasterize/Downsample) for Export
  createOptimizedPdf: (filePath, dpi, quality) => ipcRenderer.invoke('create-optimized-pdf', { filePath, dpi, quality }),
  onOptimizationProgress: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('optimization-progress', listener);
    return () => ipcRenderer.removeListener('optimization-progress', listener);
  },

  performPreflightScan: (filePath) => ipcRenderer.invoke('perform-preflight-scan', filePath),

  // Native Imposition Processor
  processImpositionChunk: (data) => ipcRenderer.invoke('process-imposition-chunk', data),

  // [Phase 2: Performance Optimized License API]
  license: {
    check: () => ipcRenderer.invoke('license-get-info'),
    verify: (data) => ipcRenderer.invoke('license-verify', data),
    requestPurchase: (data) => ipcRenderer.invoke('license-request-purchase', data),
    checkStatusAndVersion: (key) => ipcRenderer.invoke('license-check-status-and-version', { key }),
    reset: () => ipcRenderer.invoke('license-reset'),
    getMachineId: () => ipcRenderer.invoke('license-get-machine-id')
  },

  // [New] Identity Management for First Run
  onRequestIdentity: (callback) => ipcRenderer.on('request-identity', callback),
  saveIdentity: (data) => ipcRenderer.invoke('save-identity', data),

  // [New] Auto Updater
  checkForUpdates: (isManual) => ipcRenderer.invoke('check-for-updates', isManual),
  onUpdateStatusChanged: (callback) => ipcRenderer.on('update-status-changed', (_event, data) => callback(data)),
  onUpdateDownloadProgress: (callback) => ipcRenderer.on('update-download-progress', (_event, data) => callback(data)),

  // [New] Hot Folder & Custom Protocol
  startHotFolder: (folderPath) => ipcRenderer.invoke('start-hot-folder', folderPath),
  stopHotFolder: () => ipcRenderer.invoke('stop-hot-folder'),
  onHotFolderNewFile: (callback) => ipcRenderer.on('hot-folder-new-file', (_event, path) => callback(path)),
  onOpenExternalFile: (callback) => ipcRenderer.on('open-external-file', (_event, path) => callback(path)),

  // [New] User Font Management
  scanUserFonts: () => ipcRenderer.invoke('scan-user-fonts'),
  addUserFonts: () => ipcRenderer.invoke('add-user-fonts'),
  addUserFontsByPaths: (filePaths) => ipcRenderer.invoke('add-user-fonts-by-paths', filePaths),
  openFontsFolder: () => ipcRenderer.invoke('open-fonts-folder'),
  deleteUserFonts: (fileNames) => ipcRenderer.invoke('delete-user-fonts', fileNames),

  // [New] PDF Utility Multi-Window Control
  openPdfUtility: (initialTab) => ipcRenderer.send('open-pdf-utility', initialTab),
  closePdfUtility: () => ipcRenderer.send('close-pdf-utility'),
  sendToMainWindow: (filePath) => ipcRenderer.send('send-to-main-window', filePath),
  
  // [New] Remote Support
  getRemoteSupportStatus: () => ipcRenderer.invoke('remote-support-status'),
  launchRemoteSupport: () => ipcRenderer.invoke('launch-remote-support'),

  // [New] Self-Diagnosis
  checkUtilityBinaries: () => ipcRenderer.invoke('check-utility-binaries')
});

