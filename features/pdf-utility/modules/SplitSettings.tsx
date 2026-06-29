import React from 'react';
import { Scissors, Layout, BookOpen } from 'lucide-react';
import { ConfirmApplyButton } from '../components/ConfirmApplyButton';
import { selectAllInputProps } from '../../../components/pdf/utility/inputFocusUtils';

interface SplitSettingsProps {
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => void;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  isSplitModified: boolean;
  isProcessing: boolean;
  onConfirmApply: () => void;
}

export function SplitSettings({
  splitMode, setSplitMode, centerBleed, setCenterBleed,
  isSplitModified, isProcessing, onConfirmApply
}: SplitSettingsProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => setSplitMode('vertical')}
          className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${
            splitMode === 'vertical' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600'
          }`}
          title="좌우로 2등분합니다"
        >
          <Layout size={18} className="mb-1" />
          <span className="text-[11px] font-black">좌우 분할</span>
        </button>
        <button
          onClick={() => setSplitMode('horizontal')}
          className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${
            splitMode === 'horizontal' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600'
          }`}
          title="상하로 2등분합니다"
        >
          <Layout size={18} className="mb-1 rotate-90" />
          <span className="text-[11px] font-black">상하 분할</span>
        </button>
        <button
          onClick={() => setSplitMode('saddle')}
          className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${
            splitMode === 'saddle' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600'
          }`}
          title="중철 제본용 문서를 2등분합니다"
        >
          <BookOpen size={18} className="mb-1" />
          <span className="text-[11px] font-black">중철 자르기</span>
        </button>
      </div>

      <div className="bg-zinc-900/80 p-3 rounded-xl border border-white/5 space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-black text-zinc-500 uppercase tracking-wider">중앙 도련 (Bleed)</label>
          <div className="flex items-center space-x-2">
            <input
              type="number"
              value={centerBleed}
              onChange={(e) => setCenterBleed(Number(e.target.value))}
              className="w-16 bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-[12px] font-bold text-blue-400 focus:outline-none focus:border-blue-500 text-right"
              {...selectAllInputProps}
            />
            <span className="text-[10px] font-bold text-zinc-600 uppercase">mm</span>
          </div>
        </div>
      </div>

      <ConfirmApplyButton
        visible={isSplitModified && splitMode !== 'none'}
        onConfirm={onConfirmApply}
        isProcessing={isProcessing}
        label="분할"
        hint="점선으로 자를 위치를 확인한 뒤 확정하면 분할 미리보기가 생성됩니다."
      />
    </div>
  );
}
