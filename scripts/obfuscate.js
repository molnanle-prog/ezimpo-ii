
const JavaScriptObfuscator = require('javascript-obfuscator');
const fs = require('fs');
const path = require('path');

// 경로 설정
const sourcePath = path.join(__dirname, '../electron/main.js');
const destPath = path.join(__dirname, '../electron/main.prod.js');

console.log("\x1b[36m%s\x1b[0m", "🔒 [Security] Obfuscating Main Process Code (Safe Mode)...");

try {
    const sourceCode = fs.readFileSync(sourcePath, 'utf8');

    // [안전 모드] 실행 안정성을 최우선으로 하는 난독화 설정
    const obfuscationResult = JavaScriptObfuscator.obfuscate(sourceCode, {
        compact: true,
        
        // [1] 제어 흐름만 변경 (가장 안전하면서 효과적)
        controlFlowFlattening: true, 
        controlFlowFlatteningThreshold: 0.75,
        
        // [2] 변수명 변경 (기본)
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: false, // Electron 전역 변수 보호
        
        // [3] 배포용 보안 설정
        // 사장님 요청: 1, 2번만 활성화 (오류 방지)
        selfDefending: false,        // (3번: 끔) 코드가 수정되면 멈추는 기능 (빌드 오류 방지를 위해 false)
        debugProtection: true,       // (1번: 켬) 개발자 도구(F12) 진입 차단
        disableConsoleOutput: true,  // (2번: 켬) 콘솔 로그(console.log) 숨김 처리
        
        // [4] 문자열 변환 완화 (경로 깨짐 방지)
        stringArray: true,
        stringArrayEncoding: [],     // RC4/Base64 비활성화 (일반 배열로만 변환)
        splitStrings: false,         // 문자열 쪼개기 비활성화 (require 경로 보호)
        
        // [5] 타겟 설정
        target: 'node',
        ignoreRequireImports: true   // require('module') 구문 보호
    });

    fs.writeFileSync(destPath, obfuscationResult.getObfuscatedCode());
    
    console.log("\x1b[32m%s\x1b[0m", "✅ [Success] Main Process secured successfully.");
    console.log("   Output: electron/main.prod.js");

} catch (error) {
    console.error("\x1b[31m%s\x1b[0m", "❌ [Error] Obfuscation failed!");
    console.error(error);
    process.exit(1);
}
