
import React from 'react';
import { JobSettings, ImpositionMode, JobSettingField } from '../../../types';
import { SectionCard } from '../../ui/SectionCard';
import { Grid } from 'lucide-react';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';

interface GutterSectionUIProps {
    settings: JobSettings;
    displayRows: number;
    displayCols: number;
    onSettingChange: (field: JobSettingField, value: any) => void;
}

export const GutterSectionUI: React.FC<GutterSectionUIProps> = ({ settings, displayRows, displayCols, onSettingChange }) => {
    const isGutterDisabled = settings.mode === ImpositionMode.SaddleStitch || settings.mode === ImpositionMode.CutAndStack;
    const gutterDisabledTitle = settings.mode === ImpositionMode.CutAndStack
        ? "한권 재단 적재 모드에서는 '재단 및 도련' 섹션의 제본 여백(Gutter) 값을 사용합니다."
        : settings.mode === ImpositionMode.SaddleStitch
            ? "중철 모드에서는 이 값을 자동으로 계산합니다."
            : "";

    return (
        <SectionCard icon={<Grid size={16} />} title="판형 구성 및 여백">
            <div className="flex items-center justify-between mb-[clamp(1px,0.3vh,4px)]">
                <span className="text-[clamp(9px,1.1vh,11px)] font-bold text-zinc-300">판형 배치</span>
                <div className="flex items-center space-x-1.5">
                    {settings.mode === ImpositionMode.SaddleStitch && (
                        <div className="flex items-center space-x-1 mr-2 px-1.5 py-0.5 bg-blue-900/30 border border-blue-700/50 rounded animate-in fade-in zoom-in duration-300">
                            <input
                                type="checkbox"
                                id="saddleStitchCopy"
                                className="w-3.5 h-3.5 text-blue-500 rounded bg-zinc-800 border-zinc-600 cursor-pointer"
                                checked={!!settings.saddleStitchCopy}
                                onChange={(e) => onSettingChange('saddleStitchCopy', e.target.checked)}
                            />
                            <label htmlFor="saddleStitchCopy" className="text-[10px] font-bold text-blue-100 cursor-pointer whitespace-nowrap">복제</label>
                        </div>
                    )}
                    <input type="checkbox" id="autoFlow" className="w-4 h-4 text-blue-600 rounded bg-zinc-700" checked={settings.autoFlow} onChange={(e) => onSettingChange('autoFlow', e.target.checked)} />
                    <label htmlFor="autoFlow" className="text-[clamp(8px,1vh,11px)] text-zinc-400 cursor-pointer">자동 계산</label>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
                <div className={`flex items-center border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-colors ${settings.autoFlow
                        ? 'bg-zinc-900/50 border-zinc-700'
                        : 'bg-zinc-800 border-blue-600/50'
                    }`}>
                    <label className="w-16 text-[clamp(8px,1vh,10px)] text-zinc-400 font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 whitespace-nowrap">가로</label>
                    <DebouncedNumberInput
                        min="1"
                        isInteger={true}
                        className={`w-full h-full px-1 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent outline-none text-center ${settings.autoFlow ? 'text-zinc-500' : 'text-white'
                            }`}
                        value={displayCols}
                        disabled={settings.autoFlow}
                        onChange={(val) => onSettingChange('cols', Math.max(1, val))}
                    />
                </div>
                <div className={`flex items-center border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-colors ${settings.autoFlow
                        ? 'bg-zinc-900/50 border-zinc-700'
                        : 'bg-zinc-800 border-blue-600/50'
                    }`}>
                    <label className="w-16 text-[clamp(8px,1vh,10px)] text-zinc-400 font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 whitespace-nowrap">세로</label>
                    <DebouncedNumberInput
                        min="1"
                        isInteger={true}
                        className={`w-full h-full px-1 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent outline-none text-center ${settings.autoFlow ? 'text-zinc-500' : 'text-white'
                            }`}
                        value={displayRows}
                        disabled={settings.autoFlow}
                        onChange={(val) => onSettingChange('rows', Math.max(1, val))}
                    />
                </div>
            </div>
            <div className="text-[clamp(9px,1.1vh,11px)] font-bold text-zinc-300 mt-[clamp(2px,0.5vh,6px)] mb-[clamp(1px,0.3vh,4px)]">판형 사이 여백</div>
            <div className="grid grid-cols-2 gap-1.5">
                <div
                    className={`flex items-center bg-zinc-800 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-opacity ${isGutterDisabled ? 'opacity-40' : 'border-zinc-600'}`}
                    title={gutterDisabledTitle}
                >
                    <label className="w-16 text-[clamp(8px,1vh,10px)] text-zinc-400 font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 whitespace-nowrap">좌우 (X)</label>
                    <DebouncedNumberInput
                        className="w-full h-full px-1 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent text-white outline-none text-center"
                        value={settings.gutterHorizontal}
                        onChange={(val) => onSettingChange('gutterHorizontal', val)}
                        disabled={isGutterDisabled}
                    />
                </div>
                <div className="flex items-center bg-zinc-800 border border-zinc-600 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden">
                    <label className="w-16 text-[clamp(8px,1vh,10px)] text-zinc-400 font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 whitespace-nowrap">상하 (Y)</label>
                    <DebouncedNumberInput
                        className="w-full h-full px-1 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent text-white outline-none text-center"
                        value={settings.gutterVertical}
                        onChange={(val) => onSettingChange('gutterVertical', val)}
                    />
                </div>
            </div>
        </SectionCard>
    );
};
