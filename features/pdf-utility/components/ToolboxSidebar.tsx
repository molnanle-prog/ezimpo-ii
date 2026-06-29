import React from 'react';
import { 
  ChevronRight, Maximize, Plus, RefreshCw, Zap, Settings2, 
  Files, Scissors, Trash2, Layout 
} from 'lucide-react';
import { ToolboxMergeMode } from '../types/utility.types';
import { CombineSettings } from '../modules/CombineSettings';
import { SplitSettings } from '../modules/SplitSettings';
import { EditSettings } from '../modules/EditSettings';
import { SizeSettings } from '../modules/SizeSettings';
import { MarginSettings } from '../modules/MarginSettings';

interface ToolboxSidebarProps {
  // Common Props
  openAccordion: string | null;
  setOpenAccordion: (id: string | null) => void;
  // Combine Props
  mode: ToolboxMergeMode | null;
  setMode: (mode: ToolboxMergeMode | null) => void;
  handleApplyMergeMode: (newMode: ToolboxMergeMode) => void;
  originalFilesCount: number;
  showAlert: (msg: string) => void;
  // Split Props
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => void;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  isSplitModified: boolean;
  onConfirmSplitApply: () => void;
  // Edit Props
  targetPages: string;
  setTargetPages: (val: string) => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleBatchExecution: (mode: 'extract' | 'delete') => Promise<void>;
  handleInsertBlank: (pos: 'before' | 'after') => Promise<void>;
  handleClearDeleted: () => Promise<void>;
  hasDeletedPages: boolean;
  deleteAfterExtract: boolean;
  handleToggleDeleteAfterExtract: (val: boolean) => void;
  // Size Props
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
  isSizeModified?: boolean;
  onConfirmSizeApply: () => void;
  // Margin Props
  margins: { top: number; bottom: number; left: number; right: number };
  setMargins: React.Dispatch<React.SetStateAction<{ top: number; bottom: number; left: number; right: number }>>;
  isMarginSync: boolean;
  setIsMarginSync: (val: boolean) => void;
  isMirrorMargin: boolean;
  setIsMirrorMargin: (val: boolean) => void;
  isFixedSize: boolean;
  setIsFixedSize: (val: boolean) => void;
  isMarginModified?: boolean;
  onConfirmMarginApply: () => void;
  // Global Actions
  handleFinalSave: () => Promise<void>;
  onAddFile: () => void;
  selectedIndices?: Set<number>;
  visualPages?: any[];
  customFileName: string;
  setCustomFileName: (val: string) => void;
  isProcessing: boolean;
  statusMessage: string;
  progress: number;
  isMixedOrientation: boolean;
}

