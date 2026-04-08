import React from 'react';

interface PdfProcessingOverlayProps {
  isProcessing: boolean;
  progress: number;
  statusMessage: string;
}

export const PdfProcessingOverlay: React.FC<PdfProcessingOverlayProps> = ({
  isProcessing,
  progress,
  statusMessage
}) => {
  if (!isProcessing) return null;

  return (
    <div className="absolute inset-0 z-[100] bg-zinc-950/80 backdrop-blur-xl flex flex-col items-center justify-center p-10 animate-in fade-in duration-300">
      <div className="relative w-20 h-20 mb-8">
        <div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-sm font-extrabold text-blue-500">{progress}%</span>
        </div>
      </div>
      <h3 className="text-xl font-extrabold text-white mb-3">{statusMessage}</h3>
      <div className="w-64 h-1 bg-zinc-800 rounded-full overflow-hidden">
        <div 
          className="h-full bg-blue-500 transition-all duration-300" 
          style={{ width: `${progress}%` }}
        ></div>
      </div>
    </div>
  );
};
