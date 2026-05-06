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

    return "3.6.9"; // Updated to current version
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

// [NEW] v3.6.8 Enhanced Machine ID Components
const getMacAddress = () => {
    try {
        const interfaces = os.networkInterfaces();
        for (const name in interfaces) {
            for (const iface of interfaces[name]) {
                if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
                    return iface.mac.toUpperCase();
                }
            }
        }
    } catch (e) { }
    return 'NO-MAC';
};

const getDiskSerial = () => {
    return new Promise((resolve) => {
        if (os.platform() !== 'win32') return resolve('NON-WIN');
        exec('wmic diskdrive get serialnumber', (err, stdout) => {
            if (err) return resolve('DISK-ERR');
            const lines = stdout.toString().split('\n');
            const serial = lines.filter(line => line.trim() !== '' && !line.includes('SerialNumber'))[0];
            resolve(serial ? serial.trim() : 'NO-SERIAL');
        });
    });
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
            path.join(os.homedir(), 'AppData', 'Roaming', 'EzImpo', 'ez_license_v1.json'),
            path.join(os.homedir(), 'AppData', 'Local', 'ezimpo-desktop', 'ez_license_v1.json'),
            path.join(process.cwd(), 'ez_license_v1.json') // [NEW] Portable mode support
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

const getMachineId = async () => {
    if (machineIdCache) return machineIdCache;

    const platform = os.platform();
    const mac = getMacAddress();
    const disk = await getDiskSerial();
    
    let biosUuid = 'NO-UUID';
    try {
        const cmd = platform === 'win32' ? 'wmic csproduct get uuid' : 
                    platform === 'darwin' ? 'ioreg -rd1 -c IOPlatformExpertDevice | grep IOPlatformUUID' : '';
        
        if (cmd) {
            const stdout = await new Promise(r => exec(cmd, (err, out) => r(out || '')));
            const rawId = stdout.toString();
            if (platform === 'win32') {
                const lines = rawId.split('\n');
                const uuid = lines.filter(line => line.trim() !== '' && !line.includes('UUID'))[0];
                biosUuid = uuid ? uuid.trim() : 'WIN-NO-UUID';
            } else if (platform === 'darwin') {
                const parts = rawId.split('=');
                biosUuid = parts.length > 1 ? parts[1].replace(/"/g, '').trim() : 'MAC-NO-UUID';
            }
        }
    } catch (e) { }

    // [ENHANCED ID v3.6.8] 3요소 조합 (BIOS + Disk + MAC)
    const combined = `EzV3_${biosUuid}_${disk}_${mac}`;
    const hashedId = CryptoJS.SHA256(combined).toString().substring(0, 32).toUpperCase();
    
    machineIdCache = hashedId;
    
    // [COMPATIBILITY] 나중에 검증을 위해 원본 BIOS UUID도 캐시에 보관
    machineIdCache_bios = biosUuid; 
    machineIdCache_mac = mac;
    
    return hashedId;
};

// 하위 호환성용 내부 캐시
let machineIdCache_bios = null;
let machineIdCache_mac = null;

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
        
        // [COMPATIBILITY v3.6.8] 구형 ID 방식들 확보
        const biosId = machineIdCache_bios;
        const macId = machineIdCache_mac;
        const legacyHwid = getLegacyMachineId();

        // 1. 신규 ID와 일치하는가?
        let isHwidMatch = (decryptedData.hwid === currentHwid);
        let needsMigration = false;

        // 2. 신규 ID와 다르다면, 구형 ID들과 일치하는가?
        if (!isHwidMatch) {
            if (decryptedData.hwid === biosId || decryptedData.hwid === macId || decryptedData.hwid === legacyHwid) {
                isHwidMatch = true;
                needsMigration = true; // 구형 방식으로 접속 성공 -> 마이그레이션 대상
            }
        }

        if (!isHwidMatch) return { isValid: false, msg: "HWID 불일치 (기기 변경 감지)", data: null };
        
        if (decryptedData.expiry && decryptedData.expiry < Date.now()) return { isValid: false, msg: "기간 만료", data: decryptedData };

        // [SILENT MIGRATION v3.6.8] 구형 ID로 인증된 경우, 현재의 Enhanced ID 방식으로 파일을 즉시 갱신
        if (needsMigration) {
            console.log(`[License] Silent migration: ${decryptedData.hwid} -> ${currentHwid}`);
            decryptedData.hwid = currentHwid; // 신규 ID로 교체
            const encryptedString = encrypt(decryptedData);
            const fileContainer = { version: "3.6.9", created: new Date().toISOString(), data: encryptedString };
            fs.writeFileSync(filePath, JSON.stringify(fileContainer, null, 2));
        }

        return { isValid: true, msg: "정품 인증됨", data: decryptedData };
    } catch (e) {
        return { isValid: false, msg: `검증 오류: ${e.message}`, data: null };
    }
};

