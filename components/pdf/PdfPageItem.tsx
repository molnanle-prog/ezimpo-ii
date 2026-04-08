import React from 'react';
import { Trash2, Check, Loader2 } from 'lucide-react';
import { VisualPageItem } from './types';
import { FILE_COLORS } from './utils';

interface PdfPageItemProps {
  page: VisualPageItem;
  idx: number;
  isSelected: boolean;
  onClick: (e: React.MouseEvent) => void;
  docAspectRatio: number;
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed: number;
  filesLength: number;
  getFileColor: (fileId?: string) => string;
}

export const PdfPageItem: React.FC<PdfPageItemProps> = ({
  page,
  idx,
  isSelected,
  onClick,
  docAspectRatio,
  splitMode,
  centerBleed,
  getFileColor
}) => {
  const rotateStyles = { transform: `rotate(${page.rotation}deg)` };
  const fileColor = getFileColor(page.fileId);
  
  // [NEW] Live preview: Show split line if page already has it OR if it's selected
  const activeSplit = (page.split && page.split !== 'none') ? page.split : (isSelected ? splitMode : null);
  const activeBleed = (page.split && page.split !== 'none') ? (page.centerBleed ?? 0) : centerBleed;

  return (
    <div
      onClick={onClick}
      className={`group relative aspect-[1.4/1] bg-zinc-950 rounded-lg overflow-hidden shadow-2xl border-2 transition-all cursor-pointer ${
        isSelected ? 'border-blue-500 ring-4 ring-blue-500/40 scale-[1.02]' : 'border-zinc-800 hover:border-zinc-600'
      } ${page.isDeleted ? 'opacity-30 grayscale scale-[0.98]' : ''}`}
    >
      {page.fileId && <div className="absolute inset-y-0 left-0 w-[5px] z-[45]" style={{ backgroundColor: fileColor }} />}
      <div className="w-full h-full p-1 flex items-center justify-center" style={rotateStyles}>
        {page.thumbUrl ? (
          <img src={page.thumbUrl} className="w-full h-full object-contain" alt="" />
        ) : page.type === 'blank' ? (
          <div className="bg-white" style={{ aspectRatio: docAspectRatio, height: '80%' }} />
        ) : (
          <Loader2 className="animate-spin text-zinc-800" />
        )}
      </div>
      {page.isDeleted && (
        <div className="absolute inset-0 bg-red-950/20 backdrop-blur-[1px] flex items-center justify-center z-50">
          <Trash2 size={48} className="text-red-500/60" />
        </div>
      )}
      <div className="absolute bottom-3 left-4 pointer-events-none z-[50]" style={{ filter: 'drop-shadow(2px 2px 2px #000)' }}>
        <span className={`text-xl font-extrabold font-mono ${idx % 2 === 0 ? 'text-blue-400' : 'text-orange-400'}`}>P.{idx + 1}</span>
      </div>
      {isSelected && (
        <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center z-[60] shadow-lg border-2 border-white">
          <Check size={14} className="text-white" strokeWidth={4} />
        </div>
      )}
      
      {/* Visual Split Guide (Live & Applied) */}
      {activeSplit && (activeSplit as string) !== 'none' && (
        <div className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center">
          {activeSplit === 'horizontal' ? (
            <div className="w-full h-px border-t-[3px] border-dashed border-blue-400 relative shadow-[0_0_10px_rgba(96,165,250,0.5)]">
              <div className="absolute left-1/2 -translate-x-1/2 -top-3.5 bg-blue-500 text-white text-[9px] px-2 py-0.5 rounded-full font-extrabold shadow-xl border border-blue-400">
                {'\uAC00\uB85C \uBD84\uD560'} {activeBleed > 0 ? `(${activeBleed}mm)` : ''}
              </div>
            </div>
          ) : (
            <div className="h-full w-px border-l-[3px] border-dashed border-blue-400 relative shadow-[0_0_10px_rgba(96,165,250,0.5)]">
              <div className="absolute top-1/2 -translate-y-1/2 -left-4 -rotate-90 origin-center whitespace-nowrap bg-blue-500 text-white text-[9px] px-2 py-0.5 rounded-full font-extrabold shadow-xl border border-blue-400">
                {activeSplit === 'saddle' ? '\uC911\uCCA0\uBD84\uD574' : '\uC138\uB85C \uBD84\uD560'} {activeBleed > 0 ? `(${activeBleed}mm)` : ''}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
