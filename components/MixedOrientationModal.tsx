
import React from 'react';
import { AlertTriangle, X, CheckCircle2 } from 'lucide-react';

interface MixedOrientationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const MixedOrientationModal: React.FC<MixedOrientationModalProps> = ({ 
  isOpen, 
  onClose, 
  onConfirm 
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-xl p-4 animate-in fade-in duration-300">
      <div className="bg-zinc-950 w-full max-w-lg rounded-[2.5rem] border-2 border-red-500/50 shadow-[0_0_50px_-12px_rgba(239,68,68,0.3)] overflow-hidden flex flex-col scale-100 animate-in zoom-in-95 duration-200">
        
        {/* Header with high-contrast red accent */}
        <div className="p-8 bg-red-600 flex flex-col items-center text-center space-y-4">
          <div className="bg-white/20 p-4 rounded-full border-4 border-white/30 animate-pulse">
            <AlertTriangle size={48} className="text-white" strokeWidth={3} />
          </div>
          <div className="space-y-1">
            <h2 className="text-3xl font-black text-white tracking-tight">혼합 문서 경고</h2>
            <p className="text-red-100 text-xs uppercase tracking-[0.2em] font-bold opacity-80">Mixed Orientation Detected</p>
          </div>
        </div>

        {/* Content area */}
        <div className="p-10 flex flex-col items-center text-center space-y-8">
          <div className="space-y-4">
            <p className="text-xl font-bold text-zinc-100 leading-snug break-keep">
              현재 작업에 <span className="text-red-500">가로와 세로가 섞인</span> 혼합 문서가 포함되어 있습니다.
            </p>
            <div className="bg-zinc-900/50 p-6 rounded-3xl border border-zinc-800 space-y-3">
              <p className="text-lg text-emerald-400 font-black">"혼합문서 자동 맞춤이 실행중입니다."</p>
              <p className="text-sm text-zinc-400 font-medium leading-relaxed">
                문서 내보내기 후에 저장된 파일을 <span className="text-zinc-200 font-bold underline underline-offset-4">꼭 다시 한 번 확인</span>하세요.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col space-y-3 w-full">
            <button 
              onClick={onConfirm}
              className="w-full py-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-lg font-black transition-all shadow-2xl shadow-emerald-900/40 flex items-center justify-center space-x-3 group active:scale-95"
            >
              <CheckCircle2 size={24} className="group-hover:scale-110 transition-transform" />
              <span>내용 확인하였으며 진행합니다</span>
            </button>
            <button 
              onClick={onClose}
              className="w-full py-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded-2xl text-sm font-bold transition-all border border-zinc-700"
            >
              취소 후 레이아웃 재검토
            </button>
          </div>
        </div>

        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2 text-white/50 hover:text-white transition-colors"
        >
          <X size={24}/>
        </button>
      </div>
    </div>
  );
};
