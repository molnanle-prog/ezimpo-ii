
import React from 'react';
import { Layers, Scissors, Zap } from 'lucide-react';
import { useSettings } from '../../state/AppContext';

export const PdfUtilitySection: React.FC = () => {
  const { dispatch } = useSettings();

  const handleOpenMerge = () => {
    dispatch({ type: 'OPEN_PDF_MERGE', payload: 'combine' });
  };

  const handleOpenSplit = () => {
    dispatch({ type: 'OPEN_PDF_MERGE', payload: 'split' });
  };

  return (
    <div className="bg-zinc-800/40 border border-zinc-700/50 rounded-lg p-3 space-y-3">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center space-x-2">
          <Zap size={14} className="text-blue-400" />
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">PDF 유틸리티</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={handleOpenMerge}
          className="flex items-center justify-center space-x-2 py-2 px-3 bg-blue-600/10 border border-blue-500/30 text-blue-400 hover:bg-blue-600/20 hover:text-white rounded-md transition-all group"
        >
          <Layers size={14} className="group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold">PDF 합치기</span>
        </button>

        <button
          onClick={handleOpenSplit}
          className="flex items-center justify-center space-x-2 py-2 px-3 bg-indigo-600/10 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-600/20 hover:text-white rounded-md transition-all group"
        >
          <Scissors size={14} className="group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold">PDF 나누기</span>
        </button>
      </div>
    </div>
  );
};
