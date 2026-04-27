import React from 'react';
import { RotateCcw, Trash2, Info, X } from 'lucide-react';
import { ToolboxVisualPageItem } from '../types/utility.types';

interface ToolboxContextMenuProps {
  x: number;
  y: number;
  page: ToolboxVisualPageItem;
  index: number;
  onClose: () => void;
  onRotate: (index: number) => void;
  onRotateSelected: () => void;
  onDelete: (index: number) => void;
  onDeleteSelected: () => void;
  onShowProperties: (index: number) => void;
  selectedCount: number;
}

export const ToolboxContextMenu: React.FC<ToolboxContextMenuProps> = ({
  x, y, page, index, onClose, onRotate, onRotateSelected, onDelete, onDeleteSelected, onShowProperties, selectedCount
}) => {
  // Ensure menu stays within viewport
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [adjustedPos, setAdjustedPos] = React.useState({ x, y });

  React.useEffect(() => {
    if (menuRef.current) {
      const { offsetWidth, offsetHeight } = menuRef.current;
      const { innerWidth, innerHeight } = window;
      
      let newX = x;
      let newY = y;

      if (x + offsetWidth > innerWidth) newX = x - offsetWidth;
      if (y + offsetHeight > innerHeight) newY = y - offsetHeight;

      setAdjustedPos({ x: newX, y: newY });
    }
  }, [x, y]);

  return (
    <>
      <div 
        className="fixed inset-0 z-[11000]" 
        onClick={onClose}
        onContextMenu={(e) => { e.preventDefault(); onClose(); }}
      />
      <div 
        ref={menuRef}
        className="fixed z-[11001] w-64 bg-zinc-900/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{ left: adjustedPos.x, top: adjustedPos.y }}
      >
        <div className="p-2 space-y-1">
          <button 
            onClick={() => { onRotate(index); onClose(); }}
            className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-all group"
          >
            <RotateCcw size={16} className="group-hover:-rotate-90 transition-transform duration-300" />
            <div className="flex flex-col items-start">
              <span className="text-[13px] font-bold">반시계방향 90도 회전</span>
              <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest">현재 페이지만</span>
            </div>
          </button>

          {selectedCount > 1 && (
            <button 
              onClick={() => { onRotateSelected(); onClose(); }}
              className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-blue-400 hover:text-white hover:bg-blue-600 transition-all group shadow-[0_4px_15px_rgba(37,99,235,0.2)]"
            >
              <RotateCcw size={16} className="group-hover:-rotate-180 transition-transform duration-500" />
              <div className="flex flex-col items-start">
                <span className="text-[13px] font-black">선택된 {selectedCount}페이지 전체 회전</span>
                <span className="text-[9px] text-blue-200/50 font-black uppercase tracking-widest">Batch Rotate</span>
              </div>
            </button>
          )}
          
          <button 
            onClick={() => { onDelete(index); onClose(); }}
            className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-red-400 hover:bg-red-400/10 transition-all group"
          >
            <Trash2 size={16} />
            <div className="flex flex-col items-start">
              <span className="text-[13px] font-bold">페이지 삭제</span>
              <span className="text-[9px] opacity-60 font-black uppercase tracking-widest">Single Page</span>
            </div>
          </button>

          {selectedCount > 1 && (
            <button 
              onClick={() => { onDeleteSelected(); onClose(); }}
              className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-red-500 hover:text-white hover:bg-red-600 transition-all group shadow-[0_4px_15px_rgba(239,68,68,0.2)]"
            >
              <Trash2 size={16} className="group-hover:scale-110 transition-transform" />
              <div className="flex flex-col items-start">
                <span className="text-[13px] font-black">선택된 {selectedCount}페이지 전체 삭제</span>
                <span className="text-[9px] text-red-200/50 font-black uppercase tracking-widest">Batch Delete</span>
              </div>
            </button>
          )}
          
          <div className="h-[1px] bg-white/5 my-1 mx-2" />
          
          <button 
            onClick={() => { onShowProperties(index); onClose(); }}
            className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-zinc-400 hover:text-white hover:bg-blue-600 transition-all group"
          >
            <Info size={16} />
            <span className="text-[13px] font-bold">문서 속성 보기</span>
          </button>
        </div>
      </div>
    </>
  );
};
