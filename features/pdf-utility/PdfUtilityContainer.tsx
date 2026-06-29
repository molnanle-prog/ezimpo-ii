import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { ToolboxHeader } from './components/ToolboxHeader';
import { ToolboxSidebar } from './components/ToolboxSidebar';
import { ToolboxPageGrid } from './components/ToolboxPageGrid';
import { ToolboxFocusPreview } from './components/ToolboxFocusPreview';
import {
  getToolboxPreviewMode,
  getFocusPairStart,
  getFocusPairIndices,
  getPageDimensions,
  renderPageThumb,
  THUMB_SCALE,
  computeFocusRenderScale,
  type FocusPreviewSlot
} from './utils/previewHelpers';
import { useToolboxFiles } from './hooks/useToolboxFiles';
import { useToolboxEdit } from './hooks/useToolboxEdit';
import { useToolboxProcessor } from './hooks/useToolboxProcessor';
import { PdfToolboxProps, ToolboxMergeMode, ToolboxVisualPageItem, ToolboxFileItem } from './types/utility.types';
import { PDFDocument } from 'pdf-lib';
import { initPdfEngine } from '../../utils/pdfEngine';
import { formatRangeDisplay, parseRange } from './utils/range.utils';
import { hasTransformPreviewChanges, EMPTY_BASELINE, type AppliedTransformBaseline } from './utils/transformPreviewGeometry';
import { Loader2, Download, Plus, RefreshCw, ChevronRight, RotateCcw, Trash2 } from 'lucide-react';
import { ToolboxContextMenu } from './components/ToolboxContextMenu';
import { ToolboxPropertiesModal } from './components/ToolboxPropertiesModal';
import { ToolboxFileManagementModal } from './components/ToolboxFileManagementModal';
import { ToolboxAlertModal } from './components/ToolboxAlertModal'; // [NEW]

