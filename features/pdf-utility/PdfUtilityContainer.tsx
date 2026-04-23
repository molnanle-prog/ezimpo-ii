import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { ToolboxHeader } from './components/ToolboxHeader';
import { ToolboxSidebar } from './components/ToolboxSidebar';
import { ToolboxPageGrid } from './components/ToolboxPageGrid';
import { useToolboxFiles } from './hooks/useToolboxFiles';
import { useToolboxEdit } from './hooks/useToolboxEdit';
import { useToolboxProcessor } from './hooks/useToolboxProcessor';
import { PdfToolboxProps, ToolboxMergeMode, ToolboxVisualPageItem, ToolboxFileItem } from './types/utility.types';
import { PDFDocument } from 'pdf-lib';

export const PdfUtilityContainer: React.FC<PdfToolboxProps> = ({ onClose, onFileLoad, initialTab }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  // --- Hooks & Logic ---
  const { files, setFiles, visualPages, setVisualPages, addFile } = useToolboxFiles();
  const { 
    selectedIndices, setSelectedIndices, toggleSelect, rotatePage, deletePage, pushHistory 
  } = useToolboxEdit(visualPages, setVisualPages, files, setFiles);
  const processor = useToolboxProcessor(onClose, onFileLoad);

  // --- UI States ---
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | 'size' | null>(initialTab || 'combine');
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);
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
  const [gridColumns, setGridColumns] = useState(8);

  const searchParams = new URLSearchParams(window.location.search);
  const isStandalone = searchParams.get('mode') === 'utility';

  const [position, setPosition] = useState({ x: 100, y: 50 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPos = useRef({ x: 0, y: 0 });

  const handleDragStart = (e: React.MouseEvent) => {
    if (isStandalone) return;
    if ((e.target as HTMLElement).closest('button')) return;
    
    setIsDragging(true);
    dragStartPos.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y
    };
  };

  useEffect(() => {
    if (isStandalone) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      setPosition({
        x: e.clientX - dragStartPos.current.x,
        y: e.clientY - dragStartPos.current.y
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isStandalone]);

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

  const handleApplyToPreview = () => {
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleFinalSave = () => {
    processor.executeMerge(files, visualPages, false, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const generateThumbnails = async (file: File, fileId: string, pageCount: number) => {
    try {
      const buffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer });
      const pdf = await loadingTask.promise;
      
      for (let i = 0; i < pageCount; i++) {
        const page = await pdf.getPage(i + 1);
        const viewport = page.getViewport({ scale: 0.4 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) continue;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport }).promise;
        const thumbUrl = canvas.toDataURL('image/webp', 0.6);
        
        setVisualPages(prev => prev.map(p => 
          (p.fileId === fileId && p.originalPageIndex === i) 
            ? { ...p, thumbUrl } 
            : p
        ));
      }
    } catch (err) {
      console.error("Thumbnail generation error:", err);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement> | { target: { files: FileList } }) => {
    const inputFiles = e.target.files;
    if (inputFiles && inputFiles.length > 0) {
      processor.setIsProcessing(true);
      processor.setStatusMessage('파일 분석 중...');
      
      const inputFilesArray = Array.from(inputFiles);
      for (const file of inputFilesArray) {
        const fileId = Math.random().toString(36).substring(2, 9);
        try {
          const buffer = await file.arrayBuffer();
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();
          
          const newFile: ToolboxFileItem = { file, id: fileId, pageCount };
          const newPages: ToolboxVisualPageItem[] = Array.from({ length: pageCount }, (_, j) => ({
            id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
            type: 'page',
            fileId: fileId,
            originalPageIndex: j,
            rotation: 0,
            isDeleted: false,
            fileName: file.name
          }));
          
          addFile(newFile, newPages);
          // 비동기로 썸네일 생성 시작
          generateThumbnails(file, fileId, pageCount);
        } catch (err) {
          console.error("File load error", err);
        }
      }
      
      processor.setIsProcessing(false);
      processor.setStatusMessage('');
    }
    if ('value' in e.target) (e.target as any).value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length > 0) {
      handleFileChange({ target: { files: e.dataTransfer.files } });
    }
  };

  const handleInsertBlank = () => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    const nextPages = [...visualPages];
    // 인덱스 변화를 피하기 위해 뒤에서부터 삽입
    Array.from(selectedIndices).sort((a, b) => b - a).forEach(idx => {
      for (let n = 0; n < insertCount; n++) {
        nextPages.splice(insertPos === 'after' ? idx + 1 : idx, 0, { 
          id: `blank-${Math.random().toString(36).substring(2, 9)}`, 
          type: 'blank', rotation: 0, isDeleted: false 
        });
      }
    });
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
  };

  const handleSelectAll = () => {
    const next = new Set<number>();
    visualPages.forEach((_, i) => next.add(i));
    setSelectedIndices(next);
  };

  const handleSelectOdd = () => {
    const next = new Set<number>();
    visualPages.forEach((_, i) => {
      if (i % 2 === 0) next.add(i); // 1, 3, 5... (index 0, 2, 4)
    });
    setSelectedIndices(next);
  };

  const handleSelectEven = () => {
    const next = new Set<number>();
    visualPages.forEach((_, i) => {
      if (i % 2 !== 0) next.add(i); // 2, 4, 6... (index 1, 3, 5)
    });
    setSelectedIndices(next);
  };

  const handleClearSelection = () => {
    setSelectedIndices(new Set());
  };

  // [NEW] v1.9.38 - Ensure the utility window is at the very top and prevent body scrolling
  useEffect(() => {
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalStyle;
    };
  }, []);

  // [NEW] v1.9.38 - 배경 블러 효과를 위한 레이어 (창과 분리)
  const Backdrop = () => isStandalone ? null : (
    <div className="fixed inset-0 z-[2147483640] bg-black/80 backdrop-blur-xl pointer-events-none" />
  );

  const content = (
    <>
      <div 
        className={`${isStandalone ? 'w-screen h-screen rounded-none border-none shadow-none bg-zinc-900' : 'fixed z-[2147483647] w-[1400px] h-[90vh] bg-zinc-900 rounded-3xl border border-white/20 shadow-[0_0_80px_rgba(0,0,0,0.8)]'} overflow-hidden flex flex-col select-none`}
        style={isStandalone ? {} : { 
          left: `${position.x}px`, 
          top: `${position.y}px`,
          maxHeight: '95vh'
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div 
          onMouseDown={handleDragStart} 
          className={`${isStandalone ? '' : 'cursor-move active:cursor-grabbing'}`}
          style={isStandalone ? { WebkitAppRegion: 'drag' } as any : {}}
        >
          <ToolboxHeader 
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onClose={onClose}
            isProcessing={processor.isProcessing}
            statusMessage={processor.statusMessage}
            progress={processor.progress}
            gridColumns={gridColumns}
            setGridColumns={setGridColumns}
            onSelectAll={handleSelectAll}
            onSelectOdd={handleSelectOdd}
            onSelectEven={handleSelectEven}
            onClearSelection={handleClearSelection}
          />
        </div>
        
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
            handleApplyToPreview={handleApplyToPreview}
            handleFinalSave={handleFinalSave}
          />
          
          <ToolboxPageGrid 
            pages={visualPages}
            selectedIndices={selectedIndices}
            onToggleSelect={toggleSelect}
            onRotate={rotatePage}
            onDelete={deletePage}
            aspectRatio={targetWidth && targetHeight ? targetWidth / targetHeight : 0.707}
            onUploadClick={() => fileInputRef.current?.click()}
            gridColumns={gridColumns}
          />
        </div>
      </div>
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        className="hidden" 
        accept=".pdf" 
        multiple 
      />
    </>
  );

  if (isStandalone) {
    return content;
  }

  return createPortal(content, document.body);
};
