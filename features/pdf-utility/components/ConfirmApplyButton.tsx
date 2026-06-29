import React from 'react';
import { Check } from 'lucide-react';

interface ConfirmApplyButtonProps {
  visible: boolean;
  onConfirm: () => void;
  isProcessing: boolean;
  label: string;
  hint?: string;
}

export function ConfirmApplyButton({
  visible,
  onConfirm,
  isProcessing,
  label,
  hint = '파란 점선으로 결과를 확인한 뒤 확정하면 미리보기에 반영됩니다.'
}: ConfirmApplyButtonProps) {
  if (!visible) return null;

  return (
    <div className="space-y-2 pt-3 mt-3 border-t border-blue-500/20">
      <p className="text-[9px] text-blue-400/80 font-bold leading-relaxed px-0.5">{hint}</p>
      <button
        type="button"
        disabled={isProcessing}
        onClick={onConfirm}
        className="w-full flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-black text-[11px] shadow-lg shadow-blue-900/30 border border-blue-400/30 transition-all active:scale-[0.98]"
      >
        <Check size={14} />
        <span>{isProcessing ? '적용 중...' : `${label} 확정 적용`}</span>
      </button>
    </div>
  );
}
