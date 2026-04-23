import React from 'react';
import { Trash2, ExternalLink, PlusSquare, Eraser, FilePlus, Zap, CheckCircle2 } from 'lucide-react';

interface EditSettingsProps {
  targetPages: string;
  setTargetPages: (val: string) => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleBatchExecution: (mode: 'extract' | 'delete') => void;
  handleInsertBlank: (pos: 'before' | 'after') => void;
  handleClearDeleted: () => void;
  hasDeletedPages: boolean;
  deleteAfterExtract: boolean;
  setDeleteAfterExtract: (val: boolean) => void;
}

export const EditSettings: React.FC<EditSettingsProps> = ({
  targetPages, setTargetPages, insertCount, setInsertCount,
  handleBatchExecution, handleInsertBlank, handleClearDeleted, hasDeletedPages,
  deleteAfterExtract, setDeleteAfterExtract
}) => {
  return (
    <div className="space-y-4">
      {/* 1. Action Selection */}
      <div className="space-y-3">
        <div className="flex items-center space-x-2 mb-1">
          <Zap size={14} className="text-zinc-500" />
          <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">페이지 작업 실행</span>
        </div>

        {/* Extraction & Deletion */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => handleBatchExecution('extract')}
            className="flex items-center justify-center space-x-2 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-[11px] shadow-lg transition-all active:scale-95"
          >
            <ExternalLink size={14} />
            <span>선택 추출</span>
          </button>
          <button
            onClick={() => handleBatchExecution('delete')}
            className="flex items-center justify-center space-x-2 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl font-black text-[11px] shadow-lg transition-all active:scale-95"
          >
            <Trash2 size={14} />
            <span>선택 삭제</span>
          </button>
        </div>

        {/* Blank Page Insertion & Options */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleInsertBlank('before')}
              className="flex items-center justify-center space-x-2 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl font-black text-[11px] transition-all border border-white/5 active:scale-95"
            >
              <FilePlus size={14} />
              <span>앞에 빈페이지</span>
            </button>
            <button
              onClick={() => handleInsertBlank('after')}
              className="flex items-center justify-center space-x-2 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl font-black text-[11px] transition-all border border-white/5 active:scale-95"
            >
              <FilePlus size={14} />
              <span>뒤에 빈페이지</span>
            </button>
          </div>
          
          <div className="flex items-center space-x-2">
            <div className="flex-1 flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 transition-all focus-within:border-blue-500">
              <span className="text-[11px] font-black text-zinc-500 uppercase mr-2 whitespace-nowrap">삽입 페이지</span>
              <input 
                type="number"
                min={1}
                className="w-full bg-transparent text-[13px] font-bold text-white focus:outline-none"
                value={insertCount}
                onChange={(e) => setInsertCount(Math.max(1, Number(e.target.value)))}
                onFocus={(e) => e.target.select()}
              />
            </div>
            <div 
              className={`flex-1 flex items-center justify-center bg-zinc-950 border rounded-xl px-3 py-2.5 cursor-pointer transition-all ${
                deleteAfterExtract ? 'border-red-500/50 bg-red-500/5' : 'border-zinc-800 hover:border-zinc-700'
              }`}
              onClick={() => setDeleteAfterExtract(!deleteAfterExtract)}
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center mr-2 transition-all ${
                deleteAfterExtract ? 'bg-red-500 border-red-500' : 'border-zinc-700'
              }`}>
                {deleteAfterExtract && <CheckCircle2 size={12} className="text-white" />}
              </div>
              <span className={`text-[11px] font-black uppercase transition-colors ${deleteAfterExtract ? 'text-red-400' : 'text-zinc-500'}`}>추출 후 원본 삭제</span>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* 2. Unified Range Display (Below Actions) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center space-x-2">
            <CheckCircle2 size={14} className="text-zinc-500" />
            <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">대상 페이지 범위</span>
          </div>
          <span className="text-[10px] text-zinc-600 font-bold">{targetPages ? '입력됨' : '선택 없음'}</span>
        </div>
        
        <div className="relative group">
          <textarea 
            className="w-full bg-zinc-950 border-2 border-zinc-800 group-hover:border-zinc-700 focus:border-blue-500 rounded-2xl px-4 py-4 text-[14px] font-black text-white placeholder:text-zinc-700 focus:outline-none transition-all shadow-inner resize-none min-h-[100px]"
            placeholder="예: 1, 3, 5-10"
            value={targetPages}
            onChange={(e) => setTargetPages(e.target.value)}
            onFocus={(e) => e.target.select()}
            rows={3}
          />
          {targetPages && (
            <button 
              onClick={() => setTargetPages('')}
              className="absolute right-3 top-3 p-1 text-zinc-600 hover:text-white"
            >
              <Eraser size={14} />
            </button>
          )}
        </div>
        <p className="text-[10px] text-zinc-600 font-medium px-1">
          그리드에서 페이지를 클릭하거나 범위를 직접 입력하세요.
        </p>
      </div>

      {/* 3. Utility Actions */}
      {hasDeletedPages && (
        <div className="pt-4 animate-in slide-in-from-bottom-2 duration-500">
          <button
            onClick={handleClearDeleted}
            className="w-full py-3 bg-red-600/10 hover:bg-red-600 border border-red-500/30 hover:border-red-500 text-red-500 hover:text-white rounded-2xl font-black text-[12px] transition-all flex items-center justify-center space-x-2 shadow-lg"
          >
            <Trash2 size={16} />
            <span>지워진 페이지 완전히 삭제 (휴지통 비우기)</span>
          </button>
        </div>
      )}
    </div>
  );
};
