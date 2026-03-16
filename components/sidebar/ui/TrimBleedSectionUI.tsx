
import React from 'react';
import { JobSettings, ImpositionMode, JobSettingField } from '../../../types';
import { Scissors, AlertTriangle, ArrowLeftRight, Maximize } from 'lucide-react';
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

  // 15mm 이상 차이가 나면 경고 (정방향/역방향 모두 고려)
  // [MOD] 입력 중(isEditing)일 때는 경고를 표시하지 않음
  const isDiffLarge = !isEditing && originalW > 0 && !settings.twoPageLayoutMode && (
    (Math.abs(originalW - trimW) > 15 || Math.abs(originalH - trimH) > 15) &&
    (Math.abs(originalH - trimW) > 15 || Math.abs(originalW - trimH) > 15)
  );

  const handleSwapDimensions = () => {
    const currentW = settings.trimWidth;
    const currentH = settings.trimHeight;
    onSettingChange('trimWidth', currentH);
    onSettingChange('trimHeight', currentW);
  };

  return (
    <section className={`p-[clamp(3px,0.5vh,8px)] rounded-lg border transition-all duration-300 ${isDiffLarge ? 'bg-red-900/10 border-red-500/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]' : (isCreepActive ? 'bg-amber-900/20 border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.1)]' : 'bg-blue-900/10 border-blue-800/30')}`}>
      <div className="flex items-center justify-between mb-[clamp(1px,0.3vh,4px)] px-0.5">
        <div className="flex items-center space-x-1.5 text-sky-400">
          <Scissors size={14} className="scale-[clamp(0.8,1vh,1)]" />
          <h3 className="text-[clamp(10px,1.1vh,13px)] font-bold uppercase tracking-tight">재단 및 도련(최종사이즈)</h3>
        </div>

        <div className="flex items-center space-x-2">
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
            className="flex items-center space-x-1 px-1.5 py-0.5 bg-zinc-800/50 hover:bg-green-500/20 border border-zinc-700/50 hover:border-green-500/50 rounded-md text-zinc-400 hover:text-green-400 transition-all group h-[clamp(18px,2.2vh,22px)]"
            title="재단 사이즈를 원본 파일 크기로 되돌립니다"
          >
            <Maximize size={10} strokeWidth={2.5} className="group-hover:scale-110 transition-transform scale-[clamp(0.7,1vh,1)]" />
            <span className="text-[clamp(8px,1vh,10px)] font-bold">원본크기</span>
          </button>
          <button
            onClick={handleSwapDimensions}
            className="flex items-center space-x-1 px-1.5 py-0.5 bg-zinc-800/50 hover:bg-sky-500/20 border border-zinc-700/50 hover:border-sky-500/50 rounded-md text-zinc-400 hover:text-sky-400 transition-all group h-[clamp(18px,2.2vh,22px)]"
            title="너비와 높이 값을 서로 맞바꿉니다"
          >
            <ArrowLeftRight size={10} strokeWidth={2.5} className="group-hover:rotate-180 transition-transform duration-300 scale-[clamp(0.7,1vh,1)]" />
            <span className="text-[clamp(8px,1vh,10px)] font-bold">너비 높이 교환</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 mb-[clamp(2px,0.4vh,6px)]">
        <div>
          <label className={`block text-[clamp(8px,1vh,10px)] mb-0.5 uppercase font-black tracking-tighter ${isDiffLarge ? 'text-red-400' : (isCreepActive ? 'text-amber-200/50' : 'text-blue-200/70')}`}>재단 너비 (W)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-all ${isDiffLarge ? 'border-red-500/80 ring-1 ring-red-500/30 animate-pulse-warning' : (isCreepActive ? 'border-amber-700/50' : 'border-blue-700/50')}`}>
            <DebouncedNumberInput
              className="w-full px-1 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={settings.trimWidth}
              onChange={(val) => onSettingChange('trimWidth', val)}
              onFocus={() => setIsEditing(true)}
              onBlur={() => setIsEditing(false)}
            />
            <div className={`px-1.5 flex items-center border-l ${isDiffLarge ? 'bg-red-900/30 border-red-800/50' : (isCreepActive ? 'bg-amber-900/20 border-amber-800/50' : 'bg-blue-900/20 border-blue-800/50')}`}>
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
        <div>
          <label className={`block text-[clamp(8px,1vh,10px)] mb-0.5 uppercase font-black tracking-tighter ${isDiffLarge ? 'text-red-400' : (isCreepActive ? 'text-amber-200/50' : 'text-blue-200/70')}`}>재단 높이 (H)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-all ${isDiffLarge ? 'border-red-500/80 ring-1 ring-red-500/30 animate-pulse-warning' : (isCreepActive ? 'border-amber-700/50' : 'border-blue-700/50')}`}>
            <DebouncedNumberInput
              className="w-full px-1 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={settings.trimHeight}
              onChange={(val) => onSettingChange('trimHeight', val)}
              onFocus={() => setIsEditing(true)}
              onBlur={() => setIsEditing(false)}
            />
            <div className={`px-1.5 flex items-center border-l ${isDiffLarge ? 'bg-red-900/30 border-red-800/50' : (isCreepActive ? 'bg-amber-900/20 border-amber-800/50' : 'bg-blue-900/20 border-blue-800/50')}`}>
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
      </div>

      {isDiffLarge && (
        <div className="mb-[clamp(2px,0.4vh,6px)] p-1.5 bg-red-950/40 border border-red-500/40 rounded-md text-[9.5px] flex items-center space-x-1.5 text-red-300 animate-in slide-in-from-top-1 duration-300">
          <AlertTriangle size={12} className="shrink-0 text-red-500" />
          <p className="font-medium leading-none">
            원본({originalW}x{originalH})과 차이가 큽니다. 재단 사이즈를 확인하세요.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between px-0.5">
        {/* Bleed Group */}
        <div className="flex items-center space-x-1.5">
          <span className="font-bold text-[clamp(8.5px,1vh,11.5px)] text-zinc-300">도련 (Bleed)</span>
          <div className="bg-zinc-900 rounded-md border border-zinc-700 px-1 py-0 flex items-center h-[clamp(18px,2.4vh,26px)]">
            <DebouncedNumberInput
              step="0.5"
              className="w-9 bg-transparent text-right outline-none text-white text-[clamp(11px,1.3vh,15px)] font-bold"
              value={settings.bleed}
              onChange={(val) => onSettingChange('bleed', val)}
            />
            <span className="text-[9px] ml-0.5 text-zinc-500 font-bold">mm</span>
          </div>
        </div>

        {/* Gutter Group with Full Bleed Button */}
        <div className="flex items-center space-x-1.5">
          {/* [NEW] 풀블리드 버튼 (무선제본 시에만 노출) */}
          {isPerfectBinding && (
            <button
              onClick={() => onSettingChange('fullBleedMode', !settings.fullBleedMode)}
              className={`h-[clamp(18px,2.4vh,26px)] px-1.5 rounded-md border flex items-center space-x-1 transition-all ${settings.fullBleedMode
                  ? 'bg-purple-600 border-purple-500 text-white shadow-[0_0_10px_rgba(147,51,234,0.3)]'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-zinc-300 hover:border-zinc-500'
                }`}
              title="양쪽 끝(바깥쪽)으로 페이지를 정렬하여 가운데 여백을 최대화합니다. (회전 방향 반전)"
            >
              <Maximize size={12} strokeWidth={2.5} className={settings.fullBleedMode ? "text-white" : "text-zinc-500"} />
              <span className="text-[9px] font-black uppercase whitespace-nowrap">풀블리드</span>
            </button>
          )}

          <div
            className={`flex items-center space-x-1.5 transition-opacity ${isBindingMode ? 'opacity-100' : 'opacity-30 pointer-events-none'}`}
            title={!isBindingMode ? '중철 또는 무선제본 모드에서만 활성화됩니다.' : ''}
          >
            <span className="font-bold text-[clamp(8.5px,1vh,11.5px)] text-zinc-300">제본여백</span>
            <div className="bg-zinc-900 rounded-md border border-zinc-700 px-1 py-0 flex items-center h-[clamp(18px,2.4vh,26px)]">
              <DebouncedNumberInput
                step="0.5"
                className="w-9 bg-transparent text-right outline-none text-white text-[clamp(11px,1.3vh,15px)] font-bold"
                value={settings.bindingGutter}
                onChange={(val) => onSettingChange('bindingGutter', val)}
                disabled={!isBindingMode}
              />
              <span className="text-[9px] ml-0.5 text-zinc-500 font-bold">mm</span>
            </div>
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
                className={`w-12 bg-transparent text-right outline-none text-[clamp(11px,1.3vh,15px)] font-bold ${isCreepActive ? 'text-amber-400' : 'text-purple-200'}`}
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
