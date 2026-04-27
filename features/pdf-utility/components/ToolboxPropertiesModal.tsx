import React from 'react';
import { X, FileText, Maximize2, RotateCcw, Monitor } from 'lucide-react';
import { ToolboxVisualPageItem } from '../types/utility.types';

interface ToolboxPropertiesModalProps {
  page: ToolboxVisualPageItem;
  onClose: () => void;
}

export const ToolboxPropertiesModal: React.FC<ToolboxPropertiesModalProps> = ({ page, onClose }) => {
  return (
    <div className="fixed inset-0 z-[12000] flex items-center justify-center p-6 animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose} />
      
      <div className="relative w-full max-w-md bg-zinc-900 border border-white/10 rounded-[2.5rem] shadow-[0_32px_80px_rgba(0,0,0,0.8)] overflow-hidden">
        <div className="flex items-center justify-between px-8 py-6 border-b border-white/5">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-600/10 rounded-xl">
              <FileText size={20} className="text-blue-500" />
            </div>
            <h3 className="text-lg font-black text-white tracking-tight">문서 상세 속성</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-white/5 rounded-full text-zinc-500 hover:text-white transition-all"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="p-5 bg-zinc-950/50 rounded-3xl border border-white/5">
              <div className="flex items-center space-x-2 mb-3">
                <Monitor size={14} className="text-zinc-500" />
                <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Original File</span>
              </div>
              <p className="text-[13px] font-bold text-zinc-200 truncate" title={page.fileName}>{page.fileName || 'Unknown'}</p>
            </div>
            
            <div className="p-5 bg-zinc-950/50 rounded-3xl border border-white/5">
              <div className="flex items-center space-x-2 mb-3">
                <Maximize2 size={14} className="text-zinc-500" />
                <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Page Size</span>
              </div>
              <p className="text-[15px] font-black text-blue-400 italic">
                {page.width || '?'} <span className="text-[10px] not-italic text-zinc-600">x</span> {page.height || '?'} <span className="text-[11px] not-italic text-zinc-500 font-bold ml-1">mm</span>
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-zinc-950/30 rounded-2xl border border-white/5">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center border border-white/5">
                  <RotateCcw size={14} className="text-zinc-400" />
                </div>
                <span className="text-[12px] font-bold text-zinc-400">현재 회전 상태</span>
              </div>
              <span className="px-3 py-1 bg-zinc-800 text-zinc-200 text-[11px] font-black rounded-lg border border-white/5">
                {page.rotation}° Applied
              </span>
            </div>

            <div className="flex items-center justify-between p-4 bg-zinc-950/30 rounded-2xl border border-white/5">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center border border-white/5">
                  <span className="text-[10px] font-black text-zinc-400">Idx</span>
                </div>
                <span className="text-[12px] font-bold text-zinc-400">페이지 인덱스</span>
              </div>
              <span className="text-[12px] font-black text-zinc-200">
                P.{ (page.displayPageIndex ?? page.originalPageIndex ?? 0) + 1 }
              </span>
            </div>
          </div>
        </div>

        <div className="px-8 py-6 bg-zinc-950/50 border-t border-white/5 flex justify-end">
          <button 
            onClick={onClose}
            className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white text-[13px] font-black rounded-xl transition-all active:scale-95 shadow-lg border border-white/5"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
};
