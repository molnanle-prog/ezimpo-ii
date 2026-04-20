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
    return new Promise((resolve) => {
        const platform = os.platform();
        if (platform !== 'win32') {
            resolve(`FALLBACK-${os.hostname()}-${os.userInfo().username}`);
            return;
        }
        exec('wmic csproduct get uuid', (err, stdout) => {
            if (err) {
                resolve(`FALLBACK-${os.hostname()}-${os.userInfo().username}`);
            } else {
                const lines = stdout.toString().split('\n');
                const uuid = lines.filter(line => line.trim() !== '' && !line.includes('UUID'))[0];
                resolve(uuid ? uuid.trim() : 'WIN-NO-UUID');
            }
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

const getMachineId = async () => {
    if (machineIdCache) return machineIdCache;

    const platform = os.platform();
    if (platform !== 'win32') {
        const id = `NON-WIN-${os.hostname()}-${os.userInfo().username}`;
        machineIdCache = id;
        return id;
    }

    const _runCmd = (cmd) => new Promise((resolve) => {
        exec(cmd, (err, stdout) => {
            if (err) resolve("");
            else {
                const lines = stdout.toString().split('\n');
                // Header 필터링 (UUID, ProcessorId, SerialNumber 등 제외)
                const val = lines.filter(line => {
                    const l = line.trim();
                    return l !== '' && !l.includes('UUID') && !l.includes('ProcessorId') && !l.includes('SerialNumber');
                })[0];
                resolve(val ? val.trim() : "");
            }
        });
    });

    const _getMac = () => {
        const interfaces = os.networkInterfaces();
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
                    return iface.mac;
                }
            }
        }
        return "00:00:00:00:00:00";
    };

    try {
        const mb = await _runCmd('wmic csproduct get uuid');
        const cpu = await _runCmd('wmic cpu get processorid');
        const disk = await _runCmd('wmic diskdrive where "index=0" get serialnumber');
        const mac = _getMac();

        // [v3.6.6] 복합 지문 생성 (Motherboard|CPU|Disk|MAC)
        const rawId = `MB:${mb}|CPU:${cpu}|DISK:${disk}|MAC:${mac}`;
        
        // SHA256 해싱 후 앞 16자리 추출 (LicenseGuard.py와 동일 로직)
        const hash = CryptoJS.SHA256(rawId).toString(CryptoJS.enc.Hex);
        const compositeId = hash.substring(0, 16);
        
        machineIdCache = compositeId;
        return compositeId;
    } catch (e) {
        const fallback = await getLegacyMachineId();
        machineIdCache = fallback;
        return fallback;
    }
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
    const legacyHwid = await getLegacyMachineId();

    if (!fs.existsSync(filePath)) {
        return { isValid: false, msg: "라이선스 파일이 없습니다.", data: null };
    }

    try {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        const fileObj = JSON.parse(fileContent);
        const decryptedData = decrypt(fileObj.data);

        if (!decryptedData) return { isValid: false, msg: "파일 손상", data: null };
        
        // [COMPATIBILITY] HWID 체크 보강 (신규 복합 ID vs 구형 UUID)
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

const _sendRequest = async (payload) => {
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            // [STABILITY] GAS와의 통신 시 사전검사(OPTIONS) 에러 방지를 위해 text/plain 사용
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                ...payload,
                token: SECRET_SALT, // 공통 토큰 포함
                _t: Date.now().toString()
            })
        });

        if (!response.ok) {
            return { result: 'error', msg: `서버 통신 실패 (HTTP ${response.status})` };
        }
        return await response.json();
    } catch (e) {
        console.error("[License] Request failed:", e);
        return { result: 'error', msg: `네트워크 오류: ${e.message}` };
    }
};

