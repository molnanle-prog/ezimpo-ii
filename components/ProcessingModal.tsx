import React, { useState, useEffect } from 'react';
import { Loader2, ShieldCheck, Zap, FileSearch, Sparkles, Database } from 'lucide-react';
import { APP_VERSION } from '../constants';

interface ProcessingModalProps {
  isProcessing: boolean;
  statusMessage: string;
}

const LOADING_STEPS = [
  "고성능 QPDF 엔진을 초기화하고 있습니다...",
  "대용량 문서 정밀 구조 분석 중...",
  "메모리 레이아웃 최적화 파이프라인 가동...",
  "초고속 백그라운드 렌더링 엔진 준비...",
  "폰트 자산 및 벡터 데이터 매핑 중...",
  "무중단 페이지 전환 시스템 활성화 중..."
];

export const ProcessingModal: React.FC<ProcessingModalProps> = ({ isProcessing, statusMessage }) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isProcessing) {
      const interval = setInterval(() => {
        setStepIndex((prev) => (prev + 1) % LOADING_STEPS.length);
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [isProcessing]);

  if (!isProcessing) return null;

  return (
    <div className="fixed inset-0 z-[200] bg-[#09090b] flex items-center justify-center animate-in fade-in duration-500">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[120px] rounded-full animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      <div className="relative flex flex-col items-center max-w-lg w-full px-8">
        <div className="relative mb-12">
          <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full animate-pulse"></div>
          <div className="relative w-32 h-32 bg-zinc-900 rounded-3xl border border-zinc-800 shadow-2xl flex items-center justify-center overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-tr from-blue-600/20 to-transparent"></div>
            <div className="flex flex-col items-center">
              <Loader2 size={48} className="text-blue-500 animate-spin mb-2" strokeWidth={1.5} />
              <span className="text-[10px] font-black text-blue-400 tracking-[0.2em] uppercase">Engine Loading</span>
            </div>
            <div className="absolute top-2 left-2 w-2 h-2 border-t border-l border-blue-500/50"></div>
            <div className="absolute bottom-2 right-2 w-2 h-2 border-b border-r border-blue-500/50"></div>
          </div>
        </div>

        <div className="text-center space-y-6 w-full">
          <div>
            <h2 className="text-2xl font-black text-white tracking-tight mb-2 flex items-center justify-center gap-2">
              <Sparkles size={20} className="text-blue-400" />
              EzImpo <span className="text-blue-500">Ultra Engine</span>
            </h2>
            <p className="text-zinc-500 text-sm font-medium">1000페이지 이상의 대용량 문서 최적화가 진행 중입니다.</p>
          </div>

          <div className="bg-zinc-900/50 backdrop-blur-xl border border-white/5 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-ping"></div>
                <span className="text-[11px] font-black text-zinc-400 uppercase tracking-widest">Processing Data</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-600">v{APP_VERSION}-PRO</span>
            </div>

            <div className="space-y-4">
              <div className="flex items-center space-x-3 text-left">
                <div className="p-2 bg-blue-500/10 rounded-lg">
                  <Database size={18} className="text-blue-400" />
                </div>
                <div className="flex-1 overflow-hidden">
                  <div className="text-xs font-bold text-zinc-200 truncate">{statusMessage || "메모리 할당 대기 중..."}</div>
                  <div className="text-[10px] text-blue-400/60 font-medium mt-0.5 animate-pulse">
                    {LOADING_STEPS[stepIndex]}
                  </div>
                </div>
              </div>
              <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 w-full animate-[loading_1.5s_ease-in_out_infinite] origin-left"></div>
              </div>
            </div>
          </div>

          <div className="pt-4 grid grid-cols-3 gap-4">
            <div className="flex flex-col items-center opacity-40">
              <ShieldCheck size={16} className="text-zinc-400 mb-1" />
              <span className="text-[9px] font-bold text-zinc-500 uppercase">Memory Safe</span>
            </div>
            <div className="flex flex-col items-center opacity-40">
              <FileSearch size={16} className="text-zinc-400 mb-1" />
              <span className="text-[9px] font-bold text-zinc-500 uppercase">Pre-Render</span>
            </div>
            <div className="flex flex-col items-center opacity-40">
              <Zap size={16} className="text-zinc-400 mb-1" />
              <span className="text-[9px] font-bold text-zinc-500 uppercase">No Lag Preview</span>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes loading {
          0% { transform: scaleX(0); opacity: 0.5; }
          50% { transform: scaleX(0.7); opacity: 1; }
          100% { transform: scaleX(1); opacity: 0; }
        }
      `}</style>
    </div>
  );
};
