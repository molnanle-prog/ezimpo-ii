import React, { useState, useEffect } from 'react';
import { 
  X, Files, Maximize, Layout, PlusSquare, Settings2, 
  ChevronRight, RefreshCw, Zap, Scissors, Trash2, ExternalLink
} from 'lucide-react';
import { SizeControl } from './utility/SizeControl';
import { MarginControl } from './utility/MarginControl';
import { selectAllInputProps } from './utility/inputFocusUtils';
import { MergeMode } from './types';

interface PdfUtilitySidebarProps {
  files: any[];
  fileInputRef: React.RefObject<HTMLInputElement>;
  openAccordion: string | null;
  setOpenAccordion: (id: string | null) => void;
  activeTab: 'combine' | 'split' | 'edit' | 'size' | null;
  setActiveTab: React.Dispatch<React.SetStateAction<'combine' | 'split' | 'edit' | 'size' | null>>;
  mode: MergeMode | null;
  setMode: React.Dispatch<React.SetStateAction<MergeMode | null>>;
  handleApplyMergeMode: (newMode: MergeMode) => void;
  handleMerge: (shouldLoad: boolean, nextPagesSource?: any[]) => Promise<void>;
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: React.Dispatch<React.SetStateAction<'horizontal' | 'vertical' | 'saddle' | 'none'>>;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  handleSplitExecution: () => void;
  selectedIndices: Set<number>;
  pushHistory: () => void;
  setVisualPages: React.Dispatch<React.SetStateAction<any[]>>;
  setSelectedIndices: React.Dispatch<React.SetStateAction<Set<number>>>;
  batchMode: 'extract' | 'delete' | null;
  setBatchMode: React.Dispatch<React.SetStateAction<'extract' | 'delete' | null>>;
  extractRange: string;
  setExtractRange: (val: string) => void;
  deleteRange: string;
  setDeleteRange: (val: string) => void;
  handleBatchExecution: () => void;
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
  margins: { top: number; bottom: number; left: number; right: number };
  setMargins: React.Dispatch<React.SetStateAction<{ top: number; bottom: number; left: number; right: number }>>;
  isMarginSync: boolean;
  setIsMarginSync: (val: boolean) => void;
  isMirrorMargin: boolean;
  setIsMirrorMargin: (val: boolean) => void;
  isFixedSize: boolean;
  setIsFixedSize: (val: boolean) => void;
  insertPos: 'before' | 'after' | null;
  setInsertPos: React.Dispatch<React.SetStateAction<'before' | 'after' | null>>;
  targetPages: string;
  setTargetPages: (val: string) => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleInsertBlank: () => void;
  onClose: () => void;
}