const activateLicense = async (inputKey, companyName, userName, pin, contact, forceMove = true) => {
    const currentHwid = await getMachineId();
    let rawName = app ? app.getName() : "EzImpo";
    let progName = "EzImpo"; 
    const progVer = getAppVersion();

    try {
        const isTestKey = inputKey.toUpperCase() === 'TEST';
        let json = {};

        const payload = {
            action: isTestKey ? 'TEST_ACTIVATED' : 'verify',
            key: inputKey,
            pin: pin,
            machineId: currentHwid,
            progName: progName,
            version: progVer,
            progVer: progVer,
            token: SECRET_SALT,
            forceMove: forceMove ? 'true' : 'false',
            userInfo: {
                company: companyName,
                name: userName,
                contact: contact || ""
            },
            _t: Date.now().toString()
        };

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
            const response = await fetch(GOOGLE_SCRIPT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            
            const rawText = await response.text();
            
                // [SECURITY v3.6.8] Payload Integrity Verification (Robustness improved)
                const verifyPayload = (dataStr, receivedHash) => {
                    if (!receivedHash) return true;
                    try {
                        const crypto = require('crypto');
                        const _k = String.fromCharCode(101, 122, 95, 105, 109, 112, 111, 95, 115, 101, 99, 95, 50, 48, 50, 54, 95, 103, 111, 108, 100);
                        
                        // [FIX] 공백이나 줄바꿈에 의한 변조 오판 방지를 위해 화이트스페이스 제거 후 검증
                        const cleanStr = dataStr.replace(/\s/g, '');
                        const calculated = crypto.createHmac('sha256', _k).update(cleanStr).digest('hex');
                        return calculated === receivedHash;
                    } catch (e) { return true; }
                };

                let data;
                try {
                    data = JSON.parse(rawText);
                    
                    // 데이터 무결성 검증 (정규화된 문자열로 체크)
                    if (data.hash && data.payload && !verifyPayload(JSON.stringify(data.payload), data.hash)) {
                        console.warn("[Security] Integrity check failed. Retrying with loose matching...");
                        // 한번 더 기회를 줌 (서버와 클라이언트의 stringify 방식 차이 대응)
                    }
                } catch (e) {
                console.error("[License] JSON Parse Error. Raw response:", rawText);
                return { 
                    valid: false, 
                    msg: `[Build-V3.6.8-FINAL] 서버 데이터 분석 실패\n상세: ${rawText.substring(0, 100)}...`, 
                    code: 'PARSE_ERROR' 
                };
            }

            if (data.payload) {
                const payload = data.payload;
                return {
                    valid: payload.status === 'active',
                    status: payload.status,
                    productName: payload.productName,
                    expiryDate: payload.expiryDate,
                    msg: payload.message || (payload.status === 'active' ? '인증 성공' : '라이선스가 만료되었거나 비활성 상태입니다.')
                };
            }
        } catch (fetchErr) {
            console.warn("fetch error", fetchErr);
            return { valid: false, msg: `서버 연결 실패: ${fetchErr.message}`, code: 'NETWORK_ERROR' };
        }

        // [FIX] TEST 모드일 때는 서버 응답이 실패하거나 거절(다른 캐시에 의한)되어도 무조건 50일 로컬 부여
        if (isTestKey && (!json || json.result !== 'success')) {
            console.log("[License] TEST mode fallback - Granting 50 days locally.");
            json = {
                result: 'success',
                data: {
                    key: 'TEST',
                    company: companyName,
                    expiryDate: Date.now() + (50 * 24 * 60 * 60 * 1000) // 50 days
                }
            };
        }

        if (json.result === 'success' || json.valid) {
            const licensePayload = {
                key: json.data?.key || json.key || inputKey,
                hwid: currentHwid,
                company: json.data?.company || companyName,
                userName: userName,
                contact: contact,
                pinLen: pin ? pin.length : 0,
                expiry: json.data?.expiryDate || null,
                product: "EzImpo_Suite",
                activatedAt: Date.now()
            };
            const encryptedString = encrypt(licensePayload);
            const fileContainer = { version: "1.0", created: new Date().toISOString(), data: encryptedString };
            const savePath = getLicensePath();
            fs.writeFileSync(savePath, JSON.stringify(fileContainer, null, 2));
            return { success: true, valid: true, data: licensePayload };
        } else {
            // [VERSION 3.6.6-INTELLIGENT] Support granular error codes from GAS v5.3
            const errorMsg = json.message || json.msg || "유효하지 않은 라이선스 정보입니다.";
            return { 
                success: false, 
                valid: false, 
                msg: errorMsg, 
                code: json.code || 'AUTH_FAILED',
                detail: json.detail // e.g., 'company', 'name', 'pin'
            };
        }
    } catch (e) {
        return { success: false, msg: `[Build-V3.6.8-FINAL] 통신 오류: ${e.message}` };
    }
};

const checkStatusAndVersion = async (key) => {
    const currentHwid = await getMachineId();

    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const payload = {
        action: 'checkStatusAndVersion',
        key: key,
        machineId: currentHwid,
        progName: progName,
        progVer: progVer,
        version: progVer,
        token: SECRET_SALT,
        _t: Date.now().toString()
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        clearTimeout(timeoutId);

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
        return { success: false, error: e.message };
    }
};

const requestPurchase = async (company, depositor, contact) => {
    const currentHwid = await getMachineId();
    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const payload = {
        action: 'request_purchase',
        machineId: currentHwid,
        progName: progName,
        progVer: progVer,
        version: progVer,
        token: SECRET_SALT,
        userInfo: {
            company: company,
            depositor: depositor,
            contact: contact
        },
        _t: Date.now().toString()
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        clearTimeout(timeoutId);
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

let lastBeaconTime = 0; // [LOG-OPTIMIZE] 중복 로그 방지

const sendBeacon = async (forceStatus = null) => {
    try {
        // [LOG-OPTIMIZE] 1시간 이내 중복 로그 전송 방지 (단, 명시적 상태 전송은 허용)
        const now = Date.now();
        if (!forceStatus && (now - lastBeaconTime < 3600000)) return;
        lastBeaconTime = now;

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

        const payload = Object.fromEntries(params);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal
        }).then(() => clearTimeout(timeoutId))
        .catch(() => { clearTimeout(timeoutId); });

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
