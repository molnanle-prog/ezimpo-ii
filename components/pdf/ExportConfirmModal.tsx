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
          {'\uC120\uD0DD\uD55C'} {indicesSize}{'\uD398\uC774\uC9C0\uB97C \uCD94\uCD9C \uC911\uC785\uB2C8\uB2E4.'}<br />{'\uBB38\uC11C\uC5D0\uC11C \uC0AD\uC81C\uD560\uAE4C\uC694?'}
        </p>
        <div className="space-y-3">
          <button 
            onClick={() => handleExportSelected(true, indices)} 
            className="w-full py-4 bg-blue-600 text-white rounded-2xl font-extrabold text-xs shadow-xl active:scale-95 transition-all"
          >
            {'\uCD94\uCD9C \uD6C4 \uC6D0\uBCF8\uC5D0\uC11C \uC989\uC2DC \uC0AD\uC81C'}
          </button>
          <button 
            onClick={() => handleExportSelected(false, indices)} 
            className="w-full py-4 bg-zinc-800 text-white rounded-2xl font-extrabold text-xs border border-zinc-700"
          >
            {'\uCD94\uCD9C\uB9CC \uC2E4\uD589'}
          </button>
          <button 
            onClick={onClose} 
            className="pt-4 text-zinc-600 hover:text-zinc-400 font-bold text-[10px] underline"
          >
            {'\uCDE8\uC18C'}
          </button>
        </div>
      </div>
    </div>
  );
};
