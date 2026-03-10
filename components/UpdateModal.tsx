
import React from 'react';
import { Download, Sparkles, X } from 'lucide-react';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  latestVersion: string;
  currentVersion: string;
  downloadUrl: string;
  notice?: string;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({ isOpen, onClose, latestVersion, currentVersion, downloadUrl, notice }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in zoom-in-95 duration-300">
      <div className="bg-zinc-900 w-full max-w-md rounded-2xl border border-zinc-700 shadow-2xl overflow-hidden flex flex-col relative" onClick={(e) => e.stopPropagation()}>
        
        {/* Header with Gradient */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 p-6 flex flex-col items-center justify-center text-white relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgdmlld0JveD0iMCAwIDQwIDQwIiBvcGFjaXR5PSIwLjEiPjxwYXRoIGZpbGw9IiNmZmYiIGQ9Ik0yMCAyMGgxMHYxMEgyMHptMTAgMTBoMTB2MTBIMzB6TTAgMGgxMHYxMEgwem0xMCAxMGgxMHYxMEgxMHoiLz48L3N2Zz4=')] opacity-20"></div>
            <Sparkles size={32} className="mb-2 animate-pulse" />
            <h2 className="text-2xl font-black tracking-tight">새 버전 업데이트 알림</h2>
            <p className="text-indigo-200 text-xs font-bold uppercase tracking-widest mt-1">New Version Available</p>
            <button onClick={onClose} className="absolute top-4 right-4 text-white/50 hover:text-white transition-colors">
                <X size={20} />
            </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
            <div className="flex justify-between items-center bg-zinc-800/50 p-4 rounded-xl border border-zinc-700">
                <div className="text-center flex-1 border-r border-zinc-700 pr-4">
                    <p className="text-[10px] text-zinc-500 font-bold uppercase">현재 버전</p>
                    <p className="text-lg font-bold text-zinc-400">v{currentVersion}</p>
                </div>
                <div className="text-center flex-1 pl-4">
                    <p className="text-[10px] text-indigo-400 font-bold uppercase">최신 버전</p>
                    <p className="text-lg font-black text-indigo-400 animate-pulse">v{latestVersion}</p>
                </div>
            </div>

            {notice && (
                <div className="bg-blue-500/10 border border-blue-500/20 p-4 rounded-xl">
                    <p className="text-xs text-blue-200 leading-relaxed font-medium">
                        {notice}
                    </p>
                </div>
            )}

            <div className="pt-2">
                <a 
                    href={downloadUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    className="flex items-center justify-center space-x-2 w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-black transition-all shadow-lg shadow-indigo-900/40 active:scale-95 group"
                >
                    <Download size={18} className="group-hover:animate-bounce" />
                    <span>지금 업데이트 다운로드</span>
                </a>
                <p className="text-[10px] text-zinc-500 text-center mt-3">
                    다운로드 후 설치 프로그램을 실행하면 자동으로 덮어쓰기 됩니다.
                </p>
            </div>
        </div>
      </div>
    </div>
  );
};
