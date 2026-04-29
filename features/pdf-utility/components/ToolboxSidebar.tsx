import React from 'react';
import { 
  ChevronRight, Files, Scissors, Trash2, Settings2, Maximize, RefreshCw, Zap, Layout, Plus
} from 'lucide-react';
import { CombineSettings } from '../modules/CombineSettings';
import { SplitSettings } from '../modules/SplitSettings';
import { EditSettings } from '../modules/EditSettings';
import { SizeSettings } from '../modules/SizeSettings';
import { MarginSettings } from '../modules/MarginSettings';
import { ToolboxMergeMode } from '../types/utility.types';

interface ToolboxSidebarProps {
  openAccordion: string | null;
  setOpenAccordion: (id: string | null) => void;
  // Combine Props
  mode: ToolboxMergeMode | null;
  setMode: (mode: ToolboxMergeMode | null) => void;
  handleApplyMergeMode: (newMode: ToolboxMergeMode) => void;
  // Split Props
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  setSplitMode: (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => void;
  centerBleed: number;
  setCenterBleed: (val: number) => void;
  handleSplitExecution: () => void;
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
  // Transform Props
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
  isSizeModified?: boolean;
  isMarginModified?: boolean;
  handleToggleDeleteAfterExtract: (val: boolean) => void;
  handleApplyToPreview: () => Promise<void>;
  handleFinalSave: () => Promise<void>;
  customFileName: string;
  setCustomFileName: (val: string) => void;
  isProcessing?: boolean;
  statusMessage?: string;
  progress?: number;
  onAddFile: () => void;
  originalFilesCount: number; // [NEW] 원본 파일 개수
  showAlert: (msg: string) => void; // [NEW] 알림창 표시 함수
}

export const ToolboxSidebar: React.FC<ToolboxSidebarProps> = (props) => {
  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode, isActive: boolean = false) => {
    const isOpen = props.openAccordion === id;
    const colors: Record<string, string> = {
      combine: 'blue',
      split: 'purple',
      edit: 'red',
      size: 'emerald',
      margin: 'amber'
    };
    const color = colors[id] || 'blue';
    
    const shadowClass = {
      blue: 'shadow-blue-500/50',
      purple: 'shadow-purple-500/50',
      red: 'shadow-red-500/50',
      emerald: 'shadow-emerald-500/50',
      amber: 'shadow-amber-500/50'
    }[color] || 'shadow-blue-500/50';

    const glowClass = {
      blue: 'shadow-[0_0_10px_rgba(59,130,246,0.3)]',
      purple: 'shadow-[0_0_10px_rgba(168,85,247,0.3)]',
      red: 'shadow-[0_0_10px_rgba(239,68,68,0.3)]',
      emerald: 'shadow-[0_0_10px_rgba(16,185,129,0.3)]',
      amber: 'shadow-[0_0_10px_rgba(245,158,11,0.3)]'
    }[color] || 'shadow-[0_0_10px_rgba(59,130,246,0.3)]';

    return (
      <div className={`relative transition-all duration-300 ease-in-out border-b border-white/5 
        ${isOpen ? 'bg-white/[0.03] shadow-inner' : isActive ? `bg-${color}-500/5` : ''}`}>
        
        {!isOpen && isActive && (
          <div className={`absolute left-0 top-0 bottom-0 w-1 bg-${color}-500 ${glowClass} animate-pulse`} />
        )}

        <button
          onClick={() => props.setOpenAccordion(isOpen ? null : id)}
          className={`w-full flex items-center justify-between py-3 px-3 hover:bg-white/[0.05] transition-all group ${!isOpen && isActive ? 'animate-in fade-in duration-700' : ''}`}
        >
          <div className="flex items-center space-x-2">
            <div className={`relative p-2 rounded-lg transition-all duration-300 ${
              isOpen 
                ? `bg-${color}-600 text-white ${shadowClass} scale-108` 
                : isActive
                  ? `bg-${color}-500/20 text-${color}-400 ${glowClass}`
                  : 'bg-zinc-800 text-zinc-500 group-hover:text-zinc-300 group-hover:bg-zinc-700'
            }`}>
              {React.cloneElement(icon as React.ReactElement, { size: 16 })}
              {!isOpen && isActive && (
                <>
                  <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-${color}-500 rounded-full border border-zinc-900 z-10 ${glowClass}`} />
                  <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-${color}-500 rounded-full animate-ping opacity-75`} />
                </>
              )}
            </div>
            <div className="flex flex-col items-start min-w-0">
              <span className={`text-[14px] font-black tracking-tighter transition-all duration-300 truncate w-full ${
                isOpen 
                  ? 'text-white' 
                  : isActive 
                    ? `text-${color}-400 drop-shadow-[0_0_8px_rgba(0,0,0,0.5)]` 
                    : 'text-zinc-400 group-hover:text-zinc-200'
              }`}>
                {title}
              </span>
              {!isOpen && (
                <div className="flex items-center space-x-1 mt-0">
                  <span className={`text-[9px] font-black uppercase tracking-tighter ${isActive ? `text-${color}-500/80` : 'text-zinc-600'}`}>
                    {isActive ? '설정 활성화됨' : 'Configure Settings'}
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className={`p-0.5 rounded-full transition-all duration-300 ${isOpen ? 'bg-white/10 rotate-90' : 'bg-transparent'} shrink-0`}>
            <ChevronRight size={14} className={isOpen ? 'text-white' : 'text-zinc-700'} />
          </div>
        </button>
        <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="px-2 pb-3 pt-0.5 animate-in slide-in-from-top-2 duration-300">
            <div className={`p-2 rounded-xl bg-black/20 border border-white/5 backdrop-blur-sm shadow-xl`}>
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-[380px] min-w-[380px] max-w-[380px] h-full flex flex-col border-r border-white/5 bg-gradient-to-b from-zinc-900 to-black overflow-y-auto custom-scrollbar relative shrink-0">
      <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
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
          handleSplitExecution={props.handleSplitExecution} 
        />,
        props.splitMode !== 'none'
      )}

      {renderAccordionItem('edit', '페이지 편집 도구', <Trash2 size={16} />, 
        <EditSettings 
          targetPages={props.targetPages}
          setTargetPages={props.setTargetPages}
          insertCount={props.insertCount}
          setInsertCount={props.setInsertCount}
          handleBatchExecution={props.handleBatchExecution}
          handleInsertBlank={props.handleInsertBlank}
          handleClearDeleted={props.handleClearDeleted}
          hasDeletedPages={props.hasDeletedPages}
          deleteAfterExtract={props.deleteAfterExtract}
          setDeleteAfterExtract={props.handleToggleDeleteAfterExtract}
        />,
        props.hasDeletedPages
      )}

      {renderAccordionItem('size', '문서 사이즈 설정', <Maximize size={16} />, 
        <SizeSettings 
          targetWidth={props.targetWidth} setTargetWidth={props.setTargetWidth}
          targetHeight={props.targetHeight} setTargetHeight={props.setTargetHeight}
          isAutoScale={props.isAutoScale} setIsAutoScale={props.setIsAutoScale}
        />,
        !!props.isSizeModified
      )}

      {renderAccordionItem('margin', '문서 여백 설정', <Layout size={16} />, 
        <MarginSettings 
          margins={props.margins} setMargins={props.setMargins}
          isMarginSync={props.isMarginSync} setIsMarginSync={props.setIsMarginSync}
          isMirrorMargin={props.isMirrorMargin} setIsMirrorMargin={props.setIsMirrorMargin}
          isFixedSize={props.isFixedSize} setIsFixedSize={props.setIsFixedSize}
          targetWidth={props.targetWidth}
          targetHeight={props.targetHeight}
          isAutoScale={props.isAutoScale}
        />,
        !!props.isMarginModified
      )}

      <div className="mt-auto p-3 space-y-3 bg-zinc-950/50 border-t border-white/5 backdrop-blur-md">
        {/* [NEW] Filename Input Area */}
        <div className="px-1">
          <div className="flex items-center justify-between mb-1.5 px-1">
            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-1.5">
              <Zap size={10} className="text-blue-500" />
              파일명 (Suffix)
            </span>
            {props.customFileName && (
              <button 
                onClick={() => props.setCustomFileName('')}
                className="text-[9px] text-zinc-600 hover:text-zinc-400 font-bold"
              >
                초기화
              </button>
            )}
          </div>
          <div className="relative group">
            <input 
              type="text"
              value={props.customFileName}
              onChange={(e) => props.setCustomFileName(e.target.value)}
              placeholder="저장할 파일명 입력..."
              className="w-full bg-zinc-900/50 border border-white/5 rounded-xl px-3 py-2 text-[12px] text-white font-bold placeholder:text-zinc-700 focus:outline-none focus:border-blue-500/50 focus:bg-zinc-800 transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-0 group-focus-within:opacity-100 transition-opacity">
              <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />
            </div>
          </div>
        </div>

        <button
          onClick={props.onAddFile}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[13px] rounded-2xl border border-emerald-500/20 shadow-[0_4px_15px_rgba(16,185,129,0.3)] transition-all active:scale-95 mb-0.5"
        >
          <Plus size={16} />
          <span>파일 추가하기</span>
        </button>

        <button
          onClick={() => props.handleApplyToPreview()}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-black text-[13px] rounded-2xl border border-white/5 transition-all active:scale-95"
        >
          <RefreshCw size={14} />
          <span>수정사항 미리보기 적용</span>
        </button>
        
        <button
          onClick={() => props.handleFinalSave()}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-black text-[13px] rounded-2xl shadow-[0_4px_15px_rgba(37,99,235,0.3)] transition-all active:scale-95 group"
        >
          <Zap size={16} className="group-hover:animate-pulse" />
          <span>파일 저장 및 임포즈 전송</span>
        </button>
        
        <div className="flex items-center justify-center space-x-2 text-[9px] font-black text-zinc-600 uppercase tracking-widest pt-1">
          <Settings2 size={10} />
          <span>Toolbox v1.9.38</span>
        </div>
      </div>
    </div>
  );
};
