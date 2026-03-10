
import React from 'react';
import { BookOpen, Check, Clock } from 'lucide-react';
import { LicenseInfo } from '../../types';

interface ActionButtonsProps {
  licenseInfo: LicenseInfo;
  onShowLicense: () => void;
  onShowManual: () => void;
}

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  licenseInfo,
  onShowLicense,
  onShowManual,
}) => {
  const isTestTrial = licenseInfo.status === 'active' && licenseInfo.licenseKey === 'TEST';
  let dDayText = "";
  
  if (isTestTrial && licenseInfo.expiryDate) {
      const now = new Date();
      const expiry = new Date(licenseInfo.expiryDate);
      const diffTime = expiry.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
      
      if (diffDays > 0) dDayText = `D-${diffDays}`;
      else dDayText = "만료됨";
  }

  return (
    <div className="flex items-center space-x-3 shrink-0">
      <button
        onClick={onShowLicense}
        className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-colors text-xs font-bold uppercase tracking-wide whitespace-nowrap ${
          licenseInfo.status === 'active'
            ? isTestTrial 
                ? 'bg-purple-900/30 text-purple-400 border-purple-700 hover:bg-purple-900/50' // Test Trial Style
                : 'bg-green-900/30 text-green-500 border-green-800' // Full License Style
            : 'bg-red-900/30 text-red-500 border-red-800 animate-pulse' // No License Style
        }`}
      >
        {isTestTrial ? <Clock size={14} /> : <Check size={14} />}
        <span>
            {licenseInfo.status === 'active' 
                ? (isTestTrial ? `TEST 모드: ${dDayText}` : '인증완료') 
                : '체험판(인증하기)'}
        </span>
      </button>
      <button
        onClick={onShowManual}
        className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-zinc-700 bg-zinc-800/40 text-zinc-400 text-xs font-bold uppercase hover:text-white transition-colors whitespace-nowrap"
      >
        <BookOpen size={14} />
        <span>사용설명서</span>
      </button>
    </div>
  );
};
