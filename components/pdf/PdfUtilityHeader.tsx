import React from 'react';
import { X, FilePlus, Shuffle } from 'lucide-react';
import { FileItem } from './types';
import { FILE_COLORS } from './utils';

interface PdfUtilityHeaderProps {
  files: FileItem[];
  onRemoveFile: (id: string) => void;
  onReset: () => void;
  onClose: () => void;
  resetConfirm: boolean;
}

export const PdfUtilityHeader: React.FC<PdfUtilityHeaderProps> = ({
  files,
  onRemoveFile,
  onReset,
  onClose,
  resetConfirm
}) => {
  return (
    <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/50 backdrop-blur-md">
      <div className="flex items-center space-x-4 flex-1">
        <div className="flex items-center space-x-3 shrink-0">
          <div className="p-2 bg-blue-600 rounded-xl shadow-lg shadow-blue-900/40">
            <FilePlus className="text-white" size={20} />
          </div>
          <div>
            <h2 className="font-bold text-lg text-zinc-100 leading-tight">{`PDF \uC720\uD2F8\uB9AC\uD2F0 \uC791\uC5C5\uACF5\uAC04`}</h2>
          </div>
        </div>

        <div className="flex-1 px-8 flex items-center justify-center overflow-hidden">
          {files.length > 0 && (
            <div className="flex items-center flex-wrap gap-2 justify-center max-h-[80px] overflow-y-auto scrollbar-none">
              {files.map((f, i) => (
                <div key={f.id}
                  style={{ 
                    backgroundColor: `${FILE_COLORS[i % FILE_COLORS.length]}15`, 
                    borderColor: FILE_COLORS[i % FILE_COLORS.length], 
                    color: FILE_COLORS[i % FILE_COLORS.length] 
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-black border-2 rounded-xl flex items-center space-x-2 animate-in zoom-in-95 shadow-xl"
                >
                  <span className="flex items-center justify-center min-w-[20px] h-[20px] bg-black/40 rounded-lg text-xs border border-white/20 text-white">{i + 1}</span>
                  <span className="truncate max-w-[150px] text-white/90">{f.file.name}</span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); onRemoveFile(f.id); }} 
                    className="hover:text-red-500 transition-colors"
                  >
                    <X size={12} strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center space-x-3">
        <button 
          onClick={onReset} 
          className={`flex items-center space-x-2 px-4 py-2 rounded-xl border transition-all ${
            resetConfirm 
              ? 'bg-red-600 border-red-500 text-white' 
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-red-400'
          }`}
        >
          <Shuffle size={14} />
          <span className="text-xs font-bold">{resetConfirm ? '\uC815\uB9D0 \uCD08\uAE30\uD654?' : '\uCD08\uAE30\uD654'}</span>
        </button>
        <button onClick={onClose} className="p-2 text-zinc-500 hover:text-white rounded-full">
          <X size={24} />
        </button>
      </div>
    </div>
  );
};
