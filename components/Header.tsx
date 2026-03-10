
import React from 'react';
import { LicenseInfo, ImpositionMode } from '../types';
import { useSettings } from '../state/AppContext';
import { SheetControl } from './header/SheetControl';
import { SettingsToggles } from './header/SettingsToggles';

import { ActionButtons } from './header/ActionButtons';
import { WindowControls } from './WindowControls';
import { Printer, ShieldCheck, AlertTriangle, Loader2 } from 'lucide-react';
import { PreflightResults } from '../hooks/usePreflight';

interface HeaderProps {
  currentSheet: number;
  totalSheets: number;
  sheetNavMax: number;
  licenseInfo: LicenseInfo;
  onExport: () => void;
  isExportDisabled: boolean;
  onShowLicense: () => void;
  onShowManual: () => void;
  onShowSystem: () => void;
  onFileLoad: (file: File, isReplacement: boolean) => void;
  preflight: {
    isScanning: boolean;
    results: PreflightResults | null;
    error: string | null;
    onShowDetails: () => void;
  };
}

export const Header: React.FC<HeaderProps> = (props) => {
  const { state: { job } } = useSettings();
  const { preflight } = props;

  // [User Request] Revert label to 'Sheet' for consistency
  const sheetControlLabel = 'Sheet';

  return (
    <header className="h-14 bg-zinc-950 border-b border-zinc-800 flex items-stretch justify-between z-20 shrink-0 drag-region select-none relative">
      <div className="flex items-center px-6 space-x-6 overflow-x-auto custom-scrollbar-hide h-full">
        <div className="no-drag">
          <SheetControl
            label={sheetControlLabel}
            currentSheet={props.currentSheet}
            totalSheets={props.totalSheets}
            sheetNavMax={props.sheetNavMax}
          />
        </div>



        <div className="no-drag">
          <ActionButtons
            licenseInfo={props.licenseInfo}
            onShowLicense={props.onShowLicense}
            onShowManual={props.onShowManual}
            preflight={props.preflight}
          />
        </div>
      </div>

      <div className="flex items-center h-full z-30">
        <div className="mr-4 flex items-center no-drag">
          <SettingsToggles onFileLoad={props.onFileLoad} />
        </div>

        <div className="flex items-center mr-3 no-drag">
          <button
            onClick={props.onExport}
            disabled={props.isExportDisabled}
            className="h-9 px-4 text-sm bg-green-600 hover:bg-green-500 text-white rounded-md font-bold flex items-center space-x-2 shadow-md transition-all active:scale-95 disabled:opacity-50 disabled:scale-100 shrink-0 whitespace-nowrap"
          >
            <Printer size={16} />
            <span>Export PDF</span>
          </button>
        </div>

        <div className="h-5 w-px bg-zinc-800 shrink-0 mr-1"></div>
        <WindowControls />
      </div>
    </header>
  );
};
