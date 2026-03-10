
import React from 'react';
import { PartyPopper } from 'lucide-react';

interface SuccessToastProps {
  show: boolean;
}

export const SuccessToast: React.FC<SuccessToastProps> = ({ show }) => {
  if (!show) return null;

  return (
    <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[150] animate-in slide-in-from-bottom-5 fade-in duration-300">
        <div className="bg-green-600 text-white px-8 py-4 rounded-2xl shadow-[0_10px_40px_rgba(22,163,74,0.4)] flex items-center space-x-4 border border-green-400/50">
            <div className="bg-white/20 p-2 rounded-full"><PartyPopper size={24} /></div>
            <div>
                <p className="font-black text-lg leading-none">작업 완료!</p>
                <p className="text-xs opacity-80 mt-1">파일이 성공적으로 생성되었습니다.</p>
            </div>
        </div>
    </div>
  );
};
