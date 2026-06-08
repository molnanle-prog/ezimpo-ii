const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { app } = require('electron');

const getAppVersion = () => {
    if (app) {
        try {
            const v = app.getVersion();
            if (v && v !== "0.0.0" && v !== "1.0.0" && !v.includes("default")) return v;
        } catch (e) { }
    }
    try {
        const appPath = app ? app.getAppPath() : process.cwd();
        let pkgPath = path.join(appPath, 'package.json');
        if (!fs.existsSync(pkgPath)) {
            pkgPath = path.join(path.dirname(appPath), 'package.json');
        }
        if (fs.existsSync(pkgPath)) {
            const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
            if (pkg.version) return pkg.version;
        }
    } catch (e) { }
    return "3.7.2";
};

const getEnginePath = () => {
    if (!app) return null;
    const BIN_DIR = path.join(app.getPath('userData'), 'bin');
    const userDataPath = path.join(BIN_DIR, 'EzImpoEngine.exe');
    if (fs.existsSync(userDataPath)) return userDataPath;

    const resourcePath = path.join(process.resourcesPath, 'bin', 'EzImpoEngine.exe');
    if (fs.existsSync(resourcePath)) return resourcePath;

    const devPath1 = path.join(process.cwd(), 'public', 'bin', 'EzImpoEngine.exe');
    if (fs.existsSync(devPath1)) return devPath1;
    const devPath2 = path.join(process.cwd(), 'electron', 'bin', 'EzImpoEngine.exe');
    if (fs.existsSync(devPath2)) return devPath2;
    
    // Fallback for build process
    const buildPath = path.join(process.cwd(), 'native-engine', 'bin', 'Debug', 'net8.0', 'win-x64', 'EzImpoEngine.exe');
    if (fs.existsSync(buildPath)) return buildPath;

    return null;
};

const runEngineCommand = (args) => {
    return new Promise((resolve, reject) => {
        const enginePath = getEnginePath();
        if (!enginePath) {
            reject(new Error("EzImpoEngine not found"));
            return;
        }
        execFile(enginePath, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
                // If the error output is JSON, try to parse it
                try {
                    const json = JSON.parse(stdout.trim());
                    resolve(json);
                } catch(e) {
                    reject(err);
                }
            } else {
                try {
                    const json = JSON.parse(stdout.trim());
                    resolve(json);
                } catch (e) {
                    reject(new Error(`Invalid JSON from engine [${enginePath}]: stdout='${stdout}', stderr='${stderr}', errCode='${err ? err.code : 'none'}'`));
                }
            }
        });
    });
};

const getLegacyLicensePath = () => {
    const homeDir = os.homedir();
    return path.join(homeDir, 'Documents', 'EzSoft', 'Common', 'ez_license_v1.json');
};

const getLicensePath = () => {
    if (!app) return getLegacyLicensePath();
    const userDataPath = app.getPath('userData');
    if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
    }
    return path.join(userDataPath, 'ez_license_v1.json');
};

const getMachineId = async (contactSalt = "") => {
    try {
        const result = await runEngineCommand(['--license-manager', '--get-hwid', contactSalt || ""]);
        return result.hwid;
    } catch (e) {
        console.error("getMachineId error:", e);
        return "ERROR_HWID";
    }
};

const deleteLicenseFile = () => {
    try {
        const filePath = getLicensePath();
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            return true;
        }
    } catch (e) { console.error("Failed to delete license file:", e); }
    return false;
};

const verifyLicense = async () => {
    const filePath = getLicensePath();
    if (!fs.existsSync(filePath)) {
        return { isValid: false, msg: "라이선스 파일이 없습니다.", data: null };
    }
    try {
        const result = await runEngineCommand(['--license-manager', '--verify-offline', filePath]);
        return result;
    } catch (e) {
        return { isValid: false, msg: `검증 오류: ${e.message}`, data: null };
    }
};

const activateLicense = async (inputKey, companyName, userName, pin, contact, forceMove = true) => {
    const savePath = getLicensePath();
    const version = getAppVersion();
    try {
        const result = await runEngineCommand([
            '--license-manager', 
            '--activate', 
            inputKey, 
            companyName || "Unknown", 
            userName || "Unknown", 
            pin || "0000", 
            contact || "01000000000", 
            forceMove ? "true" : "false", 
            version, 
            savePath
        ]);
        return result;
    } catch (e) {
        return { success: false, valid: false, msg: `통신 오류: ${e.message}` };
    }
};

const checkStatusAndVersion = async (key) => {
    const version = getAppVersion();
    let contact = "";
    try {
        const filePath = getLicensePath();
        if (fs.existsSync(filePath)) {
            const fileContent = fs.readFileSync(filePath, 'utf8');
            const fileObj = JSON.parse(fileContent);
            // We can't easily decrypt here because crypto is in C#.
            // But verifyLicense will return data!
            const verifyRes = await verifyLicense();
            if (verifyRes.isValid && verifyRes.data) {
                contact = verifyRes.data.contact || "";
            }
        }
    } catch (e) {}

    try {
        const result = await runEngineCommand(['--license-manager', '--check-status', key, version, contact]);
        return result;
    } catch (e) {
        return { success: false, error: e.message };
    }
};

const requestPurchase = async (company, depositor, contact) => {
    // We can just implement a simple fetch here or in C#.
    // Since it's not heavily protected, we can just do a basic fetch or proxy via C#.
    // For simplicity, let's keep it minimal.
    return { success: false, msg: "구입 요청은 C# 마이그레이션 중단됨 (웹사이트 이용)" };
};

let lastBeaconTime = 0;
const sendBeacon = async (forceStatus = null) => {
    try {
        const now = Date.now();
        if (!forceStatus && (now - lastBeaconTime < 3600000)) return;
        lastBeaconTime = now;

        const filePath = getLicensePath();
        let contact = "";
        let userName = "Unknown";
        let companyToSend = fs.existsSync(filePath) ? "(Licensed User)" : "";
        let status = fs.existsSync(filePath) ? "App Startup" : "Fresh Install";
        
        try {
            const verifyRes = await verifyLicense();
            if (verifyRes.isValid && verifyRes.data) {
                contact = verifyRes.data.contact || "";
                userName = verifyRes.data.userName || os.userInfo().username;
            }
        } catch(e) {}

        const version = getAppVersion();
        const hwid = await getMachineId(contact);

        await runEngineCommand([
            '--license-manager',
            '--log-startup',
            hwid,
            userName,
            companyToSend,
            contact,
            status,
            version
        ]);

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