export function PdfUtilityContainer({ onClose, onFileLoad, initialTab }: PdfToolboxProps) {
  const pdfjs = pdfjsLib;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [engineReady, setEngineReady] = useState(false);
  
  // --- 1. Basic UI & Alert States ---
  const [alertConfig, setAlertConfig] = useState<{ message: string; onConfirm?: () => void; confirmLabel?: string } | null>(null);
  const showAlert = useCallback((message: string, onConfirm?: () => void, confirmLabel?: string) => {
    setAlertConfig({ message, onConfirm, confirmLabel });
  }, []);

  // --- 2. Engine & Binary Initialization ---
  useEffect(() => {
    initPdfEngine()
      .then(() => setEngineReady(true))
      .catch(err => console.error("PDF Engine initialization failed in utility:", err));

    const checkBinaries = async () => {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI?.checkUtilityBinaries) {
        const status = await electronAPI.checkUtilityBinaries();
        if (!status.qpdf || !status.engine) {
          const missing = [];
          if (!status.qpdf) missing.push('qpdf.exe');
          if (!status.engine) missing.push('EzImpoEngine.exe');
          
          showAlert(
            `[보안 알림] 필수 실행 파일(${missing.join(', ')})이 누락되었습니다.\n\n이는 주로 백신 프로그램(알약, V3, Defender 등)이 파일을 위험 요소로 오해하여 삭제했을 때 발생합니다.\n\n[해결 방법]\n1. 백신의 [보호 기록/차단 목록]에서 해당 파일을 찾아 '복원' 및 '제외' 설정\n2. 프로그램을 다시 설치하여 파일 복구\n3. 설치 후에는 해당 폴더를 백신 검사 제외 대상으로 등록 권장`,
            () => {},
            "확인"
          );
        }
      }
    };
    checkBinaries();
  }, [showAlert]);

  const { files, setFiles, visualPages, setVisualPages, addFile } = useToolboxFiles();
  const { 
    selectedIndices, setSelectedIndices, handleUndo, hasUndo, toggleSelect, pushHistory,
    rotatePage, deletePage, rotateSelectedPages, deleteSelectedPages
  } = useToolboxEdit(visualPages, setVisualPages, files, setFiles);
  const processor = useToolboxProcessor(onClose, onFileLoad);

  // --- UI States ---
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | 'size' | 'margin' | null>(initialTab || 'combine');
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);
  
  // [NEW] Context Menu & Properties Modal States
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, index: number } | null>(null);
  const [propertiesPage, setPropertiesPage] = useState<ToolboxVisualPageItem | null>(null);
  
  // [NEW] File Manager Modal State
  const [isFileManagerOpen, setIsFileManagerOpen] = useState(false);
  
  // --- Core Utility States ---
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
  const [isSizeModified, setIsSizeModified] = useState(false);
  const [isMarginModified, setIsMarginModified] = useState(false);
  const [isMergeModified, setIsMergeModified] = useState(false); // [NEW] 병합 설정 변경 추적
  const [isSplitModified, setIsSplitModified] = useState(false);
  const [appliedBaseline, setAppliedBaseline] = useState<AppliedTransformBaseline>(EMPTY_BASELINE);
  const [firstActionName, setFirstActionName] = useState('');
  const [targetPages, setTargetPages] = useState('');
  const [deleteAfterExtract, setDeleteAfterExtract] = useState(false);
  const [extractedPages, setExtractedPages] = useState<ToolboxVisualPageItem[]>([]);
  const [insertCount, setInsertCount] = useState(1);
  const [gridColumns, setGridColumns] = useState(8);
  const [focusPairStart, setFocusPairStart] = useState(0);
  const [focusSlots, setFocusSlots] = useState<{ front: FocusPreviewSlot | null; back: FocusPreviewSlot | null }>({
    front: null,
    back: null
  });
  const lastPreviewBufferRef = useRef<ArrayBuffer | null>(null);
  const [hasManualChanges, setHasManualChanges] = useState(false);
  const [customFileName, setCustomFileName] = useState('');
  const isInternalChange = useRef(false);
  const isFirstMount = useRef(true);
  const [lastSavedPath, setLastSavedPath] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  
  // [NEW] 가로/세로 혼합 문서 감지 로직
  const isMixedOrientation = useMemo(() => {
    if (visualPages.length < 2) return false;
    const first = visualPages[0];
    const firstIsLandscape = (first.width || 0) > (first.height || 0);
    return visualPages.some(p => ((p.width || 0) > (p.height || 0)) !== firstIsLandscape);
  }, [visualPages]);

  const usesFocusPreview = useMemo(
    () => getToolboxPreviewMode(activeTab, mode !== null) === 'focus',
    [activeTab, mode]
  );

  const buildFocusSlotsFromRenders = useCallback((indices: number[], renders: Awaited<ReturnType<typeof renderPageThumb>>[]) => {
    const front = indices[0] !== undefined && renders[0] ? {
      pageIndex: indices[0],
      label: `P.${indices[0] + 1}`,
      url: renders[0].thumbUrl,
      width: renders[0].width,
      height: renders[0].height,
      aspectRatio: renders[0].aspectRatio
    } : null;
    const back = indices[1] !== undefined && renders[1] ? {
      pageIndex: indices[1],
      label: `P.${indices[1] + 1}`,
      url: renders[1].thumbUrl,
      width: renders[1].width,
      height: renders[1].height,
      aspectRatio: renders[1].aspectRatio
    } : null;
    setFocusSlots({ front, back });
  }, []);

  // --- Helper: Insert 모드에서 원본(좌측) 페이지들만 추출 ---
  const getExportablePages = useCallback((pages: ToolboxVisualPageItem[] = visualPages) => {
    if (mode === 'insert') {
      const baseFileId = files[0]?.id;
      return pages.filter(p => p.targetFileId === baseFileId || (!p.targetFileId && (p.sourceFileId || p.fileId) === baseFileId));
    }
    return pages;
  }, [mode, files, visualPages]);

  const exportablePageCount = useMemo(
    () => getExportablePages().filter(p => !p.isDeleted).length,
    [getExportablePages]
  );

  const getExportableActivePages = useCallback(
    () => getExportablePages().filter(p => !p.isDeleted),
    [getExportablePages]
  );

  const syncFocusSlotsFromThumbs = useCallback(() => {
    const pages = getExportableActivePages();
    if (pages.length === 0) {
      setFocusSlots({ front: null, back: null });
      return;
    }
    const start = getFocusPairStart(pages.length, { explicitStart: focusPairStart });
    const indices = getFocusPairIndices(pages.length, start);
    const toSlot = (visualIdx: number): FocusPreviewSlot | null => {
      const p = pages[visualIdx];
      if (!p?.thumbUrl) return null;
      return {
        pageIndex: visualIdx,
        label: `P.${visualIdx + 1}`,
        url: p.thumbUrl,
        width: p.width || 0,
        height: p.height || 0,
        aspectRatio: p.aspectRatio || 0.707
      };
    };
    setFocusSlots({
      front: indices[0] !== undefined ? toSlot(indices[0]) : null,
      back: indices[1] !== undefined ? toSlot(indices[1]) : null
    });
  }, [getExportableActivePages, focusPairStart]);

  const resolveFocusPreviewBuffer = useCallback(async (): Promise<ArrayBuffer | null> => {
    if (lastPreviewBufferRef.current) {
      return lastPreviewBufferRef.current;
    }
    const previewFile = files.find(f => f.id?.startsWith('PREVIEW_'));
    if (previewFile?.file) {
      return (await previewFile.file.arrayBuffer()).slice(0);
    }
    const sourceFile = files.find(f => f.id && !f.id.startsWith('PREVIEW_'));
    if (sourceFile?.file) {
      return (await sourceFile.file.arrayBuffer()).slice(0);
    }
    return null;
  }, [files]);

  const renderFocusPageHighRes = useCallback(async (page: ToolboxVisualPageItem) => {
    const fileId = page.sourceFileId || page.fileId;
    const fileItem = files.find(f => f.id === fileId);
    if (!fileItem?.file) {
      throw new Error('Focus preview source file not found');
    }
    const isPdf = fileItem.file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      if (!page.thumbUrl) throw new Error('Image page thumb missing');
      return {
        thumbUrl: page.thumbUrl,
        aspectRatio: page.aspectRatio || 0.707,
        width: page.width || 0,
        height: page.height || 0
      };
    }
    const buffer = await fileItem.file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
    try {
      return await renderPageThumb(
        pdf,
        page.originalPageIndex ?? 0,
        computeFocusRenderScale(page.width || 210, page.height || 297),
        'image/png',
        0.92
      );
    } finally {
      await pdf.destroy();
    }
  }, [files]);

  const refreshFocusPairOnly = useCallback(async (buffer: ArrayBuffer | null, pairStart: number) => {
    const pages = getExportableActivePages();
    if (pages.length === 0) return;

    const visualIndices = getFocusPairIndices(pages.length, pairStart);
    const unifiedPreview = pages.every(p => p.fileId?.startsWith('PREVIEW_'));
    const singleOriginalFile = files.filter(f => f.id && !f.id.startsWith('PREVIEW_')).length === 1;

    let renders: Awaited<ReturnType<typeof renderPageThumb>>[];
    if (buffer && (unifiedPreview || singleOriginalFile)) {
      const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
      try {
        renders = await Promise.all(
          visualIndices.map(visualIdx => {
            const page = pages[visualIdx];
            const pdfIdx = unifiedPreview ? visualIdx : (page?.originalPageIndex ?? visualIdx);
            const scale = computeFocusRenderScale(page?.width || 210, page?.height || 297);
            return renderPageThumb(pdf, pdfIdx, scale, 'image/png', 0.92);
          })
        );
      } finally {
        await pdf.destroy();
      }
    } else {
      renders = await Promise.all(visualIndices.map(visualIdx => renderFocusPageHighRes(pages[visualIdx])));
    }
    buildFocusSlotsFromRenders(visualIndices, renders);
  }, [buildFocusSlotsFromRenders, getExportableActivePages, files, renderFocusPageHighRes]);

  const exportableThumbKey = useMemo(
    () => getExportableActivePages().map((p, i) => `${i}:${p.thumbUrl ? 1 : 0}`).join('|'),
    [getExportableActivePages, visualPages]
  );

  const isModalBlockingOverlay = !!(
    alertConfig ||
    propertiesPage ||
    isFileManagerOpen ||
    contextMenu ||
    processor.isProcessing
  );

  const showTransformOverlay = useMemo(
    () =>
      usesFocusPreview &&
      !isModalBlockingOverlay &&
      hasTransformPreviewChanges(isSizeModified, isMarginModified, margins, {
        isFixedSize,
        baseline: appliedBaseline
      }),
    [usesFocusPreview, isModalBlockingOverlay, isSizeModified, isMarginModified, margins, isFixedSize, appliedBaseline]
  );

  const focusTransformPreview = useMemo(
    () => ({
      targetWidth,
      targetHeight,
      isAutoScale,
      isFixedSize,
      isMirrorMargin,
      margins,
      baseline: appliedBaseline,
      showOverlay: showTransformOverlay
    }),
    [targetWidth, targetHeight, isAutoScale, isFixedSize, isMirrorMargin, margins, appliedBaseline, showTransformOverlay]
  );

  const syncBaselineFromPages = useCallback((pages: ToolboxVisualPageItem[]) => {
    const p = pages.find(x => !x.isDeleted && x.type !== 'blank');
    if (!p?.width || !p?.height) return;
    setAppliedBaseline({
      targetWidth: p.width,
      targetHeight: p.height,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      isFixedSize: false,
      isMirrorMargin: false,
      isAutoScale: true
    });
  }, []);

  const editTargetIndices = useMemo(
    () => (activeTab === 'edit' && targetPages.trim() ? parseRange(targetPages, visualPages.length) : new Set<number>()),
    [activeTab, targetPages, visualPages.length]
  );

  const pageGridPreviewSettings = useMemo(
    () => ({
      splitMode,
      centerBleed,
      showSplitOverlay: activeTab === 'split' && splitMode !== 'none' && isSplitModified,
      editTargetIndices,
      showEditTargetOverlay: activeTab === 'edit' && editTargetIndices.size > 0,
      activeTab,
      showInsertSourceOverlay: false
    }),
    [splitMode, centerBleed, activeTab, editTargetIndices, isSplitModified]
  );

  const insertSourcePreviewSettings = useMemo(
    () => ({
      ...pageGridPreviewSettings,
      showInsertSourceOverlay: mode === 'insert' && activeTab === 'combine'
    }),
    [pageGridPreviewSettings, mode, activeTab]
  );

  const handleAccordionChange = (id: string | null) => {
    setOpenAccordion(id);
    if (id) setActiveTab(id as any);
  };

  const handleTabChange = (tab: any) => {
    setActiveTab(tab);
    setOpenAccordion(tab);
  };

  // [NEW] 원본 파일 개수 계산 (미리보기 파일 제외)
  const originalFiles = useMemo(() => files.filter(f => f.id && !f.id.startsWith('PREVIEW_')), [files]);
  const originalFilesCount = originalFiles.length;

  const handlePageReorder = useCallback((sourceId: string, destId: string, position: 'left' | 'right') => {
    pushHistory();
    setVisualPages(prev => {
      const sourceIdx = prev.findIndex(p => p.id === sourceId);
      const destIdx = prev.findIndex(p => p.id === destId);
      if (sourceIdx === -1 || destIdx === -1) return prev;

      const targetPage = prev[destIdx];
      const targetLogicalGroupId = targetPage.targetFileId || targetPage.sourceFileId || targetPage.fileId;
      const sourcePage = prev[sourceIdx];
      const sourceLogicalGroupId = sourcePage.targetFileId || sourcePage.sourceFileId || sourcePage.fileId;

      const isCrossPane = mode === 'insert' && sourceLogicalGroupId !== targetLogicalGroupId;

      // 다중 선택 시 드래그된 항목이 선택된 항목에 포함되어 있다면 선택된 항목 전체를 이동/복사
      let draggedIndices = [sourceIdx];
      if (selectedIndices.has(sourceIdx)) {
         draggedIndices = Array.from(selectedIndices).sort((a, b) => a - b);
         draggedIndices = draggedIndices.filter(idx => {
            const p = prev[idx];
            return (p.targetFileId || p.sourceFileId || p.fileId) === sourceLogicalGroupId;
         });
      }

      const newPages = [...prev];
      
      // 결정된 삽입 위치: left면 타겟 앞(destIdx), right면 타겟 뒤(destIdx + 1)
      const targetInsertIdx = position === 'left' ? destIdx : destIdx + 1;

      if (isCrossPane) {
        // 복사 (Cross-pane)
        const copiedPages = draggedIndices.map(idx => {
          const original = prev[idx];
          return {
            ...original,
            id: `${original.id}-copy-${Math.random().toString(36).substring(2, 7)}`,
            targetFileId: targetLogicalGroupId
          };
        });
        
        newPages.splice(targetInsertIdx, 0, ...copiedPages);
      } else {
        // 이동 (Same-pane)
        const pagesToMove = draggedIndices.map(idx => prev[idx]);
        
        // 역순으로 제거 (인덱스 밀림 방지)
        for (let i = draggedIndices.length - 1; i >= 0; i--) {
          newPages.splice(draggedIndices[i], 1);
        }
        
        const newDestIdx = newPages.findIndex(p => p.id === destId);
        const finalInsertIdx = position === 'left' ? newDestIdx : newDestIdx + 1;
        newPages.splice(finalInsertIdx, 0, ...pagesToMove);
      }

      return newPages;
    });
    setHasManualChanges(true);
  }, [pushHistory, setVisualPages, selectedIndices, mode]);

  const handleFileReorder = useCallback((sourceIdx: number, destIdx: number) => {
    pushHistory();
    setFiles(prev => {
      const origFiles = prev.filter(f => !f.id.startsWith('PREVIEW_'));
      const previewFiles = prev.filter(f => f.id.startsWith('PREVIEW_'));
      
      const [removed] = origFiles.splice(sourceIdx, 1);
      origFiles.splice(destIdx, 0, removed);
      
      const newFiles = [...origFiles, ...previewFiles];
      
      // Update visualPages based on new original file order
      setVisualPages(prevPages => {
        const fileGroups: Record<string, ToolboxVisualPageItem[]> = {};
        prevPages.forEach(p => {
          const groupId = p.sourceFileId || p.fileId || '';
          if (!fileGroups[groupId]) fileGroups[groupId] = [];
          fileGroups[groupId].push(p);
        });
        
        const nextPages: ToolboxVisualPageItem[] = [];
        origFiles.forEach(f => {
          if (fileGroups[f.id]) {
            nextPages.push(...fileGroups[f.id]);
          }
        });
        // Add any pages that belong to files that somehow aren't in origFiles
        prevPages.forEach(p => {
            const groupId = p.sourceFileId || p.fileId || '';
            if (!origFiles.find(f => f.id === groupId) && !nextPages.includes(p)) {
                nextPages.push(p);
            }
        });

        return nextPages;
      });
      
      return newFiles;
    });
    setHasManualChanges(true);
  }, [pushHistory, setFiles, setVisualPages]);

  const handleQuickInsert = useCallback(() => {
    if (mode !== 'insert' || files.length < 2) return;
    
    const baseFileId = files[0].id;
    const sourcePages = visualPages.filter(p => p.targetFileId !== baseFileId && (p.sourceFileId || p.fileId) !== baseFileId && selectedIndices.has(visualPages.indexOf(p)));
    
    if (sourcePages.length === 0) {
      showAlert("오른쪽 영역에서 삽입할 페이지를 선택해 주세요.");
      return;
    }

    const basePages = visualPages.filter(p => p.targetFileId === baseFileId || (!p.targetFileId && (p.sourceFileId || p.fileId) === baseFileId));
    const lastSelectedBaseIdx = Array.from(selectedIndices)
      .filter(idx => visualPages[idx]?.targetFileId === baseFileId || (!visualPages[idx]?.targetFileId && (visualPages[idx]?.sourceFileId || visualPages[idx]?.fileId) === baseFileId))
      .sort((a, b) => b - a)[0];
    
    const targetIdx = lastSelectedBaseIdx !== undefined 
      ? visualPages.indexOf(visualPages[lastSelectedBaseIdx]) 
      : visualPages.findLastIndex(p => p.targetFileId === baseFileId || (!p.targetFileId && (p.sourceFileId || p.fileId) === baseFileId));

    pushHistory();
    setVisualPages(prev => {
      const next = [...prev];
      // 삽입 시 원본 보존을 위해 새 ID 부여하여 복사본 생성
      const copiedSourcePages = sourcePages.map(p => ({ 
        ...p, 
        id: `${p.id}-copy-${Math.random().toString(36).substring(2, 7)}`,
        targetFileId: baseFileId 
      }));
      
      // Find new target index in the filtered array
      const insertionPoint = next.findIndex(p => p.id === prev[targetIdx]?.id);
      next.splice(insertionPoint + 1, 0, ...copiedSourcePages);
      
      return next;
    });
    setHasManualChanges(true);
    setSelectedIndices(new Set());
  }, [mode, files, visualPages, selectedIndices, pushHistory, setVisualPages]);

  const handleContextMenu = (index: number, e: React.MouseEvent) => {
    setContextMenu({ x: e.clientX, y: e.clientY, index });
  };

  const handleResetAll = useCallback(() => {
    if (files.length === 0 && visualPages.length === 0) return;
    
    // [SECURITY] 실수로 데이터를 날리는 것을 방지하기 위해 커스텀 컨펌 모달 사용
    showAlert(
      "모든 작업 내용과 로드된 파일을 초기화하시겠습니까?",
      () => {
        pushHistory();
        setFiles([]);
        setVisualPages([]);
        setSelectedIndices(new Set());
        setMode(null);
        setSplitMode('none');
        setExtractedPages([]);
        setHasManualChanges(false);
        setIsSizeModified(false);
        setIsMarginModified(false);
        setIsMergeModified(false);
        setCustomFileName('');
        setFirstActionName('');
        // [FIX] 초기화 시 문서 크기 설정을 기본값으로 리셋
        setTargetWidth(0);
        setTargetHeight(0);
        setIsFixedSize(false);
        setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
      },
      "초기화하기"
    );
  }, [files.length, visualPages.length, pushHistory, setFiles, setVisualPages, setSelectedIndices, showAlert]);

  const handleDirectExport = async () => {
    const exportablePages = getExportablePages();
    if (exportablePages.length === 0) return;
    
    let actionName = '편집';
    if (mode !== null) actionName = '병합';
    else if (splitMode !== 'none') actionName = '분할';
    else if (exportablePages.length !== files[0]?.pageCount) actionName = '편집';
    else if (exportablePages.some(p => p.rotation !== 0)) actionName = '회전';
    else if (exportablePages.some(p => p.isDeleted)) actionName = '삭제';
    else if (targetWidth > 0 || targetHeight > 0) actionName = '변환';

    await processor.handleNativeMerge(
      files,
      exportablePages.filter(p => !p.isDeleted),
      {
        targetWidth, targetHeight, isAutoScale, isFixedSize,
        margins, isMirrorMargin,
        isMarginSync
      },
      customFileName || actionName, // [MOD] 커스텀 파일명이 있으면 우선 사용
      true // openFolder: true
    );
    setIsSizeModified(false);
    setIsMarginModified(false);
    setIsMergeModified(false);
  };

  // [NEW] 변경 감지 (Dirty Check): 사용자의 모든 작업(사이즈, 여백, 페이지 이동 등)을 추적
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (isInternalChange.current) return;
    setHasUnsavedChanges(true);
    setLastSavedPath(null);
  }, [files, visualPages, targetWidth, targetHeight, margins, isFixedSize, isMirrorMargin, centerBleed]);

  // [MOD] 페이지 구조 변경(병합·추출 등)만 자동 미리보기 — 사이즈/여백/분할은 확정 버튼으로만 적용
  useEffect(() => {
    if (isFirstMount.current) return;
    if (isInternalChange.current) return;

    if (isMergeModified) {
      const timer = setTimeout(() => {
        if (!processor.isProcessing) {
          handleApplyToPreview(undefined, { applySize: false, applyMargin: false });
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isMergeModified]);

  useEffect(() => {
    if (!usesFocusPreview || exportablePageCount === 0) {
      if (!usesFocusPreview) return;
      setFocusSlots({ front: null, back: null });
      return;
    }

    syncFocusSlotsFromThumbs();

    let cancelled = false;
    (async () => {
      if (!engineReady) return;
      try {
        const pages = getExportableActivePages();
        const start = getFocusPairStart(pages.length, { explicitStart: focusPairStart });
        const buffer = await resolveFocusPreviewBuffer();
        if (cancelled) return;
        await refreshFocusPairOnly(buffer, start);
      } catch (err) {
        console.warn('[Toolbox] Focus preview load failed:', err);
      }
    })();

    return () => { cancelled = true; };
  }, [
    focusPairStart,
    usesFocusPreview,
    exportablePageCount,
    exportableThumbKey,
    engineReady,
    files,
    refreshFocusPairOnly,
    resolveFocusPreviewBuffer,
    syncFocusSlotsFromThumbs,
    getExportableActivePages
  ]);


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
    const roundedVal = Math.round(val * 10) / 10;
    setTargetWidth(roundedVal);

    if (isAutoScale && oldWidth > 0 && targetHeight > 0) {
      const ratio = oldWidth / targetHeight;
      const newHeight = Math.round((roundedVal / ratio) * 10) / 10;
      setTargetHeight(newHeight);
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
    const roundedVal = Math.round(val * 10) / 10;
    setTargetHeight(roundedVal);

    if (isAutoScale && targetWidth > 0 && oldHeight > 0) {
      const ratio = targetWidth / oldHeight;
      const newWidth = Math.round((roundedVal * ratio) * 10) / 10;
      setTargetWidth(newWidth);
    }
  };

  const onMarginChange = (setter: () => void) => {
    setMode(null);
    setSplitMode('none');
    setIsSplitModified(false);
    setIsMergeModified(false);
    setIsMarginModified(true);
    setter();
  };

  const handleAutoScaleChange = (val: boolean) => {
    setIsAutoScale(val);
    setIsSizeModified(true);
  };

  const handleFixedSizeChange = (val: boolean) => {
    onMarginChange(() => {
      setIsFixedSize(val);
      if (val) setIsAutoScale(true);
    });
  };

  const handleMirrorMarginChange = (val: boolean) => {
    onMarginChange(() => setIsMirrorMargin(val));
  };

  const handleSplitModeChange = (mode: 'horizontal' | 'vertical' | 'saddle' | 'none') => {
    setSplitMode(mode);
    if (mode !== 'none') setIsSplitModified(true);
  };

  const handleCenterBleedChange = (val: number) => {
    setCenterBleed(val);
    if (splitMode !== 'none') setIsSplitModified(true);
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

    // [NEW] 파일 개수 체크 강화: 병합은 최소 2개 이상의 파일이 필요함
    if (originalFilesCount < 2) {
      console.log("Merge blocked: originalFilesCount =", originalFilesCount);
      showAlert("병합 작업할 다음 파일을 불러와주세요..");
      return;
    }
    
    setSplitMode('none');
    setIsSplitModified(false);
    setTargetWidth(0);
    setTargetHeight(0);
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
    
    pushHistory();
    let nextPages = [...visualPages];

    if (newMode === 'interleave') {
      // [LOGIC] 파일별로 그룹화하여 1장씩 교차 배치
      const fileGroups: Record<string, ToolboxVisualPageItem[]> = {};
      const origFiles = files.filter(f => !f.id.startsWith('PREVIEW_'));
      origFiles.forEach(f => {
        if (f.id) fileGroups[f.id] = [];
      });
      visualPages.forEach(p => {
        const groupId = p.sourceFileId || p.fileId;
        if (groupId && fileGroups[groupId]) fileGroups[groupId].push(p);
      });

      const maxPages = Math.max(...Object.values(fileGroups).map(g => g.length), 0);
      const interleaved: ToolboxVisualPageItem[] = [];
      
      for (let i = 0; i < maxPages; i++) {
        origFiles.forEach(f => {
          if (f.id && fileGroups[f.id] && fileGroups[f.id][i]) interleaved.push(fileGroups[f.id][i]);
        });
      }
      nextPages = interleaved;
    } else if (newMode === 'insert') {
      // [LOGIC] 파일 삽입 병합: 선택된 페이지 뒤로 다른 파일들을 통째로 삽입
      if (selectedIndices.size === 0) {
        showAlert("끼워 넣을 기준 페이지를 먼저 선택해 주세요.");
        return;
      }
      
      const insertPos = Math.max(...Array.from(selectedIndices));
      const basePage = visualPages[insertPos];
      const baseFileId = basePage?.fileId;
      
      if (!baseFileId) {
        showAlert("기준 파일 정보를 찾을 수 없습니다.");
        return;
      }

      // 1. 기준 파일이 아닌 다른 파일들의 페이지들을 모음
      const otherPages = visualPages.filter(p => (p.sourceFileId || p.fileId) !== baseFileId);
      // 2. 기준 파일의 페이지들만 남김
      const basePages = visualPages.filter(p => (p.sourceFileId || p.fileId) === baseFileId);
      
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
      const origFiles = files.filter(f => !f.id.startsWith('PREVIEW_'));
      origFiles.forEach(f => {
        const filePages = visualPages.filter(p => (p.sourceFileId || p.fileId) === f.id)
          .sort((a, b) => (a.originalPageIndex ?? 0) - (b.originalPageIndex ?? 0));
        standard.push(...filePages);
      });
      nextPages = standard;
    }

    setVisualPages(nextPages);
    setMode(newMode);
    setIsMergeModified(true); // [NEW] 안내창 표시
    setHasManualChanges(true);
  };

  const handleBatchExecution = async (batchMode: 'extract' | 'delete') => {
    const indicesToProcess = parseRange(targetPages, visualPages.length);
    if (indicesToProcess.size === 0) {
      showAlert("처리할 페이지 범위가 올바르지 않거나 선택된 페이지가 없습니다.");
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
    setIsMergeModified(true);
  };

  const handleToggleDeleteAfterExtract = (val: boolean) => {
    setDeleteAfterExtract(val);
    if (val && extractedPages.length > 0) {
      pushHistory();
      setHasManualChanges(true);
      const extractedIds = new Set(extractedPages.map(p => p.id));
      const nextPages = visualPages.filter(p => !extractedIds.has(p.id));
      setVisualPages(nextPages);
    }
  };

  const handleClearDeleted = async () => {
    pushHistory();
    setHasManualChanges(true);
    const nextPages = visualPages.filter(p => !p.isDeleted);
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
  };

  const getActionName = (sourcePages?: ToolboxVisualPageItem[]) => {
    if (sourcePages) return "추출";
    if (splitMode !== 'none') return "분할";
    if (mode !== null) return "병합";
    if (targetWidth > 0 || targetHeight > 0 || Object.values(margins).some(v => v > 0)) return "변환";
    if (visualPages.some(p => p.isDeleted)) return "삭제";
    return "편집";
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
      showAlert("삽입할 기준 페이지를 선택하거나 범위를 입력해주세요.");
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
    setIsMergeModified(true); // [NEW] 변경됨 표시
    setHasManualChanges(true);
    setSelectedIndices(new Set());
  };

  const handleApplyToPreview = async (
    overridePages?: ToolboxVisualPageItem[],
    options?: { applySize?: boolean; applyMargin?: boolean }
  ) => {
    // [NEW] 병합 모드인데 파일이 1개뿐인 경우 미리보기 생략 (불필요한 엔진 호출 방지)
    if (mode !== null && originalFilesCount < 2) {
      console.log("Preview skipped: merge mode active but files < 2");
      return;
    }

    pushHistory();
    setHasManualChanges(true);
    const applySize = options?.applySize === true;
    const applyMargin = options?.applyMargin === true;
    const currentPages = getExportablePages(overridePages || visualPages); 
    const currentAction = getActionName(currentPages);
    if (!firstActionName) setFirstActionName(currentAction); 

    const poolPages = mode === 'insert' 
      ? visualPages.filter(p => p.targetFileId !== files[0]?.id && (p.sourceFileId || p.fileId) !== files[0]?.id)
      : [];

    const finalTW = applySize ? targetWidth : 0;
    const finalTH = applySize ? targetHeight : 0;
    const finalMargins = applyMargin
      ? margins
      : { top: 0, bottom: 0, left: 0, right: 0 };

    const result = await processor.executeMerge(
      files, currentPages, true, finalTW, finalTH, isAutoScale, finalMargins, isFixedSize, isMirrorMargin, centerBleed
    );
    if (result && typeof result === 'object' && result.file) {
      const resultFile = result.file;
      
      try {
        const buffer = await resultFile.arrayBuffer();
        lastPreviewBufferRef.current = buffer.slice(0);
        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        const previewMode = getToolboxPreviewMode(activeTab, mode !== null);
        
        const activePages = currentPages.filter(p => !p.isDeleted);
        const countChanged = pdf.numPages !== activePages.length;
        const pairStart = getFocusPairStart(pdf.numPages, {
          explicitStart: focusPairStart,
          selectedIndices
        });
        setFocusPairStart(pairStart);

        const fileId = `PREVIEW_${Date.now()}`;
        const newFiles = [...files, { 
          file: resultFile, 
          id: fileId, 
          path: result.path,
          pageCount: pdf.numPages, 
          rotation: 0 
        }];
        setFiles(newFiles);

        if (previewMode === 'focus') {
          const allDims = await Promise.all(
            Array.from({ length: pdf.numPages }, (_, i) => getPageDimensions(pdf, i))
          );
          const focusIndices = getFocusPairIndices(pdf.numPages, pairStart);
          const focusRenders = await Promise.all(
            focusIndices.map(i => {
              const dim = allDims[i];
              const scale = computeFocusRenderScale(dim.width, dim.height);
              return renderPageThumb(pdf, i, scale, 'image/png', 0.92);
            })
          );
          buildFocusSlotsFromRenders(focusIndices, focusRenders);
          processor.setProgress(100);

          if (countChanged) {
            const newPages = allDims.map((dim, i) => ({
              id: `${fileId}-${i}`,
              type: 'page' as const,
              fileId,
              sourceFileId: activePages[i]?.sourceFileId || activePages[i]?.fileId,
              originalPageIndex: i,
              displayPageIndex: activePages[i]?.displayPageIndex ?? activePages[i]?.originalPageIndex,
              rotation: 0,
              isDeleted: false,
              thumbUrl: focusIndices.includes(i)
                ? focusRenders[focusIndices.indexOf(i)]?.thumbUrl
                : activePages[i]?.thumbUrl,
              aspectRatio: dim.aspectRatio,
              width: dim.width,
              height: dim.height,
              fileName: resultFile.name,
              isSourceLandscape: activePages[i]?.isSourceLandscape
            }));
            setVisualPages([...newPages, ...poolPages]);
            if (newPages.length > 0) {
              setTargetWidth(newPages[0].width || 0);
              setTargetHeight(newPages[0].height || 0);
            }
          } else {
            let resIdx = 0;
            const updatedPages = currentPages.map(p => {
              if (p.isDeleted) return p;
              const dim = allDims[resIdx];
              const thumb = focusIndices.includes(resIdx)
                ? focusRenders[focusIndices.indexOf(resIdx)]?.thumbUrl
                : p.thumbUrl;
              const next = {
                ...p,
                fileId,
                originalPageIndex: resIdx,
                aspectRatio: dim.aspectRatio,
                width: dim.width,
                height: dim.height,
                isSourceLandscape: p.isSourceLandscape,
                fileName: `${Math.round(dim.width)}x${Math.round(dim.height)} mm`,
                ...(thumb ? { thumbUrl: thumb } : {})
              };
              resIdx++;
              return next;
            });
            setVisualPages([...updatedPages, ...poolPages]);
            if (updatedPages.length > 0) {
              setTargetWidth(updatedPages.find(p => !p.isDeleted)?.width || 0);
              setTargetHeight(updatedPages.find(p => !p.isDeleted)?.height || 0);
            }
          }
        } else if (countChanged) {
           const renderPromises = Array.from({ length: pdf.numPages }).map(async (_, i) => {
             const rendered = await renderPageThumb(pdf, i, THUMB_SCALE);
             return {
               id: `${fileId}-${i}`,
               type: 'page' as const,
               fileId: fileId,
               sourceFileId: activePages[i]?.sourceFileId || activePages[i]?.fileId,
               originalPageIndex: i,
               displayPageIndex: activePages[i]?.displayPageIndex ?? activePages[i]?.originalPageIndex,
               rotation: 0,
               isDeleted: false,
               thumbUrl: rendered.thumbUrl,
               aspectRatio: rendered.aspectRatio,
               width: rendered.width,
               height: rendered.height,
               fileName: resultFile.name,
               isSourceLandscape: activePages[i]?.isSourceLandscape
             };
           });

           const CHUNK_SIZE = 12;
           const newPagesResults: any[] = [];
           for (let i = 0; i < renderPromises.length; i += CHUNK_SIZE) {
             const chunk = await Promise.all(renderPromises.slice(i, i + CHUNK_SIZE));
             newPagesResults.push(...chunk);
             processor.setProgress(Math.round(((i + chunk.length) / pdf.numPages) * 100));
           }

           const newPages = newPagesResults.filter((p): p is ToolboxVisualPageItem => p !== null);
           setVisualPages([...newPages, ...poolPages]);
           processor.setProgress(100);
           if (newPages.length > 0) {
             setTargetWidth(newPages[0].width || 0);
             setTargetHeight(newPages[0].height || 0);
           }
        } else {
          const activeOriginalPages = currentPages.filter(p => !p.isDeleted);
          
          const renderPromises = activeOriginalPages.map(async (origPage, resultIdx) => {
            const rendered = await renderPageThumb(pdf, resultIdx, THUMB_SCALE);
            return {
              ...origPage,
              fileId: fileId,
              originalPageIndex: resultIdx, 
              thumbUrl: rendered.thumbUrl,
              aspectRatio: rendered.aspectRatio,
              width: rendered.width,
              height: rendered.height,
              isSourceLandscape: origPage.isSourceLandscape,
              fileName: `${Math.round(rendered.width)}x${Math.round(rendered.height)} mm`
            };
          });

          const CHUNK_SIZE = 12;
          const renderedPagesResults: any[] = [];
          for (let i = 0; i < renderPromises.length; i += CHUNK_SIZE) {
            const chunk = await Promise.all(renderPromises.slice(i, i + CHUNK_SIZE));
            renderedPagesResults.push(...chunk);
            processor.setProgress(Math.round(((i + chunk.length) / renderPromises.length) * 100));
          }

          let resIdx = 0;
          const updatedPages = currentPages.map(p => {
            if (p.isDeleted) return p;
            return renderedPagesResults[resIdx++] || p;
          });

          setVisualPages([...updatedPages, ...poolPages]);
          
          if (updatedPages.length > 0) {
            setTargetWidth(updatedPages[0].width || 0);
            setTargetHeight(updatedPages[0].height || 0);
          }
        }

        if (applyMargin) {
          setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
          setIsMarginModified(false);
        }
        if (applySize) {
          setIsSizeModified(false);
        }
        setIsMergeModified(false);

        if (applySize || applyMargin) {
          const dim = await getPageDimensions(pdf, 0);
          setAppliedBaseline({
            targetWidth: dim.width,
            targetHeight: dim.height,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            isFixedSize,
            isMirrorMargin,
            isAutoScale
          });
        }

        await pdf.destroy();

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

  const handleConfirmSizeApply = async () => {
    if (!isSizeModified || processor.isProcessing) return;
    await handleApplyToPreview(undefined, { applySize: true, applyMargin: false });
  };

  const handleConfirmMarginApply = async () => {
    if (processor.isProcessing) return;
    if (!isMarginModified && !Object.values(margins).some(v => v !== 0)) return;
    await handleApplyToPreview(undefined, { applySize: false, applyMargin: true });
  };

  const handleConfirmSplitApply = async () => {
    if (splitMode === 'none' || processor.isProcessing) return;
    pushHistory();
    setHasManualChanges(true);
    const nextPages = visualPages.map(p =>
      p.isDeleted ? p : { ...p, split: splitMode, centerBleed }
    );
    setVisualPages(nextPages);
    setIsSplitModified(false);
    await handleApplyToPreview(nextPages, { applySize: false, applyMargin: false });
  };

  const handleFinalSave = async () => {
    // [NEW] 변경사항이 없고 이미 저장된 경로가 있다면 저장 건너뛰기
    if (!hasUnsavedChanges && lastSavedPath) {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        const res = await electronAPI.readFileBuffer(lastSavedPath);
        if (res.success) {
          const finalFile = new File([res.buffer], lastSavedPath.split(/[\\\/]/).pop()!, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: lastSavedPath });
          onFileLoad(finalFile, false);
          onClose();
          return;
        }
      }
    }

    const exportablePages = getExportablePages();
    const finalAction = customFileName || firstActionName || getActionName();
    
    // [FIX] 현재 설정된 여백과 사이즈만 적용 (미리보기로 이미 반영된 것은 제외됨)
    const finalTW = isSizeModified ? targetWidth : 0;
    const finalTH = isSizeModified ? targetHeight : 0;
    const finalMargins = isMarginModified ? margins : { top: 0, bottom: 0, left: 0, right: 0 };

    const result = await processor.executeMerge(files, exportablePages, false, finalTW, finalTH, isAutoScale, finalMargins, isFixedSize, isMirrorMargin, centerBleed, undefined, finalAction, false, false);
    
    if (result && result.path) {
      isInternalChange.current = true;
      setLastSavedPath(result.path);
      setHasUnsavedChanges(false);
      setIsSizeModified(false);
      setIsMarginModified(false);
      setIsMergeModified(false);
      setTimeout(() => { isInternalChange.current = false; }, 100);

      // [NEW] Seamless Export: 저장 완료 즉시 메인 창으로 넘기고 닫기
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        const res = await electronAPI.readFileBuffer(result.path);
        if (res.success) {
          const finalFile = new File([res.buffer], result.path.split(/[\\\/]/).pop()!, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: result.path });
          onFileLoad(finalFile, false);
          onClose();
        }
      }
    }
  };

  const handleRemoveFile = (fileId: string) => {
    pushHistory();
    const nextFiles = files.filter(f => f.id !== fileId);
    const originalFiles = nextFiles.filter(f => !f.id.startsWith('PREVIEW_'));
    
    if (originalFiles.length === 0) {
      // 모든 원본 파일이 삭제된 경우 전체 초기화
      setFiles([]);
      setVisualPages([]);
      setSelectedIndices(new Set());
      setMode(null);
      setSplitMode('none');
      setHasManualChanges(false);
      setCustomFileName('');
      setExtractedPages([]);
    } else {
      setFiles(nextFiles);
      // 미리보기 상태여도 원본 파일이 삭제되면 해당 파일의 페이지들을 작업 영역에서 제거
      // 만약 PREVIEW 상태라면 원본 페이지들로 복구하여 정합성 유지
      setVisualPages(prev => {
        const isPreviewActive = prev.some(p => p.fileId?.startsWith('PREVIEW_'));
        if (isPreviewActive) {
          // 미리보기 중이면 원본 페이지들로 복구 (삭제된 파일 제외)
          const restored: ToolboxVisualPageItem[] = [];
          originalFiles.forEach(f => {
            const filePages = prev.filter(p => (p.sourceFileId || p.fileId) === f.id)
              .sort((a, b) => (a.originalPageIndex ?? 0) - (b.originalPageIndex ?? 0));
            restored.push(...filePages);
          });
          return restored;
        }
        return prev.filter(p => p.fileId !== fileId);
      });
      setSelectedIndices(new Set());
    }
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
      const isPdf = file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const buffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
        for (let i = 0; i < pageCount; i++) {
          const page = await pdf.getPage(i + 1);
          const viewport = page.getViewport({ scale: 0.4 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d', { alpha: true });
          if (!context) continue;
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: context, viewport, intent: 'print' } as any).promise;
          const thumbUrl = canvas.toDataURL('image/webp', 0.6);
          const aspectRatio = viewport.width / viewport.height;
          setVisualPages(prev => prev.map(p => 
            (p.fileId === fileId && p.originalPageIndex === i) ? { ...p, thumbUrl, aspectRatio } : p
          ));
        }
      } else {
        // 이미지 파일 썸네일 생성
        const img = new Image();
        img.src = URL.createObjectURL(file);
        await new Promise(resolve => img.onload = resolve);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const scale = 400 / Math.max(img.width, img.height);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const thumbUrl = canvas.toDataURL('image/webp', 0.7);
          setVisualPages(prev => prev.map(p => 
            (p.fileId === fileId) ? { ...p, thumbUrl, aspectRatio: img.width / img.height } : p
          ));
        }
      }
    } catch (err) { console.error(err); }
  };

  const handleFileChange = async (e: any, manualFiles?: File[], forcedPath?: string) => {
    const inputFilesArray = manualFiles || (e?.target?.files ? Array.from(e.target.files) as File[] : []);
    if (inputFilesArray.length === 0) return;

    processor.setIsProcessing(true);
    
    for (let file of inputFilesArray) {
      const fileId = Math.random().toString(36).substring(2, 9);
      try {
        const isPdf = file.name.toLowerCase().endsWith('.pdf');
        const newPages: ToolboxVisualPageItem[] = [];
        
        let wasNormalized = !!forcedPath;
        let currentPath = forcedPath || (file as any).path;
        let pdfBuffer = null;

        if (isPdf && currentPath && !wasNormalized) {
          // [1차 방어] 백엔드 분석기를 통한 정규화 판단
          processor.setStatusMessage("파일 분석 중...");
          processor.setProgress(10);
          
          try {
            const check = await (window as any).electronAPI.checkPdf(currentPath);
            if (check.success && (check.hasRotation || check.hasWarnings || check.needsRepair)) {
              processor.setStatusMessage("문서 분석 및 정규화 중...");
              const normResult = await (window as any).electronAPI.normalizePdfStandalone({ filePath: currentPath });
              
              if (normResult.success && normResult.outputPath) {
                currentPath = normResult.outputPath;
                wasNormalized = true;
                const readRes = await (window as any).electronAPI.readFileBuffer(currentPath);
                if (readRes.success && readRes.buffer) {
                  pdfBuffer = readRes.buffer;
                  file = new File([pdfBuffer], file.name, { type: 'application/pdf' });
                  (file as any).path = currentPath;
                }
              }
            }
          } catch (normErr) {
            console.warn("[Normalizer] 1차 정규화 실패:", normErr);
          }
        }

        if (isPdf) {
          const buffer = pdfBuffer || await file.arrayBuffer();
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pdfPages = pdf.getPages();
          
          // [2차 방어: DOUBLE-GUARD]
          // 백엔드가 놓친 회전을 프론트엔드가 잡았다면 즉시 정규화 루프로 재진입
          const needsForceNormalization = pdfPages.some(p => p.getRotation().angle !== 0);
          
          if (needsForceNormalization && !wasNormalized) {
            console.log("[Utility-Guard] Rotation detected in pdf-lib, forcing self-healing...");
            processor.setStatusMessage("회전 감지: 정밀 정규화 강제 실행 중...");
            const forceRes = await (window as any).electronAPI.normalizePdfStandalone({ filePath: currentPath });
            if (forceRes.success && forceRes.outputPath) {
              // 수동 파일 리스트와 새 경로를 넘겨 재귀 호출
              handleFileChange(null, [file], forceRes.outputPath);
              return;
            }
          }

            pdfPages.forEach((page, j) => {
              const rotation = page.getRotation().angle;
              const mediaBox = page.getMediaBox();
              
              // [CRITICAL] 사용자가 보는 시각적 규격을 정확히 추출
              // 정규화가 완료된 상태라면 rotation은 0이지만, 혹시 모를 상황에 대비해 뷰포트 계산은 유지합니다.
              const isRotated = rotation === 90 || rotation === 270;
              const vWidth = isRotated ? mediaBox.height : mediaBox.width;
              const vHeight = isRotated ? mediaBox.width : mediaBox.height;

              newPages.push({
                id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
                type: 'page', 
                fileId: fileId, 
                sourceFileId: fileId,
                originalPageIndex: j, 
                displayPageIndex: j, 
                rotation: 0, 
                baseRotation: 0, // 정규화 로직이 강화되었으므로 로드 후에는 항상 0도 상태(Clean) 유지
                isDeleted: false, 
                fileName: file.name,
                width: Math.round(vWidth * 25.4 / 72),
                height: Math.round(vHeight * 25.4 / 72),
                // [CRITICAL] 최초 로딩 시 시각적 방향을 확정. 이후 미리보기/저장을 거쳐도 절대 변경되지 않음.
                isSourceLandscape: vWidth > vHeight
              });
            });

            // [FIX] 파일 목록이 비어있었던 경우(=처음 파일 추가) 에만 크기를 새 파일 첫 페이지 기준으로 갱신
            // 이미 다른 파일이 있는 경우 기존 크기 설정 유지
            if (files.length === 0 && newPages.length > 0) {
              setTargetWidth(newPages[0].width || 0);
              setTargetHeight(newPages[0].height || 0);
              setIsSizeModified(false);
              setIsFixedSize(false);
            }
          } else {
            // 이미지 파일 처리
            const img = new Image();
            img.src = URL.createObjectURL(file);
            await new Promise((resolve, reject) => {
              img.onload = resolve;
              img.onerror = reject;
            });
            const w = Math.round(img.width * 72 / 96 * 25.4 / 72);
            const h = Math.round(img.height * 72 / 96 * 25.4 / 72);
            newPages.push({
              id: `${fileId}-0-${Math.random().toString(36).substring(2, 5)}`,
              type: 'page', 
              fileId: fileId, 
              sourceFileId: fileId,
              originalPageIndex: 0, 
              displayPageIndex: 0, 
              rotation: 0, 
              baseRotation: 0,
              isDeleted: false, 
              fileName: file.name,
              width: w,
              height: h
            });

            if (files.length === 0) {
              setTargetWidth(w);
              setTargetHeight(h);
              setIsSizeModified(false);
              setIsFixedSize(false);
            }
          }

          const newFile: ToolboxFileItem = { 
            file, 
            id: fileId, 
            path: currentPath, // 정규화된 경로 저장
            pageCount: newPages.length, 
            rotation: 0 
          };
          addFile(newFile, newPages);
          if (files.length === 0) {
            syncBaselineFromPages(newPages);
          }
          generateThumbnails(file, fileId, newPages.length);
        } catch (err) { console.error(err); }
      }
      processor.setIsProcessing(false);
      processor.setStatusMessage("");
      processor.setProgress(0);
    if (e?.target && 'value' in e.target) e.target.value = '';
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
        <div onMouseDown={handleDragStart} className={`w-full ${isStandalone ? '' : 'cursor-move active:cursor-grabbing'}`} style={isStandalone ? { WebkitAppRegion: 'drag' } as any : {}}>
          <ToolboxHeader 
            activeTab={activeTab} setActiveTab={handleTabChange} 
            onClose={onClose}
            onMinimize={() => (window as any).electronAPI?.minimize()}
            gridColumns={gridColumns} setGridColumns={setGridColumns}
            onSelectAll={handleSelectAll} onSelectOdd={handleSelectOdd} onSelectEven={handleSelectEven} onClearSelection={handleClearSelection}
            onUndo={handleUndo} hasUndo={hasUndo}
            onAddFile={() => fileInputRef.current?.click()}
            files={files.filter(f => !f.id.startsWith('PREVIEW_'))}
            onRemoveFile={handleRemoveFile}
            onOpenFileManager={() => setIsFileManagerOpen(true)}
            onReset={handleResetAll}
          />
        </div>
        <div className="flex-1 flex overflow-hidden">
          <ToolboxSidebar 
            openAccordion={openAccordion} setOpenAccordion={handleAccordionChange}
            mode={mode} setMode={setMode} handleApplyMergeMode={handleApplyMergeMode}
            originalFilesCount={originalFilesCount}
            showAlert={showAlert} 
            splitMode={splitMode} setSplitMode={handleSplitModeChange} centerBleed={centerBleed} setCenterBleed={handleCenterBleedChange}
            isSplitModified={isSplitModified} onConfirmSplitApply={handleConfirmSplitApply}
            targetPages={targetPages} setTargetPages={onTargetPagesChange}
            handleBatchExecution={handleBatchExecution} insertCount={insertCount} setInsertCount={setInsertCount} handleInsertBlank={handleInsertBlank}
            handleClearDeleted={handleClearDeleted} hasDeletedPages={visualPages.some(p => p.isDeleted)}
            deleteAfterExtract={deleteAfterExtract}
            handleToggleDeleteAfterExtract={handleToggleDeleteAfterExtract}
            targetWidth={targetWidth} setTargetWidth={handleWidthChange} targetHeight={targetHeight} setTargetHeight={handleHeightChange}
            isAutoScale={isAutoScale} setIsAutoScale={handleAutoScaleChange}
            margins={margins} setMargins={(val) => onMarginChange(() => setMargins(val))}
            isMarginSync={isMarginSync} setIsMarginSync={setIsMarginSync}
            isMirrorMargin={isMirrorMargin} setIsMirrorMargin={handleMirrorMarginChange}
            isFixedSize={isFixedSize} setIsFixedSize={handleFixedSizeChange}
            isSizeModified={isSizeModified} isMarginModified={isMarginModified}
            onConfirmSizeApply={handleConfirmSizeApply} onConfirmMarginApply={handleConfirmMarginApply}
            handleFinalSave={handleFinalSave}
            customFileName={customFileName} setCustomFileName={setCustomFileName} 
            isProcessing={processor.isProcessing} statusMessage={processor.statusMessage} progress={processor.progress}
            onAddFile={() => fileInputRef.current?.click()} 
            selectedIndices={selectedIndices} visualPages={visualPages}
            isMixedOrientation={isMixedOrientation}
          />
          
          <div className="flex-1 flex overflow-hidden">
            {/* Left Workspace: Original/Remaining */}
            <div className={`flex-1 flex flex-col border-r border-white/5 transition-all duration-500 ${extractedPages.length > 0 ? 'w-1/2' : 'w-full'}`}>
              <div className="bg-zinc-950/50 px-5 h-14 flex items-center justify-between border-b border-white/5">
                <span className="text-[13px] font-black text-zinc-400 uppercase tracking-tight flex items-center">
                  <div className="w-2.5 h-2.5 bg-blue-500 rounded-full mr-2.5 shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                  {activeTab === 'split' && extractedPages.length > 0 
                    ? '분할 전 원본 영역' 
                    : (extractedPages.length > 0 ? '남은 페이지 작업 영역' : '원본 작업 영역')} 
                  <span className="ml-2 text-zinc-600 font-bold text-[11px]">({visualPages.length} 페이지)</span>
                </span>
                <div className="flex items-center gap-2">
                  {(hasManualChanges || mode !== null) && (
                    <button
                      onClick={handleDirectExport}
                      className="flex items-center space-x-2.5 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-[12px] font-black text-white rounded-xl shadow-xl shadow-emerald-900/30 border border-emerald-400/30 transition-all active:scale-95 group/export animate-in fade-in slide-in-from-right-4 duration-500"
                      title="현재 편집 상태를 즉시 파일로 저장"
                    >
                      <Download size={14} />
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
              {usesFocusPreview ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  <ToolboxFocusPreview
                    front={focusSlots.front}
                    back={focusSlots.back}
                    pairStart={focusPairStart}
                    pageCount={exportablePageCount}
                    onPrevPair={() => setFocusPairStart(s => Math.max(0, s - 2))}
                    onNextPair={() => setFocusPairStart(s => Math.min(Math.max(0, exportablePageCount - 2), s + 2))}
                    transformPreview={focusTransformPreview}
                  />
                  <ToolboxPageGrid
                    variant="strip"
                    pages={(mode === 'insert' && activeTab === 'combine') ? visualPages.filter(p => p.targetFileId === files[0]?.id || (!p.targetFileId && (p.sourceFileId || p.fileId) === files[0]?.id)) : visualPages}
                    selectedIndices={selectedIndices}
                    onToggleSelect={(idx, multi) => {
                      toggleSelect(idx, multi);
                      setFocusPairStart(getFocusPairStart(exportablePageCount, { selectedIndices: new Set([idx]) }));
                    }}
                    onRotate={rotatePage}
                    onDelete={deletePage}
                    onReorder={handlePageReorder}
                    onContextMenu={handleContextMenu}
                    aspectRatio={isMixedOrientation ? 0 : (targetWidth && targetHeight ? targetWidth / targetHeight : 0.707)}
                    onUploadClick={() => fileInputRef.current?.click()}
                    gridColumns={gridColumns}
                    previewSettings={pageGridPreviewSettings}
                  />
                </div>
              ) : (
              <ToolboxPageGrid 
                pages={(mode === 'insert' && activeTab === 'combine') ? visualPages.filter(p => p.targetFileId === files[0]?.id || (!p.targetFileId && (p.sourceFileId || p.fileId) === files[0]?.id)) : visualPages}
                selectedIndices={(mode === 'insert' && activeTab === 'combine') 
                  ? new Set(Array.from(selectedIndices).filter(idx => visualPages[idx]?.targetFileId === files[0]?.id || (!visualPages[idx]?.targetFileId && (visualPages[idx]?.sourceFileId || visualPages[idx]?.fileId) === files[0]?.id)).map(idx => visualPages.filter(p => p.targetFileId === files[0]?.id || (!p.targetFileId && (p.sourceFileId || p.fileId) === files[0]?.id)).indexOf(visualPages[idx])))
                  : selectedIndices}
                onToggleSelect={(idx, multi) => {
                  if (mode === 'insert' && activeTab === 'combine') {
                    const actualIdx = visualPages.indexOf(visualPages.filter(p => p.targetFileId === files[0]?.id || (!p.targetFileId && (p.sourceFileId || p.fileId) === files[0]?.id))[idx]);
                    toggleSelect(actualIdx, multi);
                  } else {
                    toggleSelect(idx, multi);
                  }
                }}
                onRotate={rotatePage}
                onDelete={deletePage}
                onReorder={handlePageReorder}
                onContextMenu={handleContextMenu}
                aspectRatio={isMixedOrientation ? 0 : (targetWidth && targetHeight ? targetWidth / targetHeight : 0.707)}
                onUploadClick={() => fileInputRef.current?.click()}
                gridColumns={mode === 'insert' || extractedPages.length > 0 ? 4 : gridColumns}
                previewSettings={pageGridPreviewSettings}
              />
              )}
            </div>

            {/* Right Workspace: Extracted Result or Insert Source (Dual View) */}
            {((extractedPages.length > 0 && (activeTab === 'split' || activeTab === 'edit')) || (mode === 'insert' && activeTab === 'combine')) && (
              <div className="flex-1 flex flex-col bg-zinc-950/30 animate-in slide-in-from-right-4 duration-500 border-l border-white/10">
                <div className="bg-blue-600/10 px-5 h-14 flex items-center justify-between border-b border-blue-500/20">
                  <span className="text-[13px] font-black text-blue-400 uppercase tracking-tight flex items-center">
                    <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full mr-2.5 shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                    {mode === 'insert' ? '삽입할 소스 문서' : (activeTab === 'split' ? '분할 결과물 미리보기' : '추출 결과물')} 
                    <span className="ml-2 text-blue-500/50 font-bold text-[11px]">
                      ({mode === 'insert' ? visualPages.filter(p => p.targetFileId !== files[0]?.id && (p.sourceFileId || p.fileId) !== files[0]?.id).length : extractedPages.length} 페이지)
                    </span>
                  </span>
                  <div className="flex space-x-2">
                    {mode === 'insert' && activeTab === 'combine' ? (
                      <button 
                        onClick={handleQuickInsert}
                        className="flex items-center space-x-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-[12px] font-black text-white rounded-xl shadow-xl shadow-emerald-900/30 border border-emerald-400/30 transition-all active:scale-95 group/insert"
                      >
                        <Plus size={14} />
                        <span>왼쪽으로 삽입</span>
                      </button>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                </div>
                <ToolboxPageGrid 
                  pages={mode === 'insert' ? visualPages.filter(p => p.targetFileId !== files[0]?.id && (p.sourceFileId || p.fileId) !== (files[0]?.id || '')) : extractedPages}
                  selectedIndices={mode === 'insert' 
                    ? new Set(Array.from(selectedIndices).filter(idx => visualPages[idx]?.targetFileId !== files[0]?.id && (visualPages[idx]?.sourceFileId || visualPages[idx]?.fileId) !== files[0]?.id).map(idx => visualPages.filter(p => p.targetFileId !== files[0]?.id && (p.sourceFileId || p.fileId) !== files[0]?.id).indexOf(visualPages[idx])))
                    : new Set()}
                  onToggleSelect={(idx, multi) => {
                    if (mode === 'insert') {
                      const sourcePages = visualPages.filter(p => p.targetFileId !== files[0]?.id && (p.sourceFileId || p.fileId) !== files[0]?.id);
                      const actualIdx = visualPages.indexOf(sourcePages[idx]);
                      toggleSelect(actualIdx, multi);
                    }
                  }}
                  onRotate={() => {}}
                  onDelete={() => {}}
                  onReorder={() => {}}
                  onContextMenu={() => {}}
                  aspectRatio={isMixedOrientation ? 0 : (targetWidth && targetHeight ? targetWidth / targetHeight : 0.707)}
                  onUploadClick={() => fileInputRef.current?.click()}
                  gridColumns={4}
                  previewSettings={insertSourcePreviewSettings}
                />
              </div>
            )}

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
      </div>

      {propertiesPage && (
        <ToolboxPropertiesModal 
          page={propertiesPage}
          onClose={() => setPropertiesPage(null)}
        />
      )}

      {isFileManagerOpen && (
        <ToolboxFileManagementModal
          files={files.filter(f => !f.id.startsWith('PREVIEW_'))}
          onClose={() => setIsFileManagerOpen(false)}
          onReorder={handleFileReorder}
          onRemoveFile={handleRemoveFile}
        />
      )}

      {/* [NEW] Premium Alert/Confirm Modal */}
      <ToolboxAlertModal 
        message={alertConfig?.message || ''} 
        onClose={() => setAlertConfig(null)} 
        onConfirm={alertConfig?.onConfirm}
        confirmLabel={alertConfig?.confirmLabel}
      />
    </div>
  </div>
  <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".pdf,.jpg,.jpeg,.png,.bmp,.webp" multiple />
</>
);

  if (isStandalone) return content;
  return createPortal(<><Backdrop />{content}</>, document.body);
}
