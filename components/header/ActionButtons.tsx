
import React from 'react';
import { BookOpen, Check, Clock, ShieldCheck, AlertTriangle, Loader2 } from 'lucide-react';
import { LicenseInfo } from '../../types';
import { PreflightResults } from '../../hooks/usePreflight';

interface ActionButtonsProps {
  licenseInfo: LicenseInfo;
  onShowLicense: () => void;
  onShowManual: () => void;
  preflight: {
    isScanning: boolean;
    results: PreflightResults | null;
    error: string | null;
    onShowDetails: () => void;
  };
}

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  licenseInfo,
  onShowLicense,
  onShowManual,
  preflight,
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

  const renderPreflightButton = () => {
    if (preflight.isScanning) {
      return (
        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-blue-800 bg-blue-900/20 text-blue-400 animate-pulse transition-all whitespace-nowrap">
          <Loader2 size={14} className="animate-spin" />
          <span className="text-[11px] font-bold uppercase tracking-wider">Scanning...</span>
        </div>
      );
    }

    if (preflight.error) {
      return (
        <button
          onClick={preflight.onShowDetails}
          className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-red-800 bg-red-900/30 text-red-500 hover:bg-red-800/40 transition-colors text-xs font-bold uppercase tracking-wide whitespace-nowrap"
        >
          <AlertTriangle size={14} />
          <span>Error</span>
        </button>
      );
    }

    if (preflight.results) {
      const hasIssues = preflight.results.summary.totalIssues > 0;
      const theme = hasIssues
        ? 'border-yellow-700 bg-yellow-900/20 text-yellow-500 hover:bg-yellow-900/40'
        : 'border-green-800 bg-green-900/20 text-green-500 hover:bg-green-900/40';

      return (
        <button
          onClick={preflight.onShowDetails}
          className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-colors text-xs font-bold uppercase tracking-wide whitespace-nowrap ${theme}`}
        >
          {hasIssues ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
          <span>
            {hasIssues ? `Issues (${preflight.results.summary.totalIssues})` : 'Clear'}
          </span>
        </button>
      );
    }

    return null;
  };

  return (
    <div className="flex items-center space-x-3 shrink-0">
      <button
        onClick={onShowLicense}
        className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-colors text-xs font-bold uppercase tracking-wide whitespace-nowrap ${licenseInfo.status === 'active'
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
        <span>사용설명서&설정</span>
      </button>

      {renderPreflightButton()}
    </div>
  );
};
