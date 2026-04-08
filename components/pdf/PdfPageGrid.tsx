import React from 'react';
import { ChevronDown, RotateCw, LayoutGrid, List, FilePlus, PlusCircle, Trash2 } from 'lucide-react';
import { VisualPageItem, FileItem } from './types';
import { PdfPageItem } from './PdfPageItem';
import { FILE_COLORS } from './utils';

interface PdfPageGridProps {
  visualPages: VisualPageItem[];
  files: FileItem[];
  selectedIndices: Set<number>;
  setSelectedIndices: (indices: Set<number>) => void;
  showSelectMenu: boolean;
  setShowSelectMenu: (show: boolean) => void;
  selectMenuRef: React.RefObject<HTMLDivElement>;
  handleUndo: () => void;
  undoStackLength: number;
  layoutMode: 'default' | 'horizontal' | 'vertical';
  setLayoutMode: (mode: 'default' | 'horizontal' | 'vertical') => void;
  viewMode: 'list' | 'grid';
  setViewMode: (mode: 'list' | 'grid') => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  docAspectRatio: number;
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed: number;
  handleQuickInsertBlank: () => void;
  handleQuickDelete: () => void;
  handleQuickRotate: () => void;
}

export const PdfPageGrid: React.FC<PdfPageGridProps> = ({
  visualPages,
  files,
  selectedIndices,
  setSelectedIndices,
  showSelectMenu,
  setShowSelectMenu,
  selectMenuRef,
  handleUndo,
  undoStackLength,
  layoutMode,
  setLayoutMode,
  viewMode,
  setViewMode,
  fileInputRef,
  docAspectRatio,
  splitMode,
  centerBleed,
  handleQuickInsertBlank,
  handleQuickDelete,
  handleQuickRotate
}) => {
  
  const getFileColor = (fileId?: string) => {
    const fIdx = files.findIndex(f => f.id === fileId);
    return fIdx !== -1 ? FILE_COLORS[fIdx % FILE_COLORS.length] : 'transparent';
  };

  const handlePageClick = (idx: number, e: React.MouseEvent) => {
    const newSelected = new Set(selectedIndices);
    if (e.shiftKey && selectedIndices.size > 0) {
      const last = Array.from(selectedIndices).pop() || 0;
      const start = Math.min(last, idx);
      const end = Math.max(last, idx);
      for (let i = start; i <= end; i++) newSelected.add(i);
    } else {
      if (newSelected.has(idx)) newSelected.delete(idx);
      else newSelected.add(idx);
    }
    setSelectedIndices(newSelected);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-zinc-950/30">
      <div className="flex items-center justify-between px-6 py-2 border-b border-zinc-800/80 bg-zinc-950/40 backdrop-blur-md overflow-visible relative z-[60]">
        <div className="flex items-center space-x-2 shrink-0 h-[34px]">
          <div className="flex items-center space-x-1">
            <div className="relative" ref={selectMenuRef}>
              <button 
                onClick={() => setShowSelectMenu(!showSelectMenu)}
                className="h-[34px] flex items-center space-x-2 px-3 bg-zinc-900 rounded-xl border border-zinc-800 text-[11px] font-extrabold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all active:scale-95"
              >
                <span>{'\uD398\uC774\uC9C0 \uC120\uD0DD'}</span>
                <ChevronDown size={12} className={`transition-transform duration-200 ${showSelectMenu ? 'rotate-180' : ''}`} />
              </button>
              
              {showSelectMenu && (
                <div className="absolute top-full left-0 mt-2 w-40 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl z-[100] py-2 animate-in fade-in slide-in-from-top-2">
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    {'\uC804\uCCB4 \uC120\uD0DD'}
                  </button>
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => i % 2 === 0))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    {'\uC9DD\uC218 \uD398\uC774\uC9C0 \uC120\uD0DD'}
                  </button>
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => i % 2 !== 0))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    {'\uD640\uC218 \uD398\uC774\uC9C0 \uC120\uD0DD'}
                  </button>
                </div>
              )}
            </div>

            <button 
              onClick={() => setSelectedIndices(new Set())} 
              disabled={selectedIndices.size === 0}
              className={`h-[34px] px-4 text-[11px] font-extrabold transition-all rounded-xl border ${selectedIndices.size > 0 ? 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800' : 'bg-transparent border-zinc-900 text-zinc-700 cursor-not-allowed opacity-50'}`}
            >
              {'\uC120\uD0DD \uD574\uC81C'}
            </button>
          </div>
          
          <div className="w-px h-5 bg-zinc-800/50 mx-1" />
          <button 
            onClick={handleUndo} 
            disabled={undoStackLength === 0} 
            className={`h-full flex items-center space-x-2 px-3 bg-zinc-900 rounded-xl border transition-all text-[11px] font-extrabold uppercase tracking-tighter ${undoStackLength > 0 ? 'border-zinc-700 text-orange-400 hover:bg-zinc-800 shadow-lg' : 'border-zinc-800 text-zinc-600 opacity-50'}`}
          >
            <RotateCw size={14} className="rotate-[-180deg]" />
            <span>{'\uC791\uC5C5 \uCDE8\uC18C'}</span>
          </button>
        </div>

        {/* [QUICK ACTIONS] 작업 바로가기 아이콘바 */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center space-x-0.5 bg-zinc-900/80 h-[34px] px-1 rounded-xl border border-zinc-700/50 shadow-2xl backdrop-blur-md">
          <button 
            onClick={handleQuickInsertBlank}
            disabled={selectedIndices.size === 0}
            title={'\uC120\uD0DD \uD398\uC774\uC9C0 \uB4A4\uC5D0 \uBE48 \uD398\uC774\uC9C0 \uC0BD\uC785'}
            className={`w-8 h-7 flex items-center justify-center rounded-lg transition-all ${selectedIndices.size > 0 ? 'text-emerald-400 hover:bg-emerald-500/10 hover:shadow-[0_0_15px_rgba(16,185,129,0.2)]' : 'text-zinc-700 opacity-20'}`}
          >
            <PlusCircle size={16} />
          </button>
          
          <button 
            onClick={handleQuickRotate}
            disabled={selectedIndices.size === 0}
            title={'\uC120\uD0DD \uD398\uC774\uC9C0 90\uB3C4 \uD68C\uC804'}
            className={`w-8 h-7 flex items-center justify-center rounded-lg transition-all ${selectedIndices.size > 0 ? 'text-blue-400 hover:bg-blue-500/10 hover:shadow-[0_0_15px_rgba(59,130,246,0.2)]' : 'text-zinc-700 opacity-20'}`}
          >
            <RotateCw size={16} />
          </button>
          
          <div className="w-px h-3 bg-zinc-800 mx-1" />
          
          <button 
            onClick={handleQuickDelete}
            disabled={selectedIndices.size === 0}
            title={'\uC120\uD0DD \uD398\uC774\uC9C0 \uC0AD\uC81C'}
            className={`w-8 h-7 flex items-center justify-center rounded-lg transition-all ${selectedIndices.size > 0 ? 'text-red-500 hover:bg-red-500/10 hover:shadow-[0_0_15px_rgba(239,68,68,0.2)]' : 'text-zinc-700 opacity-20'}`}
          >
            <Trash2 size={16} />
          </button>
        </div>

        <div className="flex items-center space-x-1 ml-auto h-[34px]">
          <div className="h-full flex items-center bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 box-border">
            {[2, 3, 4].map(num => (
              <button 
                key={num}
                onClick={() => setLayoutMode(num === 2 ? 'horizontal' : num === 3 ? 'default' : 'vertical')}
                className={`w-7 h-full flex items-center justify-center rounded-lg text-[10px] font-extrabold transition-all ${((num === 3 && layoutMode === 'default') || (num === 2 && layoutMode === 'horizontal') || (num === 4 && layoutMode === 'vertical')) ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-300'}`}
              >
                {num}
              </button>
            ))}
          </div>

          <div className="h-full flex items-center bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 box-border">
            <button onClick={() => setViewMode('grid')} title={'\uADF8\uB9AC\uB4DC \uBCF4\uAE30'} className={`w-7 h-full flex items-center justify-center rounded-lg transition-all ${viewMode === 'grid' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-600 hover:text-zinc-400'}`}><LayoutGrid size={15} /></button>
            <button onClick={() => setViewMode('list')} title={'\uB9AC\uC2A4\uD2B8 \uBCF4\uAE30'} className={`w-7 h-7 flex items-center justify-center rounded-lg transition-all ${viewMode === 'list' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-600 hover:text-zinc-400'}`}><List size={15} /></button>
          </div>

          <div className="h-full flex items-center space-x-2 text-[11px] text-zinc-500 font-extrabold tracking-tighter bg-zinc-900 px-3 rounded-xl border border-zinc-800 uppercase box-border">
            <span>{'\uC804\uCCB4'} <span className="text-zinc-200 ml-0.5">{visualPages.length}</span></span>
            <span className="text-zinc-700 font-normal opacity-50 mx-1">|</span>
            <span>{'\uC120\uD0DD'} <span className={`ml-0.5 ${selectedIndices.size > 0 ? 'text-blue-400' : 'text-zinc-600'}`}>{selectedIndices.size}</span></span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8 scrollbar-thin">
        {visualPages.length === 0 ? (
          <div onClick={() => fileInputRef.current?.click()} className="h-full border-2 border-dashed border-zinc-800 rounded-[2.5rem] flex flex-col items-center justify-center text-zinc-600 hover:border-zinc-700 hover:bg-zinc-900/40 transition-all cursor-pointer group">
            <div className="w-20 h-20 bg-zinc-800 rounded-3xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-blue-600/20 group-hover:text-blue-500 transition-all">
              <FilePlus size={32} />
            </div>
            <p className="font-bold text-xl text-zinc-400">{`PDF \uD30C\uC77C\uC744 \uB4DC\uB798\uADF8\uD558\uC5EC \uBD88\uB7EC\uC624\uC138\uC694`}</p>
          </div>
        ) : (
          <div className={`grid gap-4 ${
            viewMode === 'list' 
              ? 'grid-cols-1' 
              : layoutMode === 'horizontal' 
                ? 'grid-cols-2' 
                : layoutMode === 'default' 
                  ? 'grid-cols-3' 
                  : layoutMode === 'vertical' 
                    ? 'grid-cols-4' 
                    : 'grid-cols-5'
          }`}>
            {visualPages.map((page, idx) => (
              <PdfPageItem 
                key={page.id}
                page={page}
                idx={idx}
                isSelected={selectedIndices.has(idx)}
                onClick={(e) => handlePageClick(idx, e)}
                docAspectRatio={docAspectRatio}
                splitMode={splitMode}
                centerBleed={centerBleed}
                filesLength={files.length}
                getFileColor={getFileColor}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
