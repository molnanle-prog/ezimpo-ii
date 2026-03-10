
import React, { useState, useRef, useEffect } from 'react';
import { Lock, Unlock } from 'lucide-react';

interface PasswordModalProps {
    isOpen: boolean;
    message: string;
    onSubmit: (password: string | null) => void;
}

export const PasswordModal: React.FC<PasswordModalProps> = ({ isOpen, message, onSubmit }) => {
    const [password, setPassword] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            setPassword('');
            // 모달이 열리면 자동으로 입력창에 포커스
            const timer = setTimeout(() => inputRef.current?.focus(), 100);
            return () => clearTimeout(timer);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = (e?: React.FormEvent) => {
        e?.preventDefault();
        onSubmit(password);
    };

    const handleCancel = () => {
        onSubmit(null);
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200" onClick={(e) => e.stopPropagation()}>
            <div className="bg-zinc-900 w-full max-w-sm rounded-xl border border-zinc-700 shadow-2xl overflow-hidden">
                <div className="p-6">
                    <div className="flex flex-col items-center mb-6 text-center">
                        <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mb-4 border border-zinc-700 shadow-inner">
                            <Lock size={32} className="text-amber-500" />
                        </div>
                        <h3 className="text-xl font-bold text-white mb-2">문서 암호화됨</h3>
                        <p className="text-zinc-400 text-sm whitespace-pre-wrap leading-relaxed">{message}</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <input
                            ref={inputRef}
                            type="password"
                            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-4 py-3 text-white text-center text-lg outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 transition-all placeholder:text-zinc-700 tracking-widest font-mono"
                            placeholder="비밀번호 입력"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={handleCancel}
                                className="py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg font-bold text-sm transition-colors border border-zinc-700"
                            >
                                취소
                            </button>
                            <button
                                type="submit"
                                className="py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-bold text-sm transition-colors flex items-center justify-center space-x-2 shadow-lg shadow-amber-900/20"
                            >
                                <Unlock size={16} />
                                <span>잠금 해제</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};
