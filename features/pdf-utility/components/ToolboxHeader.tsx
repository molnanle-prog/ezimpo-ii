import React from 'react';
import { X, Zap, Scissors, Trash2, Maximize, Files, RotateCcw } from 'lucide-react';

interface ToolboxHeaderProps {
  activeTab: 'combine' | 'split' | 'edit' | 'size' | null;
  setActiveTab: (tab: 'combine' | 'split' | 'edit' | 'size' | null) => void;
  onClose: () => void;
  isProcessing: boolean;
  statusMessage: string;
  progress: number;
  gridColumns: number;
  setGridColumns: (cols: number) => void;
  onSelectAll: () => void;
  onSelectOdd: () => void;
  onSelectEven: () => void;
  onClearSelection: () => void;
  onUndo: () => void;
  hasUndo: boolean;
}

export const ToolboxHeader: React.FC<ToolboxHeaderProps> = ({
  activeTab, setActiveTab, onClose, isProcessing, statusMessage, progress,
  gridColumns, setGridColumns,
  onSelectAll, onSelectOdd, onSelectEven, onClearSelection,
  onUndo, hasUndo
}) => {
  const tabs = [
    { id: 'combine', label: '파일 병합', icon: <Files size={14} /> },
    { id: 'split', label: '페이지 분할', icon: <Scissors size={14} /> },
    { id: 'edit', label: '페이지 편집', icon: <Trash2 size={14} /> },
    { id: 'size', label: '사이즈/여백', icon: <Maximize size={14} /> },
  ] as const;

  return (
    <div className="flex flex-col border-b border-zinc-800/50 bg-zinc-900/80 backdrop-blur-md">
      <div className="flex items-center justify-between px-8 py-5">
        <div className="flex items-center space-x-4">
          <div className="p-3 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl shadow-[0_8px_20px_rgba(37,99,235,0.3)]">
            <Zap size={24} className="text-white" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white tracking-tighter uppercase leading-tight">PDF Utility Suite</h2>
            <div className="flex items-center space-x-2">
              <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-500 text-[9px] font-black rounded border border-blue-500/20 uppercase tracking-widest">Standalone</span>
              <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.2em]">Toolbox v1.9.38</p>
            </div>
          </div>
        </div>

        {/* Selection Tools */}
        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
          <div className="flex items-center px-3 mr-2 border-r border-white/5">
            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Select</span>
          </div>
          <div className="flex items-center space-x-1">
            <button
              onClick={onSelectAll}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all"
            >
              전체
            </button>
            <button
              onClick={onSelectOdd}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all"
            >
              홀수
            </button>
            <button
              onClick={onSelectEven}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all"
            >
              짝수
            </button>
            <div className="w-[1px] h-4 bg-zinc-800 mx-1" />
            <button
              onClick={onClearSelection}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-600 hover:text-red-400 transition-all"
            >
              해제
            </button>
          </div>
        </div>

        {/* Undo Tool */}
        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
          <button
            onClick={onUndo}
            disabled={!hasUndo}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className={`flex items-center space-x-2 px-4 h-10 rounded-xl text-[12px] font-black transition-all ${
              hasUndo 
                ? 'bg-zinc-800 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 shadow-lg active:scale-95' 
                : 'text-zinc-700 cursor-not-allowed opacity-30'
            }`}
            title="되돌리기 (Ctrl+Z)"
          >
            <RotateCcw size={14} className={hasUndo ? 'animate-in spin-in-180 duration-500' : ''} />
            <span>되돌리기</span>
          </button>
        </div>

        {/* Grid Column Selector */}
        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
          <div className="flex items-center px-3 mr-2 border-r border-white/5">
            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Grid</span>
          </div>
          <div className="flex items-center space-x-1">
            {[2, 4, 6, 8].map((cols) => (
              <button
                key={cols}
                onClick={() => setGridColumns(cols)}
                style={{ WebkitAppRegion: 'no-drag' } as any}
                className={`w-10 h-10 rounded-xl flex items-center justify-center text-[13px] font-black transition-all duration-300 ${
                  gridColumns === cols 
                    ? 'bg-blue-600 text-white shadow-[0_4px_12px_rgba(37,99,235,0.4)] scale-105' 
                    : 'text-zinc-500 hover:bg-white/5 hover:text-white'
                }`}
              >
                {cols}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-6">
          {isProcessing && (
            <div className="flex items-center space-x-4 px-4 py-2 bg-zinc-800/50 rounded-2xl border border-white/5">
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-black text-blue-400 animate-pulse tracking-tighter uppercase">{statusMessage}</span>
                <span className="text-[12px] font-black text-white">{progress}%</span>
              </div>
              <div className="w-32 h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-white/5">
                <div 
                  className="h-full bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.5)] transition-all duration-300" 
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <button 
            onClick={onClose}
            className="p-2.5 hover:bg-red-500/10 hover:text-red-500 rounded-2xl transition-all text-zinc-500 group"
            style={{ WebkitAppRegion: 'no-drag' } as any}
          >
            <X size={22} className="group-hover:rotate-90 transition-transform duration-300" />
          </button>
        </div>
      </div>
    </div>
  );
};
