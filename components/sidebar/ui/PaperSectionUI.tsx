
import React from 'react';
import { PaperPreset, JobSettingField } from '../../../types';
import { SectionCard } from '../../ui/SectionCard';
import { FileText, RotateCw, Save, Trash2, X, AlertTriangle } from 'lucide-react';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';

interface PaperSectionUIProps {
  paperWidth: number;
  paperHeight: number;
  rotatePaper: boolean;
  isAspectRatioLocked: boolean;
  allPresets: PaperPreset[];
  selectedId: string;
  isConfirmingDelete: boolean;
  onCancelDelete: () => void;
  onPaperPresetChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onDimensionChange: (dimension: 'paperWidth' | 'paperHeight', value: number, isLocked: boolean) => void;
  onSettingChange: (field: JobSettingField, value: any) => void;
  onSaveUserPreset: () => void;
  onDeleteUserPreset: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onToggleAspectRatioLock: () => void;
  isOverflow?: boolean; // [NEW] 오버플로 상태 추가
}

export const PaperSectionUI: React.FC<PaperSectionUIProps> = ({
  paperWidth,
  paperHeight,
  rotatePaper,
  isAspectRatioLocked,
  allPresets,
  selectedId,
  isConfirmingDelete,
  onCancelDelete,
  onPaperPresetChange,
  onDimensionChange,
  onSettingChange,
  onSaveUserPreset,
  onDeleteUserPreset,
  onToggleAspectRatioLock,
  isOverflow = false,
}) => {

  const rotationAction = (
    <label className="flex items-center space-x-1.5 cursor-pointer p-0.5">
      <input
        type="checkbox"
        className="w-4 h-4 rounded bg-zinc-700 text-blue-500 border-zinc-600 focus:ring-blue-500"
        checked={rotatePaper}
        onChange={(e) => onSettingChange('rotatePaper', e.target.checked)}
      />
      <RotateCw size={12} className="text-zinc-400 scale-[clamp(0.8,1vh,1)]" />
      <span className="text-[clamp(9px,1.1vh,11px)] text-zinc-300 font-bold">회전</span>
    </label>
  );

  const isUserPresetSelected = allPresets.some(p => p.isCustom && String(p.id) === String(selectedId));

  return (
    <SectionCard icon={<FileText size={16} />} title="용지 설정" actions={rotationAction}>
      <div className="flex items-center space-x-1 mb-[clamp(1px,0.3vh,4px)]">
        {!isConfirmingDelete ? (
          <>
            <select
              className={`flex-1 h-[clamp(20px,2.8vh,28px)] px-2 py-0 text-[clamp(10px,1.1vh,12px)] border rounded-md outline-none transition-colors cursor-pointer ${
                isOverflow ? 'animate-pulse-warning border-red-500 bg-red-950/20' : (
                  isUserPresetSelected 
                    ? 'bg-blue-600 border-blue-500 text-white font-bold' 
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                )
              }`}
              value={selectedId}
              onChange={onPaperPresetChange}
            >
              <option value="" className="bg-zinc-900">규격 선택...</option>
              <optgroup label="── 표준 규격 ──" className="bg-zinc-900 font-bold">
                {allPresets.filter(p => !p.isCustom).map(p => (
                  <option key={String(p.name)} value={String(p.name)}>{p.name} ({p.width}x{p.height})</option>
                ))}
              </optgroup>
              {allPresets.some(p => p.isCustom) && (
                <optgroup label="── 사용자 저장 ──" className="bg-zinc-900 font-bold">
                  {allPresets.filter(p => p.isCustom).map(p => (
                    <option key={String(p.id)} value={String(p.id)}>{p.name}</option>
                  ))}
                </optgroup>
              )}
              <option value="custom" className="bg-zinc-900 italic">사용자 정의 수치</option>
            </select>
            <button
              onClick={onDeleteUserPreset}
              className={`h-[clamp(20px,2.8vh,28px)] w-[clamp(20px,2.8vh,28px)] flex-shrink-0 flex items-center justify-center rounded-md border transition-all ${
                isUserPresetSelected 
                  ? 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-red-400 hover:border-red-500' 
                  : 'bg-zinc-800 border-zinc-700 text-zinc-700 opacity-30 cursor-not-allowed'
              }`}
            >
              <Trash2 size={12} className="scale-[clamp(0.8,1vh,1)]" />
            </button>
          </>
        ) : (
          <div className="flex-1 flex items-center bg-red-900/40 border border-red-500 rounded-md h-[clamp(20px,2.8vh,28px)] overflow-hidden animate-in fade-in slide-in-from-right-2">
            <div className="px-2 flex items-center text-red-100 text-[9px] font-black flex-1">
               <AlertTriangle size={10} className="mr-1" /> 정말 삭제?
            </div>
            <button 
              onClick={onDeleteUserPreset} 
              className="h-full px-2 bg-red-600 text-white text-[9px] font-black hover:bg-red-500"
            >
              삭제
            </button>
            <button 
              onClick={onCancelDelete} 
              className="h-full px-2 bg-zinc-700 text-zinc-300 hover:bg-zinc-600"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 items-end">
        <div>
          <label className="block text-[clamp(8px,1vh,10px)] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">너비 (W)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden ${
            isOverflow ? 'animate-pulse-warning border-red-500 ring-1 ring-red-500/50' : 'border-zinc-700'
          }`}>
            <DebouncedNumberInput
              className="w-full px-1.5 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={rotatePaper ? paperHeight : paperWidth}
              onChange={(val) => onDimensionChange(rotatePaper ? 'paperHeight' : 'paperWidth', val)}
            />
            <div className="px-1.5 flex items-center bg-zinc-800 border-l border-zinc-700">
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
        <div>
          <label className="block text-[clamp(8px,1vh,10px)] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">높이 (H)</label>
          <div className={`flex items-stretch bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden ${
            isOverflow ? 'animate-pulse-warning border-red-500 ring-1 ring-red-500/50' : 'border-zinc-700'
          }`}>
            <DebouncedNumberInput
              className="w-full px-1.5 py-0 text-[clamp(11px,1.3vh,15px)] bg-transparent text-white outline-none font-bold text-right"
              value={rotatePaper ? paperWidth : paperHeight}
              onChange={(val) => onDimensionChange(rotatePaper ? 'paperWidth' : 'paperHeight', val)}
            />
            <div className="px-1.5 flex items-center bg-zinc-800 border-l border-zinc-700">
              <span className="text-[9px] text-zinc-500 font-bold">mm</span>
            </div>
          </div>
        </div>
        <button
          onClick={onSaveUserPreset}
          className="h-[clamp(20px,2.8vh,30px)] w-[clamp(20px,2.8vh,30px)] flex items-center justify-center bg-zinc-700 hover:bg-blue-600 text-white rounded-md transition-colors active:scale-90"
        >
          <Save size={12} className="scale-[clamp(0.8,1vh,1)]" />
        </button>
      </div>
    </SectionCard>
  );
};
