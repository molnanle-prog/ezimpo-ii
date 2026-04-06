
import React from 'react';
import { JobSettings, ImpositionMode, JobSettingField } from '../../../types';
import { IMPOSITION_LABELS } from '../../../constants';
import { Grid, Layers, Repeat, ArrowRightLeft } from 'lucide-react';
import { SectionCard } from '../../ui/SectionCard';

interface LayoutSectionUIProps {
    settings: JobSettings;
    showRotation: boolean;
    isSR: boolean;
    showDoubleSided: boolean;
    isNumberingDoubleActive: boolean;
    canDoSRDoubleSided: boolean;
    onSettingChange: (field: JobSettingField, value: any) => void;
    onBackFileLoad?: (file: File) => void;
}

const ORDERED_MODES = [
    ImpositionMode.StepAndRepeat,
    ImpositionMode.PerfectBinding,
    ImpositionMode.SaddleStitch,
    ImpositionMode.CutAndStack,
    ImpositionMode.NUp,
];

export const LayoutSectionUI: React.FC<LayoutSectionUIProps> = ({
    settings,
    showRotation,
    isSR,
    showDoubleSided,
    isNumberingDoubleActive,
    canDoSRDoubleSided,
    onSettingChange,
    onBackFileLoad,
}) => {
    const isModeRequiringDoubleSided = settings.mode === ImpositionMode.SaddleStitch;
    const isNumberingEnabled = isSR && settings.numbering.enabled;
    const isNUp = settings.mode === ImpositionMode.NUp;

    const gridLayoutClasses = showRotation ? 'grid-cols-2' : 'grid-cols-1';

    return (
        <SectionCard icon={<Grid size={16} />} title="작업 모드">
            <select className="w-full py-1 px-2 text-[clamp(12px,1.3vh,15px)] bg-zinc-800 border border-zinc-600 rounded-lg outline-none text-zinc-100 mb-[clamp(1px,0.3vh,4px)] h-[clamp(22px,3vh,32px)]" value={settings.mode} onChange={(e) => onSettingChange('mode', e.target.value as ImpositionMode)}>
                {ORDERED_MODES.map((m) => (
                    <option key={m} value={m}>{IMPOSITION_LABELS[m]}</option>
                ))}
            </select>

            {/* N-Up 전용 옵션 패널 (모드 선택 아래에 표시) */}
            {isNUp && (
                <div className="bg-zinc-900/60 p-2 rounded-lg border border-zinc-700/50 mt-1 mb-1 grid grid-cols-2 gap-1.5 animate-in slide-in-from-top-1 fade-in duration-200">
                    <button
                        onClick={() => onSettingChange('nUpStackOrder', !settings.nUpStackOrder)}
                        className={`flex flex-col items-center justify-center p-1.5 rounded border transition-all ${settings.nUpStackOrder
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300'
                            }`}
                        title="재단 후 포개었을 때 순서가 연결되도록 세로 방향으로 배치합니다"
                    >
                        <Layers size={14} className="mb-0.5" />
                        <span className="text-[9px] font-black">적재순 배열</span>
                    </button>
                    <button
                        onClick={() => onSettingChange('nUpReverseOrder', !settings.nUpReverseOrder)}
                        className={`flex flex-col items-center justify-center p-1.5 rounded border transition-all ${settings.nUpReverseOrder
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300'
                            }`}
                        title="페이지 순서를 역순으로 배치합니다"
                    >
                        <Repeat size={14} className="mb-0.5" />
                        <span className="text-[9px] font-black">역순배열</span>
                    </button>

                    {/* [NEW] Dual-Doc, Repeat Back, and Double Sided Options */}
                    <div className="col-span-2 grid grid-cols-3 gap-1 mt-0.5 pt-1 border-t border-zinc-700/50">
                        <label className={`flex items-center justify-center space-x-1 p-1 rounded border cursor-pointer transition-all ${settings.doubleSided
                                ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300'
                            }`}
                        >
                            <input
                                type="checkbox"
                                className="w-3 h-3 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                checked={settings.doubleSided || false}
                                onChange={(e) => onSettingChange('doubleSided', e.target.checked)}
                            />
                            <span className="text-[10px] font-bold">양면</span>
                        </label>

                        <label className={`flex items-center justify-center space-x-1 p-1 rounded border cursor-pointer transition-all ${settings.repeatBackPage
                                ? 'bg-amber-600/20 border-amber-500/50 text-amber-300'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                            } ${!settings.doubleSided ? 'opacity-40 grayscale pointer-events-none' : ''}`}
                            title={!settings.doubleSided ? '양면 모드에서만 활성화됩니다' : '뒷면을 무조건 마지막 페이지 또는 뒷면 파일의 내용으로 반복합니다'}
                        >
                            <input
                                type="checkbox"
                                className="w-3 h-3 rounded text-amber-500 bg-zinc-800 border-zinc-600 shrink-0"
                                checked={settings.repeatBackPage || false}
                                onChange={(e) => onSettingChange('repeatBackPage', e.target.checked)}
                                disabled={!settings.doubleSided}
                            />
                            <span className="text-[10px] font-bold">뒷면 반복</span>
                        </label>

                        <button
                            onClick={() => {
                                const input = document.createElement('input');
                                input.type = 'file';
                                input.accept = '.pdf';
                                input.onchange = (e) => {
                                    const file = (e.target as HTMLInputElement).files?.[0];
                                    if (file && onBackFileLoad) onBackFileLoad(file);
                                };
                                input.click();
                            }}
                            className={`flex items-center justify-center space-x-1 p-1 rounded border transition-all ${settings.backFilePath
                                    ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                                } ${!settings.doubleSided ? 'opacity-40 grayscale pointer-events-none' : ''}`}
                            title={!settings.doubleSided ? '양면 모드에서만 활성화됩니다' : '뒷면에 사용할 별도의 PDF 파일을 불러옵니다'}
                            disabled={!settings.doubleSided}
                        >
                            <ArrowRightLeft size={11} className="shrink-0" />
                            <span className="text-[10px] font-bold truncate">
                                {settings.backFileName ? '뒷면 로드됨' : '파일 선택'}
                            </span>
                        </button>
                    </div>
                </div>
            )}

            {/* 기존 옵션들 (N-Up이 아닐 때만 표시) */}
            {!isNUp && (showRotation || showDoubleSided || isSR) && (
                <div className={`grid ${gridLayoutClasses} gap-1.5 mt-1`}>
                    {/* 1. 1p 회전 */}
                    {showRotation && (
                        <div className="bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-[clamp(22px,3vh,32px)]">
                            <label className="flex items-center justify-center w-full space-x-1.5 cursor-pointer select-none">
                                <input type="checkbox" className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0" checked={settings.rotatePage1} onChange={(e) => onSettingChange('rotatePage1', e.target.checked)} />
                                <span className="text-[clamp(9px,1.1vh,11px)] font-medium text-blue-200 whitespace-nowrap pt-0.5">#1 회전</span>
                            </label>
                        </div>
                    )}

                    {/* 2. 양면 및 뒷면 180도 회전 (단면/양면 반복 배열 / N-Up 모드 전용) */}
                    {(isSR || isNUp) ? (
                        <div className="grid grid-cols-2 gap-1.5 h-[clamp(22px,3vh,32px)] w-full">
                            <div
                                className="bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-full"
                            >
                                <label className="flex items-center justify-center w-full space-x-1.5 select-none cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                        checked={settings.doubleSided}
                                        onChange={(e) => onSettingChange('doubleSided', e.target.checked)}
                                    />
                                    <span className="text-[clamp(9px,1.1vh,11px)] font-medium whitespace-nowrap pt-0.5 text-blue-200">양면</span>
                                </label>
                            </div>
                            <div
                                className={`bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-full ${!settings.doubleSided ? 'opacity-40 grayscale-[0.5]' : ''}`}
                                title={!settings.doubleSided ? '양면 모드일 때만 활성화됩니다.' : '뒷면(짝수 페이지)만 180도 뒤집어서 출력합니다.'}
                            >
                                <label className={`flex items-center justify-center w-full space-x-1 select-none ${!settings.doubleSided ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                        checked={settings.stepAndRepeatRotateBackside || false}
                                        onChange={(e) => onSettingChange('stepAndRepeatRotateBackside', e.target.checked)}
                                        disabled={!settings.doubleSided}
                                    />
                                    <span className={`text-[clamp(9px,1.1vh,11px)] font-medium whitespace-nowrap pt-0.5 ${!settings.doubleSided ? 'text-zinc-500' : 'text-blue-200'}`}>뒷면 180° 회전</span>
                                </label>
                            </div>
                        </div>
                    ) : (
                        showDoubleSided && (
                            <div className={`bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-[clamp(22px,3vh,32px)] ${isModeRequiringDoubleSided ? 'opacity-70' : ''}`}>
                                <label className={`flex items-center justify-center w-full space-x-1.5 select-none ${isModeRequiringDoubleSided ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                        checked={settings.doubleSided}
                                        onChange={(e) => onSettingChange('doubleSided', e.target.checked)}
                                        disabled={isModeRequiringDoubleSided}
                                    />
                                    <span className="text-[clamp(9px,1.1vh,11px)] text-blue-200 font-medium whitespace-nowrap pt-0.5">양면</span>
                                </label>
                            </div>
                        )
                    )}
                </div>
            )}
        </SectionCard>
    );
};
