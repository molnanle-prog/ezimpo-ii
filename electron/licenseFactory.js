const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const CryptoJS = require("crypto-js");
const { app } = require('electron');

/** 
 * [SECURITY] Obfuscated Secret Salt & Token
 * AI 및 문자열 검색을 통한 유출을 방지하기 위해 분할 생성합니다.
 */
const _getHk = () => {
    const p1 = "EzImpo_Secure";
    const p2 = "Handshake";
    const p3 = "Token_v3_X9Z";
    return `${p1}_${p2}_${p3}`;
};
const SECRET_SALT = _getHk();
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFWYTfEQN0dh8MelBk00ki2JAYbLXkCax47N4O0YQqhqqaykmKfzIkk9GfKucsAzuANg/exec";
// const HARDCODED_VERSION = "3.6.0"; // [DEPRECATED] Use app.getVersion()

// [NEW] Robust version retrieval function
const getAppVersion = () => {
    // 1. Try app.getVersion() (The official way)
    if (app) {
        try {
            const v = app.getVersion();
            if (v && v !== "0.0.0" && v !== "1.0.0" && !v.includes("default")) return v;
        } catch (e) { }
    }

    // 2. Try reading package.json from app root
    try {
        const appPath = app ? app.getAppPath() : process.cwd();
        let pkgPath = path.join(appPath, 'package.json');
        
        // If not found in appPath, try one level up (common in some dev structures)
        if (!fs.existsSync(pkgPath)) {
            pkgPath = path.join(path.dirname(appPath), 'package.json');
        }

        if (fs.existsSync(pkgPath)) {
            const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
            if (pkg.version) return pkg.version;
        }
    } catch (e) { }

    return "3.6.2"; // Default for this build
};

let machineIdCache = null; // [PERFORMANCE] In-memory cache for the machine ID

const getLegacyLicensePath = () => {
    const homeDir = os.homedir();
    return path.join(homeDir, 'Documents', 'EzSoft', 'Common', 'ez_license_v1.json');
};

const getLegacyMachineId = () => {
    // 구버전에서 사용했을 법한 단순한 방식의 기기 ID 생성 (hostname + username)
    return `FALLBACK-${os.hostname()}-${os.userInfo().username}`;
};

const getLicensePath = () => {
    if (!app) return getLegacyLicensePath();
    const userDataPath = app.getPath('userData');
    if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
    }
    return path.join(userDataPath, 'ez_license_v1.json');
};

const migrateLicenseIfNeeded = () => {
    try {
        const newPath = getLicensePath();
        if (fs.existsSync(newPath)) return false; // 이미 현재 위치에 파일이 있으면 생략

        const candidates = [
            getLegacyLicensePath(),
            path.join(app.getPath('appData'), 'EzImpo', 'ez_license_v1.json'),
            path.join(app.getPath('appData'), 'ezimpo-studio', 'ez_license_v1.json'),
            path.join(app.getPath('appData'), 'ezimpo', 'ez_license_v1.json'),
            path.join(os.homedir(), 'AppData', 'Roaming', 'EzImpo', 'ez_license_v1.json')
        ];

        for (const legacyPath of candidates) {
            if (fs.existsSync(legacyPath)) {
                console.log(`[License] Migrating legacy license from ${legacyPath} to AppData...`);
                const data = fs.readFileSync(legacyPath);
                fs.writeFileSync(newPath, data);
                // 기존 파일은 백업을 위해 그대로 두거나 필요한 경우에만 삭제 (안전을 위해 이번엔 유지)
                return true;
            }
        }
    } catch (e) {
        console.warn("[License] Migration failed:", e);
    }
    return false;
};

const deleteLicenseFile = () => {
    try {
        const filePath = getLicensePath();
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            return true;
        }
        const legacyPath = getLegacyLicensePath();
        if (fs.existsSync(legacyPath)) {
            fs.unlinkSync(legacyPath);
        }
    } catch (e) { console.error("Failed to delete license file:", e); }
    return false;
};

const getMachineId = () => {
    if (machineIdCache) {
        return Promise.resolve(machineIdCache);
    }

    return new Promise((resolve) => {
        const platform = os.platform();
        let cmd = '';
        if (platform === 'win32') {
            cmd = 'wmic csproduct get uuid';
        } else if (platform === 'darwin') {
            cmd = 'ioreg -rd1 -c IOPlatformExpertDevice | grep IOPlatformUUID';
        } else {
            const id = `UNKNOWN-PLATFORM-${os.hostname()}`;
            machineIdCache = id;
            resolve(id);
            return;
        }
        exec(cmd, (err, stdout) => {
            let id;
            if (err) {
                id = `FALLBACK-${os.hostname()}-${os.userInfo().username}`;
            } else {
                let rawId = stdout.toString();
                if (platform === 'win32') {
                    const lines = rawId.split('\n');
                    const uuid = lines.filter(line => line.trim() !== '' && !line.includes('UUID'))[0];
                    id = uuid ? uuid.trim() : 'WIN-NO-UUID';
                } else if (platform === 'darwin') {
                    const parts = rawId.split('=');
                    if (parts.length > 1) {
                        id = parts[1].replace(/"/g, '').trim();
                    } else {
                        id = 'MAC-NO-UUID';
                    }
                } else {
                    id = rawId.trim();
                }
            }
            machineIdCache = id;
            resolve(id);
        });
    });
};

const encrypt = (data) => {
    try {
        const jsonStr = JSON.stringify(data);
        return CryptoJS.AES.encrypt(jsonStr, SECRET_SALT).toString();
    } catch (e) { return null; }
};

const decrypt = (cipherText) => {
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, SECRET_SALT);
        const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);
        return JSON.parse(decryptedStr);
    } catch (e) { return null; }
};

