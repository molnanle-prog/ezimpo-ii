import React, { useState } from 'react';
import { FileText, RefreshCcw, Upload, FileUp, ShieldAlert } from 'lucide-react';

interface FileSectionProps {
  onFileLoad: (file: File, isReplacement: boolean) => void;
  onReset: () => void;
  onRescue: () => void;
  fileName: string | null;
  isRescued: boolean;
  isProblematic: boolean;
}

export const FileSection: React.FC<FileSectionProps> = ({ onFileLoad, onReset, onRescue, fileName, isRescued, isProblematic }) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [showOptionalRescue, setShowOptionalRescue] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, isReplacement: boolean) => {
    const file = e.target.files?.[0];
    if (file) onFileLoad(file, isReplacement);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragOver(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragOver(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    const isImage = file && (file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.name));
    if (file && (file.type === 'application/pdf' || isImage)) {
      onFileLoad(file, false); // 드래그 앤 드롭은 항상 초기 불러오기로 처리
    }
  };

  // Min-height restored to ~100px minimum to keep it large and visible
  return (
    <section>
      <input type="file" id="initial-file-upload" className="hidden" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => handleFileChange(e, false)} />
      <input type="file" id="replacement-file-upload" className="hidden" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => handleFileChange(e, true)} />
      <div
        className={`w-full min-h-[clamp(100px,14vh,150px)] rounded-lg border-2 border-dashed flex flex-col items-center justify-center transition-all duration-200 group relative ${isDragOver
          ? 'border-blue-400 bg-blue-500/20'
          : fileName
            ? 'border-green-500/30 bg-green-900/5'
            : 'border-blue-500/30 bg-blue-900/10 hover:border-blue-400'
          }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {fileName ? (
          <div className="p-[clamp(6px,1vh,16px)] w-full flex flex-col items-center gap-[clamp(6px,1vh,12px)]">
            <div className="w-full flex items-center justify-between px-1">
              <div className="flex items-center space-x-2 text-green-400 overflow-hidden">
                <FileText size={16} className="shrink-0 scale-[clamp(0.9,1vh,1)]" />
                <span className="text-[clamp(10px,1.1vh,12px)] font-bold truncate max-w-[140px]">{fileName}</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onReset();
                }}
                className="flex items-center space-x-1 px-1.5 py-0.5 bg-red-900/40 hover:bg-red-600 text-red-400 hover:text-white rounded-md border border-red-800/50 transition-all text-[9px] font-black h-[clamp(22px,2.5vh,26px)]"
                title="초기화"
              >
                <RefreshCcw size={10} />
                <span className="hidden sm:inline">RESET</span>
              </button>
            </div>
            {/* [ADAPTIVE UI] 문제가 있거나 이미 복구된 경우가 아니면 기본적으로 숨김 */}
            {((isProblematic && !isRescued) || showOptionalRescue) ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRescue();
                }}
                className={`w-full py-[clamp(6px,1vh,12px)] border rounded-lg cursor-pointer transition-all flex flex-col items-center justify-center space-y-1 shadow-lg ${
                    isProblematic 
                        ? 'bg-blue-600 hover:bg-blue-500 border-blue-400 shadow-blue-900/40 animate-in zoom-in duration-300' 
                        : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-600 shadow-black/20'
                }`}
                title="Acrobat의 '다른 이름으로 저장' 효과: 파일 구조를 재구성하여 렌더링 오류를 해결합니다."
              >
                <div className="flex items-center space-x-1.5">
                  <ShieldAlert size={14} className={isProblematic ? "text-white animate-pulse" : "text-zinc-400"} />
                  <span className={`text-[clamp(10px,1.1vh,12px)] font-bold uppercase tracking-tighter ${isProblematic ? "text-white" : "text-zinc-300"}`}>
                    인쇄 최적화 및 파일 복구
                  </span>
                </div>
                <span className={`text-[9px] font-medium ${isProblematic ? "text-blue-100/60" : "text-zinc-500"}`}>
                  Flatten / PDF-X 스타일 변환
                </span>
              </button>
            ) : !isRescued && (
               <div className="w-full flex justify-center mt-1">
                  <button 
                    onClick={(e) => { e.stopPropagation(); setShowOptionalRescue(true); }}
                    className="text-[9px] text-zinc-600 hover:text-zinc-400 font-bold flex items-center space-x-1 py-1 px-2 rounded-md hover:bg-zinc-800/50 transition-all"
                  >
                     <span>파일에 문제가 있나요? (수동 복구)</span>
                  </button>
               </div>
            )}
            <div
              onClick={() => document.getElementById('replacement-file-upload')?.click()}
              className="w-full py-[clamp(6px,1vh,12px)] bg-zinc-800/50 hover:bg-blue-600/20 border border-zinc-700 hover:border-blue-500/50 rounded-lg cursor-pointer transition-all flex flex-col items-center justify-center group/btn min-h-[clamp(30px,4vh,44px)]"
            >
              <div className="flex items-center space-x-1.5">
                <FileUp size={16} className="text-zinc-500 group-hover/btn:text-blue-400" />
                <span className="text-[clamp(10px,1.1vh,12px)] font-bold text-zinc-400 group-hover/btn:text-blue-200 uppercase tracking-tighter">
                  파일 교체
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-2"
            onClick={() => document.getElementById('initial-file-upload')?.click()}
          >
            <div className="p-[clamp(8px,1.2vh,12px)] rounded-full mb-[clamp(6px,0.8vh,10px)] bg-blue-900/30 text-blue-400 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Upload size={24} className="scale-[clamp(0.9,1vh,1.2)]" />
            </div>
            <span className="text-[clamp(12px,1.4vh,16px)] font-bold text-blue-200/80 group-hover:text-white">PDF / 이미지 불러오기</span>
            <span className="text-[10px] text-zinc-500 mt-1 uppercase tracking-widest opacity-50 text-center px-4 hidden sm:block">
              Click or Drag & Drop
            </span>
          </div>
        )}
      </div>
    </section>
  );
};