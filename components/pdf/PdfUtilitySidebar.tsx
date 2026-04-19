import React from 'react';
import { 
  PlusSquare, Layers, Shuffle, Scissors, Rows, Columns, 
  BookOpen, RotateCw, Trash2, ExternalLink, Maximize, 
  RefreshCw, PlusCircle, Zap, Download, ArrowDown, MousePointer2,
  Link, Link2Off, ArrowDownUp, List
} from 'lucide-react';
import { FileItem, MergeMode, VisualPageItem, MergeTarget } from './types';

interface PdfUtilitySidebarProps {
  files: FileItem[];
  fileInputRef: React.RefObject<HTMLInputElement>;
  openAccordion: string | null;
  setOpenAccordion: (id: string | null) => void;
  activeTab: 'combine' | 'split' | 'edit' | null;
  setActiveTab: (tab: 'combine' | 'split' | 'edit' | null) => void;
  mode: MergeMode;
  setMode: (mode: MergeMode) => void;
  handleApplyMergeMode: (mode: MergeMode) => void;
  handleMerge: (target: MergeTarget) => void;
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => void;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  handleSplitExecution: () => void;
  selectedIndices: Set<number>;
  pushHistory: () => void;
  setVisualPages: React.Dispatch<React.SetStateAction<VisualPageItem[]>>;
  setSelectedIndices: (indices: Set<number>) => void;
  batchMode: 'extract' | 'delete';
  setBatchMode: (mode: 'extract' | 'delete') => void;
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
  insertPos: 'before' | 'after';
  setInsertPos: (val: 'before' | 'after') => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleInsertBlank: () => void;
  onClose: () => void;
}

