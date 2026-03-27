const bytenode = require('bytenode');
const fs = require('fs');
const path = require('path');
const v8 = require('v8');

// [CRITICAL] Disable lazy compilation to ensure full bytecode generation
v8.setFlagsFromString('--no-lazy');

const sourceFileMain = path.join(__dirname, '../electron/main.js');
const outputFileMain = path.join(__dirname, '../electron/main.jsc');

const sourceFileLicense = path.join(__dirname, '../electron/licenseFactory.js');
const outputFileLicense = path.join(__dirname, '../electron/licenseFactory.jsc');

const sourceFileInspector = path.join(__dirname, '../electron/pdfInspector.js');
const outputFileInspector = path.join(__dirname, '../electron/pdfInspector.jsc');

console.log('🔒 [Security] Compiling Main Process and Sub-modules to Bytecode...');
console.log(`   Source (Main): ${sourceFileMain}`);
console.log(`   Target (Main): ${outputFileMain}`);
console.log(`   Source (License): ${sourceFileLicense}`);
console.log(`   Target (License): ${outputFileLicense}`);
console.log(`   Source (Inspector): ${sourceFileInspector}`);
console.log(`   Target (Inspector): ${outputFileInspector}`);

try {
  if (!fs.existsSync(sourceFileMain) || !fs.existsSync(sourceFileLicense)) {
    throw new Error(`Source file not found`);
  }

  // Compile directly using bytenode API
  // This must run within the Electron environment to match V8 version
  bytenode.compileFile({
    filename: sourceFileMain,
    output: outputFileMain
  });

  bytenode.compileFile({
    filename: sourceFileLicense,
    output: outputFileLicense
  });

  bytenode.compileFile({
    filename: sourceFileInspector,
    output: outputFileInspector
  });

  if (fs.existsSync(outputFileMain) && fs.existsSync(outputFileLicense) && fs.existsSync(outputFileInspector)) {
    const statsMain = fs.statSync(outputFileMain);
    const statsLicense = fs.statSync(outputFileLicense);
    const statsInspector = fs.statSync(outputFileInspector);
    console.log(`✅ [Success] Bytecode generated (Main: ${statsMain.size}B, License: ${statsLicense.size}B, Inspector: ${statsInspector.size}B)`);
    process.exit(0);
  } else {
    throw new Error('Output files were not created');
  }

} catch (error) {
  console.error('❌ [Error] Compilation failed:', error);
  process.exit(1);
}
