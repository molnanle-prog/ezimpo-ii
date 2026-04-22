import React, { useState, useEffect, useRef } from 'react';
import { ToolboxHeader } from './components/ToolboxHeader';
import { ToolboxSidebar } from './components/ToolboxSidebar';
import { ToolboxPageGrid } from './components/ToolboxPageGrid';
import { useToolboxFiles } from './hooks/useToolboxFiles';
import { useToolboxEdit } from './hooks/useToolboxEdit';
import { useToolboxProcessor } from './hooks/useToolboxProcessor';
import { PdfToolboxProps, ToolboxMergeMode, ToolboxVisualPageItem } from './types/utility.types';

export const PdfUtilityContainer: React.FC<PdfToolboxProps> = ({ onClose, onFileLoad, initialTab }) => {
  // --- Hooks & Logic ---
  const { files, setFiles, visualPages, setVisualPages, addFile } = useToolboxFiles();
  const { 
    selectedIndices, setSelectedIndices, toggleSelect, rotatePage, deletePage, pushHistory 
  } = useToolboxEdit(visualPages, setVisualPages, files, setFiles);
  const processor = useToolboxProcessor(onClose, onFileLoad);

  // --- UI States ---
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | 'size' | null>(initialTab || 'combine');
  const [openAccordion, setOpenAccordion] = useState<string | null>(initialTab || 'combine');
  const [mode, setMode] = useState<ToolboxMergeMode | null>(null);
  const [splitMode, setSplitMode] = useState<'horizontal' | 'vertical' | 'saddle' | 'none'>('none');
  const [centerBleed, setCenterBleed] = useState(0);
  const [targetWidth, setTargetWidth] = useState(0);
  const [targetHeight, setTargetHeight] = useState(0);
  const [isAutoScale, setIsAutoScale] = useState(true);
  const [margins, setMargins] = useState({ top: 0, bottom: 0, left: 0, right: 0 });
  const [isMarginSync, setIsMarginSync] = useState(true);
  const [isMirrorMargin, setIsMirrorMargin] = useState(false);
  const [isFixedSize, setIsFixedSize] = useState(false);
  
  const [extractRange, setExtractRange] = useState('');
  const [deleteRange, setDeleteRange] = useState('');
  const [batchMode, setBatchMode] = useState<'extract' | 'delete' | null>(null);
  const [insertPos, setInsertPos] = useState<'before' | 'after' | null>(null);
  const [insertCount, setInsertCount] = useState(1);

  // --- Handlers ---
  const handleApplyMergeMode = (newMode: ToolboxMergeMode) => {
    setMode(newMode);
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleSplitExecution = () => {
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleBatchExecution = () => {
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleInsertBlank = () => {
    // Logic for blank insertion
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-8">
      <div className="w-full h-full max-w-7xl bg-zinc-950 rounded-3xl border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col">
        <ToolboxHeader 
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onClose={onClose}
          isProcessing={processor.isProcessing}
          statusMessage={processor.statusMessage}
          progress={processor.progress}
        />
        
        <div className="flex-1 flex overflow-hidden">
          <ToolboxSidebar 
            openAccordion={openAccordion}
            setOpenAccordion={setOpenAccordion}
            mode={mode}
            setMode={setMode}
            handleApplyMergeMode={handleApplyMergeMode}
            splitMode={splitMode}
            setSplitMode={setSplitMode}
            centerBleed={centerBleed}
            setCenterBleed={setCenterBleed}
            handleSplitExecution={handleSplitExecution}
            batchMode={batchMode}
            setBatchMode={setBatchMode}
            extractRange={extractRange}
            setExtractRange={setExtractRange}
            deleteRange={deleteRange}
            setDeleteRange={setDeleteRange}
            handleBatchExecution={handleBatchExecution}
            insertPos={insertPos}
            setInsertPos={setInsertPos}
            insertCount={insertCount}
            setInsertCount={setInsertCount}
            handleInsertBlank={handleInsertBlank}
            targetWidth={targetWidth}
            setTargetWidth={setTargetWidth}
            targetHeight={targetHeight}
            setTargetHeight={setTargetHeight}
            isAutoScale={isAutoScale}
            setIsAutoScale={setIsAutoScale}
            margins={margins}
            setMargins={setMargins}
            isMarginSync={isMarginSync}
            setIsMarginSync={setIsMarginSync}
            isMirrorMargin={isMirrorMargin}
            setIsMirrorMargin={setIsMirrorMargin}
            isFixedSize={isFixedSize}
            setIsFixedSize={setIsFixedSize}
          />
          
          <ToolboxPageGrid 
            pages={visualPages}
            selectedIndices={selectedIndices}
            onToggleSelect={toggleSelect}
            onRotate={rotatePage}
            onDelete={deletePage}
            aspectRatio={targetWidth && targetHeight ? targetWidth / targetHeight : 0.707}
          />
        </div>
      </div>
    </div>
  );
};
