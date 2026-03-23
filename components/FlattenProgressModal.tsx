import React from 'react';
import { Loader2, FileCheck, AlertCircle } from 'lucide-react';

interface FlattenProgressModalProps {
  isOpen: boolean;
  current: number;
  total: number;
  stage: 'rendering' | 'merging' | 'completed' | 'error';
  error?: string;
  savePath?: string;
  onClose: () => void;
}

export const FlattenProgressModal: React.FC<FlattenProgressModalProps> = ({ 
  isOpen, current, total, stage, error, savePath, onClose
}) => {
  if (!isOpen) return null;

  const progress = total > 0 ? Math.round((current / total) * 100) : 0;

  const handleOpenFolder = () => {
    if (savePath && (window as any).electronAPI?.openPath) {
        (window as any).electronAPI.openPath(savePath);
    }
  };
  
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="p-8 flex flex-col items-center text-center">
          
          {stage === 'error' ? (
            <div className="w-16 h-16 bg-red-900/30 text-red-500 rounded-full flex items-center justify-center mb-6">
              <AlertCircle size={32} />
            </div>
          ) : stage === 'completed' ? (
            <div className="w-16 h-16 bg-green-900/30 text-green-500 rounded-full flex items-center justify-center mb-6">
              <FileCheck size={32} />
            </div>
          ) : (
            <div className="relative w-20 h-20 mb-6">
              <div className="absolute inset-0 border-4 border-zinc-800 rounded-full"></div>
              <div 
                className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"
                style={{ animationDuration: '1.5s' }}
              ></div>
              <div className="absolute inset-0 flex items-center justify-center text-blue-400 font-bold text-lg">
                {progress}%
              </div>
            </div>
          )}

          <h2 className="text-xl font-bold text-white mb-2 leading-tight">
            {stage === 'rendering' && "PDF_X 스타일 인쇄 최적화 중..."}
            {stage === 'merging' && "파일 구조 재구성 및 최종 병합 중..."}
            {stage === 'completed' && "변환 및 저장 완료!"}
            {stage === 'error' && "변환 오류 발생"}
          </h2>

          <div className="text-zinc-400 text-sm mb-6 whitespace-pre-wrap">
            {stage === 'rendering' && `${total}페이지 중 ${current}페이지 처리 완료\n모든 페이지를 고해상도 인쇄용으로 재구성하고 있습니다.`}
            {stage === 'merging' && "개별 페이지를 하나로 합쳐서 최종 PDF/X 스타일 파일을 생성하고 있습니다."}
            {stage === 'completed' && (
                <div className="space-y-3">
                    <p>파일이 성공적으로 저장되었습니다. 이제 변환된 파일로 작업을 계속하실 수 있습니다.</p>
                    <div className="p-3 bg-zinc-950/50 border border-zinc-800 rounded-xl text-[10px] font-mono text-zinc-500 break-all text-left">
                        {savePath}
                    </div>
                </div>
            )}
            {stage === 'error' && error}
          </div>

          {stage !== 'error' && stage !== 'completed' && (
            <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
              <div 
                className="h-full bg-blue-500 transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
          )}
          
          {(stage === 'error' || stage === 'completed') && (
            <div className="flex items-center space-x-3 w-full mt-2">
                {stage === 'completed' && (
                    <button
                        onClick={handleOpenFolder}
                        className="flex-1 px-4 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-all font-bold text-sm border border-zinc-700"
                    >
                        폴더 열기
                    </button>
                )}
                <button
                    onClick={onClose}
                    className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all font-bold text-sm shadow-lg shadow-blue-900/20"
                >
                    확인
                </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
