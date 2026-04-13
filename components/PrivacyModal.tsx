
import React, { useState } from 'react';
import { ShieldCheck, Check, Info, ArrowRight, X } from 'lucide-react';

interface PrivacyModalProps {
  isOpen: boolean;
  onAgree: () => void;
  onExit: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ isOpen, onAgree, onExit }) => {
  const [checked, setChecked] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/95 backdrop-blur-xl p-4 animate-in fade-in duration-500">
      <div className="bg-zinc-950 w-full max-w-[500px] rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden flex flex-col relative">
        {/* Decorative Glow */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-blue-600/20 rounded-full blur-[80px]"></div>
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-indigo-600/20 rounded-full blur-[80px]"></div>

        <div className="p-8 pb-6 text-center relative">
            <div className="w-16 h-16 bg-blue-600/10 border border-blue-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6 text-blue-500 shadow-lg shadow-blue-900/10">
                <ShieldCheck size={32} />
            </div>
            <h2 className="text-2xl font-black text-white mb-3 tracking-tight">프라이버시 및 데이터 수집 동의</h2>
            <p className="text-zinc-400 text-sm leading-relaxed px-2">
                EzImpo는 안정적인 서비스 제공과 품질 개선을 위해<br/>
                익명의 기술 통계 데이터를 수집합니다.
            </p>
        </div>

        <div className="px-8 space-y-4">
            <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-xl p-5 space-y-4">
                <div className="flex items-start space-x-3">
                    <div className="mt-0.5 text-blue-500"><Info size={14} /></div>
                    <div className="space-y-1">
                        <p className="text-xs font-bold text-zinc-200">수집 목적 및 항목</p>
                        <p className="text-[11px] text-zinc-500 leading-normal">
                            앱 성능 최적화, 기능 사용 패턴 분석, 오류 발생 시 진단 로그 수집에 사용됩니다. 시스템 정보(OS, CPU 등) 외 개인을 식별할 수 있는 정보는 철저히 배제됩니다.
                        </p>
                    </div>
                </div>

                <div className="flex items-start space-x-3">
                    <div className="mt-0.5 text-green-500"><Check size={14} /></div>
                    <div className="space-y-1">
                        <p className="text-xs font-bold text-zinc-200">문서 데이터 보호</p>
                        <p className="text-[11px] text-zinc-500 leading-normal">
                            입력하신 상호명, 사용자명 및 작업하시는 **PDF 문서의 내용**은 절대로 수집하거나 유출하지 않습니다.
                        </p>
                    </div>
                </div>
            </div>

            <label 
                className={`flex items-center space-x-3 p-4 rounded-xl border transition-all cursor-pointer ${
                    checked ? 'bg-blue-600/10 border-blue-500/50' : 'bg-zinc-900/30 border-zinc-800 hover:border-zinc-700'
                }`}
                onClick={() => setChecked(!checked)}
            >
                <div className={`w-5 h-5 rounded border flex items-center justify-center transition-all ${
                    checked ? 'bg-blue-600 border-blue-600' : 'bg-zinc-800 border-zinc-700'
                }`}>
                    {checked && <Check size={12} className="text-white" strokeWidth={4} />}
                </div>
                <span className="text-xs font-medium text-zinc-300">
                    (필수) 익명 데이터 수집에 동의하며 시스템 개선에 참여합니다.
                </span>
            </label>
        </div>

        <div className="p-8 pt-6 grid grid-cols-2 gap-3">
            <button 
                onClick={onExit}
                className="py-3.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 rounded-xl text-sm font-bold transition-all flex items-center justify-center space-x-2 border border-zinc-800"
            >
                <X size={14} />
                <span>동의 안함 (종료)</span>
            </button>
            <button 
                onClick={() => checked && onAgree()}
                disabled={!checked}
                className="py-3.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-blue-900/20 active:scale-[0.98] flex items-center justify-center space-x-2 disabled:opacity-30 disabled:cursor-not-allowed"
            >
                <span>동의하고 시작</span>
                <ArrowRight size={16} />
            </button>
        </div>

        <p className="text-center pb-8 text-[10px] text-zinc-600">
            동의 여부는 설정 메뉴에서 언제든지 변경할 수 있습니다.
        </p>
      </div>
    </div>
  );
};
