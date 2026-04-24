import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { initPdfEngine } from '../../App';
import { formatRangeDisplay, parseRange } from './utils/range.utils';

export const PdfUtilityContainer: React.FC<PdfToolboxProps> = ({ onClose, onFileLoad, initialTab }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [engineReady, setEngineReady] = useState(false);

  useEffect(() => {
    initPdfEngine()
      .then(() => setEngineReady(true))
      .catch(err => console.error("PDF Engine initialization failed in utility:", err));
  }, []);

  const { files, setFiles, visualPages, setVisualPages, addFile } = useToolboxFiles();
  const { 
    selectedIndices, setSelectedIndices, handleUndo, hasUndo, toggleSelect, rotatePage, deletePage, pushHistory 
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
  
  const [targetPages, setTargetPages] = useState('');
  const [deleteAfterExtract, setDeleteAfterExtract] = useState(false);
  const [extractedPages, setExtractedPages] = useState<ToolboxVisualPageItem[]>([]);
  const isInternalChange = useRef(false);

  const [insertCount, setInsertCount] = useState(1);
  const [gridColumns, setGridColumns] = useState(8);

  // [SMART SYNC] Selection -> Unified Range Text
  useEffect(() => {
    if (isInternalChange.current) return;
    if (selectedIndices.size > 0) {
      const sortedList = Array.from(selectedIndices).map(i => i + 1).sort((a, b) => a - b);
      const rangeStr = formatRangeDisplay(sortedList);
      setTargetPages(rangeStr);
    } else {
      setTargetPages('');
    }
  }, [selectedIndices]);

  const onTargetPagesChange = (val: string) => {
    setTargetPages(val);
    isInternalChange.current = true;
    const indices = parseRange(val, visualPages.length);
    setSelectedIndices(indices);
    setTimeout(() => { isInternalChange.current = false; }, 0);
  };

  // [NEW] 비율 고정(isAutoScale) 로직이 포함된 사이즈 변경 핸들러
  const handleWidthChange = (val: number) => {
    const oldWidth = targetWidth;
    setTargetWidth(val);
    if (isAutoScale && oldWidth > 0 && targetHeight > 0) {
      const ratio = oldWidth / targetHeight;
      setTargetHeight(Math.round((val / ratio) * 100) / 100);
    }
  };

  const handleHeightChange = (val: number) => {
    const oldHeight = targetHeight;
    setTargetHeight(val);
    if (isAutoScale && targetWidth > 0 && oldHeight > 0) {
      const ratio = targetWidth / oldHeight;
      setTargetWidth(Math.round((val * ratio) * 100) / 100);
    }
  };

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Delete' && selectedIndices.size > 0) {
        e.preventDefault();
        pushHistory();
        setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i)));
        setSelectedIndices(new Set());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, selectedIndices, pushHistory, setVisualPages]);

  // --- Drag & Position ---
  const searchParams = new URLSearchParams(window.location.search);
  const isStandalone = searchParams.get('mode') === 'utility';
  const [position, setPosition] = useState({ x: 100, y: 50 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPos = useRef({ x: 0, y: 0 });

  const handleDragStart = (e: React.MouseEvent) => {
    if (isStandalone) return;
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    dragStartPos.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  useEffect(() => {
    if (isStandalone) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      setPosition({ x: e.clientX - dragStartPos.current.x, y: e.clientY - dragStartPos.current.y });
    };
    const handleMouseUp = () => setIsDragging(false);
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isStandalone]);

  // --- Business Logic Handlers ---
  const handleApplyMergeMode = (newMode: ToolboxMergeMode) => {
    setMode(newMode);
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleSplitExecution = () => {
    processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleBatchExecution = (batchMode: 'extract' | 'delete') => {
    const indicesToProcess = parseRange(targetPages, visualPages.length);
    if (indicesToProcess.size === 0) {
      alert("처리할 페이지 범위가 올바르지 않거나 선택된 페이지가 없습니다.");
      return;
    }
    pushHistory();
    let nextPages: ToolboxVisualPageItem[];
    if (batchMode === 'extract') {
      const extracted = Array.from(indicesToProcess)
        .sort((a, b) => a - b)
        .map(idx => ({ ...visualPages[idx] }));
      
      setExtractedPages(extracted); // Store for dual view

      if (deleteAfterExtract) {
        nextPages = visualPages.filter((_, i) => !indicesToProcess.has(i));
      } else {
        nextPages = [...visualPages];
      }
    } else {
      nextPages = visualPages.filter((_, i) => !indicesToProcess.has(i));
    }
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    processor.executeMerge(files, nextPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const getActionName = (sourcePages?: ToolboxVisualPageItem[]) => {
    if (sourcePages) return "추출";
    if (targetWidth > 0 || targetHeight > 0) return "크기변환";
    if (visualPages.some(p => p.split && p.split !== 'none')) return "분할";
    if (files.length > 1) return "병합";
    return "편집";
  };

  const handleSaveExtracted = () => {
    if (extractedPages.length === 0) return;
    processor.executeMerge(files, extractedPages, false, targetWidth, targetHeight, isAutoScale, margins, centerBleed, undefined, getActionName(extractedPages));
  };

  const handleInsertBlank = (pos: 'before' | 'after') => {
    const indicesToInsert = parseRange(targetPages, visualPages.length);
    if (indicesToInsert.size === 0) {
      alert("삽입할 기준 페이지를 선택하거나 범위를 입력해주세요.");
      return;
    }
    pushHistory();
    let nextPages = [...visualPages];
    Array.from(indicesToInsert).sort((a, b) => b - a).forEach(idx => {
      for (let n = 0; n < insertCount; n++) {
          nextPages.splice(pos === 'after' ? idx + 1 : idx, 0, { 
            id: `blank-${Math.random().toString(36).substring(2, 9)}`, 
            type: 'blank', rotation: 0, isDeleted: false,
            aspectRatio: 0.707 // Default A4 ratio
          });
      }
    });
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    processor.executeMerge(files, nextPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleClearDeleted = () => {
    pushHistory();
    const nextPages = visualPages.filter(p => !p.isDeleted);
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    processor.executeMerge(files, nextPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
  };

  const handleApplyToPreview = async () => {
    const result = await processor.executeMerge(files, visualPages, true, targetWidth, targetHeight, isAutoScale, margins, centerBleed);
    if (result && typeof result === 'object' && result.file) {
      // [NEW] 분할 화면 대신 메인 작업 영역의 썸네일을 직접 업데이트
      const fileId = `PREVIEW_${Date.now()}`;
      const resultFile = result.file;
      
      try {
        const buffer = await resultFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        
        const updatedPages = [...visualPages];
        for (let i = 0; i < Math.min(pdf.numPages, updatedPages.length); i++) {
          const page = await pdf.getPage(i + 1);
          const viewport = page.getViewport({ scale: 0.4 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (context) {
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            await page.render({ canvasContext: context, viewport }).promise;
            
            updatedPages[i] = {
              ...updatedPages[i],
              thumbUrl: canvas.toDataURL('image/webp', 0.6),
              aspectRatio: viewport.width / viewport.height
            };
          }
        }
        setVisualPages(updatedPages);
        setExtractedPages([]); // 혹시 떠있던 추출창은 닫음
      } catch (err) {
        console.error("Preview update failed:", err);
      }
    }
  };

  const handleFinalSave = async () => {
    await processor.executeMerge(files, visualPages, false, targetWidth, targetHeight, isAutoScale, margins, centerBleed, undefined, getActionName());
  };

  const handleRemoveFile = (fileId: string) => {
    pushHistory();
    setFiles(prev => prev.filter(f => f.id !== fileId));
    setVisualPages(prev => prev.filter(p => p.fileId !== fileId));
    setSelectedIndices(new Set());
  };

  // --- File & Thumbnail Logic ---
  const generateThumbnails = async (file: File, fileId: string, pageCount: number) => {
    let retryCount = 0;
    while (!engineReady && retryCount < 50) {
      await new Promise(resolve => setTimeout(resolve, 100));
      retryCount++;
    }
    if (!engineReady) return;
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
        const aspectRatio = viewport.width / viewport.height;
        setVisualPages(prev => prev.map(p => 
          (p.fileId === fileId && p.originalPageIndex === i) ? { ...p, thumbUrl, aspectRatio } : p
        ));
      }
    } catch (err) { console.error(err); }
  };

  const handleFileChange = async (e: any) => {
    const inputFiles = e.target.files as FileList;
    if (inputFiles && inputFiles.length > 0) {
      processor.setIsProcessing(true);
      const inputFilesArray = Array.from(inputFiles) as File[];
      for (const file of inputFilesArray) {
        const fileId = Math.random().toString(36).substring(2, 9);
        try {
          const buffer = await file.arrayBuffer();
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();

          // [NEW] 문서 사이즈 자동 감지 및 설정 (첫 번째 파일 로드 시 기본값으로 세팅)
          if (files.length === 0 && targetWidth === 0 && targetHeight === 0) {
            const pages = pdf.getPages();
            if (pages.length > 0) {
              const firstPage = pages[0];
              const { width, height } = firstPage.getSize();
              const rotation = firstPage.getRotation().angle;

              // 회전 값에 따른 너비/높이 스왑 처리 (90도, 270도 회전 시 시각적 크기 반영)
              const isRotated = (rotation / 90) % 2 !== 0;
              const finalW = isRotated ? height : width;
              const finalH = isRotated ? width : height;

              // point -> mm 변환 (1pt = 25.4/72 mm) 및 반올림
              setTargetWidth(Math.round(finalW * 25.4 / 72));
              setTargetHeight(Math.round(finalH * 25.4 / 72));
            }
          }

          const newFile: ToolboxFileItem = { file, id: fileId, pageCount, rotation: 0 };
          const newPages: ToolboxVisualPageItem[] = Array.from({ length: pageCount }, (_, j) => ({
            id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
            type: 'page', fileId: fileId, originalPageIndex: j, rotation: 0, isDeleted: false, fileName: file.name
          }));
          addFile(newFile, newPages);
          generateThumbnails(file, fileId, pageCount);
        } catch (err) { console.error(err); }
      }
      processor.setIsProcessing(false);
    }
    if (e.target && 'value' in e.target) e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length > 0) {
      handleFileChange({ target: { files: e.dataTransfer.files } });
    }
  };

  // --- Selection Utils ---
  const handleSelectAll = () => setSelectedIndices(new Set(visualPages.keys()));
  const handleSelectOdd = () => {
    const next = new Set<number>();
    visualPages.forEach((_, i) => { if (i % 2 === 0) next.add(i); });
    setSelectedIndices(next);
  };
  const handleSelectEven = () => {
    const next = new Set<number>();
    visualPages.forEach((_, i) => { if (i % 2 !== 0) next.add(i); });
    setSelectedIndices(next);
  };
  const handleClearSelection = () => setSelectedIndices(new Set());

  // --- Render ---
  useEffect(() => {
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = originalStyle; };
  }, []);

  const Backdrop = () => isStandalone ? null : (
    <div className="fixed inset-0 z-[2147483640] bg-black/80 backdrop-blur-xl pointer-events-none" />
  );

  const content = (
    <>
      <div 
        className={`${isStandalone ? 'w-screen h-screen rounded-none border-none shadow-none bg-zinc-900' : 'fixed z-[2147483647] w-[1400px] h-[90vh] bg-zinc-900 rounded-3xl border border-white/20 shadow-[0_0_80px_rgba(0,0,0,0.8)]'} overflow-hidden flex flex-col select-none`}
        style={isStandalone ? {} : { left: `${position.x}px`, top: `${position.y}px`, maxHeight: '95vh' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div onMouseDown={handleDragStart} className={`${isStandalone ? '' : 'cursor-move active:cursor-grabbing'}`} style={isStandalone ? { WebkitAppRegion: 'drag' } as any : {}}>
          <ToolboxHeader 
            activeTab={activeTab} setActiveTab={setActiveTab} 
            onClose={onClose}
            onMinimize={() => (window as any).electronAPI?.minimize()}
            gridColumns={gridColumns} setGridColumns={setGridColumns}
            onSelectAll={handleSelectAll} onSelectOdd={handleSelectOdd} onSelectEven={handleSelectEven} onClearSelection={handleClearSelection}
            onUndo={handleUndo} hasUndo={hasUndo}
            onAddFile={() => fileInputRef.current?.click()}
            files={files}
            onRemoveFile={handleRemoveFile}
          />
        </div>
        <div className="flex-1 flex overflow-hidden">
          <ToolboxSidebar 
            openAccordion={openAccordion} setOpenAccordion={setOpenAccordion}
            mode={mode} setMode={setMode} handleApplyMergeMode={handleApplyMergeMode}
            splitMode={splitMode} setSplitMode={setSplitMode} centerBleed={centerBleed} setCenterBleed={setCenterBleed} handleSplitExecution={handleSplitExecution}
            targetPages={targetPages} setTargetPages={onTargetPagesChange}
            handleBatchExecution={handleBatchExecution} insertCount={insertCount} setInsertCount={setInsertCount} handleInsertBlank={handleInsertBlank}
            handleClearDeleted={handleClearDeleted} hasDeletedPages={visualPages.some(p => p.isDeleted)}
            deleteAfterExtract={deleteAfterExtract}
            setDeleteAfterExtract={setDeleteAfterExtract}
            targetWidth={targetWidth} setTargetWidth={handleWidthChange} targetHeight={targetHeight} setTargetHeight={handleHeightChange}
            isAutoScale={isAutoScale} setIsAutoScale={setIsAutoScale} margins={margins} setMargins={setMargins}
            isMarginSync={isMarginSync} setIsMarginSync={setIsMarginSync} isMirrorMargin={isMirrorMargin} setIsMirrorMargin={setIsMirrorMargin}
            isFixedSize={isFixedSize} setIsFixedSize={setIsFixedSize} handleApplyToPreview={handleApplyToPreview} handleFinalSave={handleFinalSave}
            isProcessing={processor.isProcessing} statusMessage={processor.statusMessage} progress={processor.progress}
          />
          
          <div className="flex-1 flex overflow-hidden">
            {/* Left Workspace: Original/Remaining */}
            <div className={`flex-1 flex flex-col border-r border-white/5 transition-all duration-500 ${extractedPages.length > 0 ? 'w-1/2' : 'w-full'}`}>
              <div className="bg-zinc-950/50 px-4 h-10 flex items-center justify-between border-b border-white/5">
                <span className="text-[11px] font-black text-zinc-500 uppercase tracking-widest flex items-center">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mr-2" />
                  원본 작업 영역 ({visualPages.length} 페이지)
                </span>
              </div>
              <ToolboxPageGrid 
                pages={visualPages}
                selectedIndices={selectedIndices}
                onToggleSelect={toggleSelect}
                onRotate={rotatePage}
                onDelete={deletePage}
                aspectRatio={targetWidth && targetHeight ? targetWidth / targetHeight : 0.707}
                onUploadClick={() => fileInputRef.current?.click()}
                gridColumns={extractedPages.length > 0 ? 4 : gridColumns}
              />
            </div>

            {/* Right Workspace: Extracted Result (Dual View) */}
            {extractedPages.length > 0 && (
              <div className="flex-1 flex flex-col bg-zinc-950/30 animate-in slide-in-from-right-4 duration-500">
                <div className="bg-blue-600/10 px-4 h-10 flex items-center justify-between border-b border-blue-500/20">
                  <span className="text-[11px] font-black text-blue-400 uppercase tracking-widest flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2" />
                    추출 결과물 ({extractedPages.length} 페이지)
                  </span>
                  <div className="flex space-x-2">
                    <button 
                      onClick={handleSaveExtracted}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black rounded-lg transition-all"
                    >
                      추출본 저장
                    </button>
                    <button 
                      onClick={() => setExtractedPages([])}
                      className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-[10px] font-black rounded-lg transition-all"
                    >
                      닫기
                    </button>
                  </div>
                </div>
                <ToolboxPageGrid 
                  pages={extractedPages}
                  selectedIndices={new Set()}
                  onToggleSelect={() => {}}
                  onRotate={() => {}}
                  onDelete={() => {}}
                  aspectRatio={targetWidth && targetHeight ? targetWidth / targetHeight : 0.707}
                  onUploadClick={() => {}}
                  gridColumns={4}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".pdf" multiple />
    </>
  );

  if (isStandalone) return content;
  return createPortal(<><Backdrop />{content}</>, document.body);
};
