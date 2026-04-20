import React, { useState, useRef, useEffect } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { initPdfEngine } from '../App';

// Types & Utils
import { PdfMergeModalProps, FileItem, VisualPageItem, MergeMode } from './pdf/types';
import { formatRangeDisplay, parseRange } from './pdf/utils';

// Sub-components
import { PdfUtilityHeader } from './pdf/PdfUtilityHeader';
import { PdfUtilitySidebar } from './pdf/PdfUtilitySidebar';
import { PdfPageGrid } from './pdf/PdfPageGrid';
import { PdfProcessingOverlay } from './pdf/PdfProcessingOverlay';
import { ExportConfirmModal } from './pdf/ExportConfirmModal';

export type MergeTarget = 'reload' | 'send' | 'save';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

export const PdfMergeModal: React.FC<PdfMergeModalProps> = ({ onClose, onFileLoad, initialTab }) => {
  // --- States ---
  const [files, setFiles] = useState<FileItem[]>([]);
  const [visualPages, setVisualPages] = useState<VisualPageItem[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [showSelectMenu, setShowSelectMenu] = useState(false);
  const selectMenuRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | null>(initialTab || null);
  const [splitMode, setSplitMode] = useState<'horizontal' | 'vertical' | 'saddle' | 'none'>('none');
  const [centerBleed, setCenterBleed] = useState(0);
  const [targetPages, setTargetPages] = useState('');
  const [insertCount, setInsertCount] = useState(1);
  const [insertPos, setInsertPos] = useState<'before' | 'after'>('after');
  const [extractRange, setExtractRange] = useState('');
  const [deleteRange, setDeleteRange] = useState('');
  const [batchMode, setBatchMode] = useState<'extract' | 'delete'>('extract');
  const [undoStack, setUndoStack] = useState<{ visualPages: VisualPageItem[], files: FileItem[] }[]>([]);
  
  const [mode, setMode] = useState<MergeMode>('merge');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [layoutMode, setLayoutMode] = useState<'default' | 'horizontal' | 'vertical'>('vertical');
  
  const [targetWidth, setTargetWidth] = useState<number>(0);
  const [targetHeight, setTargetHeight] = useState<number>(0);
  const [isAutoScale, setIsAutoScale] = useState<boolean>(true);
  const [margins, setMargins] = useState({ top: 0, bottom: 0, left: 0, right: 0 });
  const [isMarginSync, setIsMarginSync] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [docAspectRatio, setDocAspectRatio] = useState<number>(0.707);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [showExportDeleteConfirm, setShowExportDeleteConfirm] = useState<{ show: boolean, indices: Set<number>, preConfirm?: boolean } | null>(null);
  const [openAccordion, setOpenAccordion] = useState<string | null>(initialTab || null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [engineReady, setEngineReady] = useState(false);

  // --- Effects ---

  // [NEW] Ensure PDF Engine is initialized with correct worker paths
  useEffect(() => {
    initPdfEngine()
      .then(() => setEngineReady(true))
      .catch(err => {
        console.error("PDF Engine init failed in modal:", err);
        // Fallback or retry logic can go here
      });
  }, []);

  // [SMART SYNC] Auto-populate ranges based on selection
  useEffect(() => {
    if (selectedIndices.size > 0) {
      const sortedList = Array.from(selectedIndices).map((i: number) => i + 1).sort((a: number, b: number) => a - b);
      const rangeStr = formatRangeDisplay(sortedList);
      if (batchMode === 'extract') setExtractRange(rangeStr);
      else setDeleteRange(rangeStr);
      setTargetPages(rangeStr);
    } else {
      setExtractRange("");
      setDeleteRange("");
      setTargetPages("");
    }
  }, [selectedIndices, batchMode]);

  const pushHistory = () => {
    setUndoStack((prev: { visualPages: VisualPageItem[], files: FileItem[] }[]) => [...prev.slice(-19), {
      visualPages: [...visualPages],
      files: [...files]
    }]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const { visualPages: prevPages, files: prevFiles } = undoStack[undoStack.length - 1];
    setVisualPages(prevPages);
    setFiles(prevFiles);
    setUndoStack((prev: { visualPages: VisualPageItem[], files: FileItem[] }[]) => prev.slice(0, -1));
    setSelectedIndices(new Set());
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (e.key === 'Delete' && selectedIndices.size > 0) {
        e.preventDefault();
        pushHistory();
        setVisualPages((prev: VisualPageItem[]) => prev.filter((_: VisualPageItem, i: number) => !selectedIndices.has(i)));
        setSelectedIndices(new Set());
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [selectedIndices, visualPages, undoStack]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (selectMenuRef.current && !selectMenuRef.current.contains(event.target as Node)) {
        setShowSelectMenu(false);
      }
    };
    if (showSelectMenu) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSelectMenu]);

  // Thumbnail rendering effect
  useEffect(() => {
    if (!engineReady) return; // Wait for engine
    const unrendered = visualPages.filter((p: VisualPageItem) => p.type === 'page' && !p.thumbUrl);
    if (unrendered.length === 0) return;

    let isAborted = false;
    const renderNext = async () => {
      const groupedByFile = unrendered.reduce((acc: Record<string, VisualPageItem[]>, item: VisualPageItem) => {
        if (!item.fileId) return acc;
        if (!acc[item.fileId]) acc[item.fileId] = [];
        acc[item.fileId].push(item);
        return acc;
      }, {} as Record<string, VisualPageItem[]>);

      for (const [fileId, items] of Object.entries(groupedByFile)) {
        if (isAborted) break;
        const fileItem = files.find((f: FileItem) => f.id === fileId);
        if (!fileItem) continue;

        const electronAPI = (window as any).electronAPI;
        try {
          let buffer: ArrayBuffer;
          if (electronAPI && fileItem.path) {
            const res = await electronAPI.readFileBuffer(fileItem.path);
            if (res.success) buffer = res.buffer;
            else buffer = await fileItem.file.arrayBuffer();
          } else {
            buffer = await fileItem.file.arrayBuffer();
          }
          const pdf = await pdfjs.getDocument({ data: buffer }).promise;
          for (const item of items as VisualPageItem[]) {
            if (isAborted) break;
            try {
              const page = await pdf.getPage((item.originalPageIndex || 0) + 1);
              const viewport = page.getViewport({ scale: 0.3 });
              const canvas = document.createElement('canvas');
              canvas.width = viewport.width; canvas.height = viewport.height;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                await page.render({ canvasContext: ctx, viewport }).promise;
                const thumbUrl = canvas.toDataURL('image/jpeg', 0.7);
                 if (viewport.width > 0 && viewport.height > 0) setDocAspectRatio(viewport.width / viewport.height);
                setVisualPages((prev: VisualPageItem[]) => prev.map((p: VisualPageItem) => p.id === item.id ? { ...p, thumbUrl } : p));
              }
            } catch (err) { console.error(`Thumb error`, err); }
          }
          await pdf.destroy();
        } catch (e) { console.error("Thumb render error", e); }
      }
    };
    renderNext();
    return () => { isAborted = true; };
  }, [visualPages.map((p: VisualPageItem) => p.id).join(','), files.map((f: FileItem) => f.id).join(','), engineReady]);

  // --- Handlers ---

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement> | { target: { files: FileList } }) => {
    const inputFiles = e.target.files;
    if (inputFiles && inputFiles.length > 0) {
      setIsProcessing(true);
      setStatusMessage('파일 정보 읽는 중...');
      const newFiles: FileItem[] = [];
      const newVisualItems: VisualPageItem[] = [];
      const inputFilesArray = Array.from(inputFiles);

      for (const file of inputFilesArray) {
        const fileId = Math.random().toString(36).substring(2, 9);
        try {
          const electronAPI = (window as any).electronAPI;
          let workingBuffer: ArrayBuffer;
          let workingPath = (file as any).path;

          // [NEW] PDF 정규화 파이프라인 통합 (회전 메타데이터 중화)
          if (electronAPI && workingPath) {
            setStatusMessage(`파일 분석 중: ${file.name}`);
            const checkRes = await electronAPI.checkPdf(workingPath);
            if (checkRes.success && (checkRes.hasRotation || checkRes.needsRepair)) {
              setStatusMessage(`메타데이터 정규화 중: ${file.name}`);
              const normRes = await electronAPI.normalizePdfStandalone({ filePath: workingPath });
              if (normRes.success && normRes.outputPath) {
                workingPath = normRes.outputPath;
                // [RE-SYNC] 정규화된 결과물을 다시 스캔하여 메타데이터 정보를 0으로 초기화
                const reCheck = await electronAPI.checkPdf(workingPath);
                if (reCheck.success) {
                  console.log(`[Utility-Purge] Metadata cleaned for: ${file.name}`);
                }
              }
            }
            const readRes = await electronAPI.readFileBuffer(workingPath);
            if (readRes.success) {
              workingBuffer = readRes.buffer;
            } else {
              workingBuffer = await file.arrayBuffer();
            }
          } else {
            workingBuffer = await file.arrayBuffer();
          }

          const pdf = await PDFDocument.load(workingBuffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();
          // [STRICT] 정규화된 경로는 이미 0도이므로 rotation: 0으로 강제 설정
          newFiles.push({ file, id: fileId, pageCount, rotation: 0, path: workingPath });
          for (let j = 0; j < pageCount; j++) {
            newVisualItems.push({
              id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
              type: 'page', fileId: fileId, originalPageIndex: j, rotation: 0, split: 'none', isDeleted: false, fileName: file.name
            });
          }
        } catch (err) {
          console.warn("Load error", err);
          newFiles.push({ file, id: fileId, pageCount: undefined, rotation: 0 });
        }
      }

      let insertIdx = files.length;
      if (selectedIndices.size > 0) {
        const lastIdx = Array.from(selectedIndices).sort((a, b) => b - a)[0];
        const lastFileId = visualPages[lastIdx]?.fileId;
        if (lastFileId) {
          const fIdx = files.findIndex(f => f.id === lastFileId);
          if (fIdx !== -1) insertIdx = fIdx + 1;
        }
      }

      const updatedFiles = [...files];
      updatedFiles.splice(insertIdx, 0, ...newFiles);
      
      // [MOD] 새 파일 로드 시 이전 히스토리는 지우고 새 시작점으로 설정
      setUndoStack([]);
      setFiles(updatedFiles);
      
      const combinedPages = [...visualPages, ...newVisualItems];
      const orderedPages: VisualPageItem[] = [];
      updatedFiles.forEach((f: FileItem) => {
        orderedPages.push(...combinedPages.filter((p: VisualPageItem) => p.fileId === f.id));
      });
      orderedPages.push(...combinedPages.filter((p: VisualPageItem) => !p.fileId));
      setVisualPages(orderedPages);

      setIsProcessing(false);
      setStatusMessage('');
    }
    if ('value' in e.target) (e.target as any).value = '';
  };

  const removeFile = (id: string) => {
    pushHistory(); // [FIX] 파일 삭제 전 히스토리 기록
    setFiles((prev: FileItem[]) => prev.filter((f: FileItem) => f.id !== id));
    setVisualPages((prev: VisualPageItem[]) => prev.filter((p: VisualPageItem) => p.fileId !== id));
    setSelectedIndices(new Set());
  };

  const handleReset = () => {
    if (!resetConfirm) { setResetConfirm(true); return; }
    setUndoStack([]); // [MOD] 초기화 시 히스토리도 함께 비움 (이전 작업으로 되돌리기 방지)
    setFiles([]); setVisualPages([]); setSelectedIndices(new Set());
    setExtractRange(''); setDeleteRange(''); setTargetPages('');
    setInsertCount(1); setStatusMessage(''); setProgress(0); setResetConfirm(false);
  };

  const handleApplyMergeMode = (newMode: MergeMode) => {
    pushHistory();
    setMode(newMode);

    let nextPages: VisualPageItem[] = [...visualPages];

    if (newMode === 'merge') {
      // 단순 병합: 파일 순서와 각 파일 내의 원래 페이지 인덱스 순서대로 정렬
      const ordered: VisualPageItem[] = [];
      files.forEach(f => {
        const filePages = visualPages
          .filter(p => p.fileId === f.id)
          .sort((a, b) => (a.originalPageIndex || 0) - (b.originalPageIndex || 0));
        ordered.push(...filePages);
      });
      // 파일에 속하지 않은 페이지(빈 페이지 등)는 뒤로
      const rest = visualPages.filter(p => !p.fileId);
      nextPages = [...ordered, ...rest];
    } else if (newMode === 'interleave') {
      // 교차 병합: 각 파일에서 1페이지씩 교대로 배치
      const fileIds = files.map(f => f.id);
      const groups = fileIds.map(id => visualPages.filter(p => p.fileId === id).sort((a, b) => (a.originalPageIndex || 0) - (b.originalPageIndex || 0)));
      
      const ordered: VisualPageItem[] = [];
      const maxLength = Math.max(...groups.map(g => g.length));
      
      for (let i = 0; i < maxLength; i++) {
        groups.forEach(group => {
          if (group[i]) ordered.push(group[i]);
        });
      }
      const rest = visualPages.filter(p => !p.fileId);
      nextPages = [...ordered, ...rest];
    } else if (newMode === 'reverse') {
      // 역순 정렬: 현재 상태의 순서를 완전히 뒤집음
      nextPages = [...visualPages].reverse();
    } else if (newMode === 'shuffle') {
      // 페이지 셔플: 무작위 섞기
      nextPages = [...visualPages].sort(() => Math.random() - 0.5);
    }

    setVisualPages(nextPages);
    setSelectedIndices(new Set());
  };

  const handleMerge = async (target: MergeTarget = 'reload', nextPagesSource?: VisualPageItem[]) => {
    if (files.length === 0) return;
    
    // [MOD] 작업 내역이 없더라도 파일이 여러개거나 빈페이지가 있다면 '병합'으로 간주하여 허용
    const isMergeAction = files.length > 1 || visualPages.some(p => p.type === 'blank');
    if (target !== 'reload' && undoStack.length === 0 && !isMergeAction) {
      alert("작업 내역이 없습니다.\n편집 작업이 필요 없는 경우, 메인 화면에서 직접 원본 파일을 불러와 사용해 주세요.");
      return;
    }

    if (target === 'reload') pushHistory();
    const targetPages = nextPagesSource || visualPages;
    setIsProcessing(true); setStatusMessage('PDF 처리 중...'); setProgress(10);

    const getOutputFilename = () => {
      const originalName = files[0]?.file?.name?.replace(/\.[^/.]+$/, "") || "ezimpo_result";
      return `${originalName}_유틸적용.pdf`;
    };
    const outputName = getOutputFilename();

    try {
      const electronAPI = (window as any).electronAPI;
      const processSequence = targetPages.filter(p => !p.isDeleted).map(p => {
        const f = files.find(f => f.id === p.fileId);
        return {
          type: p.type,
          path: f ? (f.path || (f.file as any).path) : undefined,
          pageIndex: p.originalPageIndex, rotation: p.rotation, split: p.split
        };
      });

      if (electronAPI) {
        electronAPI.onMergeProgress((data: any) => { setStatusMessage(data.status); setProgress(data.progress); });
        
        let targetPath = undefined;
        let shouldOpenFolder = false;

        // [LOGIC] 저장 경로 결정
        if (target === 'save' && files[0] && (files[0].file as any).path) {
          const fullPath = (files[0].file as any).path;
          const dir = fullPath.substring(0, fullPath.lastIndexOf('\\') + 1 || fullPath.lastIndexOf('/') + 1);
          targetPath = dir + outputName;
          shouldOpenFolder = true;
        }

        const result = await electronAPI.mergePdfsNative({
          sequence: processSequence, 
          targetPath, 
          openFolder: shouldOpenFolder,
          centerBleed, targetWidth, targetHeight, isAutoScale, 
          marginTop: margins.top, marginBottom: margins.bottom, 
          marginLeft: margins.left, marginRight: margins.right
        });
        if (!result.success) throw new Error(result.error);

        if (target === 'reload') {
          const res = await electronAPI.readFileBuffer(result.path);
          if (!res.success) throw new Error("File read failed.");
          const buffer = res.buffer;
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();
          const fileId = Math.random().toString(36).substring(2, 9);
          const newFileObj = new File([buffer], outputName, { type: 'application/pdf' });
          Object.defineProperty(newFileObj, 'path', { value: result.path });

          setFiles([{ file: newFileObj, id: fileId, pageCount, rotation: 0, path: result.path }]);
          setVisualPages(Array.from({ length: pageCount }, (_, j) => ({
            id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
            type: 'page', fileId: fileId, originalPageIndex: j, rotation: 0, split: 'none', isDeleted: false, fileName: outputName
          })));
          setSelectedIndices(new Set()); setUndoStack([]); setTargetWidth(0); setTargetHeight(0); 
          setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
          setProgress(100); setTimeout(() => { setIsProcessing(false); setStatusMessage(''); }, 500);
        } else if (target === 'send') {
          // [SEND] 임포즈 전송: 모달 닫기 및 메인 파일 로드
          const res = await electronAPI.readFileBuffer(result.path);
          if (res.success) {
            const finalFile = new File([res.buffer], outputName, { type: 'application/pdf' });
            Object.defineProperty(finalFile, 'path', { value: result.path });
            onFileLoad(finalFile, false, undefined, result.path);
          }
          setIsProcessing(false); setProgress(0); setStatusMessage('');
          onClose();
        } else if (target === 'save') {
           // [SAVE] 파일만 저장: 모달 유지, 처리만 완료
           setProgress(100);
           setTimeout(() => { 
             setIsProcessing(false); 
             setStatusMessage('저장이 완료되었습니다.'); 
             setTimeout(() => setStatusMessage(''), 2000);
           }, 800);
        }
      }
    } catch (error: any) {
      console.error(error); setStatusMessage('오류: ' + (error.message || '알 수 없는 오류')); setIsProcessing(false);
    }
  };

  const handleSplitExecution = async () => {
    if (selectedIndices.size === 0) return;
    const nextPages = visualPages.map((p: VisualPageItem, i: number) => selectedIndices.has(i) ? { ...p, split: splitMode, centerBleed: centerBleed } : p);
    setVisualPages(nextPages); setSelectedIndices(new Set());
    await handleMerge('reload', nextPages);
  };

  const handleBatchExecution = async () => {
    pushHistory();
    const indicesToProcess = new Set<number>();
    const rangeText = batchMode === 'extract' ? extractRange : deleteRange;
    if (rangeText.trim()) {
      rangeText.split(',').forEach((p: string) => {
        if (p.includes('-')) {
          const [start, end] = p.split('-').map((s: string) => parseInt(s.trim()));
          if (!isNaN(start) && !isNaN(end)) for (let i = Math.min(start, end); i <= Math.max(start, end); i++) indicesToProcess.add(i - 1);
        } else {
          const val = parseInt(p.trim());
          if (!isNaN(val)) indicesToProcess.add(val - 1);
        }
      });
    } else selectedIndices.forEach((idx: number) => indicesToProcess.add(idx));

    if (indicesToProcess.size === 0) return;
    let nextPages: VisualPageItem[];
    if (batchMode === 'extract') nextPages = Array.from(indicesToProcess).sort((a: number, b: number) => a - b).map((idx: number) => ({ ...visualPages[idx] }));
    else nextPages = visualPages.filter((_: VisualPageItem, i: number) => !indicesToProcess.has(i));

    setVisualPages(nextPages); setSelectedIndices(new Set());
    await handleMerge('reload', nextPages);
  };

  const handleInsertBlank = () => {
    pushHistory();
    let indicesToInsert = new Set<number>();
    if (targetPages.trim()) {
      targetPages.split(',').forEach((p: string) => {
        if (p.includes('-')) {
          const [start, end] = p.split('-').map((s: string) => parseInt(s.trim()));
          if (!isNaN(start) && !isNaN(end)) for (let i = Math.min(start, end); i <= Math.max(start, end); i++) indicesToInsert.add(i - 1);
        } else {
          const val = parseInt(p.trim());
          if (!isNaN(val)) indicesToInsert.add(val - 1);
        }
      });
    } else indicesToInsert = selectedIndices;

    let nextPages = [...visualPages];
    Array.from(indicesToInsert).sort((a: number, b: number) => b - a).forEach((idx: number) => {
      for (let n = 0; n < insertCount; n++) {
        nextPages.splice(insertPos === 'after' ? idx + 1 : idx, 0, { id: `blank-${Math.random().toString(36).substring(2, 9)}`, type: 'blank', rotation: 0, isDeleted: false });
      }
    });
    setVisualPages(nextPages); setSelectedIndices(new Set());
  };

  const handleQuickInsertBlank = () => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    const nextPages = [...visualPages];
    // 인덱스 변화를 피하기 위해 뒤에서부터 삽입
    Array.from(selectedIndices).sort((a, b) => b - a).forEach(idx => {
      nextPages.splice(idx + 1, 0, { 
        id: `blank-${Math.random().toString(36).substring(2, 9)}`, 
        type: 'blank', rotation: 0, isDeleted: false 
      });
    });
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
  };

  const handleQuickDelete = () => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i)));
    setSelectedIndices(new Set());
  };

  const handleQuickRotate = () => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    setVisualPages(prev => prev.map((p, i) => 
      selectedIndices.has(i) ? { ...p, rotation: (p.rotation + 90) % 360 } : p
    ));
  };

  const handleExportSelected = async (shouldDelete: boolean, indices: Set<number>) => {
    setIsProcessing(true); setStatusMessage("선택한 페이지를 새 PDF로 저장 중...");
    try {
      const exportDoc = await PDFDocument.create();
      const fileDocs: { [key: string]: PDFDocument } = {};
      const uniqueFileIds = new Set(Array.from(indices).map(idx => visualPages[idx].fileId).filter(id => !!id));
      for (const fId of Array.from(uniqueFileIds)) {
        const fileItem = files.find(f => f.id === fId);
        if (fileItem && electronAPI) {
          const res = await electronAPI.readFileBuffer(fileItem.path || (fileItem.file as any).path);
          if (res.success) {
            fileDocs[fId!] = await PDFDocument.load(res.buffer, { ignoreEncryption: true });
          } else {
            const arrayBuffer = await fileItem.file.arrayBuffer();
            fileDocs[fId!] = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
          }
        }
      }
      for (const idx of Array.from(indices).sort((a, b) => a - b)) {
        const item = visualPages[idx];
        if (item.type === 'page' && item.fileId && fileDocs[item.fileId]) {
          const [copiedPage] = await exportDoc.copyPages(fileDocs[item.fileId], [item.originalPageIndex!]);
          copiedPage.setRotation(degrees(item.rotation));
          exportDoc.addPage(copiedPage);
        } else if (item.type === 'blank') exportDoc.addPage();
      }
      const pdfBytes = await exportDoc.save();
      const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url;
      link.download = `exported_pages_${new Date().getTime()}.pdf`; link.click();
      setIsProcessing(false);
      if (shouldDelete) {
        pushHistory();
        setVisualPages((prev: VisualPageItem[]) => prev.filter((_: VisualPageItem, i: number) => !indices.has(i)));
        setSelectedIndices(new Set());
      }
      setShowExportDeleteConfirm(null);
    } catch (err) { console.error(err); setIsProcessing(false); alert("추출 중 오류가 발생했습니다."); }
  };

  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); if (e.dataTransfer.files?.length > 0) handleFileChange({ target: { files: e.dataTransfer.files } }); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xl animate-in fade-in duration-300" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      <div className="bg-zinc-900 w-full max-w-[1500px] h-[92vh] rounded-[2.5rem] shadow-2xl border border-zinc-800/50 flex flex-col overflow-hidden relative">
        <PdfUtilityHeader files={files} onRemoveFile={removeFile} onReset={handleReset} onClose={onClose} resetConfirm={resetConfirm} />
        <div className="flex-1 flex overflow-hidden">
          <PdfUtilitySidebar 
            files={files} fileInputRef={fileInputRef} openAccordion={openAccordion} setOpenAccordion={setOpenAccordion} activeTab={activeTab} setActiveTab={setActiveTab}
            mode={mode} setMode={setMode} handleApplyMergeMode={handleApplyMergeMode} handleMerge={(t) => { handleMerge(t); }} splitMode={splitMode} setSplitMode={setSplitMode} centerBleed={centerBleed} setCenterBleed={setCenterBleed}
            handleSplitExecution={handleSplitExecution} selectedIndices={selectedIndices} pushHistory={pushHistory} setVisualPages={setVisualPages} setSelectedIndices={setSelectedIndices}
            batchMode={batchMode} setBatchMode={setBatchMode} extractRange={extractRange} setExtractRange={setExtractRange} deleteRange={deleteRange} setDeleteRange={setDeleteRange}
            handleBatchExecution={batchMode === 'extract' ? () => {
              const indices = parseRange(extractRange, visualPages.length);
              if (indices.size === 0) {
                alert("추출할 페이지를 선택하거나 범위를 입력해주세요.");
                return;
              }
              setShowExportDeleteConfirm({ show: true, indices, preConfirm: true });
            } : handleBatchExecution}
            targetWidth={targetWidth} setTargetWidth={setTargetWidth} targetHeight={targetHeight} setTargetHeight={setTargetHeight} isAutoScale={isAutoScale} setIsAutoScale={setIsAutoScale}
            margins={margins} setMargins={setMargins} isMarginSync={isMarginSync} setIsMarginSync={setIsMarginSync}
            insertPos={insertPos} setInsertPos={setInsertPos} insertCount={insertCount} setInsertCount={setInsertCount} 
            handleInsertBlank={handleInsertBlank} onClose={onClose}
          />
          <PdfPageGrid 
            visualPages={visualPages} files={files} selectedIndices={selectedIndices} setSelectedIndices={setSelectedIndices} showSelectMenu={showSelectMenu} setShowSelectMenu={setShowSelectMenu} 
            selectMenuRef={selectMenuRef} handleUndo={handleUndo} undoStackLength={undoStack.length} layoutMode={layoutMode} setLayoutMode={setLayoutMode} viewMode={viewMode} setViewMode={setViewMode} 
            fileInputRef={fileInputRef} docAspectRatio={docAspectRatio} splitMode={splitMode} centerBleed={centerBleed}
            handleQuickInsertBlank={handleQuickInsertBlank} handleQuickDelete={handleQuickDelete} handleQuickRotate={handleQuickRotate}
          />
        </div>
        <PdfProcessingOverlay isProcessing={isProcessing} progress={progress} statusMessage={statusMessage} />
        <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".pdf" multiple />
      </div>

      {showExportDeleteConfirm?.show && (
        <ExportConfirmModal 
          show={showExportDeleteConfirm.show} indicesSize={showExportDeleteConfirm.indices.size} 
          handleExportSelected={handleExportSelected} indices={showExportDeleteConfirm.indices} onClose={() => setShowExportDeleteConfirm(null)} 
        />
      )}
    </div>
  );
};

export default PdfMergeModal;
