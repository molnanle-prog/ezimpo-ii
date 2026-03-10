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

console.log('🔒 [Security] Compiling Main Process and License Factory to Bytecode...');
console.log(`   Source (Main): ${sourceFileMain}`);
console.log(`   Target (Main): ${outputFileMain}`);
console.log(`   Source (License): ${sourceFileLicense}`);
console.log(`   Target (License): ${outputFileLicense}`);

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

  if (fs.existsSync(outputFileMain) && fs.existsSync(outputFileLicense)) {
    const statsMain = fs.statSync(outputFileMain);
    const statsLicense = fs.statSync(outputFileLicense);
    console.log(`✅ [Success] Bytecode generated (Main: ${statsMain.size} bytes, License: ${statsLicense.size} bytes)`);
    process.exit(0);
  } else {
    throw new Error('Output files were not created');
  }

} catch (error) {
  console.error('❌ [Error] Compilation failed:', error);
  process.exit(1);
}
