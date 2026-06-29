import React, { useState } from 'react';
import { Trash2, RotateCw, CheckCircle2, FilePlus } from 'lucide-react';
import { ToolboxVisualPageItem } from '../types/utility.types';
import { SplitPreviewOverlay } from './SplitPreviewOverlay';

interface ToolboxPageItemProps {
  page: ToolboxVisualPageItem;
  index: number;
  isSelected: boolean;
  onToggleSelect: (index: number, multi: { shift: boolean, ctrl: boolean }) => void;
  onRotate: (index: number) => void;
  onDelete: (index: number) => void;
  aspectRatio: number;
  onReorder: (fromId: string, toId: string, position: 'left' | 'right') => void;
  onContextMenu: (index: number, e: React.MouseEvent) => void;
  showSplitOverlay?: boolean;
  splitMode?: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed?: number;
  isEditTarget?: boolean;
  isInsertSource?: boolean;
}

export function ToolboxPageItem(props: ToolboxPageItemProps) {
  const {
    page, index, isSelected, onToggleSelect, onRotate, onDelete, aspectRatio,
    showSplitOverlay, splitMode = 'none', centerBleed = 0, isEditTarget, isInsertSource
  } = props;

  const isBlank = page.type === 'blank';

  const [dropPosition, setDropPosition] = useState<'left' | 'right' | null>(null);

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('text/plain', page.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    setDropPosition(x < rect.width / 2 ? 'left' : 'right');
  };

  const handleDragLeave = (e: React.DragEvent) => {
    setDropPosition(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const pos = dropPosition || 'right';
    setDropPosition(null);
    const sourceId = e.dataTransfer.getData('text/plain');
    if (props.onReorder && sourceId && sourceId !== page.id) {
      props.onReorder(sourceId, page.id, pos);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (props.onContextMenu) props.onContextMenu(index, e);
  };

  // [NEW] 90도 또는 270도 회전 여부 판별 (원본 대비)
  const is90Rotated = (page.rotation % 180) !== 0;
  const originalAspectRatio = page.aspectRatio || aspectRatio;
  const currentAspectRatio = is90Rotated ? 1 / originalAspectRatio : originalAspectRatio;

  return (
    <div 
      draggable
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={handleContextMenu}
      className={`group relative flex flex-col items-center p-2 rounded-xl transition-all duration-300 cursor-pointer ${
        isSelected ? 'bg-blue-600/10 scale-[1.02]' : 'hover:bg-white/5'
      }`}
      onClick={(e) => onToggleSelect(index, { shift: e.shiftKey, ctrl: e.metaKey || e.ctrlKey })}
    >
      {/* Drop Indicators */}
      {dropPosition === 'left' && (
        <div className="absolute -left-1.5 top-2 bottom-6 w-1.5 bg-blue-500 rounded-full shadow-[0_0_15px_rgba(59,130,246,1)] z-50 animate-pulse pointer-events-none" />
      )}
      {dropPosition === 'right' && (
        <div className="absolute -right-1.5 top-2 bottom-6 w-1.5 bg-blue-500 rounded-full shadow-[0_0_15px_rgba(59,130,246,1)] z-50 animate-pulse pointer-events-none" />
      )}

      <div 
        className={`relative overflow-hidden rounded-lg border-2 shadow-lg transition-all duration-300 ${
          isEditTarget
            ? 'border-blue-400 ring-2 ring-blue-500/40 ring-offset-1 ring-offset-zinc-950'
            : isSelected
              ? 'border-blue-500 shadow-blue-500/20'
              : isBlank
                ? 'border-dashed border-blue-400/60'
                : 'border-zinc-800 group-hover:border-zinc-600'
        }`}
        style={{ 
          width: '100%', 
          aspectRatio: `${currentAspectRatio}`,
          backgroundColor: isBlank ? 'rgba(59, 130, 246, 0.06)' : '#ffffff'
        }}
      >
        {isBlank ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1 pointer-events-none">
            <FilePlus size={20} className="text-blue-400/50" />
            <span className="text-[9px] font-black text-blue-400/70 uppercase">빈 페이지</span>
          </div>
        ) : page.thumbUrl ? (
          <img 
            src={page.thumbUrl} 
            alt={`Page ${(page.displayPageIndex ?? page.originalPageIndex ?? index) + 1}`}
            className={`w-full h-full object-contain transition-all duration-500 ${page.isDeleted ? 'opacity-20 grayscale scale-95' : ''}`}
            style={{ 
              transform: `rotate(-${page.rotation}deg) scale(${is90Rotated ? (currentAspectRatio > 1 ? currentAspectRatio : 1 / currentAspectRatio) : 1})`,
            }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-700 text-[10px] font-black uppercase">
            Loading...
          </div>
        )}

        {showSplitOverlay && splitMode !== 'none' && !isBlank && (
          <SplitPreviewOverlay
            splitMode={splitMode}
            centerBleedMm={centerBleed}
            pageWidthMm={page.width || 210}
            pageHeightMm={page.height || 297}
            visible
          />
        )}

        {isEditTarget && !isBlank && (
          <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-blue-400/90 rounded-md m-1">
            <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-black text-blue-400 bg-black/60 px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
              작업 대상
            </span>
          </div>
        )}

        {isInsertSource && !isBlank && (
          <div className="absolute inset-0 pointer-events-none border-2 border-dashed border-emerald-400/90 rounded-md m-1">
            <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[8px] font-black text-emerald-400 bg-black/60 px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
              삽입 소스
            </span>
          </div>
        )}

        {/* Deleted Overlay */}
        {page.isDeleted && (
          <div className="absolute inset-0 flex items-center justify-center bg-red-950/20 pointer-events-none">
            <div className="p-4 rounded-full bg-red-600/20 border border-red-500/50 backdrop-blur-sm animate-pulse">
              <Trash2 size={32} className="text-red-500 opacity-50" />
            </div>
          </div>
        )}

        {/* Status Badges */}
        <div className="absolute top-2 left-2 flex flex-col space-y-1">
          {isSelected && (
            <div className="bg-blue-600 text-white p-1 rounded-full shadow-lg border border-white/20 animate-in zoom-in duration-300 w-fit">
              <CheckCircle2 size={12} />
            </div>
          )}
          {/* Orientation Badge [NEW] - 가시성 개선 */}
          <div className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-tight border shadow-lg flex items-center justify-center min-w-[32px] ${
            (page.width || 0) > (page.height || 0) 
              ? 'bg-purple-600 border-purple-400 text-white shadow-[0_0_10px_rgba(168,85,247,0.5)]' 
              : 'bg-blue-600 border-blue-400 text-white shadow-[0_0_10px_rgba(37,99,235,0.5)]'
          }`}>
            {(page.width || 0) > (page.height || 0) ? '가로' : '세로'}
          </div>
        </div>

        {/* Quick Action Overlay (Now in corners to prevent accidental clicks) */}
        <div className="absolute top-2 right-2 flex flex-col space-y-1.5 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
          <button 
            onClick={(e) => { e.stopPropagation(); onRotate(index); }}
            className="w-8 h-8 flex items-center justify-center bg-zinc-900/90 hover:bg-white text-zinc-400 hover:text-black rounded-full shadow-xl border border-white/10 transition-all hover:scale-110 active:scale-90"
            title="회전"
          >
            <RotateCw size={14} />
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); onDelete(index); }}
            className={`w-8 h-8 flex items-center justify-center rounded-full shadow-xl border transition-all hover:scale-110 active:scale-90 ${
              page.isDeleted 
                ? 'bg-blue-600 text-white border-blue-400 hover:bg-blue-500' 
                : 'bg-red-600/90 text-white border-red-400 hover:bg-red-500'
            }`}
            title={page.isDeleted ? "삭제 취소" : "삭제"}
          >
            <Trash2 size={14} className={page.isDeleted ? 'rotate-180' : ''} />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-col items-center">
        <span className={`text-[11px] font-black tracking-tighter ${isSelected ? 'text-blue-400' : 'text-zinc-400'}`}>
          PAGE {(page.displayPageIndex ?? page.originalPageIndex ?? index) + 1}
        </span>
        {page.fileName && (
          <span className="text-[9px] text-zinc-500 font-bold truncate max-w-[120px] uppercase mt-0.5">
            {page.fileName}
          </span>
        )}
      </div>
    </div>
  );
};
