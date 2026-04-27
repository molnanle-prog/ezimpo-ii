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
import { Loader2, Download } from 'lucide-react';
import { ToolboxContextMenu } from './components/ToolboxContextMenu';
import { ToolboxPropertiesModal } from './components/ToolboxPropertiesModal';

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
    selectedIndices, setSelectedIndices, handleUndo, hasUndo, toggleSelect, pushHistory,
    rotatePage, deletePage, rotateSelectedPages, deleteSelectedPages
  } = useToolboxEdit(visualPages, setVisualPages, files, setFiles);
  const processor = useToolboxProcessor(onClose, onFileLoad);

  // --- UI States ---
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | 'size' | null>(initialTab || 'combine');
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);
  
  // [NEW] Context Menu & Properties Modal States
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, index: number } | null>(null);
  const [propertiesPage, setPropertiesPage] = useState<ToolboxVisualPageItem | null>(null);

  const handleAccordionChange = (id: string | null) => {
    setOpenAccordion(id);
    if (id) setActiveTab(id as any);
  };

  const handleTabChange = (tab: any) => {
    setActiveTab(tab);
    setOpenAccordion(tab);
  };

  const handlePageReorder = useCallback((sourceIdx: number, destIdx: number) => {
    pushHistory();
    setVisualPages(prev => {
      const newPages = [...prev];
      const [removed] = newPages.splice(sourceIdx, 1);
      newPages.splice(destIdx, 0, removed);
      return newPages;
    });
    setHasManualChanges(true);
  }, [pushHistory, setVisualPages]);

  const handleContextMenu = (index: number, e: React.MouseEvent) => {
    setContextMenu({ x: e.clientX, y: e.clientY, index });
  };

  const handleDirectExport = async () => {
    if (!hasUndo || visualPages.length === 0) return;
    
    let actionName = '파일전환';
    if (visualPages.length === files[0]?.pageCount) {
      const hasRotations = visualPages.some(p => p.rotation !== 0);
      const deletedCount = visualPages.filter(p => p.isDeleted).length;
      if (deletedCount > 0) actionName = '페이지삭제';
      else if (hasRotations) actionName = '페이지회전';
    } else {
      actionName = '페이지편집';
    }

    await processor.handleNativeMerge(
      visualPages.filter(p => !p.isDeleted),
      {
        targetWidth, targetHeight, isAutoScale, isFixedSize,
        margins, isMirrorMargin,
        isMarginSync
      },
      actionName,
      true // openFolder: true
    );
  };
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
  
  // [NEW] 설정 변경 여부 추적 (깜빡임 애니메이션 제어용)
  const [isSizeModified, setIsSizeModified] = useState(false);
  const [isMarginModified, setIsMarginModified] = useState(false);
  const [firstActionName, setFirstActionName] = useState(''); // [NEW] 세션 내 첫 번째 작업명 저장용
  
  const [targetPages, setTargetPages] = useState('');
  const [deleteAfterExtract, setDeleteAfterExtract] = useState(false);
  const [extractedPages, setExtractedPages] = useState<ToolboxVisualPageItem[]>([]);
  const isInternalChange = useRef(false);

  const [insertCount, setInsertCount] = useState(1);
  const [gridColumns, setGridColumns] = useState(8);
  const [hasManualChanges, setHasManualChanges] = useState(false); // [NEW] 실제 편집 여부 추적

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
    if (val > 0) {
      setMode(null);
      setSplitMode('none');
      setIsSizeModified(true);
      setIsFixedSize(true);
    }
    const oldWidth = targetWidth;
    setTargetWidth(val);
    if (isAutoScale && oldWidth > 0 && targetHeight > 0) {
      const ratio = oldWidth / targetHeight;
      setTargetHeight(Math.round((val / ratio) * 100) / 100);
    }
  };

  const handleHeightChange = (val: number) => {
    if (val > 0) {
      setMode(null);
      setSplitMode('none');
      setIsSizeModified(true);
      setIsFixedSize(true);
    }
    const oldHeight = targetHeight;
    setTargetHeight(val);
    if (isAutoScale && targetWidth > 0 && oldHeight > 0) {
      const ratio = targetWidth / oldHeight;
      setTargetWidth(Math.round((val * ratio) * 100) / 100);
    }
  };

  const onMarginChange = (setter: any) => {
    setMode(null);
    setSplitMode('none');
    setIsMarginModified(true);
    setter();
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
        setHasManualChanges(true);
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
  const handleApplyMergeMode = async (newMode: ToolboxMergeMode) => {
    if (!newMode) return;
    
    setSplitMode('none');
    setTargetWidth(0);
    setTargetHeight(0);
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
    
    pushHistory();
    let nextPages = [...visualPages];

    if (newMode === 'interleave') {
      // [LOGIC] 파일별로 그룹화하여 1장씩 교차 배치
      const fileGroups: Record<string, ToolboxVisualPageItem[]> = {};
      files.forEach(f => {
        if (f.id) fileGroups[f.id] = [];
      });
      visualPages.forEach(p => {
        if (p.fileId && fileGroups[p.fileId]) fileGroups[p.fileId].push(p);
      });

      const maxPages = Math.max(...Object.values(fileGroups).map(g => g.length), 0);
      const interleaved: ToolboxVisualPageItem[] = [];
      
      for (let i = 0; i < maxPages; i++) {
        files.forEach(f => {
          if (f.id && fileGroups[f.id] && fileGroups[f.id][i]) interleaved.push(fileGroups[f.id][i]);
        });
      }
      nextPages = interleaved;
    } else if (newMode === 'insert') {
      // [LOGIC] 파일 삽입 병합: 선택된 페이지 뒤로 다른 파일들을 통째로 삽입
      if (selectedIndices.size === 0) {
        alert("끼워 넣을 기준 페이지를 먼저 선택해 주세요.");
        return;
      }
      
      const insertPos = Math.max(...Array.from(selectedIndices));
      const basePage = visualPages[insertPos];
      const baseFileId = basePage?.fileId;
      
      if (!baseFileId) {
        alert("기준 파일 정보를 찾을 수 없습니다.");
        return;
      }

      // 1. 기준 파일이 아닌 다른 파일들의 페이지들을 모음
      const otherPages = visualPages.filter(p => p.fileId !== baseFileId);
      // 2. 기준 파일의 페이지들만 남김
      const basePages = visualPages.filter(p => p.fileId === baseFileId);
      
      // 3. 기준 파일 내에서의 삽입 위치 재계산
      const baseInsertIdx = basePages.findIndex(p => p.id === basePage.id);
      
      if (baseInsertIdx !== -1) {
        const finalPages = [...basePages];
        finalPages.splice(baseInsertIdx + 1, 0, ...otherPages);
        nextPages = finalPages;
      }
    } else {
      // Standard: 파일 순서대로 정렬 (원래 상태로 복구 개념)
      const standard: ToolboxVisualPageItem[] = [];
      files.forEach(f => {
        const filePages = visualPages.filter(p => p.fileId === f.id)
          .sort((a, b) => (a.originalPageIndex ?? 0) - (b.originalPageIndex ?? 0));
        standard.push(...filePages);
      });
      nextPages = standard;
    }

    setVisualPages(nextPages);
    setMode(newMode);
    setHasManualChanges(true);
    await handleApplyToPreview(nextPages);
  };

  const handleSplitExecution = async () => {
    setMode(null);
    setTargetWidth(0);
    setTargetHeight(0);
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
    
    await handleApplyToPreview();
  };

  const handleBatchExecution = async (batchMode: 'extract' | 'delete') => {
    const indicesToProcess = parseRange(targetPages, visualPages.length);
    if (indicesToProcess.size === 0) {
      alert("처리할 페이지 범위가 올바르지 않거나 선택된 페이지가 없습니다.");
      return;
    }
    pushHistory();
    setHasManualChanges(true);
    let nextPages: ToolboxVisualPageItem[];
    if (batchMode === 'extract') {
      const extracted = Array.from(indicesToProcess)
        .sort((a, b) => a - b)
        .map(idx => ({ ...visualPages[idx] }));
      
      setExtractedPages(extracted);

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
    
    if (batchMode === 'delete' || (batchMode === 'extract' && deleteAfterExtract)) {
      await handleApplyToPreview(nextPages);
    }
  };

  const handleToggleDeleteAfterExtract = (val: boolean) => {
    setDeleteAfterExtract(val);
    if (val && extractedPages.length > 0) {
      pushHistory();
      setHasManualChanges(true);
      const extractedIds = new Set(extractedPages.map(p => p.id));
      const nextPages = visualPages.filter(p => !extractedIds.has(p.id));
      setVisualPages(nextPages);
      handleApplyToPreview(nextPages);
    }
  };

  const handleClearDeleted = async () => {
    pushHistory();
    setHasManualChanges(true);
    const nextPages = visualPages.filter(p => !p.isDeleted);
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    await handleApplyToPreview(nextPages);
  };

  const getActionName = (sourcePages?: ToolboxVisualPageItem[]) => {
    if (sourcePages) return "페이지추출";
    if (splitMode !== 'none') return "페이지분할";
    if (mode !== null) return "파일병합";
    if (targetWidth > 0 || targetHeight > 0 || Object.values(margins).some(v => v > 0)) return "크기변환";
    if (visualPages.some(p => p.isDeleted)) return "페이지삭제";
    return "문서편집";
  };

  const handleSaveExtracted = async () => {
    if (extractedPages.length === 0) return;
    await processor.executeMerge(
      files, extractedPages, false, 
      targetWidth, targetHeight, isAutoScale, margins, 
      isFixedSize, isMirrorMargin, centerBleed, 
      undefined, getActionName(extractedPages), true
    );
  };

  const handleSaveOriginal = async () => {
    const finalAction = firstActionName || getActionName();
    await processor.executeMerge(
      files, visualPages, false, 
      targetWidth, targetHeight, isAutoScale, margins, 
      isFixedSize, isMirrorMargin, centerBleed, 
      undefined, finalAction, true
    );
  };

  const handleInsertBlank = async (pos: 'before' | 'after') => {
    const indicesToInsert = parseRange(targetPages, visualPages.length);
    if (indicesToInsert.size === 0) {
      alert("삽입할 기준 페이지를 선택하거나 범위를 입력해주세요.");
      return;
    }
    pushHistory();
    setHasManualChanges(true);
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
    
    // [MOD] 빈 페이지 삽입 후 미리보기 자동 갱신
    await handleApplyToPreview(nextPages); // [FIX] 최신 상태 직접 전달
  };

  const handleApplyToPreview = async (overridePages?: ToolboxVisualPageItem[]) => {
    pushHistory();
    setHasManualChanges(true);
    const currentPages = overridePages || visualPages; // [NEW] 최신 상태 우선 사용
    const currentAction = getActionName(currentPages);
    if (!firstActionName) setFirstActionName(currentAction); // [NEW] 첫 번째 작업명 고정

    const result = await processor.executeMerge(files, currentPages, true, targetWidth, targetHeight, isAutoScale, margins, isFixedSize, isMirrorMargin, centerBleed);
    if (result && typeof result === 'object' && result.file) {
      const resultFile = result.file;
      
      try {
        const buffer = await resultFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        
        // [v1.9.40] 구조적 변경(분할 등) 대응: 페이지 개수가 다르면 visualPages 재생성
        const activePages = currentPages.filter(p => !p.isDeleted);
        const countChanged = pdf.numPages !== activePages.length;

        if (countChanged) {
           // 페이지 개수가 달라진 경우 (분할 등), 결과 PDF를 임시 소스로 사용하여 그리드 재구성
           const fileId = `PREVIEW_${Date.now()}`;
           const newFiles = [...files, { 
             file: resultFile, 
             id: fileId, 
             path: result.path, // [NEW] 경로 직접 저장
             pageCount: pdf.numPages, 
             rotation: 0 
           }];
           setFiles(newFiles);

           const newPages: ToolboxVisualPageItem[] = [];
           for (let i = 0; i < pdf.numPages; i++) {
             const page = await pdf.getPage(i + 1);
             const viewport = page.getViewport({ scale: 0.4 });
             const canvas = document.createElement('canvas');
             const context = canvas.getContext('2d');
             if (context) {
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                await page.render({ canvasContext: context, viewport }).promise;
                
                newPages.push({
                  id: `${fileId}-${i}`,
                  type: 'page',
                  fileId: fileId,
                  // [MOD] 원본 인덱스를 새로 생성하지 않고 기존 정보에서 가져와 유지
                  originalPageIndex: i,
                  displayPageIndex: activePages[i]?.displayPageIndex ?? activePages[i]?.originalPageIndex,
                  rotation: 0,
                  isDeleted: false,
                  thumbUrl: canvas.toDataURL('image/webp', 0.6),
                  aspectRatio: viewport.width / viewport.height,
                  fileName: resultFile.name
                });
             }
             // [MOD] 미리보기 렌더링 진행률 적용
             processor.setProgress(Math.round(((i + 1) / pdf.numPages) * 100));
           }
           setVisualPages(newPages);
        } else {
          // 페이지 개수가 같은 경우 (사이즈/여백 변경), 기존 구조 유지하며 썸네일만 교체
          const fileId = `PREVIEW_${Date.now()}`;
          const newFiles = [...files, { 
            file: resultFile, 
            id: fileId, 
            path: result.path, // [NEW] 경로 직접 저장
            pageCount: pdf.numPages, 
            rotation: 0 
          }];
          setFiles(newFiles);

          const updatedPages = [...currentPages];
          let resultIdx = 0;
          for (let i = 0; i < updatedPages.length; i++) {
            if (updatedPages[i].isDeleted) continue;
            
            const page = await pdf.getPage(resultIdx + 1);
            const viewport = page.getViewport({ scale: 0.4 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            if (context) {
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              await page.render({ canvasContext: context, viewport }).promise;
              
              updatedPages[i] = {
                ...updatedPages[i],
                fileId: fileId,
                // [MOD] 엔진용 인덱스는 새 파일의 순서(resultIdx)에 맞게 갱신
                originalPageIndex: resultIdx, 
                // [MOD] displayPageIndex는 기존 구조 유지(...updatedPages[i]에 포함됨)
                thumbUrl: canvas.toDataURL('image/webp', 0.8),
                aspectRatio: viewport.width / viewport.height,
                // [NEW] 사이즈 정보도 업데이트하여 UI에 적용
                fileName: `${Math.round(viewport.width * 25.4 / (72 * 0.4))}x${Math.round(viewport.height * 25.4 / (72 * 0.4))} mm`
              };
            }
            resultIdx++;
            
            // [MOD] 미리보기 렌더링 진행률 적용
            const totalActive = updatedPages.filter(p => !p.isDeleted).length;
            processor.setProgress(Math.round((resultIdx / totalActive) * 100));
          }
          setVisualPages(updatedPages);
        }
        
        // [MOD] setExtractedPages([]) 제거: 미리보기 적용이 추출창을 닫지 않도록 함
        // [MOD] 적용이 완료된 설정값들은 초기화하여 중복 적용 방지
        setTargetWidth(0);
        setTargetHeight(0);
        setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
        setSplitMode('none');
        setMode(null);
        setIsSizeModified(false);   // [NEW] 적용 완료 후 초기화
        setIsMarginModified(false); // [NEW] 적용 완료 후 초기화

        // [MOD] 미리보기 렌더링 완료 후 진행바 닫기
        setTimeout(() => {
          processor.setIsProcessing(false);
          processor.setStatusMessage('');
        }, 500);
      } catch (err) {
        console.error("Preview update failed:", err);
        processor.setIsProcessing(false);
        processor.setStatusMessage('');
      }
    }
  };

  const handleFinalSave = async () => {
    // [MOD] 첫 번째 작업명을 우선 사용하고, 없으면 현재 작업명 사용
    const finalAction = firstActionName || getActionName();
    await processor.executeMerge(files, visualPages, false, targetWidth, targetHeight, isAutoScale, margins, isFixedSize, isMirrorMargin, centerBleed, undefined, finalAction);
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

          const newFile: ToolboxFileItem = { 
            file, 
            id: fileId, 
            path: (file as any).path,
            pageCount, 
            rotation: 0 
          };
          const newPages: ToolboxVisualPageItem[] = Array.from({ length: pageCount }, (_, j) => {
            const pdfPage = pdf.getPage(j);
            const { width, height } = pdfPage.getSize();
            const rotation = pdfPage.getRotation().angle;
            const isRotated = (rotation / 90) % 2 !== 0;
            const finalW = isRotated ? height : width;
            const finalH = isRotated ? width : height;

            return {
              id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
              type: 'page', 
              fileId: fileId, 
              originalPageIndex: j, 
              displayPageIndex: j, 
              rotation: 0, 
              isDeleted: false, 
              fileName: file.name,
              width: Math.round(finalW * 25.4 / 72),
              height: Math.round(finalH * 25.4 / 72)
            };
          });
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
    <div className="fixed inset-0 z-[9990] bg-black/80 backdrop-blur-xl pointer-events-none" />
  );

  const content = (
    <>
      <div 
        className={`${isStandalone ? 'w-screen h-screen rounded-none border-none shadow-none bg-zinc-900' : 'fixed z-[9999] w-[1400px] h-[90vh] bg-zinc-900 rounded-3xl border border-white/20 shadow-[0_0_80px_rgba(0,0,0,0.8)]'} overflow-hidden flex flex-col select-none`}
        style={isStandalone ? {} : { left: `${position.x}px`, top: `${position.y}px`, maxHeight: '95vh' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div onMouseDown={handleDragStart} className={`${isStandalone ? '' : 'cursor-move active:cursor-grabbing'}`} style={isStandalone ? { WebkitAppRegion: 'drag' } as any : {}}>
          <ToolboxHeader 
            activeTab={activeTab} setActiveTab={handleTabChange} 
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
            openAccordion={openAccordion} setOpenAccordion={handleAccordionChange}
            mode={mode} setMode={setMode} handleApplyMergeMode={handleApplyMergeMode}
            splitMode={splitMode} setSplitMode={setSplitMode} centerBleed={centerBleed} setCenterBleed={setCenterBleed} handleSplitExecution={handleSplitExecution}
            targetPages={targetPages} setTargetPages={onTargetPagesChange}
            handleBatchExecution={handleBatchExecution} insertCount={insertCount} setInsertCount={setInsertCount} handleInsertBlank={handleInsertBlank}
            handleClearDeleted={handleClearDeleted} hasDeletedPages={visualPages.some(p => p.isDeleted)}
            deleteAfterExtract={deleteAfterExtract}
            handleToggleDeleteAfterExtract={handleToggleDeleteAfterExtract} // [NEW] 핸들러 전달
            targetWidth={targetWidth} setTargetWidth={handleWidthChange} targetHeight={targetHeight} setTargetHeight={handleHeightChange}
            isAutoScale={isAutoScale} setIsAutoScale={setIsAutoScale} 
            margins={margins} setMargins={(val) => onMarginChange(() => setMargins(val))}
            isMarginSync={isMarginSync} setIsMarginSync={setIsMarginSync} isMirrorMargin={isMirrorMargin} setIsMirrorMargin={setIsMirrorMargin}
            isFixedSize={isFixedSize} setIsFixedSize={setIsFixedSize} 
            isSizeModified={isSizeModified} isMarginModified={isMarginModified} // [NEW] 상태 전달
            handleApplyToPreview={handleApplyToPreview} handleFinalSave={handleFinalSave}
            isProcessing={processor.isProcessing} statusMessage={processor.statusMessage} progress={processor.progress}
            onAddFile={() => fileInputRef.current?.click()} // [NEW] 파일 추가 기능 연결
          />
          
          <div className="flex-1 flex overflow-hidden">
            {/* Left Workspace: Original/Remaining */}
            <div className={`flex-1 flex flex-col border-r border-white/5 transition-all duration-500 ${extractedPages.length > 0 ? 'w-1/2' : 'w-full'}`}>
              <div className="bg-zinc-950/50 px-4 h-10 flex items-center justify-between border-b border-white/5">
                <span className="text-[11px] font-black text-zinc-500 uppercase tracking-widest flex items-center">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mr-2" />
                  {activeTab === 'split' && extractedPages.length > 0 
                    ? '분할 전 원본 영역' 
                    : (extractedPages.length > 0 ? '남은 페이지 작업 영역' : '원본 작업 영역')} ({visualPages.length} 페이지)
                </span>
                <div className="flex items-center gap-2">
                  {hasManualChanges && (
                    <button
                      onClick={handleDirectExport}
                      className="flex items-center space-x-1.5 px-2.5 py-1 bg-zinc-800 hover:bg-emerald-600 text-[9px] font-black text-zinc-400 hover:text-white rounded-lg border border-white/5 transition-all active:scale-95 group/export animate-in fade-in slide-in-from-right-2 duration-300"
                      title="현재 편집 상태를 즉시 파일로 저장"
                    >
                      <Download size={12} className="group-hover/export:bounce" />
                      <span>파일로 저장</span>
                    </button>
                  )}
                  {extractedPages.length > 0 && (
                    <button 
                      onClick={handleSaveOriginal}
                      className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-black rounded-lg transition-all border border-white/5"
                    >
                      내보내기
                    </button>
                  )}
                </div>
              </div>
              <ToolboxPageGrid 
                pages={visualPages}
                selectedIndices={selectedIndices}
                onToggleSelect={toggleSelect}
                onRotate={rotatePage}
                onDelete={deletePage}
                onReorder={handlePageReorder}
                onContextMenu={handleContextMenu}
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
                    {activeTab === 'split' ? '분할 결과물 미리보기' : '추출 결과물'} ({extractedPages.length} 페이지)
                  </span>
                  <div className="flex space-x-2">
                    <button 
                      onClick={handleSaveExtracted}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black rounded-lg transition-all"
                    >
                      내보내기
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
                  onReorder={() => {}}
                  onContextMenu={() => {}}
                  aspectRatio={targetWidth && targetHeight ? targetWidth / targetHeight : 0.707}
                  onUploadClick={() => {}}
                  gridColumns={4}
                />
              </div>
            )}
          </div>
        </div>

        {/* [NEW] Centered Processing Overlay */}
        {processor.isProcessing && (
          <div className="absolute inset-0 z-[10000] flex items-center justify-center bg-zinc-950/40 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="w-[400px] p-8 bg-zinc-900/90 rounded-[2.5rem] border border-white/10 shadow-[0_32px_80px_rgba(0,0,0,0.6)] flex flex-col items-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 flex items-center justify-center">
                  <Loader2 size={32} className="text-blue-500 animate-spin" />
                </div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-lg font-black text-white">{processor.progress || 0}%</span>
                </div>
              </div>
              
              <h3 className="text-lg font-black text-white mb-2 tracking-tight">
                {processor.statusMessage || '처리 중...'}
              </h3>
              <p className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest mb-6 text-center">잠시만 기다려 주세요</p>
              
              <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden border border-white/5">
                <div 
                  className="h-full bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.4)] transition-all duration-300" 
                  style={{ width: `${processor.progress || 0}%` }}
                />
              </div>
            </div>
          </div>
        )}
        
        {/* [NEW] Context Menu & Properties Modal */}
        {contextMenu && (
          <ToolboxContextMenu 
            x={contextMenu.x} y={contextMenu.y} index={contextMenu.index}
            page={visualPages[contextMenu.index]}
            onClose={() => setContextMenu(null)}
            onRotate={rotatePage}
            onRotateSelected={rotateSelectedPages}
            onDelete={deletePage}
            onDeleteSelected={deleteSelectedPages}
            onShowProperties={(idx) => setPropertiesPage(visualPages[idx])}
            selectedCount={selectedIndices.size}
          />
        )}

        {propertiesPage && (
          <ToolboxPropertiesModal 
            page={propertiesPage}
            onClose={() => setPropertiesPage(null)}
          />
        )}
      </div>
      <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".pdf" multiple />
    </>
  );

  if (isStandalone) return content;
  return createPortal(<><Backdrop />{content}</>, document.body);
};
