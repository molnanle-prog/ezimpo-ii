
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
        
        // [Safety Check] "좀비 라이선스" 방지 (활성 상태인데 회사명이 비어있는 경우)
        // 재설치 직후 이전 데이터 찌꺼기로 인해 발생하는 현상을 방지합니다.
        // 상태는 'active'인데 회사명이 없으면, 사용자에게는 'trial'로 보여야 하고 입력창도 비워져야 합니다.
        if (info.status === 'active' && (!info.company || !info.licenseKey)) {
            console.warn("Invalid active state detected (Zombie License). Forcing in-memory trial mode for this session.");
            // [FIX] 파일을 직접 삭제하지 않고 메모리상에서만 체험판으로 처리하여 안정성 확보
            // 서버 유효성 검사 로직(App.tsx)이 나중에 이 파일을 정리할 것입니다.
            setLicenseInfo({ 
                status: 'trial', 
                licenseKey: info.licenseKey || '', // 키가 있다면 서버 검사를 위해 유지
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