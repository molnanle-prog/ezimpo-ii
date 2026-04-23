import React from 'react';
import { Trash2, RotateCw, CheckCircle2 } from 'lucide-react';
import { ToolboxVisualPageItem } from '../types/utility.types';

interface ToolboxPageItemProps {
  page: ToolboxVisualPageItem;
  index: number;
  isSelected: boolean;
  onToggleSelect: (index: number, multi: boolean) => void;
  onRotate: (index: number) => void;
  onDelete: (index: number) => void;
  aspectRatio: number;
}

export const ToolboxPageItem: React.FC<ToolboxPageItemProps> = ({
  page, index, isSelected, onToggleSelect, onRotate, onDelete, aspectRatio
}) => {
  return (
    <div 
      className={`group relative flex flex-col items-center p-2 rounded-xl transition-all duration-300 cursor-pointer ${
        isSelected ? 'bg-blue-600/10 scale-[1.02]' : 'hover:bg-white/5'
      }`}
      onClick={(e) => onToggleSelect(index, e.shiftKey || e.metaKey || e.ctrlKey)}
    >
      <div 
        className={`relative overflow-hidden rounded-lg border-2 shadow-lg transition-all duration-300 ${
          isSelected ? 'border-blue-500 shadow-blue-500/20' : 'border-zinc-800 group-hover:border-zinc-600'
        }`}
        style={{ 
          width: '100%', 
          aspectRatio: `${aspectRatio}`,
          backgroundColor: '#ffffff'
        }}
      >
        {page.thumbUrl ? (
          <img 
            src={page.thumbUrl} 
            alt={`Page ${index + 1}`}
            className="w-full h-full object-contain transition-transform duration-500"
            style={{ transform: `rotate(${page.rotation}deg)` }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-zinc-700 text-[10px] font-black uppercase">
            Loading...
          </div>
        )}

        {/* Status Badges */}
        <div className="absolute top-2 right-2 flex space-x-1">
          {isSelected && (
            <div className="bg-blue-600 text-white p-1 rounded-full shadow-lg">
              <CheckCircle2 size={12} />
            </div>
          )}
          {page.isDeleted && (
            <div className="bg-red-600 text-white p-1 rounded-full shadow-lg">
              <Trash2 size={12} />
            </div>
          )}
        </div>

        {/* Quick Action Overlay */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-2">
          <button 
            onClick={(e) => { e.stopPropagation(); onRotate(index); }}
            className="p-2 bg-zinc-900/90 hover:bg-white text-zinc-400 hover:text-black rounded-lg transition-all"
          >
            <RotateCw size={14} />
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); onDelete(index); }}
            className="p-2 bg-red-600/90 hover:bg-red-500 text-white rounded-lg transition-all"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-col items-center">
        <span className={`text-[11px] font-black tracking-tighter ${isSelected ? 'text-blue-400' : 'text-zinc-400'}`}>
          PAGE {index + 1}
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
