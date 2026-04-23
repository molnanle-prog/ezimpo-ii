import React from 'react';
import { Trash2, ExternalLink, PlusSquare } from 'lucide-react';

interface EditSettingsProps {
  batchMode: 'extract' | 'delete' | null;
  setBatchMode: (mode: 'extract' | 'delete' | null) => void;
  extractRange: string;
  setExtractRange: (val: string) => void;
  deleteRange: string;
  setDeleteRange: (val: string) => void;
  handleBatchExecution: () => void;
  insertPos: 'before' | 'after' | null;
  setInsertPos: (pos: 'before' | 'after' | null) => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleInsertBlank: () => void;
}

export const EditSettings: React.FC<EditSettingsProps> = ({
  batchMode, setBatchMode, extractRange, setExtractRange, deleteRange, setDeleteRange, handleBatchExecution,
  insertPos, setInsertPos, insertCount, setInsertCount, handleInsertBlank
}) => {
  return (
    <div className="space-y-4">
      {/* Batch Operations */}
      <div className="space-y-2">
        <div className="flex items-center space-x-2 mb-1">
          <Trash2 size={14} className="text-zinc-500" />
          <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">일괄 작업 (Batch)</span>
        </div>
        
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setBatchMode('extract')}
            className={`py-1.5 rounded-lg border-2 text-[11px] font-black transition-all ${
              batchMode === 'extract' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900 border-zinc-800 text-zinc-600'
            }`}
          >
            선택 추출
          </button>
          <button
            onClick={() => setBatchMode('delete')}
            className={`py-1.5 rounded-lg border-2 text-[11px] font-black transition-all ${
              batchMode === 'delete' ? 'bg-red-600/10 border-red-500 text-red-400' : 'bg-zinc-900 border-zinc-800 text-zinc-600'
            }`}
          >
            선택 삭제
          </button>
        </div>

        {batchMode && (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-1">
            <input 
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-[12px] font-bold text-white placeholder:text-zinc-700 focus:outline-none focus:border-blue-500"
              placeholder={batchMode === 'extract' ? "추출할 범위 (예: 1,3,5-10)" : "삭제할 범위 (예: 2,4,6)"}
              value={batchMode === 'extract' ? extractRange : deleteRange}
              onChange={(e) => batchMode === 'extract' ? setExtractRange(e.target.value) : setDeleteRange(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={handleBatchExecution}
              className={`w-full py-2 rounded-lg font-black text-[12px] transition-all flex items-center justify-center space-x-2 ${
                batchMode === 'extract' ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
            >
              {batchMode === 'extract' ? <ExternalLink size={14} /> : <Trash2 size={14} />}
              <span>{batchMode === 'extract' ? '범위 추출 실행' : '범위 삭제 실행'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="h-px bg-white/5" />

      {/* Blank Page Insertion */}
      <div className="space-y-2">
        <div className="flex items-center space-x-2 mb-1">
          <PlusSquare size={14} className="text-zinc-500" />
          <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">빈 페이지 삽입</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setInsertPos('before')}
            className={`py-1.5 rounded-lg border-2 text-[11px] font-black transition-all ${
              insertPos === 'before' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900 border-zinc-800 text-zinc-600'
            }`}
          >
            앞에 삽입
          </button>
          <button
            onClick={() => setInsertPos('after')}
            className={`py-1.5 rounded-lg border-2 text-[11px] font-black transition-all ${
              insertPos === 'after' ? 'bg-blue-600/10 border-blue-500 text-blue-400' : 'bg-zinc-900 border-zinc-800 text-zinc-600'
            }`}
          >
            뒤에 삽입
          </button>
        </div>

        {insertPos && (
          <div className="flex items-center space-x-2 animate-in fade-in slide-in-from-top-1">
            <input 
              type="number"
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-[12px] font-bold text-white focus:outline-none focus:border-blue-500"
              value={insertCount}
              onChange={(e) => setInsertCount(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={handleInsertBlank}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg font-black text-[12px] transition-all"
            >
              실행
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
