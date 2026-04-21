
import { LicenseInfo, LicenseWithCompany } from '../types';

// ============================================================================
// [보안 업데이트] 인증 로직은 Electron Main Process로 완전히 이관되었습니다.
// 이 파일은 이제 React UI에서 Main Process의 보안 API를 호출하는 껍데기 역할만 수행합니다.
// 비밀 키나 로직이 포함되어 있지 않으므로 소스 코드가 노출되어도 안전합니다.
// ============================================================================

// export const DEBUG_BYPASS_KEY = "EZ-DEBUG-MODE"; // [DISABLED] Hardened for production

/**
 * Main Process에서 하드웨어 ID가 포함된 라이선스 정보를 가져옵니다.
 * (비동기 함수로 변경됨에 주의)
 */
export const loadLicense = async (): Promise<LicenseWithCompany> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license) {
        return await electronAPI.license.check();
    }
    // Web Fallback (개발용/비상용)
    return { status: 'trial', licenseKey: '', machineId: 'WEB-TRIAL' };
};

/**
 * 라이선스 키 검증 요청
 * [UPDATE] userName(직책) 및 contact(연락처) 추가
 */
export const verifyLicenseKey = async (key: string, companyName: string = '', pin: string = '', userName: string = '', contact: string = '', forceMove: boolean = false): Promise<{ valid: boolean, msg?: string, code?: string, expiryDate?: number | null, key?: string, pinLen?: number }> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license) {
        const res = await electronAPI.license.verify({ key, company: companyName, pin, userName, contact, forceMove });
        return {
            valid: res.valid,
            msg: res.msg,
            code: res.code, // [NEW] 에러 코드 전달 (DEVICE_LIMIT, MOVE_COOLDOWN 등)
            expiryDate: res.data?.expiry,
            key: res.data?.key,
            pinLen: res.data?.pinLen // [NEW] PIN 길이 전달
        };
    }
    return { valid: false, msg: "Electron 환경이 아닙니다." };
};

// [NEW] 라이선스 해제 요청
export const deactivateLicense = async (): Promise<boolean> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license?.deactivate) {
        const res = await electronAPI.license.deactivate();
        return res.success;
    }
    return false;
};

// [NEW] 로컬 라이선스 파일 강제 초기화
export const resetLocalLicense = async (): Promise<boolean> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license?.reset) {
        return await electronAPI.license.reset();
    }
    return false;
};

/**
 * Main Process에서 하드웨어 ID를 비동기로 가져옵니다.
 */
export const getMachineId = async (): Promise<string> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license?.getMachineId) {
        return await electronAPI.license.getMachineId();
    }
    return "UNKNOWN-ID";
};

// [REMOVED DUPLICATE] deactivateLicense is now defined above using Electron IPC.