export const PdfUtilitySidebar: React.FC<PdfUtilitySidebarProps> = (props) => {
  const {
    files, openAccordion, setOpenAccordion, handleBatchExecution, handleMerge,
    targetWidth, setTargetWidth, targetHeight, setTargetHeight, isAutoScale, setIsAutoScale,
    margins, setMargins, isMarginSync, setIsMarginSync, isMirrorMargin, setIsMirrorMargin,
    isFixedSize, setIsFixedSize, 
    insertPos, setInsertPos, insertCount, setInsertCount,
    targetPages, setTargetPages,
    handleInsertBlank, onClose, mode, setMode, handleApplyMergeMode, splitMode, setSplitMode,
    centerBleed, setCenterBleed, handleSplitExecution, batchMode, setBatchMode,
    extractRange, setExtractRange, deleteRange, setDeleteRange
  } = props;

  const [isSizeDirty, setIsSizeDirty] = useState(false);

  useEffect(() => {
    setIsSizeDirty(targetWidth > 0 || targetHeight > 0 || margins.top > 0 || margins.bottom > 0 || margins.left > 0 || margins.right > 0);
  }, [targetWidth, targetHeight, margins]);

  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = openAccordion === id;
    return (
      <div className={`border-b border-white/5 transition-all duration-300 ${isOpen ? 'bg-white/[0.02]' : ''}`}>
        <button
          onClick={() => setOpenAccordion(isOpen ? null : id)}
          className="w-full flex items-center justify-between py-2 px-4 hover:bg-white/[0.05] transition-colors"
        >
          <div className="flex items-center space-x-3">
            <div className={`p-1.5 rounded-lg transition-all ${isOpen ? 'bg-blue-600 text-white shadow-lg' : 'bg-zinc-900 text-zinc-500'}`}>
              {icon}
            </div>
            <span className={`text-[12.5px] font-black tracking-tighter ${isOpen ? 'text-white' : 'text-zinc-400'}`}>{title}</span>
          </div>
          <ChevronRight size={14} className={`text-zinc-700 transition-transform duration-300 ${isOpen ? 'rotate-90' : ''}`} />
        </button>
        <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="p-4 pt-0">
            {children}
          </div>
        </div>
      </div>
    );
  };

  const renderApplyButton = (onClick: () => void, text: string, isActive: boolean, icon: React.ReactNode) => (
    <button
      onClick={onClick}
      disabled={!isActive}
      className={`w-full flex items-center justify-center space-x-2 h-[44px] rounded-xl transition-all font-black text-[12px] mt-3 ${
        isActive 
          ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_8px_20px_rgba(16,185,129,0.3)] active:scale-95' 
          : 'bg-zinc-900 text-zinc-600 cursor-not-allowed opacity-50'
      }`}
    >
      {icon}
      <span>{text}</span>
    </button>
  );

  return (
    <div className="w-[380px] h-full flex flex-col bg-zinc-950 border-r border-white/5 shadow-2xl relative z-10 overflow-y-auto custom-scrollbar">
      <div className="p-4 pb-1">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 bg-blue-600 rounded-xl shadow-lg shadow-blue-600/30">
              <Settings2 size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-[16px] font-black text-white tracking-tighter leading-tight">PDF UTILITY</h2>
              <p className="text-[9px] text-blue-500/80 font-black uppercase tracking-[0.2em]">Professional Toolbox</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-xl transition-colors text-zinc-500 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-1">
          {renderAccordionItem('merge', '페이지 병합 / 관리', <Files size={18} />, (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-white/5 shadow-inner">
                {['merge', 'interleave', 'reverse', 'shuffle'].map((m) => (
                  <button key={m} onClick={() => handleApplyMergeMode(m as MergeMode)} className={`py-1.5 text-[11px] font-black rounded-lg transition-all ${mode === m ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-zinc-500 hover:text-zinc-300'}`}>
                    {m === 'merge' ? '단순 병합' : m === 'interleave' ? '교차 병합' : m === 'reverse' ? '역순 정렬' : '무작위 섞기'}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-zinc-600 leading-tight px-1 italic">* 모드를 클릭하면 즉시 순서가 재배치됩니다.</p>
              {renderApplyButton(() => handleMerge(true), "현재 순서로 최종 확정", files.length > 0, <Zap size={16} />)}
            </div>
          ))}

          {renderAccordionItem('size', '문서 크기 및 배율', <Maximize size={18} />, (
            <div className="space-y-2">
              <SizeControl 
                targetWidth={targetWidth} setTargetWidth={setTargetWidth}
                targetHeight={targetHeight} setTargetHeight={setTargetHeight}
                isAutoScale={isAutoScale} setIsAutoScale={setIsAutoScale}
              />
              {renderApplyButton(() => handleMerge(true), "크기 설정 반영", targetWidth > 0 || targetHeight > 0, <RefreshCw size={16} />)}
            </div>
          ))}

          {renderAccordionItem('margin', '여백 및 배치 설정', <Layout size={18} />, (
            <div className="space-y-2">
              <MarginControl 
                margins={margins} setMargins={setMargins}
                isMarginSync={isMarginSync} setIsMarginSync={setIsMarginSync}
                isMirrorMargin={isMirrorMargin} setIsMirrorMargin={setIsMirrorMargin}
                isFixedSize={isFixedSize} setIsFixedSize={setIsFixedSize}
                targetWidth={targetWidth} targetHeight={targetHeight}
                isAutoScale={isAutoScale}
              />
              {renderApplyButton(() => handleMerge(true), "여백 설정 반영", isSizeDirty, <RefreshCw size={16} />)}
            </div>
          ))}



          {renderAccordionItem('split', '페이지 분할 설정', <Scissors size={18} />, (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'none', label: '분할 안함' },
                  { id: 'horizontal', label: '상하 반분' },
                  { id: 'vertical', label: '좌우 반분' },
                  { id: 'saddle', label: '중정 분할' }
                ].map((s) => (
                  <button key={s.id} onClick={() => setSplitMode(s.id as any)} className={`py-2 text-[11px] font-black rounded-lg border transition-all ${splitMode === s.id ? 'bg-blue-600 border-blue-500 text-white shadow-lg' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              {splitMode !== 'none' && (
                <div className="space-y-1 p-2.5 bg-zinc-900/50 rounded-xl border border-white/5">
                  <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter">중앙 겹침 여백 (Bleed)</span>
                  <div className="flex items-center space-x-3">
                    <input type="range" min="0" max="10" step="0.5" value={centerBleed} onChange={(e) => setCenterBleed(parseFloat(e.target.value))} className="flex-1 accent-blue-500" />
                    <span className="text-[12px] font-black text-blue-400 w-8 text-right">{centerBleed}</span>
                  </div>
                </div>
              )}
              {renderApplyButton(handleSplitExecution, "분할 설정 즉시 반영", splitMode !== 'none', <Scissors size={16} />)}
            </div>
          ))}

          {renderAccordionItem('batch', '범위 추출 및 삭제', <Trash2 size={18} />, (
            <div className="space-y-3">
              <div className="flex bg-zinc-950 p-1 rounded-xl border border-white/5">
                {['extract', 'delete'].map((m) => (
                  <button key={m} onClick={() => setBatchMode(m as any)} className={`flex-1 py-1.5 text-[11px] font-black rounded-lg transition-all ${batchMode === m ? (m === 'extract' ? 'bg-emerald-600' : 'bg-red-600') + ' text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-400'}`}>
                    {m === 'extract' ? '페이지 추출' : '페이지 삭제'}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter ml-1">페이지 범위 입력</span>
                <input 
                  type="text" 
                  value={batchMode === 'extract' ? extractRange : deleteRange}
                  onChange={(e) => batchMode === 'extract' ? setExtractRange(e.target.value) : setDeleteRange(e.target.value)}
                  {...selectAllInputProps}
                  className="w-full h-[38px] bg-zinc-950 border border-zinc-800 rounded-lg px-3 text-[13px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500/50 transition-all" 
                  placeholder="예: 1-5, 8, 11" 
                />
              </div>
              {renderApplyButton(handleBatchExecution, batchMode === 'extract' ? "페이지 추출 실행" : "페이지 삭제 실행", (batchMode === 'extract' ? extractRange : deleteRange).length > 0, batchMode === 'extract' ? <ExternalLink size={16} /> : <Trash2 size={16} />)}
            </div>
          ))}

          {renderAccordionItem('blank', '빈 페이지 삽입', <PlusSquare size={18} />, (
            <div className="space-y-3 bg-zinc-900/40 p-3 rounded-xl border border-white/5">
              <div className="space-y-3">
                <div className="flex bg-zinc-950 p-1 rounded-xl border border-white/5">
                  {['before', 'after'].map((p) => (
                    <button key={p} onClick={() => setInsertPos(p as 'before' | 'after')} className={`flex-1 py-1.5 text-[11px] font-black rounded-lg transition-all ${insertPos === p ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-400'}`}>
                      {p === 'before' ? '앞에 삽입' : '뒤에 삽입'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 space-y-1">
                    <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter ml-1">위치</span>
                    <input type="text" value={targetPages} onChange={(e) => setTargetPages(e.target.value)} {...selectAllInputProps} className="w-full h-[38px] bg-zinc-950 border border-zinc-800 rounded-lg px-3 text-[13px] font-extrabold text-blue-400 focus:outline-none focus:border-blue-500/50" placeholder="예: 1, 3-5" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-tighter ml-1">매수</span>
                    <input type="number" value={insertCount || ''} onChange={(e) => setInsertCount(parseInt(e.target.value) || 0)} {...selectAllInputProps} className="w-full h-[38px] bg-zinc-950 border border-zinc-800 rounded-lg px-3 text-[13px] font-extrabold text-blue-400 focus:outline-none focus:border-blue-500/50" />
                  </div>
                </div>
              </div>
              {renderApplyButton(handleInsertBlank, "빈 페이지 즉시 삽입", insertPos !== null && insertCount > 0, <PlusSquare size={16} />)}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-auto p-4 border-t border-white/5 bg-zinc-900/20">
        <div className="flex items-center justify-between text-[10px] text-zinc-500 font-bold uppercase tracking-widest">
          <span>Current Items</span>
          <span className="text-blue-500">{files.length} Files</span>
        </div>
      </div>
    </div>
  );
};
