
import { useState, useEffect, useCallback } from 'react';
import { LicenseWithCompany } from '../types';
import { loadLicense, resetLocalLicense } from '../utils/licenseManager';

export const useLicense = () => {
  // 초기 상태는 일단 'trial'로 시작하고, useEffect에서 실제 상태를 불러옵니다.
  const [licenseInfo, setLicenseInfo] = useState<LicenseWithCompany>({ 
      status: 'trial', 
      licenseKey: '', 
      machineId: '' 
  });

  // [Async Loader] Main Process에서 보안 저장된 라이선스를 불러옵니다.
  useEffect(() => {
    const initLicense = async () => {
        const info = await loadLicense();
        
        // [Safety Check] "좀비 라이선스" 방지 (활성 상태인데 필수 정보가 비어있거나 키가 유효하지 않은 경우)
        // 재설치 직후 이전 데이터 찌꺼기로 인해 발생하는 현상을 방지합니다.
        const isInfoIncomplete = !info.licenseKey || info.licenseKey.trim().length < 3 || (info.status === 'active' && !info.company);
        
        if (info.status === 'active' && isInfoIncomplete) {
            console.warn("Invalid active state detected (Zombie License). Forcing in-memory trial mode for this session.");
            setLicenseInfo({ 
                status: 'trial', 
                licenseKey: info.licenseKey || '', 
                machineId: info.machineId || '',
                company: '',
                userName: ''
            });
        } else {
            setLicenseInfo(info);
        }
    };
    initLicense();
  }, []);

  const updateLicense = useCallback((newInfo: LicenseWithCompany) => {
    setLicenseInfo(newInfo);
  }, []);

  return { licenseInfo, updateLicense };
};