import React from 'react';
import { X } from 'lucide-react';
import { PreflightInspector } from './PreflightInspector';
import { PreflightResults } from '../hooks/usePreflight';

interface PreflightModalProps {
    isOpen: boolean;
    onClose: () => void;
    isScanning: boolean;
    results: PreflightResults | null;
    error: string | null;
    onReset: () => void;
}

export const PreflightModal: React.FC<PreflightModalProps> = ({
    isOpen,
    onClose,
    isScanning,
    results,
    error,
    onReset
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-zinc-900 border border-zinc-700 w-full max-w-xl rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/50">
                    <div>
                        <h2 className="text-lg font-bold text-zinc-100 italic">Preflight Report</h2>
                        <p className="text-xs text-zinc-500 mt-0.5">인쇄 전 문서 정밀 진단 결과입니다.</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                    <PreflightInspector
                        isScanning={isScanning}
                        results={results}
                        error={error}
                        onScan={() => { }} // Not used in modal
                        onReset={onReset}
                    />
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-950/20 flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold rounded-lg transition-colors text-sm"
                    >
                        닫기
                    </button>
                </div>
            </div>
        </div>
    );
};
