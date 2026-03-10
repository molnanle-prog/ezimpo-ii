
import React, { useState } from 'react';
import { User, Building2, Check, ArrowRight } from 'lucide-react';

interface IdentityModalProps {
  isOpen: boolean;
  onSave: (company: string, userName: string) => void;
}

export const IdentityModal: React.FC<IdentityModalProps> = ({ isOpen, onSave }) => {
  const [company, setCompany] = useState('');
  const [userName, setUserName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = () => {
    if (!company.trim()) {
        setError('상호명(업체명)을 입력해주세요.');
        return;
    }
    if (!userName.trim()) {
        setError('사용자명 또는 직책을 입력해주세요.');
        return;
    }
    
    setLoading(true);
    // Slight delay for UX
    setTimeout(() => {
        onSave(company.trim(), userName.trim());
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in zoom-in-95 duration-300">
      <div className="bg-zinc-950 w-full max-w-[420px] rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden flex flex-col relative">
        {/* Glow Effect */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-1 bg-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.8)] rounded-full"></div>

        <div className="p-8 pb-6 text-center">
            <h2 className="text-2xl font-black text-white mb-2 tracking-tight">환영합니다! 👋</h2>
            <p className="text-zinc-400 text-sm leading-relaxed">
                EzImpo를 시작하기 위해 기본 정보를 설정해주세요.<br/>
                입력하신 정보는 라이선스 등록 시 자동 사용됩니다.
            </p>
        </div>

        <div className="px-8 space-y-4">
            <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-zinc-500 flex items-center uppercase tracking-wider">
                    <Building2 size={12} className="mr-1.5" /> 상호명 (업체명)
                </label>
                <input 
                    type="text" 
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 transition-all"
                    placeholder="예: 에이에스컴 기획"
                    value={company}
                    onChange={(e) => { setCompany(e.target.value); setError(''); }}
                    autoFocus
                />
            </div>

            <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-zinc-500 flex items-center uppercase tracking-wider">
                    <User size={12} className="mr-1.5" /> 사용자/직책
                </label>
                <input 
                    type="text" 
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 transition-all"
                    placeholder="예: 홍길동 실장"
                    value={userName}
                    onChange={(e) => { setUserName(e.target.value); setError(''); }}
                    onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
            </div>

            {error && (
                <div className="text-red-400 text-xs font-bold bg-red-900/10 border border-red-900/30 p-2 rounded text-center animate-pulse">
                    {error}
                </div>
            )}
        </div>

        <div className="p-8 pt-6">
            <button 
                onClick={handleSubmit}
                disabled={loading}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-blue-900/20 active:scale-[0.98] flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-wait"
            >
                {loading ? (
                    <span>설정 저장 중...</span>
                ) : (
                    <>
                        <span>EzImpo 시작하기</span>
                        <ArrowRight size={16} />
                    </>
                )}
            </button>
        </div>
      </div>
    </div>
  );
};
