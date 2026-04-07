import React, { useState, useRef } from 'react';
import { X, FilePlus, ArrowRight, ArrowDown, Shuffle, RotateCw, Trash2, FileText, Check, AlertTriangle, Loader2, GripVertical, PlusSquare, Columns, Rows, FolderOpen, ExternalLink, CheckCircle2, Scissors, Square, MousePointer2, Layers, Zap, Download, ChevronUp, ChevronDown, BookOpen, Maximize } from 'lucide-react';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { useSettings } from '../state/AppContext';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

interface PdfMergeModalProps {
  onClose: () => void;
  onFileLoad: (file: File, isReplacement: boolean) => void;
  initialTab?: 'combine' | 'split' | 'edit';
}

type MergeMode = 'merge' | 'interleave' | 'reverse' | 'shuffle';

interface FileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
}

interface VisualPageItem {
  id: string;
  type: 'page' | 'blank';
  fileId?: string;
  originalPageIndex?: number; // 0-indexed
  rotation: number;
  isDeleted: boolean;
  split?: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed?: number;
  thumbUrl?: string;
  fileName?: string;
}

export const PdfMergeModal: React.FC<PdfMergeModalProps> = ({ onClose, onFileLoad, initialTab = 'combine' }) => {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [visualPages, setVisualPages] = useState<VisualPageItem[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit'>(initialTab);
  const [splitMode, setSplitMode] = useState<'horizontal' | 'vertical' | 'saddle'>('horizontal');
  const [centerBleed, setCenterBleed] = useState(0);
  const [targetPages, setTargetPages] = useState('');
  const [insertCount, setInsertCount] = useState(1);
  const [insertPos, setInsertPos] = useState<'before' | 'after'>('after');
  const [extractRange, setExtractRange] = useState('');
  const [deleteRange, setDeleteRange] = useState('');
  const [repeatMode, setRepeatMode] = useState<'none' | 'front' | 'back'>('none');
  const [insertBlankPage, setInsertBlankPage] = useState(false);
  const [blankPageCount, setBlankPageCount] = useState(1);
  const [layoutMode, setLayoutMode] = useState<'default' | 'horizontal' | 'vertical'>('default');
  const [mode, setMode] = useState<MergeMode>('merge');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');

  const [targetWidth, setTargetWidth] = useState<number>(0);
  const [targetHeight, setTargetHeight] = useState<number>(0);
  const [isAutoScale, setIsAutoScale] = useState<boolean>(true);
  const [globalMargin, setGlobalMargin] = useState<number>(0);
  const [originalDir, setOriginalDir] = useState<string | null>(null); // [NEW] Track original folder

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [docAspectRatio, setDocAspectRatio] = React.useState<number>(0.707);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [isBatchApplying, setIsBatchApplying] = useState(false);
  const [batchMode, setBatchMode] = useState<'extract' | 'delete'>('extract');
  const [undoStack, setUndoStack] = useState<{ visualPages: VisualPageItem[], files: FileItem[] }[]>([]);
  const [showExportDeleteConfirm, setShowExportDeleteConfirm] = useState<{show: boolean, indices: Set<number>, preConfirm?: boolean} | null>(null);
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  // [SMART SYNC] Auto-populate ranges based on selection
  React.useEffect(() => {
    if (selectedIndices.size > 0) {
      const sortedList = Array.from(selectedIndices).map(i => i + 1).sort((a,b) => a-b);
      const rangeStr = formatRangeDisplay(sortedList);
      
      if (batchMode === 'extract') setExtractRange(rangeStr);
      else setDeleteRange(rangeStr);
      
      setTargetPages(rangeStr);
    } else {
      // Clear when no selection
      setExtractRange("");
      setDeleteRange("");
      setTargetPages("");
    }
  }, [selectedIndices, batchMode]);

  // [UNDO SYSTEM] Push current state to undo stack
  const pushHistory = () => {
    setUndoStack(prev => [...prev.slice(-19), { 
      visualPages: [...visualPages], 
      files: [...files] 
    }]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const { visualPages: prevPages, files: prevFiles } = undoStack[undoStack.length - 1];
    setVisualPages(prevPages);
    setFiles(prevFiles);
    setUndoStack(prev => prev.slice(0, -1));
    setSelectedIndices(new Set());
  };

  // [KEYBOARD SHORTCUTS] Delete for removal, Ctrl+Z for Undo
  React.useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in input/textarea
      const activeTag = (document.activeElement as HTMLElement)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      if (e.key === 'Delete' && selectedIndices.size > 0) {
        e.preventDefault();
        pushHistory();
        setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i)));
        setSelectedIndices(new Set());
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [selectedIndices, visualPages, undoStack]);

  // Helper to format ranges "[1,2,3,7,8]" -> "1-3, 8"
  const formatRangeDisplay = (nums: number[]): string => {
    if (nums.length === 0) return "";
    const sorted = [...nums].sort((a, b) => a - b);
    const result: string[] = [];
    let start = sorted[0];
    let end = start;

    for (let i = 1; i <= sorted.length; i++) {
      if (i < sorted.length && sorted[i] === end + 1) {
        end = sorted[i];
      } else {
        if (start === end) result.push(start.toString());
        else result.push(`${start}-${end}`);
        if (i < sorted.length) {
          start = sorted[i];
          end = start;
        }
      }
    }
    return result.join(", ");
  };

  // Helper to parse page ranges "1, 3-5"
  const parseRange = (rangeStr: string, max: number): Set<number> => {
    const result = new Set<number>();
    if (!rangeStr.trim()) return result;
    const parts = rangeStr.split(',');
    for (const part of parts) {
      const p = part.trim();
      if (p.includes('-')) {
        const [start, end] = p.split('-').map(n => parseInt(n.trim()));
        if (!isNaN(start) && !isNaN(end)) {
          for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
            if (i >= 1 && i <= max) result.add(i - 1);
          }
        }
      } else {
        const n = parseInt(p);
        if (!isNaN(n) && n >= 1 && n <= max) result.add(n - 1);
      }
    }
    return result;
  };

  // [EXPORT SELECTED] focused export
    const applyBatchActions = async () => {
      if (batchMode === 'extract') {
        const indices = getIndicesToProcess('extract');
        if (indices.size === 0) {
          alert("저장할 페이지를 선택하거나 범위를 입력해주세요.");
          return;
        }
        // Open Pre-Confirm Dialog
        setShowExportDeleteConfirm({ show: true, indices, preConfirm: true });
        return;
      }

      setIsBatchApplying(true);
      pushHistory();
      let nextPages = [...visualPages];

      if (deleteRange.trim()) {
        const pagePositions = nextPages.map((p, i) => p.type === 'page' ? i : -1).filter(i => i !== -1);
        const deleteIndices = parseRange(deleteRange, pagePositions.length);
        
        const absoluteDeleteIndices = new Set<number>();
        deleteIndices.forEach(relIdx => absoluteDeleteIndices.add(pagePositions[relIdx]));
        
        nextPages = nextPages.filter((_, i) => !absoluteDeleteIndices.has(i));
      }

      setVisualPages(nextPages);
      setIsBatchApplying(false);
      setSelectedIndices(new Set());
    };

    const getIndicesToProcess = (targetMode: 'extract' | 'delete') => {
      let indices = new Set(selectedIndices);
      const rangeVal = targetMode === 'extract' ? extractRange : deleteRange;
      if (rangeVal.trim()) {
        const pagePositions = visualPages.map((p, i) => p.type === 'page' ? i : -1).filter(i => i !== -1);
        const rangeIndices = parseRange(rangeVal, pagePositions.length);
        rangeIndices.forEach(relIdx => indices.add(pagePositions[relIdx]));
      }
      return indices;
    };

    // Refactored Export Handler to accept the "Should Delete" decision
    const handleExportSelected = async (shouldDelete: boolean, indices?: Set<number>) => {
      const indicesToExport = indices || getIndicesToProcess('extract');
      if (indicesToExport.size === 0) return;

      setIsProcessing(true);
      setStatusMessage("선택한 페이지를 새 PDF로 저장 중...");
      
      try {
        const exportDoc = await PDFDocument.create();
        const fileDocs: { [key: string]: PDFDocument } = {};

        const uniqueFileIds = new Set(Array.from(indicesToExport).map(idx => visualPages[idx].fileId).filter(id => !!id));
        for (const fId of Array.from(uniqueFileIds)) {
          const fileItem = files.find(f => f.id === fId);
          if (fileItem) {
            const arrayBuffer = await fileItem.file.arrayBuffer();
            fileDocs[fId!] = await PDFDocument.load(arrayBuffer);
          }
        }

        for (const idx of Array.from(indicesToExport).sort((a,b) => a-b)) {
          const item = visualPages[idx];
          if (item.type === 'page' && item.fileId && fileDocs[item.fileId]) {
            const [copiedPage] = await exportDoc.copyPages(fileDocs[item.fileId], [item.originalPageIndex!]);
            copiedPage.setRotation(degrees(item.rotation));
            exportDoc.addPage(copiedPage);
          } else if (item.type === 'blank') {
            exportDoc.addPage();
          }
        }

        const pdfBytes = await exportDoc.save();
        const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `exported_pages_${new Date().getTime()}.pdf`;
        link.click();
        
        setIsProcessing(false);

        if (shouldDelete) {
          pushHistory();
          setVisualPages(prev => prev.filter((_, i) => !indicesToExport.has(i)));
          setSelectedIndices(new Set());
        }
        
        setShowExportDeleteConfirm(null);
      } catch (err) {
        console.error(err);
        setIsProcessing(false);
        alert("추출 중 오류가 발생했습니다.");
      }
    };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setIsProcessing(true);
      setStatusMessage('파일 정보 읽는 중...');

      const newFiles: FileItem[] = [];
      const newVisualItems: VisualPageItem[] = [];
      const inputFiles = Array.from(e.target.files);

      for (const file of inputFiles) {
        let pageCount = 0;
        const fileId = Math.random().toString(36).substring(2, 9);
        
        try {
          const buffer = await file.arrayBuffer();
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          pageCount = pdf.getPageCount();
          newFiles.push({ file, id: fileId, pageCount, rotation: 0 });
          
          for (let j = 0; j < pageCount; j++) {
            newVisualItems.push({
              id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
              type: 'page',
              fileId: fileId,
              originalPageIndex: j,
              rotation: 0,
              split: 'none',
              isDeleted: false,
              fileName: file.name
            });
          }
        } catch (err) {
          console.warn("Failed to load page count", err);
          newFiles.push({ file, id: fileId, pageCount: undefined, rotation: 0 });
        }
      }

      let insertIdx = files.length;
      if (selectedIndices.size > 0) {
        const lastIdx = Array.from(selectedIndices).sort((a,b) => b-a)[0];
        const lastFileId = visualPages[lastIdx]?.fileId;
        if (lastFileId) {
          const fIdx = files.findIndex(f => f.id === lastFileId);
          if (fIdx !== -1) insertIdx = fIdx + 1;
        }
      }

      const updatedFiles = [...files];
      updatedFiles.splice(insertIdx, 0, ...newFiles);
      setFiles(updatedFiles);

      syncPagesByFileOrder(updatedFiles, [...visualPages, ...newVisualItems]);
      
      setIsProcessing(false);
      setStatusMessage('');
    }
    e.target.value = '';
  };

  const syncPagesByFileOrder = (orderedFiles: FileItem[], allPages: VisualPageItem[]) => {
    const newPages: VisualPageItem[] = [];
    orderedFiles.forEach(f => {
      const pCount = allPages.filter(p => p.fileId === f.id);
      newPages.push(...pCount);
    });
    const blanks = allPages.filter(p => !p.fileId);
    setVisualPages([...newPages, ...blanks]);
  };

  const reorderFilesAndSyncPages = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= files.length) return;
    const newFiles = [...files];
    const [moved] = newFiles.splice(fromIdx, 1);
    newFiles.splice(toIdx, 0, moved);
    setFiles(newFiles);
    
    const combinedPages: VisualPageItem[] = [];
    newFiles.forEach(f => {
      combinedPages.push(...visualPages.filter(p => p.fileId === f.id));
    });
    
    const anyBlanks = visualPages.filter(p => p.type === 'blank');
    setVisualPages([...combinedPages, ...anyBlanks]);
  };

  React.useEffect(() => {
    const unrendered = visualPages.filter(p => p.type === 'page' && !p.thumbUrl);
    if (unrendered.length === 0) return;

    let isAborted = false;
    const renderNext = async () => {
      const groupedByFile = unrendered.reduce((acc, item) => {
        if (!item.fileId) return acc;
        if (!acc[item.fileId]) acc[item.fileId] = [];
        acc[item.fileId].push(item);
        return acc;
      }, {} as Record<string, typeof visualPages[0][]>);

      for (const [fileId, items] of Object.entries(groupedByFile)) {
        if (isAborted) break;
        
        const fileItem = files.find(f => f.id === fileId);
        if (!fileItem) continue;

        try {
          const buffer = await fileItem.file.arrayBuffer();
          const pdf = await pdfjs.getDocument({ data: buffer }).promise;
          
          for (const item of items) {
            if (isAborted) break;
            try {
              const page = await pdf.getPage((item.originalPageIndex || 0) + 1);
              const viewport = page.getViewport({ scale: 0.3 });
              const canvas = document.createElement('canvas');
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              const ctx = canvas.getContext('2d');
              
              if (ctx) {
                await page.render({ canvasContext: ctx, viewport }).promise;
                const thumbUrl = canvas.toDataURL('image/jpeg', 0.7);
                
                // [NEW] Update global aspect ratio from first successful render
                if (viewport.width > 0 && viewport.height > 0) {
                  setDocAspectRatio(viewport.width / viewport.height);
                }

                setVisualPages(prev => prev.map(p => 
                  p.id === item.id ? { ...p, thumbUrl } : p
                ));
              }
            } catch (err) {
              console.error(`Page ${item.originalPageIndex} thumb error`, err);
            }
          }
          await pdf.destroy();
        } catch (e) {
          console.error("Thumb render error for file", e);
        }
      }
    };

    renderNext();
    return () => { isAborted = true; };
  }, [visualPages.map(p => p.id).join(','), files.map(f => f.id).join(',')]);

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
    setVisualPages(prev => prev.filter(p => p.fileId !== id));
    setSelectedIndices(new Set());
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileChange({ target: { files: e.dataTransfer.files } } as any);
    }
  };

  const handleReset = () => {
    setFiles([]);
    setVisualPages([]);
    setSelectedIndices(new Set());
    setRepeatMode('none');
    setInsertBlankPage(false);
    setBlankPageCount(1);
    setLayoutMode('default');
    setExtractRange('');
    setDeleteRange('');
    setTargetPages('');
    setInsertCount(1);
    setInsertPos('after');
    setStatusMessage('');
    setProgress(0);
    setResetConfirm(false);
  };

  const handleMerge = async (shouldLoad: boolean) => {
    if (files.length === 0) return;

    if (shouldLoad) pushHistory(); // Save state before baking new preview/apply

    setIsProcessing(true);
    setStatusMessage('PDF 처리 중...');
    setProgress(10);

    const getOutputFilename = () => {
      const firstFile = files[0];
      const originalName = firstFile?.file?.name?.replace(/\.[^/.]+$/, "") || "ezimpo_result";
      return `${originalName}_편집됨.pdf`;
    };

    const outputName = getOutputFilename();

    try {
      const electronAPI = (window as any).electronAPI;

      const processSequence = visualPages
        .filter(p => !p.isDeleted)
        .map(p => ({
          type: p.type,
          path: p.fileId ? (files.find(f => f.id === p.fileId)?.file as any).path : undefined,
          pageIndex: p.originalPageIndex,
          rotation: p.rotation,
          split: p.split
        }));

      if (electronAPI) {
        const progressHandler = (data: { status: string, progress: number }) => {
          setStatusMessage(data.status);
          setProgress(data.progress);
        };
        electronAPI.onMergeProgress(progressHandler);

        let targetPath = undefined;
        if (!shouldLoad) {
          if (originalDir) {
            targetPath = originalDir + outputName;
          } else if (files[0] && (files[0].file as any).path) {
            const fullPath = (files[0].file as any).path;
            const dir = fullPath.substring(0, fullPath.lastIndexOf('\\') + 1 || fullPath.lastIndexOf('/') + 1);
            targetPath = dir + outputName;
          }
        }

        const options = {
          sequence: processSequence,
          targetPath,
          openFolder: !shouldLoad,
          centerBleed,
          targetWidth,
          targetHeight,
          isAutoScale,
          globalMargin
        };

        const result = await electronAPI.mergePdfsNative(options);

        if (!result.success) {
          throw new Error(result.error || "Native Error");
        }

        if (shouldLoad) {
          setStatusMessage('저장된 결과물을 화면에 다시 로딩 중...');
          
          const newFiles: FileItem[] = [];
          const newVisualItems: VisualPageItem[] = [];
          let buffer;
          const res = await electronAPI.readFileBuffer(result.path);
          if (res.success) {
            buffer = res.buffer;
          } else {
            throw new Error("Temporary file read failed.");
          }

          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();
          const fileId = Math.random().toString(36).substring(2, 9);
          
          const newFileObj = new File([buffer], outputName, { type: 'application/pdf' });
          Object.defineProperty(newFileObj, 'path', { value: result.path });

          newFiles.push({ file: newFileObj, id: fileId, pageCount, rotation: 0 });
          for (let j = 0; j < pageCount; j++) {
            newVisualItems.push({
              id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
              type: 'page',
              fileId: fileId,
              originalPageIndex: j,
              rotation: 0,
              split: 'none',
              isDeleted: false,
              fileName: outputName
            });
          }
          
          setFiles(newFiles);
          setVisualPages(newVisualItems);
          setSelectedIndices(new Set());
          setUndoStack([]);

          // [RESET] Zero out settings after successful application to prevent double-dipping
          setTargetWidth(0);
          setTargetHeight(0);
          setGlobalMargin(0);

          setProgress(100);
          setTimeout(() => {
            setIsProcessing(false);
            setStatusMessage('');
          }, 500);
        } else {
          setIsProcessing(false);
          setProgress(100);
          setStatusMessage('');
          
          const finalFile = new File([], outputName, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: result.path });
          
          onFileLoad(finalFile, false);
          onClose();
        }

        return;
      }

      const mergedPdf = await PDFDocument.create();
      const loadedPdfs: PDFDocument[] = [];
      const copiedPagesMap: any[][] = [];
      const embeddedPagesMap: any[][] = [];

      for (let i = 0; i < files.length; i++) {
        setStatusMessage(`${files[i].file.name} 구조 해석 중... (${i + 1}/${files.length})`);
        const fileBuffer = await files[i].file.arrayBuffer();
        const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
        loadedPdfs.push(pdf);

        const indices = pdf.getPageIndices();
        const copied = await mergedPdf.copyPages(pdf, indices);
        if (files[i].rotation !== 0) {
          for (const page of copied) {
            const existing = page.getRotation().angle;
            page.setRotation(degrees(existing + files[i].rotation));
          }
        }
        copiedPagesMap.push(copied);

        if (layoutMode !== 'default') {
          const embedded = await mergedPdf.embedPages(pdf.getPages());
          embeddedPagesMap.push(embedded);
        }

        setProgress(((i + 1) / files.length) * 20);
      }

      let pendingPage: { emb: any, fileIndex: number, pageIndex: number, rotation: number, srcPage: any } | null = null;

      const processPage = (fileIndex: number, pageIndex: number) => {
        if (layoutMode === 'default') {
          const page = copiedPagesMap[fileIndex][pageIndex];
          mergedPdf.addPage(page);
        } else {
          const emb = embeddedPagesMap[fileIndex][pageIndex];
          const fileInfo = files[fileIndex];
          const sourceDoc = loadedPdfs[fileIndex];
          const userRotation = fileInfo.rotation;

          if (!pendingPage) {
            pendingPage = { emb, fileIndex, pageIndex, rotation: userRotation, srcPage: sourceDoc.getPages()[pageIndex] };
          } else {
            const p1 = pendingPage;
            const p2 = { emb, fileIndex, pageIndex, rotation: userRotation, srcPage: sourceDoc.getPages()[pageIndex] };

            const getDim = (embObj: any, rot: number, srcPage: any) => {
              const srcRot = srcPage.getRotation().angle;
              const totalRot = (srcRot + rot) % 360;
              const isSideways = totalRot === 90 || totalRot === 270;
              return {
                w: isSideways ? embObj.height : embObj.width,
                h: isSideways ? embObj.width : embObj.height,
                rot: totalRot
              };
            };

            const d1 = getDim(p1.emb, p1.rotation, p1.srcPage);
            const d2 = getDim(p2.emb, p2.rotation, p2.srcPage);

            let canvasW, canvasH;
            if (layoutMode === 'horizontal') {
              canvasW = d1.w + d2.w;
              canvasH = Math.max(d1.h, d2.h);
            } else {
              canvasW = Math.max(d1.w, d2.w);
              canvasH = d1.h + d2.h;
            }

            const page = mergedPdf.addPage([canvasW, canvasH]);

            const draw = (embObj: any, d: any, x: number, y: number) => {
              let drawOpts: any = { x, y, width: embObj.width, height: embObj.height, rotate: degrees(d.rot) };

              if (d.rot === 90) {
                drawOpts.x += d.w;
              } else if (d.rot === 180) {
                drawOpts.x += d.w;
                drawOpts.y += d.h;
              } else if (d.rot === 270) {
                drawOpts.y += d.h;
              }

              if (layoutMode === 'horizontal') {
                drawOpts.y += (canvasH - d.h) / 2;
              } else {
                drawOpts.x += (canvasW - d.w) / 2;
              }

              page.drawPage(embObj, drawOpts);
            };

            if (layoutMode === 'horizontal') {
              draw(p1.emb, d1, 0, 0);
              draw(p2.emb, d2, d1.w, 0);
            } else {
              draw(p2.emb, d2, 0, 0);
              draw(p1.emb, d1, 0, d2.h);
            }

            pendingPage = null;
          }
        }
      };

      const flushPendingPage = () => {
        if (pendingPage) {
          const page = copiedPagesMap[pendingPage.fileIndex][pendingPage.pageIndex];
          mergedPdf.addPage(page);
          pendingPage = null;
        }
      };

      if (mode === 'merge') {
        for (let i = 0; i < files.length; i++) {
          setStatusMessage(`${files[i].file.name} 처리 중... (${i + 1}/${files.length})`);
          const pageCount = loadedPdfs[i].getPageCount();
          
          const extractIndices = extractRange ? new Set(
            extractRange.split(',').flatMap(p => {
              const range = p.trim().split('-');
              if (range.length === 2) {
                const start = parseInt(range[0]);
                const end = parseInt(range[1]);
                return Array.from({ length: end - start + 1 }, (_, k) => start + k - 1);
              }
              return [parseInt(p.trim()) - 1];
            }).filter(p => !isNaN(p))
          ) : null;

          const deleteIndices = deleteRange ? new Set(
            deleteRange.split(',').flatMap(p => {
              const range = p.trim().split('-');
              if (range.length === 2) {
                const start = parseInt(range[0]);
                const end = parseInt(range[1]);
                return Array.from({ length: end - start + 1 }, (_, k) => start + k - 1);
              }
              return [parseInt(p.trim()) - 1];
            }).filter(p => !isNaN(p))
          ) : null;

          const insertPositions = new Set(
            (targetPages || "").split(',').map(p => parseInt(p.trim())).filter(p => !isNaN(p))
          );

          const copied = copiedPagesMap[i];

          for (let j = 0; j < pageCount; j++) {
            const isExtracted = !extractIndices || extractIndices.has(j);
            const isDeleted = deleteIndices && deleteIndices.has(j);

            if (isExtracted && !isDeleted) {
              if (activeTab === 'edit' && insertPos === 'before' && insertPositions.has(j + 1)) {
                const pageSize = (copied[j] || copied[0]).getSize();
                for (let b = 0; b < (insertCount || 0); b++) {
                  mergedPdf.addPage([pageSize.width, pageSize.height]);
                }
              }

              processPage(i, j);

              const isEditAfter = activeTab === 'edit' && insertPos === 'after' && insertPositions.has(j + 1);
              const isSimpleMergeInsert = activeTab === 'combine' && insertBlankPage && j === pageCount - 1 && i < files.length - 1;

              if (isEditAfter || isSimpleMergeInsert) {
                const pageSize = (copied[j] || copied[0]).getSize();
                const count = isEditAfter ? insertCount : blankPageCount;
                for (let b = 0; b < (count || 0); b++) {
                  mergedPdf.addPage([pageSize.width, pageSize.height]);
                }
              }
            }
          }

          setProgress(20 + ((i + 1) / files.length) * 80);
        }
      } else if (mode === 'interleave') {
        if (files.length < 2) {
          throw new Error('교차 병합을 위해서는 최소 2개의 파일이 필요합니다.');
        }

        let maxPages = 0;
        if (repeatMode === 'front') {
          maxPages = loadedPdfs[1].getPageCount();
        } else if (repeatMode === 'back') {
          maxPages = loadedPdfs[0].getPageCount();
        } else {
          maxPages = Math.max(...loadedPdfs.map(p => p.getPageCount()));
        }

        for (let i = 0; i < maxPages; i++) {
          setStatusMessage(`페이지 교차 병합 중... (${i + 1}/${maxPages})`);
          for (let j = 0; j < files.length; j++) {
            const pageCount = loadedPdfs[j].getPageCount();
            let sourcePageIndex = i;

            if (j === 0 && repeatMode === 'front' && pageCount === 1) {
              sourcePageIndex = 0;
            } else if (j === 1 && repeatMode === 'back' && pageCount === 1) {
              sourcePageIndex = 0;
            }

            if (sourcePageIndex < pageCount) {
              processPage(j, sourcePageIndex);
            }
          }
          setProgress(20 + ((i + 1) / maxPages) * 80);
        }
      } else if (mode === 'reverse') {
        for (let i = 0; i < files.length; i++) {
          setStatusMessage(`${files[i].file.name} 역순 처리 중... (${i + 1}/${files.length})`);
          const indices = loadedPdfs[i].getPageIndices().reverse();

          for (const idx of indices) {
            processPage(i, idx);
          }

          setProgress(20 + ((i + 1) / files.length) * 80);
        }
      }

      flushPendingPage();

      setStatusMessage('파일 생성 중...');
      const pdfBytes = await mergedPdf.save();

      if (shouldLoad) {
        setStatusMessage('앱으로 불러오는 중...');
        const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
        const file = new File([blob], outputName, { type: 'application/pdf' });
        onFileLoad(file, true);
        setStatusMessage('미리보기에 적용되었습니다.');
      } else {
        setStatusMessage('파일 저장 중...');
        const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = outputName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setStatusMessage('다운로드 폴더에 저장되었습니다.');
      }

      setProgress(100);
      setTimeout(() => {
        setIsProcessing(false);
      }, 1000);

    } catch (error: any) {
      console.error(error);
      let msg = error.message || '알 수 없는 오류';
      if (msg.includes('Array buffer allocation failed') || msg.includes('Out of memory')) {
        msg = "메모리 부족으로 작업을 완료할 수 없습니다.";
      }
      setStatusMessage('오류 발생: ' + msg);
      setIsProcessing(false);
    }
  };

  const FILE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4'];

  const renderHeader = () => (
    <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/50 backdrop-blur-md">
      <div className="flex items-center space-x-4 flex-1">
        <div className="flex items-center space-x-3 shrink-0">
          <div className="p-2 bg-blue-600 rounded-xl shadow-lg shadow-blue-900/40">
            <FilePlus className="text-white" size={20} />
          </div>
          <div>
            <h2 className="font-bold text-lg text-zinc-100 leading-tight">PDF 유틸리티 시각적 편집기</h2>
            {files.length === 0 && <p className="text-[10px] text-zinc-500 font-medium tracking-wide uppercase font-black uppercase">Unified Visual PDF Workspace v2.0</p>}
          </div>
        </div>
        
        <div className="flex-1 px-8 py-2 flex items-center justify-center overflow-hidden">
          {files.length > 0 && (
            <div className="flex items-center flex-wrap gap-2 justify-center max-h-[80px] overflow-y-auto scrollbar-none">
              {files.map((f, i) => {
                const color = FILE_COLORS[i % FILE_COLORS.length];
                return (
                  <div key={f.id} 
                    style={{ backgroundColor: `${color}15`, borderColor: color, color: color }}
                    className="group/badge px-2.5 py-1.5 text-[11px] font-black border-2 rounded-xl flex items-center space-x-2 animate-in zoom-in-95 duration-300 shadow-xl"
                  >
                    <span className="flex items-center justify-center min-w-[20px] h-[20px] bg-black/40 rounded-lg text-xs border border-white/20 text-white leading-none">
                      {i + 1}
                    </span>
                    <div className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.5)]" style={{ backgroundColor: color }} />
                    <span className="truncate max-w-[200px] text-white/90">{f.file.name}</span>
                    
                    <div className="flex items-center space-x-1 pl-2 border-l border-white/10 ml-2">
                      <button 
                        onClick={(e) => { e.stopPropagation(); reorderFilesAndSyncPages(i, i-1); }}
                        disabled={i === 0}
                        className="p-1 hover:bg-white/20 rounded disabled:opacity-30"
                        title="순서 앞으로"
                      >
                        <ArrowRight size={12} className="rotate-180 text-white" />
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); reorderFilesAndSyncPages(i, i+1); }}
                        disabled={i === files.length - 1}
                        className="p-1 hover:bg-white/20 rounded disabled:opacity-30"
                        title="순서 뒤로"
                      >
                        <ArrowRight size={12} className="text-white" />
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); removeFile(f.id); }}
                        className="p-1.5 bg-red-500/20 hover:bg-red-500 text-red-500 hover:text-white rounded-lg ml-1 transition-colors"
                        title="파일 작업 종료"
                      >
                        <X size={12} strokeWidth={3} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center space-x-3">
        <button
          onClick={handleReset}
          className={`group flex items-center space-x-2 px-4 py-2 rounded-xl border transition-all ${
            resetConfirm ? 'bg-red-600 border-red-500 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-red-500/50 hover:text-red-400'
          }`}
        >
          <Shuffle size={14} className={resetConfirm ? 'animate-spin' : ''} />
          <span className="text-xs font-bold">{resetConfirm ? '정말 초기화하시겠습니까?' : '초기화'}</span>
        </button>
        <button onClick={onClose} className="p-2 text-zinc-500 hover:text-white hover:bg-zinc-800 rounded-full transition-all">
          <X size={24} />
        </button>
      </div>
    </div>
  );

  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = openAccordion === id;
    return (
      <div className={`border-b border-zinc-800/50 transition-all ${isOpen ? 'bg-zinc-900/30' : ''}`}>
        <button
          onClick={() => setOpenAccordion(isOpen ? null : id)}
          className="w-full px-5 py-4 flex items-center justify-between group"
        >
          <div className="flex items-center space-x-3">
            <div className={`p-1.5 rounded-lg transition-colors ${isOpen ? 'text-blue-400 bg-blue-400/10' : 'text-zinc-500 group-hover:text-zinc-300'}`}>
              {icon}
            </div>
            <span className={`text-xs font-bold transition-colors ${isOpen ? 'text-blue-400' : 'text-zinc-400 group-hover:text-zinc-300'}`}>{title}</span>
          </div>
          <ArrowDown size={14} className={`text-zinc-600 transition-transform duration-300 ${isOpen ? 'rotate-180 text-blue-400' : ''}`} />
        </button>
        {isOpen && (
          <div className="px-5 pb-5 animate-in fade-in slide-in-from-top-1 duration-200">
            {children}
          </div>
        )}
      </div>
    );
  };

  const renderSidebar = () => {
    const isSingleFile = files.length === 1;
    const isMultiFile = files.length >= 2;
    const hasSelection = selectedIndices.size > 0;

    return (
      <div className="w-80 bg-zinc-950 border-r border-zinc-800 flex flex-col overflow-hidden select-none">
        <div className="flex-1 overflow-y-auto scrollbar-none">
          <div className="px-5 py-4 border-b border-zinc-800/50 bg-zinc-900/10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-black text-zinc-500 uppercase tracking-[0.2em]">
                {isSingleFile ? '단일 파일 편집 도구' : isMultiFile ? '복수 파일 유틸리티' : '파일을 추가해주세요'}
              </h3>
              <div className={`w-2 h-2 rounded-full animate-pulse ${files.length > 0 ? 'bg-green-500' : 'bg-red-500'}`} />
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center space-x-3 py-3.5 bg-blue-600/10 hover:bg-blue-600 text-blue-500 hover:text-white rounded-2xl border border-blue-500/20 transition-all text-sm font-black shadow-lg shadow-blue-900/5 group"
            >
              <PlusSquare size={18} className="group-hover:scale-110 transition-transform" />
              <span>새 PDF 문서 불러오기</span>
            </button>
          </div>

          {files.length > 0 && (
            <div className="p-2 space-y-1">
              {renderAccordionItem('batch', '페이지 대량 편집 (추출/삭제)', <Scissors size={16} />, (
                <div className="space-y-4">
                  <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                    <button 
                      onClick={() => setBatchMode('extract')}
                      className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all flex items-center justify-center space-x-2 ${batchMode === 'extract' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}
                    >
                      <Scissors size={12} className="rotate-180" />
                      <span>페이지 추출</span>
                    </button>
                    <button 
                      onClick={() => setBatchMode('delete')}
                      className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all flex items-center justify-center space-x-2 ${batchMode === 'delete' ? 'bg-red-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}
                    >
                      <Trash2 size={12} />
                      <span>페이지 삭제</span>
                    </button>
                  </div>

                  {batchMode === 'extract' ? (
                    <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider ml-1">추출 대상 (남기기)</label>
                        <span className="text-[9px] text-zinc-600 font-mono">예: 1-5, 8</span>
                      </div>
                      <textarea
                        value={extractRange}
                        onChange={(e) => setExtractRange(e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs text-blue-400 font-mono focus:outline-none focus:ring-1 focus:ring-blue-500/50 resize-none h-20 transition-all shadow-inner"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider ml-1">삭제 대상 (지우기)</label>
                        <span className="text-[9px] text-zinc-600 font-mono">예: 2, 4, 6-8</span>
                      </div>
                      <textarea
                        value={deleteRange}
                        onChange={(e) => setDeleteRange(e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs text-red-400 font-mono focus:outline-none focus:ring-1 focus:ring-red-500/50 resize-none h-20 transition-all shadow-inner"
                      />
                    </div>
                  )}

                  <button
                    onClick={applyBatchActions}
                    title={batchMode === 'extract' ? '선택한 페이지를 새 파일로 추출합니다' : '지정한 범위의 페이지를 삭제합니다 (Delete)'}
                    className={`w-full py-5 rounded-2xl transition-all text-base font-black shadow-2xl active:scale-[0.95] flex items-center justify-center space-x-3 group ${
                      batchMode === 'extract' 
                        ? 'bg-blue-600 hover:bg-blue-500 text-white ring-4 ring-blue-500/20' 
                        : 'bg-red-600 hover:bg-red-500 text-white ring-4 ring-red-500/20'
                    }`}
                  >
                    {batchMode === 'extract' ? (
                      <>
                        <Download size={20} className="group-hover:animate-bounce" />
                        <span>선택 페이지 추출 저장</span>
                      </>
                    ) : (
                      <>
                        <Trash2 size={20} />
                        <span>지정한 범위 즉시 삭제</span>
                      </>
                    )}
                  </button>
                </div>
              ))}

              {renderAccordionItem('size', '크기 및 여백 설정', <Maximize size={16} />, (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider ml-1">나뭇잎 크기 통일 (Target Size)</label>
                      <button 
                        onClick={() => { setTargetWidth(210); setTargetHeight(297); }}
                        className="text-[9px] text-blue-400 hover:text-blue-300 font-black uppercase"
                      >A4 Preset</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col">
                        <span className="text-[9px] text-zinc-500 font-bold mb-1 uppercase">Width (mm)</span>
                        <input 
                          type="number" 
                          value={targetWidth || ''} 
                          onChange={(e) => setTargetWidth(parseFloat(e.target.value) || 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                          placeholder="0 (원본)"
                          className="bg-transparent text-sm font-black text-blue-400 focus:outline-none"
                        />
                      </div>
                      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col">
                        <span className="text-[9px] text-zinc-500 font-bold mb-1 uppercase">Height (mm)</span>
                        <input 
                          type="number" 
                          value={targetHeight || ''} 
                          onChange={(e) => setTargetHeight(parseFloat(e.target.value) || 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                          placeholder="0 (원본)"
                          className="bg-transparent text-sm font-black text-blue-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-zinc-900/50 p-3 rounded-xl border border-zinc-800/50">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black text-zinc-300 uppercase leading-none mb-1">비율 맞춰 키우기</span>
                      <span className="text-[9px] text-zinc-600 font-bold">Auto-Scale to Fit</span>
                    </div>
                    <button 
                      onClick={() => setIsAutoScale(!isAutoScale)}
                      className={`w-12 h-6 rounded-full transition-all relative ${isAutoScale ? 'bg-blue-600' : 'bg-zinc-800'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${isAutoScale ? 'left-7' : 'left-1'}`} />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider ml-1">일괄 여백 조정 (Global Margin)</label>
                    <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-xl p-3">
                      <input 
                        type="number" 
                        value={globalMargin || ''} 
                        onChange={(e) => setGlobalMargin(parseFloat(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        placeholder="0.0"
                        className="flex-1 bg-transparent text-sm font-black text-emerald-400 focus:outline-none"
                      />
                      <span className="text-[10px] font-black text-zinc-600 uppercase ml-2">MM</span>
                    </div>
                    <p className="text-[9px] text-zinc-600 italic px-1">* 양수는 여백 추가, 음수는 외곽 잘라내기</p>
                  </div>

                  <button
                    onClick={() => handleMerge(true)}
                    className="w-full py-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition-all text-[11px] font-black border border-zinc-700 flex items-center justify-center space-x-2"
                  >
                    <Zap size={14} />
                    <span>설정값으로 미리보기 갱신</span>
                  </button>
                </div>
              ))}

              {renderAccordionItem('blank', '빈 페이지 삽입', <PlusSquare size={16} />, (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-zinc-900 p-2 rounded-xl border border-zinc-800">
                    <span className="text-[11px] text-zinc-400 ml-2 font-bold uppercase">삽입 장수</span>
                    <input
                      type="number"
                      min="1"
                      value={insertCount}
                      onChange={(e) => setInsertCount(parseInt(e.target.value) || 1)}
                      onFocus={(e) => e.currentTarget.select()}
                      onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                      className="w-14 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-blue-400 font-bold text-center"
                    />
                  </div>
                  <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                    <button 
                      onClick={() => setInsertPos('before')}
                      className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${insertPos === 'before' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500'}`}
                    >앞에</button>
                    <button 
                      onClick={() => setInsertPos('after')}
                      className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${insertPos === 'after' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500'}`}
                    >뒤에</button>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider ml-1">대상 페이지 번호</label>
                    <textarea
                      value={targetPages}
                      onChange={(e) => setTargetPages(e.target.value)}
                      onFocus={(e) => e.currentTarget.select()}
                      onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.currentTarget.focus(); e.preventDefault(); } }}
                      placeholder="공백 시 선택된 페이지 기준 (1, 3, 5-7 등 입력 가능)"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500/50 resize-none h-20 transition-all font-mono"
                    />
                  </div>
                  <button 
                    onClick={() => {
                      pushHistory();
                      let indicesToInsert = new Set<number>();
                      
                      if (targetPages.trim()) {
                        // 범위 파싱 (1, 3, 5-7 등)
                        const parts = targetPages.split(',');
                        parts.forEach(p => {
                          if (p.includes('-')) {
                            const [start, end] = p.split('-').map(s => parseInt(s.trim()));
                            if (!isNaN(start) && !isNaN(end)) {
                              for (let i = start; i <= end; i++) indicesToInsert.add(i - 1);
                            }
                          } else {
                            const val = parseInt(p.trim());
                            if (!isNaN(val)) indicesToInsert.add(val - 1);
                          }
                        });
                      } else {
                        indicesToInsert = selectedIndices;
                      }

                      if (indicesToInsert.size === 0) {
                        alert("삽입할 대상 페이지를 선택하거나 번호를 입력해주세요.");
                        return;
                      }

                      let nextPages = [...visualPages];
                      // 뒤에서부처 삽입해야 인덱스가 틀어지지 않음
                      const sortedIndices = Array.from(indicesToInsert)
                        .filter(idx => idx >= 0 && idx < visualPages.length)
                        .sort((a, b) => b - a);

                      sortedIndices.forEach(idx => {
                        const fileId = nextPages[idx]?.fileId;
                        for (let n = 0; n < insertCount; n++) {
                          const insertIdx = insertPos === 'after' ? idx + 1 : idx;
                          nextPages.splice(insertIdx, 0, {
                            id: `blank-${Math.random().toString(36).substring(2, 9)}`,
                            type: 'blank',
                            fileId: fileId,
                            rotation: 0,
                            isDeleted: false
                          });
                        }
                      });

                      setVisualPages(nextPages);
                      setTargetPages(""); // 입력칸 초기화
                      setSelectedIndices(new Set());
                    }}
                    className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-blue-400 font-black text-[11px] rounded-xl border border-zinc-700 transition-all uppercase tracking-tighter shadow-lg"
                  >
                    빈 페이지 삽입 실행
                  </button>
                </div>
              ))}

              {isMultiFile && (
                renderAccordionItem('advanced', '특수 결합 및 유틸리티', <Layers size={16} />, (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button 
                        onClick={() => setMode('interleave')}
                        className={`p-3 rounded-2xl border-2 flex flex-col items-center space-y-2 transition-all ${
                          mode === 'interleave' ? 'bg-blue-600 border-blue-400 text-white shadow-xl' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                        }`}
                      >
                        <Layers size={20} />
                        <span className="text-[10px] font-black uppercase">교차 병합</span>
                      </button>
                      <button 
                        onClick={() => setMode('shuffle')}
                        className={`p-3 rounded-2xl border-2 flex flex-col items-center space-y-2 transition-all ${
                          mode === 'shuffle' ? 'bg-blue-600 border-blue-400 text-white shadow-xl' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                        }`}
                      >
                        <Shuffle size={20} />
                        <span className="text-[10px] font-black uppercase">페이지 셔플</span>
                      </button>
                    </div>
                    {mode === 'interleave' && (
                      <div className="p-3 bg-zinc-900/50 rounded-xl border border-blue-500/20 space-y-2 animate-in fade-in zoom-in-95">
                        <p className="text-[10px] text-zinc-400 font-bold italic line-clamp-2">
                          * 불러온 파일들을 페이지별로 하나씩 번갈아가며 결합합니다. (양면 스캔 수정 등)
                        </p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
        
        <div className="p-5 bg-zinc-950/80 backdrop-blur-xl border-t border-zinc-800 space-y-3">
          {(() => {
            const hasMods = visualPages.some(p => (p.split && p.split !== 'none') || p.rotation !== 0 || p.isDeleted || p.type === 'blank')
              || targetWidth !== 0 || targetHeight !== 0 || globalMargin !== 0;
            return (
              <>
                {hasMods && (
                  <button
                    onClick={() => handleMerge(true)}
                    disabled={files.length === 0 || isProcessing}
                    title="선택된 모든 작업 내용을 현재 파일에 즉시 적용합니다"
                    className="w-full flex items-center justify-center space-x-2 py-4 bg-red-600 hover:bg-red-500 text-white rounded-[1.25rem] transition-all text-xs font-black shadow-xl shadow-red-500/20 disabled:opacity-30 active:scale-95 group border border-red-500/50"
                  >
                    <Zap size={16} fill="currentColor" className="group-hover:scale-110 transition-transform" />
                    <span>선택 작업 실행하기</span>
                  </button>
                )}

                <button
                  onClick={() => handleMerge(false)}
                  disabled={files.length === 0 || isProcessing}
                  className={`w-full flex items-center justify-center space-x-2 py-4 rounded-[1.25rem] transition-all text-xs font-black disabled:opacity-30 group ${
                    hasMods 
                      ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 border border-zinc-700 shadow-lg mb-1' 
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <Download size={16} className="group-hover:translate-y-0.5 transition-transform" />
                  <span>저장후 임포즈</span>
                </button>
              </>
            );
          })()}
        </div>
      </div>
    );
  };

  const renderMain = () => (
    <div className="flex-1 flex flex-col min-w-0 bg-zinc-950/30">
      <div className="flex items-center justify-between px-8 py-3 border-b border-zinc-800/80 bg-zinc-950/40 backdrop-blur-md">
        <div className="flex items-center space-x-1 font-black">
          <div className="flex flex-col space-y-1 py-0.5">
            <div className="flex items-center space-x-1">
              <button 
                onClick={() => setSelectedIndices(new Set(visualPages.map((_, i) => i)))}
                className="h-8 px-4 text-[11px] font-black text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-all uppercase tracking-tighter border border-transparent hover:border-zinc-700"
              >전체 선택</button>
              <button 
                onClick={() => setSelectedIndices(new Set())}
                className={`h-8 px-4 text-[11px] font-black transition-all rounded-lg uppercase tracking-tighter border border-transparent ${
                  selectedIndices.size > 0 ? 'text-zinc-400 hover:text-white hover:bg-zinc-800 hover:border-zinc-700' : 'text-zinc-600 cursor-not-allowed opacity-50'
                }`}
                disabled={selectedIndices.size === 0}
              >해제</button>
            </div>
            <div className="flex items-center space-x-1">
              <button 
                onClick={() => setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => (i + 1) % 2 !== 0)))}
                className="h-8 px-4 text-[11px] font-black text-blue-400/80 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition-all uppercase tracking-tighter border border-transparent hover:border-blue-500/30"
              >홀수 선택</button>
              <button 
                onClick={() => setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => (i + 1) % 2 === 0)))}
                className="h-8 px-4 text-[11px] font-black text-orange-400/80 hover:text-orange-400 hover:bg-orange-500/10 rounded-lg transition-all uppercase tracking-tighter border border-transparent hover:border-orange-500/30"
              >짝수 선택</button>
            </div>
          </div>
          
          <div className="w-px h-6 bg-zinc-800 mx-2" />
          
          <button 
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="작업 취소 (Ctrl + Z)"
            className={`h-10 flex items-center space-x-2 px-4 rounded-xl border transition-all text-[11px] font-black uppercase tracking-tighter ${
              undoStack.length > 0 
                ? 'bg-zinc-900 border-zinc-700 text-orange-400 hover:bg-zinc-800 shadow-lg' 
                : 'border-zinc-800 text-zinc-600 cursor-not-allowed opacity-50'
            }`}
          >
            <RotateCw size={14} className="rotate-[-180deg]" />
            <span>작업 취소</span>
          </button>

          <div className="w-px h-6 bg-zinc-800 mx-2" />

          {/* Core Edit Tools */}
          <div className="flex items-center space-x-1.5">
            <button 
              onClick={() => {
                pushHistory();
                setVisualPages(prev => prev.map((p, i) => selectedIndices.has(i) ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
              }}
              disabled={selectedIndices.size === 0}
              className={`h-10 w-11 flex items-center justify-center rounded-xl transition-all border ${
                selectedIndices.size > 0 ? 'bg-zinc-900 text-blue-400 hover:bg-blue-600 hover:text-white border-zinc-800 shadow-xl' : 'border-zinc-800 text-zinc-600 opacity-60 cursor-not-allowed'
              }`}
              title="회전"
            ><RotateCw size={16} /></button>

            <button 
              onClick={() => setShowExportDeleteConfirm({ show: true, indices: selectedIndices })}
              disabled={selectedIndices.size === 0}
              className={`h-10 px-5 flex items-center space-x-2 rounded-xl transition-all border text-[11px] font-black uppercase tracking-tighter ${
                selectedIndices.size > 0 ? 'border-emerald-600 bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl' : 'border-zinc-800 text-zinc-600 cursor-not-allowed opacity-60'
              }`}
            >
              <Download size={14} />
              <span>추출 저장</span>
            </button>

            <button 
              onClick={() => {
                pushHistory();
                const nextPages = visualPages.filter((_, i) => !selectedIndices.has(i));
                setVisualPages(nextPages);
                setSelectedIndices(new Set());
              }}
              disabled={selectedIndices.size === 0}
              className={`h-10 w-11 flex items-center justify-center rounded-xl transition-all border ${
                selectedIndices.size > 0 ? 'bg-zinc-900 border-red-900/30 text-red-500 hover:bg-red-600 hover:text-white' : 'border-zinc-800 text-zinc-600 cursor-not-allowed opacity-60'
              }`}
              title="삭제 (Delete)"
            ><Trash2 size={16} /></button>
          </div>

          <div className="w-px h-6 bg-zinc-800 mx-2" />

          {/* Split Mode Group - Standardized Font & Toggle Behavior with Bleed Support */}
          <div className={`flex bg-zinc-900/30 p-1 rounded-xl border space-x-0.5 items-center transition-all ${
            selectedIndices.size > 0 ? 'border-zinc-700' : 'border-zinc-800'
          }`}>
            {[
              { id: 'vertical', icon: <Columns size={14} />, label: '좌우', activeBg: 'bg-cyan-600', activeText: 'text-white', inactiveColor: 'text-zinc-300 hover:text-cyan-400' },
              { id: 'horizontal', icon: <Rows size={14} />, label: '상하', activeBg: 'bg-amber-600', activeText: 'text-white', inactiveColor: 'text-zinc-300 hover:text-amber-400' },
              { id: 'saddle', icon: <BookOpen size={14} />, label: '중철해체', activeBg: 'bg-fuchsia-600', activeText: 'text-white', inactiveColor: 'text-zinc-300 hover:text-fuchsia-400' }
            ].map(tool => {
              const selectedItems = Array.from(selectedIndices).map(idx => visualPages[idx]);
              const isActive = selectedItems.length > 0 && selectedItems.every(p => p.split === tool.id);
              
              return (
                <button 
                  key={tool.id}
                  onClick={() => {
                    if (selectedIndices.size === 0) return;
                    pushHistory();
                    setVisualPages(prev => prev.map((p, i) => 
                      selectedIndices.has(i) 
                        ? { ...p, split: p.split === tool.id ? 'none' : (tool.id as any), centerBleed: p.split === tool.id ? 0 : centerBleed } 
                        : p
                    ));
                  }}
                  disabled={selectedIndices.size === 0}
                  className={`h-8 px-2.5 rounded-lg flex items-center space-x-1.5 transition-all text-[11px] font-black uppercase tracking-tighter ${
                    selectedIndices.size > 0 
                      ? (isActive ? `${tool.activeBg} ${tool.activeText} shadow-lg shadow-black/40 scale-[1.02]` : `${tool.inactiveColor} hover:bg-zinc-800`) 
                      : 'text-zinc-500 cursor-not-allowed opacity-70'
                  }`}
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                </button>
              );
            })}

            <div className="w-px h-5 bg-zinc-800 mx-1" />
            
            <div className={`flex items-center space-x-1.5 pr-1.5 transition-all ${selectedIndices.size > 0 ? '' : 'opacity-60 grayscale pointer-events-none'}`}>
              <span className={`text-[11px] font-black uppercase tracking-tighter ml-1 transition-all ${selectedIndices.size > 0 ? 'text-zinc-300' : 'text-zinc-600'}`}>도련</span>
              <div className="flex items-center bg-zinc-900/50 rounded-lg overflow-hidden border border-zinc-800/50">
                <button 
                  onClick={() => setCenterBleed(Math.max(0, centerBleed - 1))}
                  disabled={selectedIndices.size === 0}
                  className={`p-1 transition-all ${selectedIndices.size > 0 ? 'hover:bg-zinc-800 text-zinc-400' : 'text-zinc-600'}`}
                ><ChevronDown size={14} /></button>
                
                <input 
                  type="number" 
                  value={centerBleed}
                  onChange={(e) => setCenterBleed(Math.max(0, Math.min(20, Number(e.target.value))))}
                  disabled={selectedIndices.size === 0}
                  className="w-7 bg-transparent text-[11px] font-black text-blue-400 focus:outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none uppercase tracking-tighter disabled:opacity-50"
                />
                
                <button 
                  onClick={() => setCenterBleed(Math.min(20, centerBleed + 1))}
                  disabled={selectedIndices.size === 0}
                  className={`p-1 transition-all ${selectedIndices.size > 0 ? 'hover:bg-zinc-800 text-zinc-400' : 'text-zinc-600'}`}
                ><ChevronUp size={14} /></button>
              </div>
              <span className={`text-[11px] font-black uppercase tracking-tighter pl-0.5 transition-all ${selectedIndices.size > 0 ? 'text-zinc-400' : 'text-zinc-600'}`}>MM</span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-[11px] text-zinc-500 font-black tracking-tighter bg-zinc-900/50 px-3 h-8 rounded-full border border-zinc-800 uppercase">
          <span>전체 <span className="text-zinc-200 ml-0.5">{visualPages.length}</span></span>
          <span className="text-zinc-700 font-normal opacity-50">|</span> 
          <span>선택 <span className={`ml-0.5 ${selectedIndices.size > 0 ? 'text-blue-400' : 'text-zinc-600'}`}>{selectedIndices.size}</span></span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8 scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent">
        {visualPages.length === 0 ? (
          <div onClick={() => fileInputRef.current?.click()} className="h-full border-2 border-dashed border-zinc-800 rounded-[2.5rem] flex flex-col items-center justify-center text-zinc-600 hover:border-zinc-700 hover:bg-zinc-900/40 transition-all cursor-pointer group">
            <div className="w-20 h-20 bg-zinc-800 rounded-3xl flex items-center justify-center mb-6 shadow-xl group-hover:scale-110 group-hover:bg-blue-600/20 group-hover:text-blue-500 transition-all">
              <FilePlus size={32} />
            </div>
            <p className="font-bold text-xl text-zinc-400">PDF 파일을 드래그하여 놓으세요</p>
            <p className="text-sm mt-2 opacity-50">또는 클릭하여 파일을 선택할 수 있습니다</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visualPages.map((page, idx) => {
              const rotateStyles = { transform: `rotate(${page.rotation}deg)` };
              const fIdx = files.findIndex(f => f.id === page.fileId);
              const fileColor = fIdx !== -1 ? FILE_COLORS[fIdx % FILE_COLORS.length] : 'transparent';
              const isSelected = selectedIndices.has(idx);

              return (
                <div key={page.id}
                  onClick={(e) => {
                    const newSelected = new Set(selectedIndices);
                    if (e.shiftKey && selectedIndices.size > 0) {
                      const last = Array.from(selectedIndices).pop() || 0;
                      const start = Math.min(last, idx); 
                      const end = Math.max(last, idx);
                      for (let i = start; i <= end; i++) newSelected.add(i);
                    } else {
                      if (newSelected.has(idx)) {
                        newSelected.delete(idx);
                      } else {
                        newSelected.add(idx);
                      }
                    }
                    setSelectedIndices(newSelected);
                  }}
                  className={`group relative aspect-[1.4/1] bg-zinc-950 rounded-lg overflow-hidden shadow-2xl border-2 transition-all cursor-pointer ${
                    isSelected ? 'border-blue-500 ring-4 ring-blue-500/40 z-10 scale-[1.02]' : 'border-zinc-800 hover:border-zinc-600'
                  } ${page.isDeleted ? 'opacity-30 grayscale scale-[0.98]' : ''}`}
                >
                  {/* 파일 식별 사이드바 (좌측 5px 전체 수직 바) */}
                  {fIdx !== -1 && (
                    <div className="absolute inset-y-0 left-0 w-[5px] z-[45] shadow-[2px_0_5px_rgba(0,0,0,0.5)]" style={{ backgroundColor: fileColor }} />
                  )}

                  <div className="w-full h-full p-1 flex items-center justify-center transition-transform duration-500" style={rotateStyles}>
                    {page.thumbUrl ? (
                      <img src={page.thumbUrl} className="w-full h-full object-contain" alt={`Page ${idx + 1}`} />
                    ) : page.type === 'blank' ? (
                      <div className="w-full h-full p-2 flex items-center justify-center">
                        <div 
                          className="bg-white flex flex-col items-center justify-center border border-zinc-200 rounded-sm shadow-xl"
                          style={{ aspectRatio: docAspectRatio, height: '100%', width: 'auto' }}
                        >
                          <PlusSquare size={24} className="text-zinc-100 mb-1" />
                          <span className="text-[8px] font-black text-zinc-300 uppercase tracking-tighter">Blank Page</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center space-y-2 opacity-10">
                        <Loader2 className="animate-spin text-white" size={24} />
                      </div>
                    )}
                  </div>
                  
                  {page.split === 'vertical' && (
                    <div className={`absolute inset-y-0 left-1/2 w-[3px] bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)] z-40 transition-all ${isSelected ? 'opacity-100 scale-x-125' : 'opacity-40'}`} />
                  )}
                  {page.split === 'horizontal' && (
                    <div className={`absolute inset-x-0 top-1/2 h-[3px] bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)] z-40 transition-all ${isSelected ? 'opacity-100 scale-y-125' : 'opacity-40'}`} />
                  )}
                  {page.split === 'saddle' && (
                    <div className={`absolute inset-y-0 left-1/2 w-[3px] border-l-2 border-dashed border-fuchsia-400 shadow-[0_0_12px_rgba(232,121,249,0.8)] z-40 transition-all ${isSelected ? 'opacity-100 scale-x-125' : 'opacity-40'}`} />
                  )}
                  
                  {page.isDeleted && (
                    <div className="absolute inset-0 bg-red-950/20 backdrop-blur-[1px] flex items-center justify-center z-50 animate-in zoom-in-95">
                      <Trash2 size={56} className="text-red-500 opacity-60 drop-shadow-2xl" />
                    </div>
                  )}

                  {/* 페이지 번호 텍스트 - 블러 없는 샤프한 강제 외곽선 */}
                  <div className="absolute bottom-3 left-4 flex flex-col items-start pointer-events-none z-[50]">
                    <div 
                      className="flex items-center space-x-1" 
                      style={{ filter: 'drop-shadow(1.5px 1.5px 0px #000) drop-shadow(-1.5px -1.5px 0px #000) drop-shadow(1.5px -1.5px 0px #000) drop-shadow(-1.5px 1.5px 0px #000) drop-shadow(0px 3px 2px rgba(0,0,0,1))' }}
                    >
                      <span className={`text-2xl font-black font-mono tracking-tighter ${ (idx + 1) % 2 === 1 ? 'text-blue-400' : 'text-orange-400' }`}>
                        P.{idx + 1}
                      </span>
                    </div>
                  </div>

                  {isSelected && (
                    <div className="absolute top-2 right-2 w-7 h-7 bg-blue-500 rounded-full flex items-center justify-center shadow-2xl ring-2 ring-white/30 z-30 animate-in zoom-in-50 duration-200">
                      <Check size={16} className="text-white" strokeWidth={4} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderProgressOverlay = () => isProcessing && (
    <div className="absolute inset-0 z-[100] bg-zinc-950/80 backdrop-blur-xl flex flex-col items-center justify-center p-10 animate-in fade-in duration-300">
      <div className="relative w-24 h-24 mb-8">
        <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-black text-blue-500 font-mono">{progress}%</span>
        </div>
      </div>
      <h3 className="text-2xl font-black text-white mb-3 tracking-tight">{statusMessage || 'PDF 작업 처리 중...'}</h3>
      <div className="w-80 h-1.5 bg-zinc-800 rounded-full overflow-hidden shadow-inner shrink-0">
        <div className="h-full bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.6)] transition-all duration-500 ease-out" style={{ width: `${progress}%` }}></div>
      </div>
      <p className="mt-8 text-xs text-zinc-500 font-medium bg-zinc-900 px-4 py-2 rounded-full border border-zinc-800">잠시만 기다려주세요. 페이지 수에 따라 시간이 걸릴 수 있습니다.</p>
    </div>
  );

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xl animate-in fade-in duration-300"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="bg-zinc-900 w-full max-w-[1550px] h-[94vh] rounded-[2.5rem] shadow-2xl border border-zinc-800/50 flex flex-col overflow-hidden relative">
        {renderHeader()}
        <div className="flex-1 flex overflow-hidden">
          {renderSidebar()}
          {renderMain()}
        </div>
        {renderProgressOverlay()}
        
        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept=".pdf"
          multiple
        />
      </div>

      {/* [Smart Export Pre-Action Modal] Always on top */}
      {showExportDeleteConfirm?.show && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-xl animate-in fade-in duration-300">
          <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-12 max-w-md w-full shadow-[0_0_100px_rgba(37,99,235,0.2)] animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 bg-blue-600/20 rounded-3xl flex items-center justify-center mb-8 mx-auto rotate-12">
              <Download size={40} className="text-blue-500" />
            </div>
            
            <h3 className="text-2xl font-black text-white text-center mb-3 tracking-tight italic uppercase">
              Export Setup
            </h3>
            
            <p className="text-[13px] text-zinc-400 text-center mb-10 leading-relaxed px-4">
              선택하신 <span className="text-blue-400 font-black">{showExportDeleteConfirm.indices.size}개</span>의 페이지를 안전하게 추출합니다.<br/>
              저장 후 원본 데이터의 처리 방식을 선택해주세요.
            </p>
            
            <div className="space-y-4">
              <button 
                onClick={() => handleExportSelected(true, showExportDeleteConfirm.indices)}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-black text-sm shadow-xl shadow-blue-500/20 flex items-center justify-center space-x-3 active:scale-[0.98] transition-all group"
              >
                <Trash2 size={18} />
                <span>추출 저장 후 원본에서 즉시 삭제</span>
              </button>
              <button 
                onClick={() => handleExportSelected(false, showExportDeleteConfirm.indices)}
                className="w-full py-4 bg-zinc-800 hover:bg-zinc-700 text-white rounded-2xl font-black text-sm flex items-center justify-center space-x-3 active:scale-[0.98] transition-all border border-zinc-700"
              >
                <CheckCircle2 size={18} />
                <span>추출 저장만 하고 원본은 그대로 유지</span>
              </button>
              
              <div className="pt-4 flex justify-center">
                <button 
                  onClick={() => setShowExportDeleteConfirm(null)}
                  className="text-zinc-600 hover:text-zinc-400 font-bold text-xs transition-colors underline underline-offset-8"
                >작업 취소하고 돌아가기</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PdfMergeModal;
