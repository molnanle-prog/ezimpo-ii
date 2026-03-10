const { app, BrowserWindow, ipcMain, screen, shell, dialog } = require('node:electron');
const path = require('path');
const fs = require('fs');

console.log('[DEBUG] App object in main.js:', app);

app.whenReady().then(() => {
    console.log('[DEBUG] App is ready, creating window...');
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });
    win.loadURL('http://localhost:5173');
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
