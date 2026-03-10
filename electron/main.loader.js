// [Loader] Loads the compiled bytecode
// This file replaces main.js as the entry point in production
const bytenode = require('bytenode');
const path = require('path');
const { app, dialog } = require('electron');

try {
  // Load the compiled bytecode file
  require(path.join(__dirname, 'main.jsc'));
} catch (e) {
  dialog.showErrorBox('Startup Error', 'Failed to load application.\n' + e.message + '\n' + e.stack);
  app.quit();
}
