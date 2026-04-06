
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
    const isShiftMode = (settings.mode === ImpositionMode.PerfectBinding || settings.mode === ImpositionMode.CutAndStack) && !settings.rotatePage1;

    const isGutterDisabled = !isShiftMode && (settings.mode === ImpositionMode.SaddleStitch || settings.mode === ImpositionMode.CutAndStack);
    const gutterDisabledTitle = isShiftMode 
        ? "" 
        : settings.mode === ImpositionMode.CutAndStack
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

            {/* [SMART UI] 무선제본 1세트(2판 이하) 조판 시에는 불필요한 간격 설정을 숨겨 제본 여백과의 혼선을 방지합니다. */}
            {!(settings.mode === ImpositionMode.PerfectBinding && (displayRows * displayCols) <= 2) && (
                <>
                    <div className={`text-[clamp(9px,1.1vh,11px)] font-bold mt-[clamp(2px,0.5vh,6px)] mb-[clamp(1px,0.3vh,4px)] ${isShiftMode ? 'text-orange-400 animate-pulse' : 'text-zinc-300'}`}>
                        {isShiftMode ? '판형 이동 및 중앙 간격' : '판형 사이 간격 (Gutter/Gap)'}
                    </div>
                    
                    {isShiftMode ? (
                        <div className="grid grid-cols-3 gap-1">
                            <div className="flex items-center bg-zinc-800 border border-orange-600/50 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden shadow-[0_0_10px_rgba(234,147,51,0.1)]">
                                <label className="w-10 text-[clamp(8px,1vh,9px)] font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 text-orange-300 whitespace-nowrap">X이동</label>
                                <div className="relative flex-1 h-full">
                                    <DebouncedNumberInput
                                        className="w-full h-full px-1 pr-4 text-[clamp(10px,1.2vh,14px)] font-bold bg-transparent text-white outline-none text-center"
                                        value={settings.gutterHorizontal}
                                        onChange={(val) => onSettingChange('gutterHorizontal', val)}
                                        debounceTimeout={150}
                                        title="(-):좌측, (+):우측 이동"
                                    />
                                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[10.5px] text-zinc-500 font-bold pointer-events-none">mm</span>
                                </div>
                            </div>
                            <div className="flex items-center bg-zinc-900 border border-emerald-600/50 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden shadow-[0_0_10px_rgba(16,185,129,0.05)]">
                                <label className="w-10 text-[clamp(8px,1vh,9px)] font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 text-emerald-400 whitespace-nowrap">간격</label>
                                <div className="relative flex-1 h-full">
                                    <DebouncedNumberInput
                                        className="w-full h-full px-1 pr-4 text-[clamp(10px,1.2vh,14px)] font-bold bg-transparent text-emerald-5 outline-none text-center"
                                        value={settings.shiftModeGap}
                                        onChange={(val) => onSettingChange('shiftModeGap', val)}
                                        debounceTimeout={150}
                                        title="마주보는 페이지 사이의 간격"
                                    />
                                     <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[10.5px] text-emerald-700 font-bold pointer-events-none">mm</span>
                                </div>
                            </div>
                            <div className="flex items-center bg-zinc-800 border border-orange-600/50 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden shadow-[0_0_10px_rgba(234,147,51,0.1)]">
                                <label className="w-10 text-[clamp(8px,1vh,9px)] font-bold border-r border-zinc-700 h-full flex items-center justify-center bg-black/10 text-orange-300 whitespace-nowrap">Y이동</label>
                                <div className="relative flex-1 h-full">
                                    <DebouncedNumberInput
                                        className="w-full h-full px-1 pr-4 text-[clamp(10px,1.2vh,14px)] font-bold bg-transparent text-white outline-none text-center"
                                        value={settings.gutterVertical}
                                        onChange={(val) => onSettingChange('gutterVertical', val)}
                                        debounceTimeout={150}
                                        title="(+):상단, (-):하단 이동"
                                    />
                                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[10.5px] text-zinc-500 font-bold pointer-events-none">mm</span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                            <div
                                className={`flex items-center bg-zinc-900/50 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-all ${isGutterDisabled ? 'opacity-40' : 'border-blue-700/50 shadow-[0_0_10px_rgba(59,130,246,0.1)]'}`}
                                title={gutterDisabledTitle}
                            >
                                <label className="w-16 text-[clamp(8px,1vh,10px)] font-bold border-r border-zinc-700/50 h-full flex items-center justify-center bg-blue-900/10 text-zinc-400 whitespace-nowrap">좌우 (X)</label>
                                <div className="relative flex-1 h-full">
                                    <DebouncedNumberInput
                                        className="w-full h-full px-1 pr-9 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent text-white outline-none text-center"
                                        value={settings.gutterHorizontal}
                                        onChange={(val) => onSettingChange('gutterHorizontal', val)}
                                        disabled={isGutterDisabled}
                                        debounceTimeout={300}
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] text-zinc-600 font-bold pointer-events-none">mm</span>
                                </div>
                            </div>
                            <div className={`flex items-center bg-zinc-900/50 border border-blue-700/50 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden shadow-[0_0_10px_rgba(59,130,246,0.1)] transition-all ${settings.mode === ImpositionMode.SaddleStitch ? 'opacity-40' : ''}`}>
                                <label className="w-16 text-[clamp(8px,1vh,10px)] font-bold border-r border-zinc-700/50 h-full flex items-center justify-center bg-blue-900/10 text-zinc-400 whitespace-nowrap">상하 (Y)</label>
                                <div className="relative flex-1 h-full">
                                    <DebouncedNumberInput
                                        className="w-full h-full px-1 pr-9 text-[clamp(11px,1.3vh,15px)] font-bold bg-transparent text-white outline-none text-center"
                                        value={settings.gutterVertical}
                                        onChange={(val) => onSettingChange('gutterVertical', val)}
                                        disabled={settings.mode === ImpositionMode.SaddleStitch}
                                        debounceTimeout={300}
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] text-zinc-600 font-bold pointer-events-none">mm</span>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </SectionCard>
    );
};
