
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
}

const ORDERED_MODES = [
    ImpositionMode.PerfectBinding,
    ImpositionMode.SaddleStitch,
    ImpositionMode.CutAndStack,
    ImpositionMode.StepAndRepeat,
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
                <div className="bg-zinc-900/60 p-2 rounded-lg border border-zinc-700/50 mt-1 mb-1 grid grid-cols-3 gap-1.5 animate-in slide-in-from-top-1 fade-in duration-200">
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
                    <button
                        onClick={() => onSettingChange('doubleSided', !settings.doubleSided)}
                        className={`flex flex-col items-center justify-center p-1.5 rounded border transition-all ${settings.doubleSided
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300'
                            }`}
                        title="앞/뒤 페이지를 짝지어 배치합니다"
                    >
                        <ArrowRightLeft size={14} className="mb-0.5" />
                        <span className="text-[9px] font-black">양면배치</span>
                    </button>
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

                    {/* 2. 양면 및 뒷면 180도 회전 (단면/양면 반복 배열 모드 전용) */}
                    {isSR ? (
                        <div className="grid grid-cols-2 gap-1.5 h-[clamp(22px,3vh,32px)] w-full">
                            <div
                                className={`bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-full ${isNumberingEnabled ? 'opacity-40 grayscale-[0.5]' : ''}`}
                                title={isNumberingEnabled ? '넘버링이 켜져 있을 때는 넘버링 설정 팝업에서 양면을 제어하세요.' : ''}
                            >
                                <label className={`flex items-center justify-center w-full space-x-1.5 select-none ${!canDoSRDoubleSided || isNumberingEnabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                        checked={settings.doubleSided}
                                        onChange={(e) => onSettingChange('doubleSided', e.target.checked)}
                                        disabled={!canDoSRDoubleSided || isNumberingEnabled}
                                    />
                                    <span className={`text-[clamp(9px,1.1vh,11px)] font-medium whitespace-nowrap pt-0.5 ${isNumberingEnabled ? 'text-zinc-500' : 'text-blue-200'}`}>양면</span>
                                </label>
                            </div>
                            <div
                                className={`bg-blue-900/20 p-0.5 rounded-lg border border-blue-800/50 flex items-center justify-center h-full ${!settings.doubleSided || isNumberingEnabled ? 'opacity-40 grayscale-[0.5]' : ''}`}
                                title={!settings.doubleSided ? '양면 모드일 때만 활성화됩니다.' : (isNumberingEnabled ? '넘버링 모드에서는 지원하지 않습니다.' : '뒷면(짝수 페이지)만 180도 뒤집어서 출력합니다.')}
                            >
                                <label className={`flex items-center justify-center w-full space-x-1 select-none ${!settings.doubleSided || isNumberingEnabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded text-blue-500 bg-zinc-800 border-zinc-600 shrink-0"
                                        checked={settings.stepAndRepeatRotateBackside || false}
                                        onChange={(e) => onSettingChange('stepAndRepeatRotateBackside', e.target.checked)}
                                        disabled={!settings.doubleSided || isNumberingEnabled}
                                    />
                                    <span className={`text-[clamp(9px,1.1vh,11px)] font-medium whitespace-nowrap pt-0.5 ${!settings.doubleSided || isNumberingEnabled ? 'text-zinc-500' : 'text-blue-200'}`}>뒷면 180° 회전</span>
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
