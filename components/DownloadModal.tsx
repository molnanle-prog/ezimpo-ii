import React from 'react';
import { DownloadCloud, Info } from 'lucide-react';

interface DownloadModalProps {
    isOpen: boolean;
    progress: {
        percent: number;
        transferred: number;
        total: number;
        bytesPerSecond: number;
    };
}

const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return mb.toFixed(2) + ' MB';
};

const formatSpeed = (bytesPerSecond: number) => {
    if (bytesPerSecond === 0) return '0 MB/s';
    const mbps = bytesPerSecond / (1024 * 1024);
    return mbps.toFixed(2) + ' MB/s';
};

export const DownloadModal: React.FC<DownloadModalProps> = ({ isOpen, progress }) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-zinc-900 border border-zinc-700/50 rounded-2xl p-6 md:p-8 shrink-0 w-full max-w-[420px] shadow-2xl flex flex-col items-center relative z-[10000]">
                <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mb-6 shadow-inner border border-blue-500/20">
                    <DownloadCloud size={32} className="text-blue-500 animate-bounce" />
                </div>

                <h2 className="text-xl font-bold text-white mb-2 text-center">최신 기술 업데이트 중...</h2>
                <p className="text-zinc-400 text-sm text-center mb-8 px-4 leading-relaxed">
                    중단하지 마시고 잠시만 기다려주세요.<br />백그라운드에서 설치 파일을 받고 있습니다.
                </p>

                {/* Progress Bar Container */}
                <div className="w-full bg-zinc-800 rounded-full h-4 mb-4 overflow-hidden border border-zinc-700/50 shadow-inner relative">
                    <div
                        className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 rounded-full transition-all duration-300 ease-out relative overflow-hidden"
                        style={{ width: `${Math.max(2, progress.percent)}%` }}
                    >
                        {/* Shimmer effect */}
                        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] animate-[shimmer_1.5s_infinite]"></div>
                    </div>
                </div>

                {/* Stats Row */}
                <div className="w-full flex justify-between items-center text-xs text-zinc-400 font-mono tracking-wider">
                    <span className="bg-zinc-800 px-2 py-1 rounded border border-zinc-700">
                        {formatBytes(progress.transferred)} / {formatBytes(progress.total)}
                    </span>
                    <span className="text-blue-400 font-bold text-sm">
                        {progress.percent.toFixed(1)}%
                    </span>
                    <span className="bg-zinc-800 px-2 py-1 rounded border border-zinc-700">
                        {formatSpeed(progress.bytesPerSecond)}
                    </span>
                </div>

                <div className="mt-8 bg-blue-900/20 border border-blue-800/50 rounded-lg p-3 w-full flex items-start space-x-3">
                    <Info size={16} className="text-blue-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-blue-300/80 leading-relaxed font-medium">
                        다운로드가 완료되면 프로그램이 자동으로 종료되고<br />보안 인증과 함께 새 버전 설치가 시작됩니다.
                    </p>
                </div>
            </div>
        </div>
    );
};
