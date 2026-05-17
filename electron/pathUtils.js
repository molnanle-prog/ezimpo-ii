const path = require('path');
const fs = require('fs');
const os = require('os');

/**
 * [SECURITY] 파일명에서 경로 탐색 문자 및 위험한 문자를 제거합니다.
 */
const sanitizeFileName = (name) => {
    if (typeof name !== 'string') return '';
    // 경로 구분자(\, /), 널 문자(\0), 맨 앞의 점(.) 등을 제거하여 상위 디렉토리 접근 차단
    return name.replace(/[\\\/]/g, '').replace(/\0/g, '').replace(/^\.+/g, '');
};

/**
 * [NEW] 비-ASCII(한글 등) 경로가 외부 실행파일에서 문제를 일으키지 않도록
 * 안전한 임시 경로(ASCII)로 복사하고 해당 경로를 반환합니다.
 */
const ensureSafePath = async (filePath, TEMP_DIR) => {
    if (!filePath) return filePath;
    
    // [FIX] TEMP_DIR가 명시되지 않은 경우 시스템 임시 폴더를 기본값으로 사용
    const finalTempDir = TEMP_DIR || path.join(os.tmpdir(), 'ezimpo_studio');
    if (!fs.existsSync(finalTempDir)) {
        try { fs.mkdirSync(finalTempDir, { recursive: true }); } catch (e) {}
    }

    // [OPTIMIZE] 이미 임시 폴더 내에 있는 파일은 안전한 것으로 간주하여 즉시 반환 (중복 복사 방지)
    if (filePath.startsWith(finalTempDir)) {
        return filePath;
    }

    const isOnlyAscii = /^[\x00-\x7F]*$/.test(filePath);
    if (isOnlyAscii) return filePath;

    try {
        const ext = path.extname(filePath);
        const safeName = `tmp_safe_${Date.now()}_${Math.random().toString(36).substring(7)}${ext}`;
        const safePath = path.join(finalTempDir, safeName);

        await fs.promises.copyFile(filePath, safePath);
        console.log(`[SafePath] Path converted: ${path.basename(filePath)} -> ${safeName}`);
        return safePath;
    } catch (e) {
        console.error("[SafePath] Failed to create safe copy:", e);
        return filePath;
    }
};

module.exports = {
    sanitizeFileName,
    ensureSafePath
};
