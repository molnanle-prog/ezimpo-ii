import React from 'react';
import { X, Zap, Scissors, Trash2, Maximize, Files, RotateCcw, Plus, FileText, ChevronDown, Minus } from 'lucide-react';
import { ToolboxFileItem } from '../types/utility.types';

interface ToolboxHeaderProps {
  activeTab: 'combine' | 'split' | 'edit' | 'size' | null;
  setActiveTab: (tab: 'combine' | 'split' | 'edit' | 'size' | null) => void;
  onClose: () => void;
  gridColumns: number;
  setGridColumns: (cols: number) => void;
  onSelectAll: () => void;
  onSelectOdd: () => void;
  onSelectEven: () => void;
  onClearSelection: () => void;
  onUndo: () => void;
  hasUndo: boolean;
  onAddFile: () => void;
  files: ToolboxFileItem[];
  onRemoveFile: (id: string) => void;
  onMinimize?: () => void;
  onOpenFileManager?: () => void;
}

export const ToolboxHeader: React.FC<ToolboxHeaderProps> = ({
  activeTab, setActiveTab, onClose, onMinimize,
  gridColumns, setGridColumns,
  onSelectAll, onSelectOdd, onSelectEven, onClearSelection,
  onUndo, hasUndo, onAddFile, files, onRemoveFile, onOpenFileManager
}) => {
  const FILE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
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

        {/* File Management Area [MOD] - Group moved to sidebar, list remains here */}
        <div className="flex-1 flex items-center ml-8 min-w-0">
          <div className="flex-1 flex items-center px-4 justify-end">
            <button
              onClick={onOpenFileManager}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="flex items-center space-x-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl border border-zinc-700 transition-all shadow-md active:scale-95"
            >
              <FileText size={16} className="text-blue-500" />
              <span className="text-[12px] font-black tracking-tight">
                {files.length > 0 ? `총 ${files.length}개의 파일 로드됨` : '로드된 파일 없음'}
              </span>
              <span className="text-[10px] text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded ml-2">
                순서 관리
              </span>
            </button>
          </div>
        </div>

        {/* Undo Tool */}
        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner mr-2">
          <button
            onClick={onUndo}
            disabled={!hasUndo}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className={`flex items-center space-x-2 px-4 h-10 rounded-xl text-[12px] font-black transition-all ${
              hasUndo 
                ? 'bg-zinc-800 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 shadow-lg active:scale-95' 
                : 'text-zinc-500 cursor-not-allowed opacity-50'
            }`}
            title="되돌리기 (Ctrl+Z)"
          >
            <RotateCcw size={14} className={hasUndo ? 'animate-in spin-in-180 duration-500' : ''} />
            <span>되돌리기</span>
          </button>
        </div>

        {/* Selection Tools */}
        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
          <div className="flex items-center px-3 mr-2 border-r border-white/5">
            <span className="text-[11px] font-black text-zinc-500 uppercase tracking-tight">Selection</span>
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

        <div className="flex items-center bg-zinc-950/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
          <div className="flex items-center px-3 mr-2 border-r border-white/5">
            <span className="text-[11px] font-black text-zinc-500 uppercase tracking-tight">View Grid</span>
          </div>
          <div className="relative">
            <select
              value={gridColumns}
              onChange={(e) => setGridColumns(parseInt(e.target.value))}
              style={{ WebkitAppRegion: 'no-drag' } as any}
              className="appearance-none bg-zinc-900 border border-zinc-800 text-white text-[12px] font-black pl-4 pr-8 h-10 rounded-xl focus:outline-none focus:border-blue-500/50 transition-all cursor-pointer shadow-lg"
            >
              {[2, 4, 6, 8, 10, 12].map((cols) => (
                <option key={cols} value={cols}>{cols} 칸 보기</option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-500">
              <ChevronDown size={14} />
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button 
            onClick={onMinimize}
            className="p-2.5 hover:bg-white/5 hover:text-white rounded-2xl transition-all text-zinc-500 group"
            style={{ WebkitAppRegion: 'no-drag' } as any}
          >
            <Minus size={22} />
          </button>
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