const verifyLicense = async () => {
    migrateLicenseIfNeeded();
    const filePath = getLicensePath();
    const currentHwid = await getMachineId();

    if (!fs.existsSync(filePath)) {
        return { isValid: false, msg: "라이선스 파일이 없습니다.", data: null };
    }

    try {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        const fileObj = JSON.parse(fileContent);
        const decryptedData = decrypt(fileObj.data);

        if (!decryptedData) return { isValid: false, msg: "파일 손상", data: null };
        
        // [COMPATIBILITY] HWID 체크 보강 (신규 UUID vs 구형 FALLBACK ID)
        const legacyHwid = getLegacyMachineId();
        const isHwidMatch = (decryptedData.hwid === currentHwid || decryptedData.hwid === legacyHwid);

        // [STABILITY] 필수 필드 유효성 검사 강화 (좀비 라이선스 방지)
        if (!decryptedData.key || typeof decryptedData.key !== 'string' || decryptedData.key.length < 3) {
            return { isValid: false, msg: "유효하지 않은 라이선스 키", data: null };
        }

        if (!isHwidMatch) return { isValid: false, msg: "HWID 불일치", data: null };
        
        if (decryptedData.expiry && decryptedData.expiry < Date.now()) return { isValid: false, msg: "기간 만료", data: decryptedData };

        // [SILENT UPDATE] 구형 ID로 인증된 경우, 현재의 UUID 방식으로 파일을 갱신해줌 (보안 레벨업)
        if (decryptedData.hwid === legacyHwid && decryptedData.hwid !== currentHwid) {
            console.log("[License] Migrating legacy HWID to UUID...");
            decryptedData.hwid = currentHwid;
            const encryptedString = encrypt(decryptedData);
            const fileContainer = { version: "1.1", created: new Date().toISOString(), data: encryptedString };
            fs.writeFileSync(filePath, JSON.stringify(fileContainer, null, 2));
        }

        return { isValid: true, msg: "정품 인증됨", data: decryptedData };
    } catch (e) {
        return { isValid: false, msg: `검증 오류: ${e.message}`, data: null };
    }
};

const activateLicense = async (inputKey, companyName, userName, pin, contact, forceMove = false) => {
    const currentHwid = await getMachineId();

    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const params = new URLSearchParams();
    params.append('action', 'verify');
    params.append('key', inputKey);
    params.append('company', companyName);
    params.append('userName', userName);
    params.append('pin', pin);
    params.append('contact', contact || "");
    params.append('machineId', currentHwid);
    params.append('progName', progName);
    params.append('progVer', progVer);
    params.append('version', progVer); // [NEW] Alias to ensure server identifies version correctly
    params.append('token', SECRET_SALT);
    if (forceMove) params.append('forceMove', 'true'); // [NEW] 기기 강제 이동 요청
    params.append('_t', Date.now().toString());

    try {
        let json = {};
        try {
            const response = await fetch(GOOGLE_SCRIPT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params
            });
            if (response.ok) {
                json = await response.json();
            }
        } catch (fetchErr) {
            console.warn("fetch error", fetchErr);
        }



        if (json.result === 'success') {
            const licensePayload = {
                key: json.data?.key || inputKey,
                hwid: currentHwid,
                company: json.data?.company || companyName,
                userName: userName,
                contact: contact,
                pinLen: pin ? pin.length : 0, // [NEW] PIN 길이 저장
                expiry: json.data?.expiryDate || null,
                product: "EzImpo_Suite",
                activatedAt: Date.now(),
                lastVerifiedAt: Date.now() // [NEW] 오프라인 유예 기간용 타임스탬프
            };
            const encryptedString = encrypt(licensePayload);
            const fileContainer = { version: "1.0", created: new Date().toISOString(), data: encryptedString };

            const savePath = getLicensePath();
            fs.writeFileSync(savePath, JSON.stringify(fileContainer, null, 2));
            return { success: true, valid: true, data: licensePayload };
        } else {
            return { success: false, valid: false, msg: json.msg || "인증 실패", code: json.code };
        }
    } catch (e) {
        return { success: false, msg: `통신 오류: ${e.message}` };
    }
};

