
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
export const verifyLicenseKey = async (key: string, companyName: string = '', pin: string = '', userName: string = '', contact: string = ''): Promise<{ valid: boolean, msg?: string, expiryDate?: number | null, key?: string, pinLen?: number }> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license) {
        const res = await electronAPI.license.verify({ key, company: companyName, pin, userName, contact });
        return {
            valid: res.valid,
            msg: res.msg,
            expiryDate: res.data?.expiry,
            key: res.data?.key,
            pinLen: res.data?.pinLen // [NEW] PIN 길이 전달
        };
    }
    return { valid: false, msg: "Electron 환경이 아닙니다." };
};

// [NEW] 로컬 라이선스 파일 강제 초기화 (서버 검증 실패 시 호출)
export const resetLocalLicense = async (): Promise<boolean> => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.license?.reset) {
        return await electronAPI.license.reset();
    }
    return false;
};

// Machine ID getter (Main에서 처리하므로 더미 반환)
export const getMachineId = (): string => {
    return "PROTECTED-ID";
};

export const deactivateLicense = () => {
    // 로컬 스토리지 삭제 로직은 이제 의미가 없으므로(파일 시스템 사용) 빈 함수로 둡니다.
    // 필요하다면 Main Process에 'reset-license' 요청을 보낼 수 있습니다.
    console.warn("Deactivation managed by OS File System");
};
