import React from 'react';
import { 
  ChevronRight, Files, Scissors, Trash2, Settings2, Maximize 
} from 'lucide-react';
import { CombineSettings } from '../modules/CombineSettings';
import { SplitSettings } from '../modules/SplitSettings';
import { EditSettings } from '../modules/EditSettings';
import { TransformSettings } from '../modules/TransformSettings';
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
}

export const ToolboxSidebar: React.FC<ToolboxSidebarProps> = (props) => {
  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = props.openAccordion === id;
    return (
      <div className={`border-b border-white/5 transition-all duration-300 ${isOpen ? 'bg-white/[0.02]' : ''}`}>
        <button
          onClick={() => props.setOpenAccordion(isOpen ? null : id)}
          className="w-full flex items-center justify-between py-3 px-4 hover:bg-white/[0.05] transition-colors"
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

  return (
    <div className="w-[300px] h-full flex flex-col border-r border-white/5 bg-zinc-950/80 overflow-y-auto custom-scrollbar">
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

      {renderAccordionItem('size', '사이즈 및 여백', <Maximize size={14} />, 
        <TransformSettings 
          targetWidth={props.targetWidth} setTargetWidth={props.setTargetWidth}
          targetHeight={props.targetHeight} setTargetHeight={props.setTargetHeight}
          isAutoScale={props.isAutoScale} setIsAutoScale={props.setIsAutoScale}
          margins={props.margins} setMargins={props.setMargins}
          isMarginSync={props.isMarginSync} setIsMarginSync={props.setIsMarginSync}
          isMirrorMargin={props.isMirrorMargin} setIsMirrorMargin={props.setIsMirrorMargin}
          isFixedSize={props.isFixedSize} setIsFixedSize={props.setIsFixedSize}
        />
      )}

      <div className="mt-auto p-4 border-t border-white/5">
        <div className="flex items-center space-x-2 text-[10px] font-black text-zinc-600 uppercase tracking-widest">
          <Settings2 size={12} />
          <span>Toolbox Settings</span>
        </div>
      </div>
    </div>
  );
};