const checkStatusAndVersion = async (key) => {
    const currentHwid = await getMachineId();

    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const params = new URLSearchParams();
    params.append('action', 'checkStatusAndVersion');
    params.append('key', key);
    params.append('machineId', currentHwid);
    params.append('progName', progName);
    params.append('progVer', progVer);
    params.append('version', progVer); // [NEW] Alias to ensure server updates License table version
    params.append('token', SECRET_SALT);
    params.append('_t', Date.now().toString());

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        });

        if (!response.ok) return { success: false, error: 'Server response not OK' };

        const json = await response.json();
        if (json.result === 'success') {
            const currentVersion = getAppVersion();
            return {
                success: true,
                licenseValid: json.licenseValid,
                message: json.message,
                currentVersion: currentVersion,
                latestVersion: json.latestVersion,
                downloadUrl: json.downloadUrl,
                notice: json.notice
            };
        }
        return { success: false, error: 'Server returned error' };
    } catch (e) {
        console.warn("Unified status/version check failed:", e);
        
        // [STABILITY] 오프라인 유예 기간(Offline Grace Period) 적용
        // 서버 연결에 실패하더라도, 마지막 검증 성공 후 7일 이내라면 정상으로 간주
        try {
            const filePath = getLicensePath();
            if (fs.existsSync(filePath)) {
                const fileContent = fs.readFileSync(filePath, 'utf8');
                const fileObj = JSON.parse(fileContent);
                const decryptedData = decrypt(fileObj.data);
                
                if (decryptedData && decryptedData.lastVerifiedAt) {
                    const diffDays = (Date.now() - decryptedData.lastVerifiedAt) / (1000 * 60 * 60 * 24);
                    if (diffDays < 7) {
                        console.log(`[Stability] Offline mode active. Grace period: ${Math.floor(7 - diffDays)} days remaining.`);
                        return { 
                            success: true, 
                            licenseValid: true, 
                            isOffline: true, // UI에서 표시할 수 있도록 플래그 추가
                            message: "오프라인 모드: 조만간 인터넷 연결이 필요합니다." 
                        };
                    }
                }
            }
        } catch (ee) { }

        return { success: false, error: e.message };
    }
};

const requestPurchase = async (company, depositor, contact) => {
    const currentHwid = await getMachineId();
    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const params = new URLSearchParams();
    params.append('action', 'request_purchase');
    params.append('company', company);
    params.append('depositor', depositor);
    params.append('contact', contact);
    params.append('machineId', currentHwid);
    params.append('progName', progName);
    params.append('progVer', progVer);
    params.append('version', progVer); // [NEW] Alias
    params.append('token', SECRET_SALT);
    params.append('_t', Date.now().toString());

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        });
        if (!response.ok) throw new Error(`서버 연결 실패 (${response.status})`);
        const json = await response.json();
        if (json.result === 'success') {
            return { success: true, msg: "요청 성공" };
        } else {
            return { success: false, msg: json.msg || "요청 실패" };
        }
    } catch (e) {
        return { success: false, msg: `전송 오류: ${e.message}` };
    }
};

const sendBeacon = async () => {
    try {
        const currentHwid = await getMachineId();
        const filePath = getLicensePath();
        const isInstalled = fs.existsSync(filePath);

        const status = isInstalled ? "App Startup" : "Fresh Install";

        let pcUser = "Unknown";
        try { pcUser = os.userInfo().username; } catch (e) { }

        let appVersion = getAppVersion();

        const companyToSend = isInstalled ? "(Licensed User)" : "";

        let rawName = app ? app.getName() : "EzImpo";
        let progName = rawName.split(/[\s-]/)[0];
        if (progName.toLowerCase() === "ezimpo") {
            progName = "EzImpo";
        }

        const params = new URLSearchParams();
        params.append('action', 'log_startup');
        params.append('token', SECRET_SALT);
        params.append('machineId', currentHwid);
        params.append('userName', pcUser);
        params.append('company', companyToSend);
        params.append('contact', "");
        params.append('status', status);
        params.append('progVer', appVersion);
        params.append('version', appVersion); // [NEW] Alias to ensure server updates License table
        params.append('progName', progName);

        // [NEW] If licensed, try to include the key so 'log_startup' can update the License table too
        if (isInstalled) {
            try {
                const fileContent = fs.readFileSync(filePath, 'utf8');
                const fileObj = JSON.parse(fileContent);
                const decryptedData = decrypt(fileObj.data);
                if (decryptedData && decryptedData.key) {
                    params.append('key', decryptedData.key);
                }
            } catch (ee) { }
        }
        params.append('_t', Date.now().toString());

        if (process.env.NODE_ENV === 'development') {
            console.log("[Beacon] Sending:", Object.fromEntries(params));
        }

        fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        }).catch(() => { });

    } catch (e) { }
};

module.exports = {
    verifyLicense,
    activateLicense,
    requestPurchase,
    checkStatusAndVersion,
    getMachineId,
    getLicensePath,
    deleteLicenseFile,
    sendBeacon
};
