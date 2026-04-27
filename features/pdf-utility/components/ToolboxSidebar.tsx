import React from 'react';
import { 
  ChevronRight, Files, Scissors, Trash2, Settings2, Maximize, RefreshCw, Zap, Layout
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
  setDeleteAfterExtract: (val: boolean) => void;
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
  handleApplyToPreview: () => Promise<void>;
  handleFinalSave: () => Promise<void>;
  isProcessing?: boolean;
  statusMessage?: string;
  progress?: number;
}

export const ToolboxSidebar: React.FC<ToolboxSidebarProps> = (props) => {
  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode, isActive: boolean = false) => {
    const isOpen = props.openAccordion === id;
    const colors: Record<string, string> = {
      combine: 'blue',
      split: 'purple',
      edit: 'red',
      size: 'emerald',
      margin: 'amber' // [MOD] orange 대신 더 선명한 amber 사용
    };
    const color = colors[id] || 'blue';
    
    // [FIX] 동적 rgba 변수 제거 및 표준 Tailwind 그림자 클래스 매핑
    const shadowClass = {
      blue: 'shadow-blue-500/50',
      purple: 'shadow-purple-500/50',
      red: 'shadow-red-500/50',
      emerald: 'shadow-emerald-500/50',
      amber: 'shadow-amber-500/50'
    }[color] || 'shadow-blue-500/50';

    const glowClass = {
      blue: 'shadow-[0_0_15px_rgba(59,130,246,0.5)]',
      purple: 'shadow-[0_0_15px_rgba(168,85,247,0.5)]',
      red: 'shadow-[0_0_15px_rgba(239,68,68,0.5)]',
      emerald: 'shadow-[0_0_15px_rgba(16,185,129,0.5)]',
      amber: 'shadow-[0_0_15px_rgba(245,158,11,0.5)]'
    }[color] || 'shadow-[0_0_15px_rgba(59,130,246,0.5)]';

    return (
      <div className={`relative transition-all duration-500 ease-in-out border-b border-white/5 
        ${isOpen ? 'bg-white/[0.03] shadow-inner' : isActive ? `bg-${color}-500/5` : ''}`}>
        
        {/* Active Left Indicator [NEW] */}
        {!isOpen && isActive && (
          <div className={`absolute left-0 top-0 bottom-0 w-1 bg-${color}-500 ${glowClass} animate-pulse`} />
        )}

        <button
          onClick={() => props.setOpenAccordion(isOpen ? null : id)}
          className={`w-full flex items-center justify-between py-4 px-6 hover:bg-white/[0.05] transition-all group ${!isOpen && isActive ? 'animate-in fade-in duration-700' : ''}`}
        >
          <div className="flex items-center space-x-4">
            <div className={`relative p-2.5 rounded-xl transition-all duration-300 ${
              isOpen 
                ? `bg-${color}-600 text-white ${shadowClass} scale-110` 
                : isActive
                  ? `bg-${color}-500/20 text-${color}-400 ${glowClass}`
                  : 'bg-zinc-800 text-zinc-500 group-hover:text-zinc-300 group-hover:bg-zinc-700'
            }`}>
              {icon}
              {/* Enhanced Active Indicator Badge [NEW] */}
              {!isOpen && isActive && (
                <>
                  <span className={`absolute -top-1 -right-1 w-3.5 h-3.5 bg-${color}-500 rounded-full border-2 border-zinc-900 z-10 ${glowClass}`} />
                  <span className={`absolute -top-1 -right-1 w-3.5 h-3.5 bg-${color}-500 rounded-full animate-ping opacity-75`} />
                </>
              )}
            </div>
            <div className="flex flex-col items-start">
              <span className={`text-[14px] font-black tracking-tight transition-all duration-300 ${
                isOpen 
                  ? 'text-white' 
                  : isActive 
                    ? `text-${color}-400 drop-shadow-[0_0_8px_rgba(0,0,0,0.5)]` 
                    : 'text-zinc-400 group-hover:text-zinc-200'
              }`}>
                {title}
              </span>
              {!isOpen && (
                <div className="flex items-center space-x-1.5 mt-0.5">
                  <span className={`text-[9px] font-black uppercase tracking-widest ${isActive ? `text-${color}-500/80` : 'text-zinc-600'}`}>
                    {isActive ? '설정 활성화됨' : 'Configure Settings'}
                  </span>
                  {isActive && <div className={`w-1 h-1 rounded-full bg-${color}-500 animate-pulse`} />}
                </div>
              )}
            </div>
          </div>
          <div className={`p-1 rounded-full transition-all duration-300 ${isOpen ? 'bg-white/10 rotate-90' : 'bg-transparent'}`}>
            <ChevronRight size={14} className={isOpen ? 'text-white' : 'text-zinc-700'} />
          </div>
        </button>
        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${isOpen ? 'max-h-[1200px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="px-6 pb-4 pt-1 animate-in slide-in-from-top-4 duration-500">
            <div className={`p-3 rounded-2xl bg-black/20 border border-white/5 backdrop-blur-sm shadow-xl`}>
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-[320px] h-full flex flex-col border-r border-white/5 bg-gradient-to-b from-zinc-900 to-black overflow-y-auto custom-scrollbar relative">
      <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
      {renderAccordionItem('combine', '파일 병합 설정', <Files size={14} />, 
        <CombineSettings mode={props.mode} setMode={props.setMode} handleApplyMergeMode={props.handleApplyMergeMode} />,
        props.mode !== null
      )}
      
      {renderAccordionItem('split', '페이지 분할 설정', <Scissors size={14} />, 
        <SplitSettings 
          splitMode={props.splitMode} 
          setSplitMode={props.setSplitMode} 
          centerBleed={props.centerBleed} 
          setCenterBleed={props.setCenterBleed} 
          handleSplitExecution={props.handleSplitExecution} 
        />,
        props.splitMode !== 'none'
      )}

      {renderAccordionItem('edit', '페이지 편집 도구', <Trash2 size={14} />, 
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
          setDeleteAfterExtract={props.setDeleteAfterExtract}
        />,
        props.hasDeletedPages || props.targetPages !== ''
      )}

      {renderAccordionItem('size', '문서 사이즈 설정', <Maximize size={14} />, 
        <SizeSettings 
          targetWidth={props.targetWidth} setTargetWidth={props.setTargetWidth}
          targetHeight={props.targetHeight} setTargetHeight={props.setTargetHeight}
          isAutoScale={props.isAutoScale} setIsAutoScale={props.setIsAutoScale}
        />,
        !!props.isSizeModified // [MOD] 실제 수정이 발생했을 때만 깜빡임
      )}

      {renderAccordionItem('margin', '문서 여백 설정', <Layout size={14} />, 
        <MarginSettings 
          margins={props.margins} setMargins={props.setMargins}
          isMarginSync={props.isMarginSync} setIsMarginSync={props.setIsMarginSync}
          isMirrorMargin={props.isMirrorMargin} setIsMirrorMargin={props.setIsMirrorMargin}
          isFixedSize={props.isFixedSize} setIsFixedSize={props.setIsFixedSize}
          targetWidth={props.targetWidth}
          targetHeight={props.targetHeight}
          isAutoScale={props.isAutoScale}
        />,
        !!props.isMarginModified // [MOD] 실제 수정이 발생했을 때만 깜빡임
      )}

      <div className="mt-auto p-6 space-y-3 bg-zinc-950/50 border-t border-white/5 backdrop-blur-md">
        {props.isProcessing && (
          <div className="mb-4 p-3 bg-blue-600/10 rounded-2xl border border-blue-500/20 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black text-blue-400 animate-pulse uppercase tracking-tighter">
                {props.statusMessage || '처리 중...'}
              </span>
              <span className="text-[11px] font-black text-white">{props.progress || 0}%</span>
            </div>
            <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden border border-white/5">
              <div 
                className="h-full bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.5)] transition-all duration-500" 
                style={{ width: `${props.progress || 0}%` }}
              />
            </div>
          </div>
        )}

        <button
          onClick={() => props.handleApplyToPreview()}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-black text-[13px] rounded-3xl border border-white/5 transition-all active:scale-95"
        >
          <RefreshCw size={16} />
          <span>수정사항 미리보기 반영</span>
        </button>
        
        <button
          onClick={() => props.handleFinalSave()}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-black text-[13px] rounded-3xl shadow-[0_8px_25px_rgba(37,99,235,0.3)] transition-all active:scale-95 group"
        >
          <Zap size={18} className="group-hover:animate-pulse" />
          <span>파일 저장 및 임포즈 전송</span>
        </button>
        
        <div className="flex items-center justify-center space-x-2 text-[10px] font-black text-zinc-600 uppercase tracking-widest pt-2">
          <Settings2 size={12} />
          <span>Toolbox Engine v1.9.38</span>
        </div>
      </div>
    </div>
  );
};
