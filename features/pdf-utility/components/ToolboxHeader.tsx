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
  onReset: () => void;
}

export const ToolboxHeader: React.FC<ToolboxHeaderProps> = ({
  activeTab, setActiveTab, onClose, onMinimize,
  gridColumns, setGridColumns,
  onSelectAll, onSelectOdd, onSelectEven, onClearSelection,
  onUndo, hasUndo, onAddFile, files, onRemoveFile, onOpenFileManager, onReset
}) => {
  return (
    <div className="flex flex-col border-b border-zinc-800/50 bg-zinc-900/80 backdrop-blur-md w-full">
      <div className="flex items-center h-20 w-full px-4">
        {/* Left Section: Brand & Identity - STRICTLY matching Sidebar Width (380px) */}
        <div className="w-[380px] min-w-[380px] max-w-[380px] flex items-center pl-3 pr-6 space-x-4 shrink-0 border-r border-white/5 h-full bg-black/20">
          <div className="p-2.5 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl shadow-[0_8px_20px_rgba(37,99,235,0.3)]">
            <Zap size={22} className="text-white" />
          </div>
          <div className="flex flex-col min-w-0">
            <h2 className="text-[17px] font-black text-white tracking-tighter uppercase leading-tight truncate">PDF Utility Suite</h2>
            <div className="flex items-center space-x-1.5 mt-0.5">
              <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-500 text-[8px] font-black rounded border border-blue-500/20 uppercase tracking-widest">PRO</span>
              <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">v1.9.38</p>
            </div>
          </div>
        </div>

        {/* Right Content Area: Justify-Between to push selection tools to the far right */}
        <div className="flex-1 flex items-center justify-between h-full min-w-0 pl-10 pr-4">
          
          {/* Left-aligned Group: History + File Info */}
          <div className="flex items-center space-x-3">
            {/* History Tools - REVERTED TO P-1 */}
            <div 
              className="flex items-center bg-zinc-950/50 p-1 rounded-2xl border border-white/5 shadow-inner h-12 shrink-0"
              style={{ WebkitAppRegion: 'no-drag' } as any}
            >
              <button
                onClick={onUndo}
                disabled={!hasUndo}
                style={{ WebkitAppRegion: 'no-drag' } as any}
                className={`flex items-center space-x-2 px-4 h-10 rounded-xl text-[12px] font-black transition-all ${hasUndo
                    ? 'bg-zinc-800 text-amber-500 hover:bg-amber-500/10 hover:text-amber-400 shadow-lg active:scale-95'
                    : 'text-zinc-500 cursor-not-allowed opacity-50'
                  }`}
                title="되돌리기 (Ctrl+Z)"
              >
                <RotateCcw size={14} className={hasUndo ? 'animate-in spin-in-180 duration-500' : ''} />
                <span>되돌리기</span>
              </button>
              <div className="w-px h-6 bg-white/5 mx-1" />
              <button
                onClick={onReset}
                style={{ WebkitAppRegion: 'no-drag' } as any}
                className="flex items-center space-x-2 px-4 h-10 rounded-xl text-[12px] font-black transition-all bg-zinc-800 text-red-500 hover:bg-red-500/10 hover:text-red-400 shadow-lg active:scale-95"
                title="모든 파일 및 설정 초기화"
              >
                <Trash2 size={14} />
                <span>초기화</span>
              </button>
            </div>

            {/* File Info - REVERTED TO P-1 */}
            <div className="flex items-center bg-zinc-950/50 p-1 rounded-2xl border border-white/5 shadow-inner h-12 shrink-0">
              <button
                onClick={onOpenFileManager}
                style={{ WebkitAppRegion: 'no-drag' } as any}
                className="flex items-center space-x-2 px-4 h-10 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl border border-white/5 transition-all shadow-md active:scale-95"
              >
                <FileText size={16} className="text-blue-500" />
                <span className="text-[12px] font-black tracking-tight whitespace-nowrap">
                  {files.length > 0 ? `총 ${files.length}개의 파일 로드됨` : '로드된 파일 없음'}
                </span>
                <span className="text-[10px] text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded ml-2 hidden sm:block">
                  순서 관리
                </span>
              </button>
            </div>
          </div>

          {/* Right-aligned Group: Selection + View Grid + Window Controls */}
          <div className="flex items-center space-x-4">
            {/* Selection Tools - KEEPING THE EXTRA PADDING AS REQUESTED */}
            <div className="flex items-center bg-zinc-950/50 p-1 pl-4 rounded-2xl border border-white/5 shadow-inner h-12 shrink-0">
              <div className="hidden xl:flex items-center px-4 mr-2 border-r border-white/5 h-6">
                <span className="text-[11px] font-black text-zinc-500 uppercase tracking-tight">Selection</span>
              </div>
              <div className="flex items-center space-x-1 pl-5">
                <span className="text-[12px] font-bold text-zinc-400 mr-2">페이지 선택 :</span>
                <button onClick={onSelectAll} style={{ WebkitAppRegion: 'no-drag' } as any} className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all">전체</button>
                <button onClick={onSelectOdd} style={{ WebkitAppRegion: 'no-drag' } as any} className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all">홀수</button>
                <button onClick={onSelectEven} style={{ WebkitAppRegion: 'no-drag' } as any} className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-400 hover:bg-white/5 hover:text-white transition-all">짝수</button>
                <div className="w-[1px] h-4 bg-zinc-800 mx-1" />
                <button onClick={onClearSelection} style={{ WebkitAppRegion: 'no-drag' } as any} className="px-3 h-10 rounded-xl text-[12px] font-black text-zinc-600 hover:text-red-400 transition-all">해제</button>
              </div>
            </div>

            {/* View Grid Tools - REVERTED TO P-1 */}
            <div className="flex items-center bg-zinc-950/50 p-1 rounded-2xl border border-white/5 shadow-inner h-12 shrink-0">
              <div className="flex items-center px-4 mr-2 border-r border-white/5 h-6">
                <span className="text-[11px] font-black text-zinc-500 uppercase tracking-tight">View Grid</span>
              </div>
              <div className="relative">
                <select
                  value={gridColumns}
                  onChange={(e) => setGridColumns(parseInt(e.target.value))}
                  style={{ WebkitAppRegion: 'no-drag' } as any}
                  className="appearance-none bg-zinc-900 border border-zinc-800 text-white text-[12px] font-black pl-4 pr-10 h-10 rounded-xl focus:outline-none focus:border-blue-500/50 transition-all cursor-pointer shadow-lg"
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

            {/* Window Controls - Separated slightly */}
            <div className="flex items-center space-x-1 pl-4 border-l border-white/5 ml-2">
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
      </div>
    </div>
  );
};