const activateLicense = async (inputKey, companyName, userName, pin, contact, forceMove = false) => {
    const currentHwid = await getMachineId();

    let rawName = app ? app.getName() : "EzImpo";
    let progName = rawName.split(/[\s-]/)[0];
    if (progName.toLowerCase() === "ezimpo") progName = "EzImpo";

    const progVer = getAppVersion();

    const payload = {
        action: 'verify',
        key: inputKey,
        pin: pin,
        machineId: currentHwid,
        progName: progName,
        progVer: progVer,
        version: progVer,
        userInfo: {
            company: companyName,
            userName: userName,
            contact: contact || ""
        }
    };

    if (forceMove) payload.forceMove = true;

    try {
        const json = await _sendRequest(payload);



    if (json.result === 'success' || json.valid === true) {
        const licensePayload = {
            key: json.data?.key || inputKey,
            hwid: currentHwid,
            company: json.data?.company || companyName,
            userName: userName,
            contact: contact,
            pinLen: pin ? pin.length : 0,
            expiry: json.data?.expiryDate || null,
            product: "EzImpo_Suite",
            activatedAt: Date.now(),
            lastVerifiedAt: Date.now()
        };
        fs.writeFileSync(getLicensePath(), JSON.stringify({ version: "1.0", created: new Date().toISOString(), data: encrypt(licensePayload) }, null, 2));
        return { success: true, valid: true, data: licensePayload };
    }
    return { success: false, valid: false, msg: json.message || json.msg || "인증 실패", code: json.code };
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

    const payload = {
        action: 'checkStatusAndVersion',
        key: key,
        machineId: currentHwid,
        progName: progName,
        progVer: progVer,
        version: progVer
    };

    try {
        const json = await _sendRequest(payload);
        if (json.result === 'success' || json.valid === true) {
            const currentVersion = getAppVersion();
            return {
                success: true,
                licenseValid: json.licenseValid || json.valid,
                message: json.message || json.msg,
                currentVersion: currentVersion,
                latestVersion: json.latestVersion,
                downloadUrl: json.downloadUrl,
                notice: json.notice
            };
        }
        return { success: false, error: json.message || json.msg || 'Server returned error' };
    } catch (e) {
        console.warn("Unified status/version check failed:", e);
        
        try {
            const filePath = getLicensePath();
            if (fs.existsSync(filePath)) {
                const fileContent = fs.readFileSync(filePath, 'utf8');
                const fileObj = JSON.parse(fileContent);
                const decryptedData = decrypt(fileObj.data);
                
                if (decryptedData && decryptedData.lastVerifiedAt) {
                    const diffDays = (Date.now() - decryptedData.lastVerifiedAt) / (1000 * 60 * 60 * 24);
                    if (diffDays < 7) {
                        return { 
                            success: true, 
                            licenseValid: true, 
                            isOffline: true,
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

    const payload = {
        action: 'request_purchase', // [FIX] 원래 액션명으로 정정
        machineId: currentHwid,
        progName: progName,
        progVer: progVer,
        version: progVer,
        // [COMPATIBILITY] 최상위 레벨과 userInfo 객체 모두에 데이터 배치
        company: company,
        depositor: depositor,
        contact: contact,
        userInfo: {
            company: company,
            userName: depositor,
            contact: contact
        }
    };

    try {
        const json = await _sendRequest(payload);
        if (json.result === 'success' || json.valid === true) {
            return { success: true, msg: "요청 성공" };
        } else {
            return { success: false, msg: json.message || json.msg || "요청 실패" };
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

        const payload = {
            action: 'log_startup',
            machineId: currentHwid,
            userName: pcUser,
            company: companyToSend,
            contact: "",
            status: status,
            progVer: appVersion,
            version: appVersion,
            progName: progName
        };

        if (isInstalled) {
            try {
                const fileContent = fs.readFileSync(filePath, 'utf8');
                const fileObj = JSON.parse(fileContent);
                const decryptedData = decrypt(fileObj.data);
                if (decryptedData && decryptedData.key) {
                    payload.key = decryptedData.key;
                }
            } catch (ee) { }
        }

        if (process.env.NODE_ENV === 'development') {
            console.log("[Beacon] Sending (JSON):", payload);
        }

        _sendRequest(payload).catch(() => { });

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
