import React from 'react';
import { Scissors, Layout, BookOpen } from 'lucide-react';

interface SplitSettingsProps {
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => void;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  handleSplitExecution: () => void;
}

export const SplitSettings: React.FC<SplitSettingsProps> = ({
  splitMode, setSplitMode, centerBleed, setCenterBleed, handleSplitExecution
}) => {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setSplitMode('vertical')}
          className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${
            splitMode === 'vertical' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600'
          }`}
        >
          <Layout size={18} className="mb-1" />
          <span className="text-[11px] font-black">좌우 분할</span>
        </button>
        <button
          onClick={() => setSplitMode('saddle')}
          className={`flex flex-col items-center justify-center p-2 rounded-xl border-2 transition-all ${
            splitMode === 'saddle' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600'
          }`}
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
              onFocus={(e) => e.target.select()}
            />
            <span className="text-[10px] font-bold text-zinc-600 uppercase">mm</span>
          </div>
        </div>
      </div>

      <button
        onClick={handleSplitExecution}
        className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-[13px] transition-all shadow-lg shadow-blue-900/20 active:scale-[0.98] flex items-center justify-center space-x-2"
      >
        <Scissors size={16} />
        <span>페이지 즉시 분할 실행</span>
      </button>
    </div>
  );
};