export function ToolboxSidebar(props: ToolboxSidebarProps) {
  // --- Dynamic Dimension Calculation for INFO panel ---
  const isSelectionMode = props.selectedIndices && props.selectedIndices.size > 0;
  let displayW = props.targetWidth;
  let displayH = props.targetHeight;

  if (isSelectionMode && props.visualPages) {
    const firstSelectedIdx = Array.from(props.selectedIndices!)[0];
    const page = props.visualPages[firstSelectedIdx];
    if (page) {
      displayW = page.width || displayW;
      displayH = page.height || displayH;
    }
  }

  // --- [FIX] Add Margins if in "Additive" Mode (isFixedSize = false) ---
  if (!props.isFixedSize) {
    displayW += (props.margins.left + props.margins.right);
    displayH += (props.margins.top + props.margins.bottom);
  }

  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode, isActive: boolean = false) => {
    const isOpen = props.openAccordion === id;
    const colors: Record<string, string> = {
      combine: 'blue', split: 'purple', edit: 'red', size: 'emerald', margin: 'amber'
    };
    const color = colors[id] || 'blue';
    
    return (
      <div className={`relative transition-all duration-300 ease-in-out border-b border-white/5 ${isOpen ? 'bg-white/[0.03] shadow-inner' : isActive ? `bg-${color}-500/5` : ''}`}>
        <button
          onClick={() => props.setOpenAccordion(isOpen ? null : id)}
          className="w-full flex items-center justify-between py-3 px-3 hover:bg-white/[0.05] transition-all group"
        >
          <div className="flex items-center space-x-2">
            <div className={`p-2 rounded-lg transition-all duration-300 ${isOpen ? `bg-${color}-600 text-white` : isActive ? `bg-${color}-500/20 text-${color}-400` : 'bg-zinc-800 text-zinc-500'}`}>
              {React.cloneElement(icon as React.ReactElement, { size: 16 })}
            </div>
            <div className="flex flex-col items-start">
              <span className={`text-[14px] font-black tracking-tighter ${isOpen ? 'text-white' : isActive ? `text-${color}-400` : 'text-zinc-400'}`}>
                {title}
              </span>
            </div>
          </div>
          <ChevronRight size={14} className={`transition-all duration-300 ${isOpen ? 'rotate-90 text-white' : 'text-zinc-700'}`} />
        </button>
        <div className={`overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="px-2 pb-3 pt-0.5">
            <div className="p-2 rounded-xl bg-black/20 border border-white/5 backdrop-blur-sm">
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-[380px] min-w-[380px] max-w-[380px] h-full flex flex-col border-r border-white/5 bg-gradient-to-b from-zinc-900 to-black overflow-hidden relative shrink-0">
      <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
      
      {/* 1. Scrollable Settings Area (Now Flexible & Scrolling) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative border-b border-white/5 min-h-0">
        {renderAccordionItem('combine', '파일 병합 설정', <Files size={16} />, 
          <CombineSettings mode={props.mode} setMode={props.setMode} handleApplyMergeMode={props.handleApplyMergeMode} originalFilesCount={props.originalFilesCount} showAlert={props.showAlert} />,
          props.mode !== null
        )}
        
        {renderAccordionItem('split', '페이지 분할 설정', <Scissors size={16} />, 
          <SplitSettings
            splitMode={props.splitMode}
            setSplitMode={props.setSplitMode}
            centerBleed={props.centerBleed}
            setCenterBleed={props.setCenterBleed}
            isSplitModified={props.isSplitModified}
            isProcessing={props.isProcessing}
            onConfirmApply={props.onConfirmSplitApply}
          />,
          props.splitMode !== 'none'
        )}

        {renderAccordionItem('edit', '페이지 편집 도구', <Trash2 size={16} />, 
          <EditSettings 
            targetPages={props.targetPages} setTargetPages={props.setTargetPages}
            insertCount={props.insertCount} setInsertCount={props.setInsertCount}
            handleBatchExecution={props.handleBatchExecution} handleInsertBlank={props.handleInsertBlank}
            handleClearDeleted={props.handleClearDeleted} hasDeletedPages={props.hasDeletedPages}
            deleteAfterExtract={props.deleteAfterExtract} setDeleteAfterExtract={props.handleToggleDeleteAfterExtract}
          />,
          props.hasDeletedPages
        )}

        {renderAccordionItem('size', '문서 사이즈 설정', <Maximize size={16} />, 
          <SizeSettings 
            targetWidth={props.targetWidth} setTargetWidth={props.setTargetWidth}
            targetHeight={props.targetHeight} setTargetHeight={props.setTargetHeight}
            isAutoScale={props.isAutoScale} setIsAutoScale={props.setIsAutoScale}
            isMixedOrientation={props.isMixedOrientation}
            isSizeModified={!!props.isSizeModified}
            isProcessing={props.isProcessing}
            onConfirmApply={props.onConfirmSizeApply}
          />,
          !!props.isSizeModified
        )}

        {renderAccordionItem('margin', '문서 여백 설정', <Layout size={16} />, 
          <MarginSettings 
            margins={props.margins} setMargins={props.setMargins}
            isMarginSync={props.isMarginSync} setIsMarginSync={props.setIsMarginSync}
            isMirrorMargin={props.isMirrorMargin} setIsMirrorMargin={props.setIsMirrorMargin}
            isFixedSize={props.isFixedSize} setIsFixedSize={props.setIsFixedSize}
            targetWidth={props.targetWidth} targetHeight={props.targetHeight} isAutoScale={props.isAutoScale}
            isMarginModified={!!props.isMarginModified}
            isProcessing={props.isProcessing}
            onConfirmApply={props.onConfirmMarginApply}
          />,
          !!props.isMarginModified
        )}
      </div>

      {/* 2. Fixed Bottom Action Area (Always Visible & Grounded - Compressed for Space) */}
      <div className="shrink-0 h-auto pt-2 pb-3 px-2 bg-zinc-950/90 backdrop-blur-2xl shadow-[0_-30px_60px_rgba(0,0,0,0.85)] z-20 flex flex-col">
        {/* Elegant Info Dashboard - Locked to Bottom (Ultra-Compact) */}
        <div className={`p-1 bg-zinc-900/40 rounded-2xl border transition-all duration-500 shrink-0 mb-1 ${isSelectionMode ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-white/5'}`}>
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/[0.03]">
            <span className="text-[10px] font-black text-zinc-600 uppercase tracking-[0.2em] flex items-center gap-2">
              <Maximize size={11} className={isSelectionMode ? 'text-emerald-400' : 'text-blue-500'} />
              DOCUMENT INFO
            </span>
            <span className={`text-[9px] font-black px-2 py-0.5 rounded-md ${isSelectionMode ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-zinc-600'}`}>
               {isSelectionMode ? 'SELECTION' : 'FINAL'}
             </span>
          </div>
          
          <div className="grid grid-cols-2 gap-2 p-1">
            <div className="flex items-center justify-between bg-black/20 rounded-xl px-4 py-1.5 border border-white/[0.02]">
              <span className="text-[10px] text-zinc-600 font-bold">W</span>
              <div className="flex items-baseline gap-1">
                <span className={`text-[16px] font-black leading-none tracking-tight ${isSelectionMode ? 'text-emerald-400' : (props.isSizeModified || props.isMarginModified ? 'text-blue-400' : 'text-zinc-300')}`}>
                  {displayW.toFixed(1)}
                </span>
                <span className="text-[9px] text-zinc-600 font-bold">mm</span>
              </div>
            </div>
            <div className="flex items-center justify-between bg-black/20 rounded-xl px-4 py-1.5 border border-white/[0.02]">
              <span className="text-[10px] text-zinc-600 font-bold">H</span>
              <div className="flex items-baseline gap-1">
                <span className={`text-[16px] font-black leading-none tracking-tight ${isSelectionMode ? 'text-emerald-400' : (props.isSizeModified || props.isMarginModified ? 'text-blue-400' : 'text-zinc-300')}`}>
                  {displayH.toFixed(1)}
                </span>
                <span className="text-[9px] text-zinc-600 font-bold">mm</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons: Compact Workstation Volume (50px) - Permanently Fixed */}
        <div className="space-y-1.5 flex flex-col mb-2">
          <button
            onClick={props.onAddFile}
            style={{ height: '50px', minHeight: '50px' }}
            className="w-full flex items-center justify-center space-x-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[14px] rounded-2xl border border-emerald-500/20 shadow-[0_5px_15px_rgba(16,185,129,0.2)] transition-all active:scale-[0.98] shrink-0"
          >
            <Plus size={18} />
            <span className="tracking-tight text-[14px]">파일 추가하기</span>
          </button>

          {/* 수정사항 미리보기 적용 버튼 삭제 (자동화됨) */}
          
          <button
            onClick={() => props.handleFinalSave()}
            style={{ height: '50px', minHeight: '50px' }}
            className="w-full flex items-center justify-center space-x-3 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-black text-[14px] rounded-2xl shadow-[0_5px_15px_rgba(37,99,235,0.2)] transition-all active:scale-[0.98] group shrink-0"
          >
            <Zap size={18} className="group-hover:animate-pulse" />
            <span className="tracking-tight text-[14px]">메인 작업으로 넘기기</span>
          </button>
        </div>
        
        <div className="flex items-center justify-center space-x-2 text-[9px] font-bold text-zinc-600 uppercase tracking-[0.3em] pb-1">
          <Settings2 size={11} />
          <span>EZIMPO WORKSTATION</span>
        </div>
      </div>
    </div>
  );
}
