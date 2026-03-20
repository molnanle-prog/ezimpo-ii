import React from 'react';
import { FileWarning, Download, X } from 'lucide-react';

interface RescueModalProps {
  isOpen: boolean;
  message: string;
  originalFileName: string;
  onSubmit: (confirm: boolean) => void;
}

export const RescueModal: React.FC<RescueModalProps> = ({ isOpen, message, originalFileName, onSubmit }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
        
        {/* Header (Error Themed) */}
        <div className="bg-red-950/40 border-b border-red-900/50 p-4 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-red-900/30 rounded-lg">
              <FileWarning className="w-6 h-6 text-red-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-red-100">파일 구조 오류 감지</h2>
              <div className="text-xs text-red-300 font-mono mt-0.5 truncate max-w-[300px]" title={originalFileName}>
                {originalFileName}
              </div>
            </div>
          </div>
          <button 
            onClick={() => onSubmit(false)}
            className="text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          <div className="text-zinc-300 text-sm whitespace-pre-line leading-relaxed mb-6">
            {message}
          </div>

          {/* Action Reminder Box */}
          <div className="bg-zinc-800/50 border border-zinc-700/50 rounded p-4 mb-6">
            <h3 className="text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">복원 작업 시 주의사항</h3>
            <ul className="text-xs text-zinc-500 space-y-1.5 list-disc pl-4">
              <li>PDF 파일이 재작성(Flatten)되어 구조가 극히 단순해집니다.</li>
              <li>원본의 <span className="text-amber-400 font-medium">인쇄 색상(CMYK, 별색 등)이 RGB 베이스로 변환</span>될 수 있으므로 고품질 인쇄 시 주의하세요.</li>
              <li>복원 작업에는 약 1~3초가 소요됩니다 (외부 다운로드 필요 없음).</li>
            </ul>
          </div>

          {/* Footer Actions */}
          <div className="flex justify-end space-x-3">
            <button
              onClick={() => onSubmit(false)}
              className="px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-md transition-all"
            >
              취소 (작업 중단)
            </button>
            <button
              onClick={() => onSubmit(true)}
              className="px-4 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-500 border border-amber-500/50 rounded-md shadow-lg shadow-amber-900/20 flex items-center space-x-2 transition-all"
            >
              <Download size={16} />
              <span>손상 파일 강제 복원 (PDFium 프로세스)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