export const PdfUtilitySidebar: React.FC<PdfUtilitySidebarProps> = ({
  files,
  fileInputRef,
  openAccordion,
  setOpenAccordion,
  setActiveTab,
  mode,
  setMode,
  handleApplyMergeMode,
  handleMerge,
  splitMode,
  setSplitMode,
  centerBleed,
  setCenterBleed,
  handleSplitExecution,
  selectedIndices,
  pushHistory,
  setVisualPages,
  setSelectedIndices,
  batchMode,
  setBatchMode,
  extractRange,
  setExtractRange,
  deleteRange,
  setDeleteRange,
  handleBatchExecution,
  targetWidth,
  setTargetWidth,
  targetHeight,
  setTargetHeight,
  isAutoScale,
  setIsAutoScale,
  margins,
  setMargins,
  isMarginSync,
  setIsMarginSync,
  insertPos,
  setInsertPos,
  insertCount,
  setInsertCount,
  handleInsertBlank
}) => {

  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = openAccordion === id;

    return (
      <div className={`transition-all duration-300 rounded-[18px] border ${isOpen
          ? 'bg-zinc-800 border-zinc-700 shadow-xl'
          : 'bg-zinc-900/40 border-zinc-800/50 hover:bg-zinc-900/60 hover:border-zinc-800'
        }`}>
        <button
          onClick={() => {
            setOpenAccordion(isOpen ? null : id);
            if (id === 'combine' || id === 'split' || id === 'edit') {
              setActiveTab(id);
            }
          }}
          className={`w-full h-[62px] px-5 flex items-center justify-between group transition-colors ${isOpen ? 'text-white' : 'text-zinc-400'}`}
        >
          <div className="flex items-center space-x-4">
            <div className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${isOpen
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-950 text-zinc-500 group-hover:text-zinc-300'
              }`}>
              {React.cloneElement(icon as React.ReactElement, { size: 19, strokeWidth: 2.5 })}
            </div>
            <span className={`text-[13px] font-extrabold tracking-tight ${isOpen ? 'text-blue-400' : 'group-hover:text-zinc-200'}`}>
              {title}
            </span>
          </div>
          <ArrowDown size={14} className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-blue-500' : 'text-zinc-700'}`} />
        </button>
        {isOpen && (
          <div className="px-4 pb-4 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="pt-0.5 border-t border-zinc-700/50 h-0 w-full mb-3" />
            <div className="space-y-3">
              {children}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-[360px] bg-zinc-950 border-r border-zinc-900 flex flex-col h-full overflow-hidden select-none shadow-[20px_0_50px_rgba(0,0,0,0.5)] z-20">
      <div className="flex-1 overflow-y-auto scrollbar-none pb-4">

        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full px-6 py-6 border-b border-white/5 bg-gradient-to-b from-blue-600/[0.08] to-transparent hover:from-blue-600/[0.15] hover:bg-blue-600/[0.02] transition-all group flex items-center justify-center space-x-4 mb-1 relative overflow-hidden active:bg-blue-600/[0.05]"
        >
          <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-500/20 group-hover:scale-110 group-hover:rotate-90 transition-all duration-500">
            <PlusSquare size={22} />
          </div>
          <div className="flex flex-col items-start space-y-0.5">
            <span className="text-[16px] font-extrabold text-white tracking-tight uppercase">PDF 문서 불러오기</span>
            <span className="text-[10px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">클릭하여 PDF 파일을 불러옵니다</span>
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.02] to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
        </button>

        <div className="px-4 space-y-3">
          {renderAccordionItem('combine', 'PDF 배치 및 결합', <Layers size={18} />, (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => handleApplyMergeMode('merge')} 
                  className={`py-4 px-2 rounded-2xl border-2 transition-all flex flex-col items-center space-y-2 group/btn ${mode === 'merge' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}
                >
                  <List size={22} className="group-hover/btn:scale-110 transition-transform" />
                  <span className="text-[12px] font-extrabold uppercase tracking-tight">단순 병합</span>
                </button>
                <button 
                  onClick={() => handleApplyMergeMode('interleave')} 
                  className={`py-4 px-2 rounded-2xl border-2 transition-all flex flex-col items-center space-y-2 group/btn ${mode === 'interleave' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}
                >
                  <Layers size={22} className="group-hover/btn:scale-110 transition-transform" />
                  <span className="text-[12px] font-extrabold uppercase tracking-tight">교차 병합</span>
                </button>
                <button 
                  onClick={() => handleApplyMergeMode('reverse')} 
                  className={`py-4 px-2 rounded-2xl border-2 transition-all flex flex-col items-center space-y-2 group/btn ${mode === 'reverse' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}
                >
                  <ArrowDownUp size={22} className="group-hover/btn:scale-110 transition-transform" />
                  <span className="text-[12px] font-extrabold uppercase tracking-tight">역순 정렬</span>
                </button>
                <button 
                  onClick={() => handleApplyMergeMode('shuffle')} 
                  className={`py-4 px-2 rounded-2xl border-2 transition-all flex flex-col items-center space-y-2 group/btn ${mode === 'shuffle' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}
                >
                  <Shuffle size={22} className="group-hover/btn:scale-110 transition-transform" />
                  <span className="text-[12px] font-extrabold uppercase tracking-tight">페이지 셔플</span>
                </button>
              </div>
              <button onClick={() => handleMerge(true)} className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-[16px] transition-all text-[13px] font-extrabold border border-white/5 hover:border-zinc-700 shadow-lg active:scale-[0.98] group/preview">
                <RefreshCw size={18} className="group-hover/preview:rotate-180 transition-transform duration-500" />
                <span>병합 적용 미리보기에 반영</span>
              </button>
            </div>
          ))}

          {renderAccordionItem('split', '페이지 분할 처리', <Scissors size={18} />, (
            <div className="space-y-3">
              <div className="flex bg-zinc-950 p-1 rounded-2xl border border-white/5">
                <button onClick={() => setSplitMode(splitMode === 'horizontal' ? 'none' : 'horizontal')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'horizontal' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Rows size={18} /><span className="text-[11px] font-extrabold mt-1 uppercase">가로</span>
                </button>
                <button onClick={() => setSplitMode(splitMode === 'vertical' ? 'none' : 'vertical')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'vertical' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Columns size={18} /><span className="text-[11px] font-extrabold mt-1 uppercase">세로</span>
                </button>
                <button onClick={() => setSplitMode(splitMode === 'saddle' ? 'none' : 'saddle')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'saddle' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <BookOpen size={18} /><span className="text-[11px] font-extrabold mt-1 uppercase">중철분해</span>
                </button>
              </div>
              
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl py-2 px-4 flex items-center justify-between focus-within:border-blue-500/50 transition-all">
                <span className="text-[11px] text-zinc-500 font-extrabold uppercase tracking-widest leading-none">중앙 중첩 여백</span>
                <div className="flex items-center space-x-2">
                  <input 
                    type="number" 
                    value={centerBleed || ''} 
                    onChange={(e) => setCenterBleed(parseFloat(e.target.value) || 0)} 
                    className="w-16 bg-zinc-950 border border-zinc-800 rounded-lg py-1 px-2 text-[14px] font-extrabold text-blue-400 focus:outline-none focus:border-blue-500/50 transition-all text-center"
                    placeholder="0"
                  />
                  <span className="text-[11px] font-extrabold text-zinc-600 uppercase">mm</span>
                </div>
              </div>

              <button 
                onClick={handleSplitExecution}
                disabled={selectedIndices.size === 0}
                className="w-full h-[40px] flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all font-extrabold text-[12px] shadow-[0_4px_15px_rgba(37,99,235,0.3)] active:scale-95 group/slex"
              >
                <Scissors size={14} className="group-hover/slex:rotate-12 transition-transform" />
                <span>설정 적용으로 페이지 분할 실행</span>
              </button>
            </div>
          ))}

          {renderAccordionItem('edit', '선택별 편집도구', <MousePointer2 size={18} />, (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => { pushHistory(); setVisualPages(prev => prev.map((p, i) => selectedIndices.has(i) ? { ...p, rotation: (p.rotation + 90) % 360 } : p)); }} disabled={selectedIndices.size === 0} className="flex flex-col items-center justify-center py-3.5 bg-zinc-900 border border-zinc-800 rounded-2xl hover:bg-zinc-800 hover:border-zinc-700 text-zinc-300 disabled:opacity-20 transition-all group/edit">
                  <RotateCw size={18} className="mb-1.5 text-blue-500 group-hover/edit:rotate-90 transition-transform duration-500" />
                  <span className="text-[10px] font-extrabold uppercase tracking-tight">90° 회전</span>
                </button>
                <button onClick={() => { pushHistory(); setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i))); setSelectedIndices(new Set()); }} disabled={selectedIndices.size === 0} className="flex flex-col items-center justify-center py-3.5 bg-zinc-900 border border-zinc-800 rounded-2xl hover:bg-red-950/20 hover:border-red-900/50 text-zinc-300 disabled:opacity-20 transition-all group/del">
                  <Trash2 size={18} className="mb-1.5 text-red-500 group-hover/del:scale-110 transition-transform" />
                  <span className="text-[11px] font-extrabold uppercase tracking-tight">선택 삭제</span>
                </button>
              </div>

              <div className="pt-2 border-t border-zinc-800/50" />

              <div className="space-y-3">
                <div className="flex bg-zinc-950 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                  <button onClick={() => setBatchMode('extract')} className={`flex-1 py-1.5 text-[11px] font-extrabold rounded-xl transition-all ${batchMode === 'extract' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>추출 모드</button>
                  <button onClick={() => setBatchMode('delete')} className={`flex-1 py-1.5 text-[11px] font-extrabold rounded-xl transition-all ${batchMode === 'delete' ? 'bg-red-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>삭제 모드</button>
                </div>
                <div className="relative group/input">
                  <textarea
                    value={batchMode === 'extract' ? extractRange : deleteRange}
                    onChange={(e) => batchMode === 'extract' ? setExtractRange(e.target.value) : setDeleteRange(e.target.value)}
                    placeholder="예: 1-5, 8 (전체는 비워두기)"
                    className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl p-3 pt-4 text-[13px] font-mono resize-none h-18 text-zinc-200 focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-zinc-700"
                  />
                  <div className="absolute right-3 top-2 text-[10px] font-extrabold text-zinc-600 uppercase tracking-widest">{batchMode === 'extract' ? '추출 범위' : '삭제 범위'}</div>
                </div>
                <button 
                  onClick={handleBatchExecution}
                  className={`w-full flex items-center justify-center space-x-3 py-3 rounded-[16px] transition-all text-[12px] font-extrabold active:scale-[0.98] shadow-lg ${batchMode === 'extract' ? 'bg-zinc-800 text-blue-400 border border-blue-900/30' : 'bg-red-950/30 text-red-400 border border-red-900/30'}`}
                >
                  {batchMode === 'extract' ? <ExternalLink size={16} /> : <Trash2 size={16} />}
                  <span>범위 {batchMode === 'extract' ? '추출' : '삭제'} 실행</span>
                </button>
              </div>
            </div>
          ))}

          {renderAccordionItem('size', '크기 및 여백 설정', <Maximize size={18} />, (
            <div className="space-y-3">
              <div className="flex items-center space-x-1 bg-zinc-900/40 p-1 rounded-xl border border-white/5 shadow-xl overflow-hidden">
                <div className="flex-1 bg-zinc-900/80 border border-zinc-800 rounded-lg py-1.5 px-2 flex flex-col focus-within:border-blue-500/50 transition-all min-w-0">
                  <span className="text-[9px] text-zinc-500 font-extrabold mb-0.5 uppercase tracking-tighter leading-none">WIDTH</span>
                  <input 
                    type="number" 
                    value={targetWidth || ''} 
                    onChange={(e) => {
                      const newVal = parseFloat(e.target.value) || 0;
                      if (isAutoScale && targetWidth > 0 && targetHeight > 0) {
                        const ratio = targetHeight / targetWidth;
                        setTargetHeight(Number((newVal * ratio).toFixed(2)));
                      }
                      setTargetWidth(newVal);
                    }} 
                    className="bg-transparent text-[13px] font-extrabold text-blue-400 focus:outline-none placeholder:text-zinc-800 w-full" 
                    placeholder="0" 
                  />
                </div>

                <button 
                  onClick={() => setIsAutoScale(!isAutoScale)}
                  className={`w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-lg transition-all border-2 ${isAutoScale ? 'bg-blue-600/20 border-blue-500/40 text-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.15)]' : 'bg-zinc-800 border-zinc-700 text-zinc-600 hover:text-zinc-300'}`}
                  title="비율 고정"
                >
                  {isAutoScale ? <Link size={14} /> : <Link2Off size={14} />}
                </button>

                <div className="flex-1 bg-zinc-900/80 border border-zinc-800 rounded-lg py-1.5 px-2 flex flex-col focus-within:border-blue-500/50 transition-all min-w-0">
                  <span className="text-[9px] text-zinc-500 font-extrabold mb-0.5 uppercase tracking-tighter leading-none">HEIGHT</span>
                  <input 
                    type="number" 
                    value={targetHeight || ''} 
                    onChange={(e) => {
                      const newVal = parseFloat(e.target.value) || 0;
                      if (isAutoScale && targetWidth > 0 && targetHeight > 0) {
                        const ratio = targetWidth / targetHeight;
                        setTargetWidth(Number((newVal * ratio).toFixed(2)));
                      }
                      setTargetHeight(newVal);
                    }} 
                    className="bg-transparent text-[13px] font-extrabold text-blue-400 focus:outline-none placeholder:text-zinc-800 w-full" 
                    placeholder="0" 
                  />
                </div>
              </div>

              <div className="flex flex-col bg-zinc-950/40 rounded-2xl border border-white/5 p-2 pt-1.5 overflow-hidden relative">
                <div className="flex items-center space-x-2 mb-0 px-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                  <span className="text-[13px] font-extrabold text-white uppercase tracking-wider">여백 설정</span>
                </div>

                <div className="flex flex-col items-center space-y-1 relative py-1 container-tight">
                  {/* Row 1: TOP */}
                  <div className="flex flex-col items-center">
                    <span className="text-[10px] text-zinc-500 font-bold mb-0.5 uppercase tracking-tighter">TOP</span>
                    <div className="w-[60px] h-[32px] bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center focus-within:border-emerald-500/50 transition-all shadow-inner">
                      <input 
                        type="number" 
                        value={margins.top || ''} 
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                          else setMargins(prev => ({ ...prev, top: val }));
                        }} 
                        className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-center" 
                        placeholder="0" 
                      />
                    </div>
                  </div>

                  {/* Row 2: LEFT - CENTER - RIGHT */}
                  <div className="flex items-center justify-center space-x-1 w-full px-0.5">
                    <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-tighter w-8 text-right flex-shrink-0">LEFT</span>
                    
                    <div className="w-[60px] h-[32px] bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center focus-within:border-emerald-500/50 transition-all shadow-inner flex-shrink-0">
                      <input 
                        type="number" 
                        value={margins.left || ''} 
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                          else setMargins(prev => ({ ...prev, left: val }));
                        }} 
                        className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-center" 
                        placeholder="0" 
                      />
                    </div>

                    <button 
                      onClick={() => setIsMarginSync(!isMarginSync)}
                      className={`w-[60px] h-[32px] flex flex-shrink-0 items-center justify-center rounded-lg border-2 transition-all relative overflow-hidden group/sync ${isMarginSync ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]' : 'bg-zinc-900/50 border-zinc-800 text-zinc-600 hover:border-zinc-700'}`}
                    >
                      <span className="text-[9.5px] font-extrabold uppercase tracking-tighter leading-none text-center leading-tight">전체설정</span>
                      <div className={`absolute bottom-0 left-0 right-0 h-0.5 transition-all ${isMarginSync ? 'bg-emerald-500' : 'bg-transparent'}`} />
                    </button>

                    <div className="w-[60px] h-[32px] bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center focus-within:border-emerald-500/50 transition-all shadow-inner flex-shrink-0">
                      <input 
                        type="number" 
                        value={margins.right || ''} 
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                          else setMargins(prev => ({ ...prev, right: val }));
                        }} 
                        className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-center" 
                        placeholder="0" 
                      />
                    </div>

                    <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-tighter w-8 text-left flex-shrink-0">RIGHT</span>
                  </div>

                  {/* Row 3: BOTTOM */}
                  <div className="flex flex-col items-center">
                    <div className="w-[60px] h-[32px] bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center focus-within:border-emerald-500/50 transition-all shadow-inner">
                      <input 
                        type="number" 
                        value={margins.bottom || ''} 
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0;
                          if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                          else setMargins(prev => ({ ...prev, bottom: val }));
                        }} 
                        className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-center" 
                        placeholder="0" 
                      />
                    </div>
                    <span className="text-[10px] text-zinc-500 font-bold mt-0.5 uppercase tracking-tighter">BOTTOM</span>
                  </div>
                </div>
              </div>
              
              <button onClick={() => handleMerge(true)} className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-[16px] transition-all text-[13px] font-extrabold border border-white/5 hover:border-zinc-700 shadow-xl active:scale-[0.98] group/size">
                <RefreshCw size={18} className="text-zinc-500 group-hover/size:rotate-180 transition-transform duration-500" />
                <span>설정값 적용 및 미리보기 갱신</span>
              </button>
            </div>
          ))}

          {renderAccordionItem('blank', '빈 페이지 삽입', <PlusSquare size={18} />, (
            <div className="space-y-3">
              <div className="flex bg-zinc-950 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                <button onClick={() => setInsertPos('before')} className={`flex-1 py-2 text-[12px] font-extrabold rounded-xl transition-all ${insertPos === 'before' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>앞에 삽입</button>
                <button onClick={() => setInsertPos('after')} className={`flex-1 py-2 text-[12px] font-extrabold rounded-xl transition-all ${insertPos === 'after' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>뒤에 삽입</button>
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between px-5">
                <span className="text-[11px] text-zinc-500 font-extrabold uppercase tracking-widest">삽입 페이지 수</span>
                <input
                  type="number"
                  value={insertCount}
                  onChange={(e) => setInsertCount(parseInt(e.target.value) || 1)}
                  className="w-16 bg-transparent text-lg font-extrabold text-blue-400 focus:outline-none text-right"
                />
              </div>
              <button
                onClick={handleInsertBlank}
                className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-blue-400 font-extrabold text-[13px] rounded-[16px] border border-white/5 shadow-2xl transition-all active:scale-[0.98] group/blank"
              >
                <PlusCircle size={18} />
                <span className="group-hover/blank:scale-105 transition-transform inline-block">빈 페이지 즉시 삽입</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="p-5 border-t border-white/5 bg-zinc-950/80 backdrop-blur-xl space-y-2.5">
        <button 
          onClick={() => handleMerge('send')}
          disabled={files.length === 0}
          className="w-full flex items-center justify-center space-x-3 h-[52px] bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white rounded-2xl transition-all font-extrabold text-[14px] shadow-[0_8px_20px_rgba(37,99,235,0.3)] active:scale-95 group/main"
        >
          <Zap size={18} className="group-hover:scale-110 transition-transform" />
          <span>최종 결과 임포즈로 보내기</span>
        </button>
        
        <button 
          onClick={() => handleMerge('save')}
          disabled={files.length === 0}
          className="w-full flex items-center justify-center space-x-3 h-[44px] bg-zinc-800 hover:bg-zinc-700 disabled:opacity-20 text-zinc-300 rounded-2xl transition-all font-bold text-[13px] border border-white/5 active:scale-95 group/save"
        >
          <Download size={16} />
          <span>파일 저장 및 폴더 열기</span>
        </button>
        
        <div className="text-center">
          <span className="text-[10px] text-zinc-600 font-medium uppercase tracking-widest">최종 결과물 생성 및 전송</span>
        </div>
      </div>
    </div>
  );
};
