
import React from 'react';
import { JobSettings, ImpositionMode, JobSettingField } from '../../../types';
import { Scissors, AlertTriangle, ArrowLeftRight, Maximize, Link, Unlink } from 'lucide-react';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';

interface TrimBleedSectionUIProps {
  settings: JobSettings;
  onSettingChange: (field: JobSettingField, value: any) => void;
  onResetToOriginal: () => void;
  isBindingMode: boolean;
  isSaddleStitchWithCreepAndGutter: boolean;
}

export const TrimBleedSectionUI: React.FC<TrimBleedSectionUIProps> = ({ settings, onSettingChange, onResetToOriginal, isBindingMode, isSaddleStitchWithCreepAndGutter }) => {
// [NEW] 원본 사이즈와 재단 사이즈 차이 감지 로직
  const [isEditing, setIsEditing] = React.useState(false); // [NEW] 입력 중일 때는 경고를 숨기기 위한 상태

  const isCreepActive = settings.mode === ImpositionMode.SaddleStitch && (settings.creepMargin || 0) > 0;
  const isPerfectBinding = settings.mode === ImpositionMode.PerfectBinding;

  const originalW = settings.originalSize?.width || 0;
  const originalH = settings.originalSize?.height || 0;
  const trimW = settings.trimWidth || 0;
  const trimH = settings.trimHeight || 0;

  // [MOD] 사용자가 조절한 원본 스케일이 있다면 그 수치를 기준으로 비교합니다.
  const effOriginalW = settings.contentScaleX || originalW;
  const effOriginalH = settings.contentScaleY || originalH;

  const hasFiles = !!settings.filePath;
  // [MOD] 사용자가 의도하지 않게 이미지가 잘려나가는 경우(재단선 < 원본)에만 경고
  // [MOD] 임계값 완화 (사용자 요청: 양쪽 3mm씩 총 6mm 미만 차이는 허용)
  const isDiffLarge = hasFiles && !isEditing && effOriginalW > 0 && !settings.twoPageLayoutMode && (
    (trimW < effOriginalW - 6.0 || trimH < effOriginalH - 6.0) &&
    (trimH < effOriginalW - 6.0 || trimW < effOriginalH - 6.0) // 회전 고려
  );

  const handleSwapDimensions = () => {
    const currentW = settings.trimWidth;
    const currentH = settings.trimHeight;
    onSettingChange('trimWidth', currentH);
    onSettingChange('trimHeight', currentW);
  };

  return (
    <section className={`p-[clamp(3px,0.5vh,8px)] rounded-lg border transition-all duration-300 ${isDiffLarge ? 'bg-red-900/10 border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' : (isCreepActive ? 'bg-amber-900/20 border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.1)]' : 'bg-blue-900/10 border-blue-800/30')}`}>
      <div className="flex items-center justify-between flex-nowrap mb-[clamp(1px,0.3vh,4px)] px-0.5">
        <div className="flex items-center space-x-1.5 text-sky-400 shrink-0">
          <Scissors size={14} className="scale-[clamp(0.8,1vh,1)]" />
          <h3 className="text-[clamp(10px,1.1vh,13px)] font-bold uppercase tracking-tight whitespace-nowrap">재단 및 도련</h3>
        </div>

        <div className="flex items-center space-x-1 ml-2 flex-nowrap shrink-0">
          {isDiffLarge && (
            <div className="flex items-center text-red-500 animate-pulse">
              <AlertTriangle size={10} className="mr-1" />
              <span className="text-[9px] font-black uppercase">차이 큼</span>
            </div>
          )}
          {isCreepActive && !isDiffLarge && (
            <div className="flex items-center text-amber-500 animate-pulse">
              <AlertTriangle size={10} className="mr-1" />
              <span className="text-[9px] font-black uppercase">보정 활성</span>
            </div>
          )}
          <button
            onClick={onResetToOriginal}
            className="flex items-center space-x-1 px-1.5 py-0.5 bg-zinc-800/50 hover:bg-green-500/20 border border-zinc-700/50 hover:border-green-500/50 rounded-md text-zinc-400 hover:text-green-400 transition-all group h-[clamp(18px,2.2vh,22px)] shrink-0"
            title="재단 사이즈를 원본 파일 크기로 되돌립니다"
          >
            <Maximize size={10} strokeWidth={2.5} className="group-hover:scale-110 transition-transform scale-[clamp(0.7,1vh,1)]" />
            <span className="text-[clamp(8px,1vh,10px)] font-bold whitespace-nowrap">원본크기</span>
          </button>
          <button
            onClick={handleSwapDimensions}
            className="flex items-center space-x-1 px-1.5 py-0.5 bg-zinc-800/50 hover:bg-sky-500/20 border border-zinc-700/50 hover:border-sky-500/50 rounded-md text-zinc-400 hover:text-sky-400 transition-all group h-[clamp(18px,2.2vh,22px)] shrink-0"
            title="너비와 높이 값을 서로 맞바꿉니다"
          >
            <ArrowLeftRight size={10} strokeWidth={2.5} className="group-hover:rotate-180 transition-transform duration-300 scale-[clamp(0.7,1vh,1)]" />
            <span className="text-[clamp(8px,1vh,10px)] font-bold whitespace-nowrap">너비 높이 교환</span>
          </button>
        </div>
      </div>

      <div className="flex items-end space-x-1 mb-[clamp(2px,0.4vh,6px)]">
        <div className="flex-1">
          <label className={`block text-[clamp(8px,1vh,10px)] mb-0.5 uppercase font-black tracking-tighter ${isDiffLarge ? 'text-red-400' : (isCreepActive ? 'text-amber-200/50' : 'text-blue-200/70')}`}>재단 너비 (W)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-all ${isDiffLarge ? 'border-red-500/80 ring-1 ring-red-500/30' : (isCreepActive ? 'border-amber-700/50' : 'border-blue-700/50')}`}>
            <DebouncedNumberInput
              className="w-full px-1 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={settings.trimWidth}
              onChange={(val) => onSettingChange('trimWidth', val)}
              onFocus={() => setIsEditing(true)}
              onBlur={() => setIsEditing(false)}
            />
            <div className={`px-1 flex items-center border-l ${isDiffLarge ? 'bg-red-900/30 border-red-800/50' : (isCreepActive ? 'bg-amber-900/20 border-amber-800/50' : 'bg-blue-900/20 border-blue-800/50')}`}>
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>

        {/* 비율 고정 버튼: 입력칸과 높이를 완벽하게 일치시킴 */}
        <div className="flex flex-col shrink-0">
            <button 
                onClick={() => onSettingChange('trimAspectRatioLocked', !settings.trimAspectRatioLocked)}
                className={`w-[clamp(18px,2.2vh,24px)] h-[clamp(20px,2.8vh,30px)] rounded-md flex items-center justify-center transition-all border ${
                    settings.trimAspectRatioLocked 
                        ? 'bg-blue-600/20 border-blue-500/50 text-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.15)]' 
                        : 'bg-zinc-800/50 border-zinc-700 text-zinc-500 hover:text-zinc-300'
                }`}
                title="재단 사이즈 비율 고정/해제"
            >
                {settings.trimAspectRatioLocked ? <Link size={11} strokeWidth={3} /> : <Unlink size={11} strokeWidth={3} />}
            </button>
        </div>

        <div className="flex-1">
          <label className={`block text-[clamp(8px,1vh,10px)] mb-0.5 uppercase font-black tracking-tighter ${isDiffLarge ? 'text-red-400' : (isCreepActive ? 'text-amber-200/50' : 'text-blue-200/70')}`}>재단 높이 (H)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-all ${isDiffLarge ? 'border-red-500/80 ring-1 ring-red-500/30' : (isCreepActive ? 'border-amber-700/50' : 'border-blue-700/50')}`}>
            <DebouncedNumberInput
              className="w-full px-1 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={settings.trimHeight}
              onChange={(val) => onSettingChange('trimHeight', val)}
              onFocus={() => setIsEditing(true)}
              onBlur={() => setIsEditing(false)}
            />
            <div className={`px-1 flex items-center border-l ${isDiffLarge ? 'bg-red-900/30 border-red-800/50' : (isCreepActive ? 'bg-amber-900/20 border-amber-800/50' : 'bg-blue-900/20 border-blue-800/50')}`}>
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
      </div>

      {isDiffLarge && (
        <div className="mb-[clamp(2px,0.4vh,6px)] p-1.5 bg-red-950/40 border border-red-500/40 rounded-md text-[9.5px] flex items-center space-x-1.5 text-red-300 animate-in slide-in-from-top-1 duration-300">
          <AlertTriangle size={12} className="shrink-0 text-red-500" />
          <p className="font-medium leading-none">
            설정된 원본 크기({effOriginalW.toFixed(1)}x{effOriginalH.toFixed(1)})와 재단 사이즈의 차이가 큽니다.
          </p>
        </div>
      )}

      <div className="grid grid-cols-[auto_1fr_auto] gap-1 px-1 items-center">
        {/* Bleed Group */}
        <div className="flex items-center space-x-1.5">
          <div className="flex flex-col shrink-0 text-zinc-400 leading-tight mr-1">
            <span className="text-[10.5px] font-black uppercase tracking-tighter">도련</span>
            <span className="text-[8.5px] font-bold opacity-70">(Bleed)</span>
          </div>
          <div className="bg-zinc-950 rounded-md border border-zinc-800 px-1 py-0 flex items-center h-[clamp(22px,2.8vh,30px)] focus-within:border-sky-500/50 transition-colors shadow-inner">
            <DebouncedNumberInput
              step="0.5"
              className="w-11 bg-transparent text-right outline-none text-white text-[clamp(11px,1.3vh,14px)] font-bold"
              value={settings.bleed}
              onChange={(val) => onSettingChange('bleed', val)}
            />
            <span className="text-[8.5px] ml-1 text-zinc-600 font-bold tracking-tighter">mm</span>
          </div>
        </div>

        {/* Center Slot for Full Bleed Button */}
        <div className="flex justify-center min-w-[60px]">
          {isPerfectBinding && (
            <button
              onClick={() => onSettingChange('fullBleedMode', !settings.fullBleedMode)}
              className={`h-[clamp(20px,2.6vh,28px)] px-2.5 rounded-md border flex items-center space-x-1 transition-all animate-in fade-in zoom-in-95 duration-200 ${settings.fullBleedMode
                ? 'bg-purple-600 border-purple-500 text-white shadow-[0_0_10px_rgba(147,51,234,0.3)]'
                : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500'
                }`}
            >
              <Maximize size={12} strokeWidth={2.5} className={settings.fullBleedMode ? "text-white" : "text-zinc-400"} />
              <span className="text-[9px] font-black uppercase whitespace-nowrap">풀블리드</span>
            </button>
          )}
        </div>

        {/* Gutter Group */}
        <div
          className={`flex items-center space-x-1.5 transition-opacity ${isBindingMode ? 'opacity-100' : 'opacity-20 grayscale pointer-events-none'}`}
        >
          <div className="flex flex-col shrink-0 text-zinc-400 leading-tight mr-1 text-right">
            <span className="text-[10px] font-black uppercase tracking-tighter">제본</span>
            <span className="text-[10px] font-black uppercase tracking-tighter">여백</span>
          </div>
          <div className="bg-zinc-950 rounded-md border border-zinc-800 px-1 py-0 flex items-center h-[clamp(22px,2.8vh,30px)] focus-within:border-sky-500/50 transition-colors shadow-inner">
            <DebouncedNumberInput
              step="0.5"
              className="w-11 bg-transparent text-right outline-none text-white text-[clamp(11px,1.3vh,14px)] font-bold"
              value={settings.bindingGutter}
              onChange={(val) => onSettingChange('bindingGutter', val)}
              disabled={!isBindingMode}
            />
            <span className="text-[8.5px] ml-1 text-zinc-600 font-bold tracking-tighter">mm</span>
          </div>
        </div>
      </div>

      {isSaddleStitchWithCreepAndGutter && (
        <div className="mt-[clamp(2px,0.4vh,6px)] p-2 bg-amber-900/40 border border-amber-500/50 rounded-md text-[10px] flex items-start space-x-1.5 text-amber-300 animate-in fade-in">
          <AlertTriangle size={14} className="shrink-0 mt-px text-amber-500" />
          <p className="font-medium leading-snug"><b>주의:</b> 밀림보정과 제본 여백(Gutter)이 동시 적용되었습니다. 제본 여백(Gutter)은 책등의 물리적 공간을, 밀림보정은 시각적 위치를 보정합니다. 의도된 설정인지 확인하세요.</p>
        </div>
      )}

      {settings.mode === ImpositionMode.SaddleStitch && (
        <div className={`mt-[clamp(2px,0.4vh,6px)] pt-[clamp(2px,0.4vh,6px)] border-t flex items-center justify-between transition-colors ${isCreepActive ? 'border-amber-800/30' : 'border-blue-800/30'}`}>
          <div className="flex flex-col">
            <span className={`text-[clamp(9px,1.1vh,12px)] font-bold ${isCreepActive ? 'text-amber-400' : 'text-purple-300'}`}>밀림 보정 (Creep)</span>
          </div>
          <div className="flex items-center space-x-2">
            {/* 용지 무게 입력 (gsm) */}
            <div className={`bg-zinc-900 rounded-md border px-1 py-0 flex items-center h-[clamp(20px,2.8vh,30px)] transition-all border-zinc-700/50 hover:border-sky-500/50`}>
              <span className="text-[8px] mr-1 text-zinc-500 font-bold uppercase">용지무게</span>
              <DebouncedNumberInput
                step="1"
                className={`w-10 bg-transparent text-right outline-none text-[clamp(10px,1.2vh,14px)] font-bold text-sky-400`}
                value={settings.creepPaperWeight || 0}
                onChange={(val) => onSettingChange('creepPaperWeight', val)}
                placeholder="0"
              />
              <span className="text-[8px] ml-1 text-zinc-600 font-bold">gsm</span>
            </div>

            {/* 보정값 출력/입력 (mm) */}
            <div className={`bg-zinc-900 rounded-md border px-1 py-0 flex items-center h-[clamp(20px,2.8vh,30px)] transition-all ${isCreepActive ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-purple-500/50'}`}>
              <DebouncedNumberInput
                step="0.1"
                className={`w-14 bg-transparent text-right outline-none text-[clamp(11px,1.3vh,15px)] font-bold ${isCreepActive ? 'text-amber-400' : 'text-purple-200'}`}
                value={settings.creepMargin || 0}
                onChange={(val) => onSettingChange('creepMargin', val)}
              />
              <span className="text-[9px] ml-1 text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
