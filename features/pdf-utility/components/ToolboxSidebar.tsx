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
  batchMode: 'extract' | 'delete' | null;
  setBatchMode: (mode: 'extract' | 'delete' | null) => void;
  extractRange: string;
  setExtractRange: (val: string) => void;
  deleteRange: string;
  setDeleteRange: (val: string) => void;
  handleBatchExecution: () => void;
  insertPos: 'before' | 'after' | null;
  setInsertPos: (pos: 'before' | 'after' | null) => void;
  insertCount: number;
  setInsertCount: (val: number) => void;
  handleInsertBlank: () => void;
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
  handleApplyToPreview: () => void;
  handleFinalSave: () => void;
}

export const ToolboxSidebar: React.FC<ToolboxSidebarProps> = (props) => {
  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = props.openAccordion === id;
    const colors: Record<string, string> = {
      combine: 'blue',
      split: 'purple',
      edit: 'red',
      size: 'emerald',
      margin: 'orange'
    };
    const color = colors[id] || 'blue';

    return (
      <div className={`transition-all duration-500 ease-in-out border-b border-white/5 ${isOpen ? 'bg-white/[0.03] shadow-inner' : ''}`}>
        <button
          onClick={() => props.setOpenAccordion(isOpen ? null : id)}
          className="w-full flex items-center justify-between py-3.5 px-6 hover:bg-white/[0.05] transition-all group"
        >
          <div className="flex items-center space-x-4">
            <div className={`p-2 rounded-xl transition-all duration-300 ${
              isOpen 
                ? `bg-${color}-600 text-white shadow-[0_4px_12px_rgba(var(--${color}-rgb),0.4)] scale-110` 
                : 'bg-zinc-800 text-zinc-500 group-hover:text-zinc-300 group-hover:bg-zinc-700'
            }`}>
              {icon}
            </div>
            <div className="flex flex-col items-start">
              <span className={`text-[13.5px] font-black tracking-tight transition-colors ${isOpen ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200'}`}>
                {title}
              </span>
              {!isOpen && <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest">Configure Settings</span>}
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
    <div className="w-[400px] h-full flex flex-col border-r border-white/5 bg-gradient-to-b from-zinc-900 to-black overflow-y-auto custom-scrollbar relative">
      <div className="absolute inset-0 bg-blue-500/5 pointer-events-none" />
      {renderAccordionItem('combine', '파일 병합 설정', <Files size={14} />, 
        <CombineSettings mode={props.mode} setMode={props.setMode} handleApplyMergeMode={props.handleApplyMergeMode} />
      )}
      
      {renderAccordionItem('split', '페이지 분할 설정', <Scissors size={14} />, 
        <SplitSettings 
          splitMode={props.splitMode} 
          setSplitMode={props.setSplitMode} 
          centerBleed={props.centerBleed} 
          setCenterBleed={props.setCenterBleed} 
          handleSplitExecution={props.handleSplitExecution} 
        />
      )}

      {renderAccordionItem('edit', '페이지 편집 도구', <Trash2 size={14} />, 
        <EditSettings 
          batchMode={props.batchMode} setBatchMode={props.setBatchMode}
          extractRange={props.extractRange} setExtractRange={props.setExtractRange}
          deleteRange={props.deleteRange} setDeleteRange={props.setDeleteRange}
          handleBatchExecution={props.handleBatchExecution}
          insertPos={props.insertPos} setInsertPos={props.setInsertPos}
          insertCount={props.insertCount} setInsertCount={props.setInsertCount}
          handleInsertBlank={props.handleInsertBlank}
        />
      )}

      {renderAccordionItem('size', '문서 사이즈 설정', <Maximize size={14} />, 
        <SizeSettings 
          targetWidth={props.targetWidth} setTargetWidth={props.setTargetWidth}
          targetHeight={props.targetHeight} setTargetHeight={props.setTargetHeight}
          isAutoScale={props.isAutoScale} setIsAutoScale={props.setIsAutoScale}
        />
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
        />
      )}

      <div className="mt-auto p-6 space-y-3 bg-zinc-950/50 border-t border-white/5 backdrop-blur-md">
        <button
          onClick={() => props.handleApplyToPreview()}
          className="w-full flex items-center justify-center space-x-2 h-[48px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-black text-[13px] rounded-2xl border border-white/5 transition-all active:scale-95"
        >
          <RefreshCw size={16} />
          <span>수정사항 미리보기 반영</span>
        </button>
        
        <button
          onClick={() => props.handleFinalSave()}
          className="w-full flex items-center justify-center space-x-2 h-[54px] bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white font-black text-[14px] rounded-2xl shadow-[0_8px_25px_rgba(37,99,235,0.3)] transition-all active:scale-95 group"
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
