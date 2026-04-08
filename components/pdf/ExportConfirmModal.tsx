import React from 'react';
import { Download } from 'lucide-react';

interface ExportConfirmModalProps {
  show: boolean;
  indicesSize: number;
  handleExportSelected: (shouldDelete: boolean, indices: Set<number>) => void;
  indices: Set<number>;
  onClose: () => void;
}

export const ExportConfirmModal: React.FC<ExportConfirmModalProps> = ({
  show,
  indicesSize,
  handleExportSelected,
  indices,
  onClose
}) => {
  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-xl animate-in fade-in">
      <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-10 max-w-sm w-full text-center">
        <Download size={40} className="text-blue-500 mx-auto mb-6" />
        <h3 className="text-xl font-extrabold text-white mb-2 italic uppercase">Export Options</h3>
        <p className="text-xs text-zinc-400 mb-8 leading-relaxed">
          ? íƒ??{indicesSize}?˜ì´ì§€ë¥?ì¶”ì¶œ ì¤‘ì…?ˆë‹¤.<br />ë¬¸ì„œ?ì„œ ?? œ? ê¹Œ??
        </p>
        <div className="space-y-3">
          <button 
            onClick={() => handleExportSelected(true, indices)} 
            className="w-full py-4 bg-blue-600 text-white rounded-2xl font-extrabold text-xs shadow-xl active:scale-95 transition-all"
          >
            ì¶”ì¶œ ?€????ì¦‰ì‹œ ?? œ
          </button>
          <button 
            onClick={() => handleExportSelected(false, indices)} 
            className="w-full py-4 bg-zinc-800 text-white rounded-2xl font-extrabold text-xs border border-zinc-700"
          >
            ì¶”ì¶œ ?€?¥ë§Œ ?˜í–‰
          </button>
          <button 
            onClick={onClose} 
            className="pt-4 text-zinc-600 hover:text-zinc-400 font-bold text-[10px] underline"
          >
            ì·¨ì†Œ
          </button>
        </div>
      </div>
    </div>
  );
};
