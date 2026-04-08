import React, { useState, useRef } from 'react';
import { X, FilePlus, ArrowRight, ArrowDown, Shuffle, RotateCw, Trash2, FileText, Check, AlertTriangle, Loader2, GripVertical, PlusSquare, Columns, Rows, FolderOpen, ExternalLink, CheckCircle2, Scissors, Square, MousePointer2, Layers, Zap, Download, ChevronUp, ChevronDown, BookOpen, Maximize, RefreshCw, PlusCircle, LayoutGrid, List } from 'lucide-react';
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

export const PdfMergeModal: React.FC<PdfMergeModalProps> = ({ onClose, onFileLoad, initialTab }) => {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [visualPages, setVisualPages] = useState<VisualPageItem[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [showSelectMenu, setShowSelectMenu] = useState(false);
  const selectMenuRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit' | null>(initialTab || null);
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
  const [layoutMode, setLayoutMode] = useState<'default' | 'horizontal' | 'vertical'>('vertical');
  const [mode, setMode] = useState<MergeMode>('merge');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');

  const [targetWidth, setTargetWidth] = useState<number>(0);
  const [targetHeight, setTargetHeight] = useState<number>(0);
  const [isAutoScale, setIsAutoScale] = useState<boolean>(true);
  const [globalMargin, setGlobalMargin] = useState<number>(0);
  const [originalDir, setOriginalDir] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [docAspectRatio, setDocAspectRatio] = React.useState<number>(0.707);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [isBatchApplying, setIsBatchApplying] = useState(false);
  const [batchMode, setBatchMode] = useState<'extract' | 'delete'>('extract');
  const [undoStack, setUndoStack] = useState<{ visualPages: VisualPageItem[], files: FileItem[] }[]>([]);
  const [showExportDeleteConfirm, setShowExportDeleteConfirm] = useState<{ show: boolean, indices: Set<number>, preConfirm?: boolean } | null>(null);
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);


  // [SMART SYNC] Auto-populate ranges based on selection
  React.useEffect(() => {
    if (selectedIndices.size > 0) {
      const sortedList = Array.from(selectedIndices).map(i => i + 1).sort((a, b) => a - b);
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

  React.useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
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

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (selectMenuRef.current && !selectMenuRef.current.contains(event.target as Node)) {
        setShowSelectMenu(false);
      }
    };
    if (showSelectMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showSelectMenu]);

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

  const applyBatchActions = async () => {
    if (batchMode === 'extract') {
      const indices = getIndicesToProcess('extract');
      if (indices.size === 0) {
        alert("저장할 페이지를 선택하거나 범위를 입력해주세요.");
        return;
      }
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

      for (const idx of Array.from(indicesToExport).sort((a, b) => a - b)) {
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
        const lastIdx = Array.from(selectedIndices).sort((a, b) => b - a)[0];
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
                if (viewport.width > 0 && viewport.height > 0) {
                  setDocAspectRatio(viewport.width / viewport.height);
                }
                setVisualPages(prev => prev.map(p =>
                  p.id === item.id ? { ...p, thumbUrl } : p
                ));
              }
            } catch (err) {
              console.error(`Page thumbnail error`, err);
            }
          }
          await pdf.destroy();
        } catch (e) {
          console.error("Thumb render error", e);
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
    setExtractRange('');
    setDeleteRange('');
    setTargetPages('');
    setInsertCount(1);
    setStatusMessage('');
    setProgress(0);
    setResetConfirm(false);
  };

  const handleMerge = async (shouldLoad: boolean, nextPages?: VisualPageItem[]) => {
    if (files.length === 0) return;
    if (shouldLoad) pushHistory();

    const targetPagesSource = nextPages || visualPages;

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
      const processSequence = targetPagesSource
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
        if (!shouldLoad && files[0] && (files[0].file as any).path) {
          const fullPath = (files[0].file as any).path;
          const dir = fullPath.substring(0, fullPath.lastIndexOf('\\') + 1 || fullPath.lastIndexOf('/') + 1);
          targetPath = dir + outputName;
        }

        const result = await electronAPI.mergePdfsNative({
          sequence: processSequence,
          targetPath,
          openFolder: !shouldLoad,
          centerBleed,
          targetWidth,
          targetHeight,
          isAutoScale,
          globalMargin
        });

        if (!result.success) throw new Error(result.error);

        if (shouldLoad) {
          const res = await electronAPI.readFileBuffer(result.path);
          if (!res.success) throw new Error("File read failed.");
          const buffer = res.buffer;
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pageCount = pdf.getPageCount();
          const fileId = Math.random().toString(36).substring(2, 9);

          const newFileObj = new File([buffer], outputName, { type: 'application/pdf' });
          Object.defineProperty(newFileObj, 'path', { value: result.path });

          setFiles([{ file: newFileObj, id: fileId, pageCount, rotation: 0 }]);
          setVisualPages(Array.from({ length: pageCount }, (_, j) => ({
            id: `${fileId}-${j}-${Math.random().toString(36).substring(2, 5)}`,
            type: 'page',
            fileId: fileId,
            originalPageIndex: j,
            rotation: 0,
            split: 'none',
            isDeleted: false,
            fileName: outputName
          })));
          setSelectedIndices(new Set());
          setUndoStack([]);
          setTargetWidth(0);
          setTargetHeight(0);
          setGlobalMargin(0);
          setProgress(100);
          setTimeout(() => { setIsProcessing(false); setStatusMessage(''); }, 500);
        } else {
          // [FIX] Attach result.path to the File object so Electron can find the actual content
          const finalFile = new File([], outputName, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: result.path });
          
          onFileLoad(finalFile, false);
          
          // Reset states so it doesn't show "Complete!" when reopened
          setIsProcessing(false);
          setProgress(0);
          setStatusMessage('');
          
          onClose();
        }
      }
    } catch (error: any) {
      console.error(error);
      setStatusMessage('오류: ' + (error.message || '알 수 없는 오류'));
      setIsProcessing(false);
    }
  };

  const handleSplitExecution = async () => {
    if (selectedIndices.size === 0) return;
    
    // Calculate new state synchronously
    const nextPages = visualPages.map((p, i) => 
      selectedIndices.has(i) ? { ...p, split: splitMode, centerBleed: centerBleed } : p
    );
    
    // Update state AND pass directly to merge for instant result
    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    await handleMerge(true, nextPages);
  };

  const handleBatchExecution = async () => {
    pushHistory();
    
    // Calculate range logic synchronously
    const indicesToProcess = new Set<number>();
    const rangeText = batchMode === 'extract' ? extractRange : deleteRange;
    
    if (rangeText.trim()) {
      rangeText.split(',').forEach(p => {
        if (p.includes('-')) {
          const [start, end] = p.split('-').map(s => parseInt(s.trim()));
          if (!isNaN(start) && !isNaN(end)) for (let i = start; i <= end; i++) indicesToProcess.add(i - 1);
        } else {
          const val = parseInt(p.trim());
          if (!isNaN(val)) indicesToProcess.add(val - 1);
        }
      });
    } else {
      selectedIndices.forEach(idx => indicesToProcess.add(idx));
    }

    if (indicesToProcess.size === 0) return;

    let nextPages: VisualPageItem[];
    if (batchMode === 'extract') {
      nextPages = Array.from(indicesToProcess).sort((a,b)=>a-b).map(idx => ({...visualPages[idx]}));
    } else {
      nextPages = visualPages.filter((_, i) => !indicesToProcess.has(i));
    }

    setVisualPages(nextPages);
    setSelectedIndices(new Set());
    await handleMerge(true, nextPages);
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
          </div>
        </div>

        <div className="flex-1 px-8 flex items-center justify-center overflow-hidden">
          {files.length > 0 && (
            <div className="flex items-center flex-wrap gap-2 justify-center max-h-[80px] overflow-y-auto scrollbar-none">
              {files.map((f, i) => (
                <div key={f.id}
                  style={{ backgroundColor: `${FILE_COLORS[i % FILE_COLORS.length]}15`, borderColor: FILE_COLORS[i % FILE_COLORS.length], color: FILE_COLORS[i % FILE_COLORS.length] }}
                  className="px-2.5 py-1.5 text-[11px] font-black border-2 rounded-xl flex items-center space-x-2 animate-in zoom-in-95 shadow-xl"
                >
                  <span className="flex items-center justify-center min-w-[20px] h-[20px] bg-black/40 rounded-lg text-xs border border-white/20 text-white">{i + 1}</span>
                  <span className="truncate max-w-[150px] text-white/90">{f.file.name}</span>
                  <button onClick={(e) => { e.stopPropagation(); removeFile(f.id); }} className="hover:text-red-500 transition-colors"><X size={12} strokeWidth={3} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center space-x-3">
        <button onClick={handleReset} className={`flex items-center space-x-2 px-4 py-2 rounded-xl border transition-all ${resetConfirm ? 'bg-red-600 border-red-500 text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-red-400'}`}>
          <Shuffle size={14} />
          <span className="text-xs font-bold">{resetConfirm ? '정말 초기화?' : '초기화'}</span>
        </button>
        <button onClick={onClose} className="p-2 text-zinc-500 hover:text-white rounded-full"><X size={24} /></button>
      </div>
    </div>
  );

  const renderAccordionItem = (id: string, title: string, icon: React.ReactNode, children: React.ReactNode) => {
    const isOpen = openAccordion === id;

    return (
      <div className={`transition-all duration-300 rounded-[18px] border ${isOpen
          ? 'bg-zinc-800 border-zinc-700 shadow-xl'
          : 'bg-zinc-900/40 border-zinc-800/50 hover:bg-zinc-900/60 hover:border-zinc-800'
        }`}>
        <button
          onClick={() => {
            setOpenAccordion(isOpen ? null : id);
            if (['combine', 'split', 'edit'].includes(id)) setActiveTab(id as any);
          }}
          className={`w-full h-[62px] px-5 flex items-center justify-between group transition-colors ${isOpen ? 'text-white' : 'text-zinc-400'}`}
        >
          <div className="flex items-center space-x-4">
            <div className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${isOpen
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-950 text-zinc-500 group-hover:text-zinc-300'
              }`}>
              {React.cloneElement(icon as React.ReactElement, { size: 19, strokeWidth: 2.5 })}
            </div>
            <span className={`text-[13px] font-black tracking-tight ${isOpen ? 'text-blue-400' : 'group-hover:text-zinc-200'}`}>
              {title}
            </span>
          </div>
          <ArrowDown size={14} className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-blue-500' : 'text-zinc-700'}`} />
        </button>
        {isOpen && (
          <div className="px-4 pb-4 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="pt-0.5 border-t border-zinc-700/50 h-0 w-full mb-3" />
            <div className="space-y-3">
              {children}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderSidebar = () => {
    return (
      <div className="w-[360px] bg-zinc-950 border-r border-zinc-900 flex flex-col h-full overflow-hidden select-none shadow-[20px_0_50px_rgba(0,0,0,0.5)] z-20">
        <div className="flex-1 overflow-y-auto scrollbar-none pb-4">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full px-6 py-6 border-b border-white/5 bg-gradient-to-b from-blue-600/[0.08] to-transparent hover:from-blue-600/[0.15] hover:bg-blue-600/[0.02] transition-all group flex items-center justify-center space-x-4 mb-1 relative overflow-hidden active:bg-blue-600/[0.05]"
          >
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-500/20 group-hover:scale-110 group-hover:rotate-90 transition-all duration-500">
              <PlusSquare size={22} />
            </div>
            <div className="flex flex-col items-start space-y-0.5">
              <span className="text-[16px] font-black text-white tracking-tight uppercase">새 PDF 문서 불러오기</span>
              <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest leading-none">클릭하여 PDF 파일을 불러옵니다</span>
            </div>
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.02] to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
          </button>

          <div className="px-4 space-y-3">
            {renderAccordionItem('combine', 'PDF 합치기 및 결합', <Layers size={18} />, (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setMode('interleave')} className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center space-y-1.5 group/btn ${mode === 'interleave' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}><Layers size={20} className="group-hover/btn:scale-110 transition-transform" /><span className="text-[10px] font-black uppercase tracking-wider">교차 병합</span></button>
                  <button onClick={() => setMode('shuffle')} className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center space-y-1.5 group/btn ${mode === 'shuffle' ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-500/20' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'}`}><Shuffle size={20} className="group-hover/btn:scale-110 transition-transform" /><span className="text-[10px] font-black uppercase tracking-wider">페이지 셔플</span></button>
                </div>
                <button onClick={() => handleMerge(true)} className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-[16px] transition-all text-[13px] font-black border border-white/5 hover:border-zinc-700 shadow-lg active:scale-[0.98] group/preview">
                  <RefreshCw size={18} className="group-hover/preview:rotate-180 transition-transform duration-500" />
                  <span>병합 내용 미리보기에 반영</span>
                </button>
              </div>
            ))}

            {renderAccordionItem('split', '페이지 분할 처리', <Scissors size={18} />, (
              <div className="space-y-3">
                <div className="flex bg-zinc-950 p-1 rounded-2xl border border-white/5">
                  <button onClick={() => setSplitMode('horizontal')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'horizontal' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                    <Rows size={16} /><span className="text-[9px] font-black mt-1 uppercase">가로</span>
                  </button>
                  <button onClick={() => setSplitMode('vertical')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'vertical' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                    <Columns size={16} /><span className="text-[9px] font-black mt-1 uppercase">세로</span>
                  </button>
                  <button onClick={() => setSplitMode('saddle')} className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${splitMode === 'saddle' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-500 hover:text-zinc-300'}`}>
                    <BookOpen size={16} /><span className="text-[9px] font-black mt-1 uppercase">중철해체</span>
                  </button>
                </div>
                
                <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl py-2 px-4 flex items-center justify-between focus-within:border-blue-500/50 transition-all">
                  <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest leading-none text-left">중앙 중첩 도련 (mm)</span>
                  <input type="number" value={centerBleed || ''} onChange={(e) => setCenterBleed(parseFloat(e.target.value) || 0)} className="bg-transparent text-[14px] font-black text-blue-400 focus:outline-none placeholder:text-zinc-800 w-12 text-right" placeholder="0" />
                </div>

                <button 
                  onClick={handleSplitExecution}
                  disabled={selectedIndices.size === 0}
                  className="w-full h-[40px] flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all font-black text-[12px] shadow-[0_4px_15px_rgba(37,99,235,0.3)] active:scale-95 group/slex"
                >
                  <Scissors size={14} className="group-hover/slex:rotate-12 transition-transform" />
                  <span>설정 내용으로 페이지 분할 실행</span>
                </button>
              </div>
            ))}

            {renderAccordionItem('edit', '시각적 편집전용', <MousePointer2 size={18} />, (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => { pushHistory(); setVisualPages(prev => prev.map((p, i) => selectedIndices.has(i) ? { ...p, rotation: (p.rotation + 90) % 360 } : p)); }} disabled={selectedIndices.size === 0} className="flex flex-col items-center justify-center py-3.5 bg-zinc-900 border border-zinc-800 rounded-2xl hover:bg-zinc-800 hover:border-zinc-700 text-zinc-300 disabled:opacity-20 transition-all group/edit">
                    <RotateCw size={18} className="mb-1.5 text-blue-500 group-hover/edit:rotate-90 transition-transform duration-500" />
                    <span className="text-[10px] font-black uppercase tracking-tight">90° 회전</span>
                  </button>
                  <button onClick={() => { pushHistory(); setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i))); setSelectedIndices(new Set()); }} disabled={selectedIndices.size === 0} className="flex flex-col items-center justify-center py-3.5 bg-zinc-900 border border-zinc-800 rounded-2xl hover:bg-red-950/20 hover:border-red-900/50 text-zinc-300 disabled:opacity-20 transition-all group/del">
                    <Trash2 size={18} className="mb-1.5 text-red-500 group-hover/del:scale-110 transition-transform" />
                    <span className="text-[10px] font-black uppercase tracking-tight">선택 삭제</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-zinc-800/50" />

                {/* Batch Range Actions */}
                <div className="space-y-3">
                  <div className="flex bg-zinc-950 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                    <button onClick={() => setBatchMode('extract')} className={`flex-1 py-1.5 text-[10px] font-black rounded-xl transition-all ${batchMode === 'extract' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>추출 모드</button>
                    <button onClick={() => setBatchMode('delete')} className={`flex-1 py-1.5 text-[10px] font-black rounded-xl transition-all ${batchMode === 'delete' ? 'bg-red-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>삭제 모드</button>
                  </div>
                  <div className="relative group/input">
                    <textarea
                      value={batchMode === 'extract' ? extractRange : deleteRange}
                      onChange={(e) => batchMode === 'extract' ? setExtractRange(e.target.value) : setDeleteRange(e.target.value)}
                      placeholder="예: 1-5, 8 (전체는 비워두기)"
                      className="w-full bg-zinc-900/50 border border-zinc-800 rounded-2xl p-3 pt-4 text-[13px] font-mono resize-none h-18 text-zinc-200 focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-zinc-700"
                    />
                    <div className="absolute right-3 top-2 text-[8px] font-black text-zinc-600 uppercase tracking-widest">{batchMode === 'extract' ? '추출 범위' : '삭제 범위'}</div>
                  </div>
                  <button 
                    onClick={handleBatchExecution}
                    className={`w-full flex items-center justify-center space-x-3 py-3 rounded-[16px] transition-all text-[12px] font-black active:scale-[0.98] shadow-lg ${batchMode === 'extract' ? 'bg-zinc-800 text-blue-400 border border-blue-900/30' : 'bg-red-950/30 text-red-400 border border-red-900/30'}`}
                  >
                    {batchMode === 'extract' ? <ExternalLink size={16} /> : <Trash2 size={16} />}
                    <span>범위 {batchMode === 'extract' ? '추출' : '삭제'} 실행</span>
                  </button>
                </div>
              </div>
            ))}

            {renderAccordionItem('size', '크기 및 여백 설정', <Maximize size={18} />, (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl py-2.5 px-4 flex flex-col focus-within:border-blue-500/50 transition-all">
                    <span className="text-[9px] text-zinc-500 font-black mb-0.5 uppercase tracking-widest leading-none">가로 (mm)</span>
                    <input type="number" value={targetWidth || ''} onChange={(e) => setTargetWidth(parseFloat(e.target.value) || 0)} className="bg-transparent text-[15px] font-black text-blue-400 focus:outline-none placeholder:text-zinc-800" placeholder="0" />
                  </div>
                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl py-2.5 px-4 flex flex-col focus-within:border-blue-500/50 transition-all">
                    <span className="text-[9px] text-zinc-500 font-black mb-0.5 uppercase tracking-widest leading-none">세로 (mm)</span>
                    <input type="number" value={targetHeight || ''} onChange={(e) => setTargetHeight(parseFloat(e.target.value) || 0)} className="bg-transparent text-[15px] font-black text-blue-400 focus:outline-none placeholder:text-zinc-800" placeholder="0" />
                  </div>
                </div>

                <div className="flex items-center justify-between bg-zinc-900/40 p-3 rounded-2xl border border-white/5 transition-all">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-zinc-300 uppercase tracking-tight">비율 맞춰 키우기</span>
                    <span className="text-[8px] text-zinc-600 font-bold uppercase">비율 고정</span>
                  </div>
                  <button
                    onClick={() => setIsAutoScale(!isAutoScale)}
                    className={`w-10 h-5 rounded-full relative transition-all duration-300 ${isAutoScale ? 'bg-blue-600 shadow-[0_0_10px_rgba(37,99,235,0.3)]' : 'bg-zinc-800'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-md transition-all duration-300 ease-out ${isAutoScale ? 'left-5.5' : 'left-0.5'}`} />
                  </button>
                </div>

                <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl py-2.5 px-4 flex flex-col focus-within:border-emerald-500/50 transition-all">
                  <span className="text-[9px] text-zinc-500 font-black mb-0.5 uppercase tracking-widest leading-none">전체 여백 (mm)</span>
                  <input type="number" value={globalMargin || ''} onChange={(e) => setGlobalMargin(parseFloat(e.target.value) || 0)} className="bg-transparent text-[15px] font-black text-emerald-400 focus:outline-none placeholder:text-zinc-800" placeholder="0" />
                </div>
                
                <button onClick={() => handleMerge(true)} className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-[16px] transition-all text-[13px] font-black border border-white/5 hover:border-zinc-700 shadow-xl active:scale-[0.98] group/size">
                  <RefreshCw size={18} className="text-zinc-500 group-hover/size:rotate-180 transition-transform duration-500" />
                  <span>설정값 적용 및 미리보기 갱신</span>
                </button>
              </div>
            ))}

            {renderAccordionItem('blank', '빈 페이지 삽입', <PlusSquare size={18} />, (
              <div className="space-y-3">
                <div className="flex bg-zinc-950 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                  <button onClick={() => setInsertPos('before')} className={`flex-1 py-2 text-[11px] font-black rounded-xl transition-all ${insertPos === 'before' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>앞에 삽입</button>
                  <button onClick={() => setInsertPos('after')} className={`flex-1 py-2 text-[11px] font-black rounded-xl transition-all ${insertPos === 'after' ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-500 hover:text-zinc-300'}`}>뒤에 삽입</button>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 flex items-center justify-between px-5">
                  <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest">삽입 페이지 수</span>
                  <input
                    type="number"
                    value={insertCount}
                    onChange={(e) => setInsertCount(parseInt(e.target.value) || 1)}
                    className="w-16 bg-transparent text-lg font-black text-blue-400 focus:outline-none text-right"
                  />
                </div>
                <button
                  onClick={() => {
                    pushHistory();
                    let indicesToInsert = new Set<number>();
                    if (targetPages.trim()) {
                      targetPages.split(',').forEach(p => {
                        if (p.includes('-')) {
                          const [start, end] = p.split('-').map(s => parseInt(s.trim()));
                          if (!isNaN(start) && !isNaN(end)) for (let i = start; i <= end; i++) indicesToInsert.add(i - 1);
                        } else {
                          const val = parseInt(p.trim());
                          if (!isNaN(val)) indicesToInsert.add(val - 1);
                        }
                      });
                    } else indicesToInsert = selectedIndices;

                    let nextPages = [...visualPages];
                    Array.from(indicesToInsert).sort((a, b) => b - a).forEach(idx => {
                      for (let n = 0; n < insertCount; n++) {
                        nextPages.splice(insertPos === 'after' ? idx + 1 : idx, 0, { id: `blank-${Math.random().toString(36).substring(2, 9)}`, type: 'blank', rotation: 0, isDeleted: false });
                      }
                    });
                    setVisualPages(nextPages);
                    setSelectedIndices(new Set());
                  }}
                  className="w-full flex items-center justify-center space-x-3 py-4 bg-zinc-800/80 hover:bg-zinc-800 text-blue-400 font-black text-[13px] rounded-[16px] border border-white/5 shadow-2xl transition-all active:scale-[0.98] group/blank"
                >
                  <PlusCircle size={18} />
                  <span className="group-hover/blank:scale-105 transition-transform inline-block">빈 페이지 즉시 삽입</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* [NEW] Fixed Bottom Action Bar */}
        <div className="p-5 border-t border-white/5 bg-zinc-950/80 backdrop-blur-xl space-y-2.5">
          <button 
            onClick={() => handleMerge(false)}
            disabled={files.length === 0}
            className="w-full flex items-center justify-center space-x-3 h-[52px] bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white rounded-2xl transition-all font-black text-[14px] shadow-[0_8px_20px_rgba(37,99,235,0.3)] active:scale-95 group/main"
          >
            <Zap size={18} className="group-hover:scale-110 transition-transform" />
            <span>최종 결과 임포즈로 보내기</span>
          </button>
          
          <button 
            onClick={() => handleMerge(false)} /* Currently same logic, can be customized if needed */
            disabled={files.length === 0}
            className="w-full flex items-center justify-center space-x-3 h-[44px] bg-zinc-800 hover:bg-zinc-700 disabled:opacity-20 text-zinc-300 rounded-2xl transition-all font-bold text-[13px] border border-white/5 active:scale-95 group/save"
          >
            <Download size={16} />
            <span>파일 저장 및 폴더 열기</span>
          </button>
          
          <div className="text-center">
            <span className="text-[10px] text-zinc-600 font-medium uppercase tracking-widest">최종 결과물 생성 및 전송</span>
          </div>
        </div>
      </div>
    );
  };

  const renderMain = () => (
    <div className="flex-1 flex flex-col min-w-0 bg-zinc-950/30">
      <div className="flex items-center justify-between px-6 py-2 border-b border-zinc-800/80 bg-zinc-950/40 backdrop-blur-md overflow-visible relative z-[60]">
        <div className="flex items-center space-x-2 shrink-0 h-[34px]">
          <div className="flex items-center space-x-1">
            <div className="relative" ref={selectMenuRef}>
              <button 
                onClick={() => setShowSelectMenu(!showSelectMenu)}
                className="h-[34px] flex items-center space-x-2 px-3 bg-zinc-900 rounded-xl border border-zinc-800 text-[11px] font-black text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all active:scale-95"
              >
                <span>페이지 선택</span>
                <ChevronDown size={12} className={`transition-transform duration-200 ${showSelectMenu ? 'rotate-180' : ''}`} />
              </button>
              
              {showSelectMenu && (
                <div className="absolute top-full left-0 mt-2 w-40 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl z-[100] py-2 animate-in fade-in slide-in-from-top-2">
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    전체 선택
                  </button>
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => i % 2 === 0))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    홀수 페이지 선택
                  </button>
                  <button 
                    onClick={() => { setSelectedIndices(new Set(visualPages.map((_, i) => i).filter(i => i % 2 !== 0))); setShowSelectMenu(false); }}
                    className="w-full px-4 py-2.5 text-left text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    짝수 페이지 선택
                  </button>
                </div>
              )}
            </div>

            <button 
              onClick={() => setSelectedIndices(new Set())} 
              disabled={selectedIndices.size === 0}
              className={`h-[34px] px-4 text-[11px] font-black transition-all rounded-xl border ${selectedIndices.size > 0 ? 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800' : 'bg-transparent border-zinc-900 text-zinc-700 cursor-not-allowed opacity-50'}`}
            >
              선택 해제
            </button>
          </div>
          
          <div className="w-px h-5 bg-zinc-800/50 mx-1" />
          <button onClick={handleUndo} disabled={undoStack.length === 0} className={`h-full flex items-center space-x-2 px-3 bg-zinc-900 rounded-xl border transition-all text-[11px] font-black uppercase tracking-tighter ${undoStack.length > 0 ? 'border-zinc-700 text-orange-400 hover:bg-zinc-800' : 'border-zinc-800 text-zinc-600 opacity-50'}`}><RotateCw size={14} className="rotate-[-180deg]" /><span>작업 취소</span></button>
        </div>

        <div className="flex items-center space-x-1 ml-auto h-[34px]">
          {/* Zoom Controls */}
          <div className="h-full flex items-center bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 box-border">
            {[2, 3, 4].map(num => (
              <button 
                key={num}
                onClick={() => setLayoutMode(num === 2 ? 'horizontal' : num === 3 ? 'default' : 'vertical')}
                className={`w-7 h-full flex items-center justify-center rounded-lg text-[10px] font-black transition-all ${((num === 3 && layoutMode === 'default') || (num === 2 && layoutMode === 'horizontal') || (num === 4 && layoutMode === 'vertical')) ? 'bg-blue-600 text-white shadow-lg' : 'text-zinc-600 hover:text-zinc-300'}`}
              >
                {num}
              </button>
            ))}
          </div>

          {/* View Mode Controls */}
          <div className="h-full flex items-center bg-zinc-900 rounded-xl p-0.5 border border-zinc-800 box-border">
            <button onClick={() => setViewMode('grid')} title="그리드 보기" className={`w-7 h-full flex items-center justify-center rounded-lg transition-all ${viewMode === 'grid' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-600 hover:text-zinc-400'}`}><LayoutGrid size={15} /></button>
            <button onClick={() => setViewMode('list')} title="리스트 보기" className={`w-7 h-7 flex items-center justify-center rounded-lg transition-all ${viewMode === 'list' ? 'bg-zinc-800 text-blue-400 shadow-inner' : 'text-zinc-600 hover:text-zinc-400'}`}><List size={15} /></button>
          </div>

          {/* Page Stats */}
          <div className="h-full flex items-center space-x-2 text-[11px] text-zinc-500 font-black tracking-tighter bg-zinc-900 px-3 rounded-xl border border-zinc-800 uppercase box-border">
            <span>전체 <span className="text-zinc-200 ml-0.5">{visualPages.length}</span></span>
            <span className="text-zinc-700 font-normal opacity-50 mx-1">|</span>
            <span>선택 <span className={`ml-0.5 ${selectedIndices.size > 0 ? 'text-blue-400' : 'text-zinc-600'}`}>{selectedIndices.size}</span></span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8 scrollbar-thin">
        {visualPages.length === 0 ? (
          <div onClick={() => fileInputRef.current?.click()} className="h-full border-2 border-dashed border-zinc-800 rounded-[2.5rem] flex flex-col items-center justify-center text-zinc-600 hover:border-zinc-700 hover:bg-zinc-900/40 transition-all cursor-pointer group">
            <div className="w-20 h-20 bg-zinc-800 rounded-3xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-blue-600/20 group-hover:text-blue-500 transition-all"><FilePlus size={32} /></div>
            <p className="font-bold text-xl text-zinc-400">PDF 파일을 드래그하여 놓으세요</p>
          </div>
        ) : (
          <div className={`grid gap-4 ${
            viewMode === 'list' 
              ? 'grid-cols-1' 
              : layoutMode === 'horizontal' 
                ? 'grid-cols-2' 
                : layoutMode === 'default' 
                  ? 'grid-cols-3' 
                  : layoutMode === 'vertical' 
                    ? 'grid-cols-4' 
                    : 'grid-cols-5'
          }`}>
            {visualPages.map((page, idx) => {
              const rotateStyles = { transform: `rotate(${page.rotation}deg)` };
              const fIdx = files.findIndex(f => f.id === page.fileId);
              const fileColor = fIdx !== -1 ? FILE_COLORS[fIdx % FILE_COLORS.length] : 'transparent';
              const isSelected = selectedIndices.has(idx);
              
              // [NEW] Live preview: Show split line if page already has it OR if it's selected
              const activeSplit = (page.split && page.split !== 'none') ? page.split : (isSelected ? splitMode : null);
              const activeBleed = (page.split && page.split !== 'none') ? (page.centerBleed ?? 0) : centerBleed;

              return (
                <div key={page.id}
                  onClick={(e) => {
                    const newSelected = new Set(selectedIndices);
                    if (e.shiftKey && selectedIndices.size > 0) {
                      const last = Array.from(selectedIndices).pop() || 0;
                      const start = Math.min(last, idx); const end = Math.max(last, idx);
                      for (let i = start; i <= end; i++) newSelected.add(i);
                    } else {
                      if (newSelected.has(idx)) newSelected.delete(idx); else newSelected.add(idx);
                    }
                    setSelectedIndices(newSelected);
                  }}
                  className={`group relative aspect-[1.4/1] bg-zinc-950 rounded-lg overflow-hidden shadow-2xl border-2 transition-all cursor-pointer ${isSelected ? 'border-blue-500 ring-4 ring-blue-500/40 scale-[1.02]' : 'border-zinc-800 hover:border-zinc-600'} ${page.isDeleted ? 'opacity-30 grayscale scale-[0.98]' : ''}`}
                >
                  {fIdx !== -1 && <div className="absolute inset-y-0 left-0 w-[5px] z-[45]" style={{ backgroundColor: fileColor }} />}
                  <div className="w-full h-full p-1 flex items-center justify-center" style={rotateStyles}>
                    {page.thumbUrl ? <img src={page.thumbUrl} className="w-full h-full object-contain" alt="" /> : page.type === 'blank' ? <div className="bg-white" style={{ aspectRatio: docAspectRatio, height: '80%' }} /> : <Loader2 className="animate-spin text-zinc-800" />}
                  </div>
                  {page.isDeleted && <div className="absolute inset-0 bg-red-950/20 backdrop-blur-[1px] flex items-center justify-center z-50"><Trash2 size={48} className="text-red-500/60" /></div>}
                  <div className="absolute bottom-3 left-4 pointer-events-none z-[50]" style={{ filter: 'drop-shadow(2px 2px 2px #000)' }}>
                    <span className={`text-xl font-black font-mono ${idx % 2 === 0 ? 'text-blue-400' : 'text-orange-400'}`}>P.{idx + 1}</span>
                  </div>
                  {isSelected && <div className="absolute top-2 right-2 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center z-[60] shadow-lg border-2 border-white"><Check size={14} className="text-white" strokeWidth={4} /></div>}
                  
                  {/* Visual Split Guide (Live & Applied) */}
                  {activeSplit && (activeSplit as string) !== 'none' && (
                    <div className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center">
                      {activeSplit === 'horizontal' ? (
                        <div className="w-full h-px border-t-[3px] border-dashed border-blue-400 relative shadow-[0_0_10px_rgba(96,165,250,0.5)]">
                          <div className="absolute left-1/2 -translate-x-1/2 -top-3.5 bg-blue-500 text-white text-[9px] px-2 py-0.5 rounded-full font-black shadow-xl border border-blue-400">가로 분할 {activeBleed > 0 ? `(${activeBleed}mm)` : ''}</div>
                        </div>
                      ) : (
                        <div className="h-full w-px border-l-[3px] border-dashed border-blue-400 relative shadow-[0_0_10px_rgba(96,165,250,0.5)]">
                          <div className="absolute top-1/2 -translate-y-1/2 -left-4 -rotate-90 origin-center whitespace-nowrap bg-blue-500 text-white text-[9px] px-2 py-0.5 rounded-full font-black shadow-xl border border-blue-400">
                            {activeSplit === 'saddle' ? '중철해체' : '세로 분할'} {activeBleed > 0 ? `(${activeBleed}mm)` : ''}
                          </div>
                        </div>
                      )}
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
      <div className="relative w-20 h-20 mb-8"><div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin"></div><div className="absolute inset-0 flex items-center justify-center"><span className="text-sm font-black text-blue-500">{progress}%</span></div></div>
      <h3 className="text-xl font-black text-white mb-3">{statusMessage}</h3>
      <div className="w-64 h-1 bg-zinc-800 rounded-full overflow-hidden"><div className="h-full bg-blue-500 transition-all duration-300" style={{ width: `${progress}%` }}></div></div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xl animate-in fade-in duration-300" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
      <div className="bg-zinc-900 w-full max-w-[1500px] h-[92vh] rounded-[2.5rem] shadow-2xl border border-zinc-800/50 flex flex-col overflow-hidden relative">
        {renderHeader()}
        <div className="flex-1 flex overflow-hidden">
          {renderSidebar()}
          {renderMain()}
        </div>
        {renderProgressOverlay()}
        <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".pdf" multiple />
      </div>

      {showExportDeleteConfirm?.show && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-xl animate-in fade-in">
          <div className="bg-zinc-900 border border-zinc-800 rounded-[2.5rem] p-10 max-w-sm w-full text-center">
            <Download size={40} className="text-blue-500 mx-auto mb-6" />
            <h3 className="text-xl font-black text-white mb-2 italic uppercase">Export Options</h3>
            <p className="text-xs text-zinc-400 mb-8 leading-relaxed">선택한 {showExportDeleteConfirm.indices.size}페이지를 추출 중입니다.<br />문서에서 삭제할까요?</p>
            <div className="space-y-3">
              <button onClick={() => handleExportSelected(true, showExportDeleteConfirm.indices)} className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black text-xs shadow-xl active:scale-95 transition-all">추출 저장 후 즉시 삭제</button>
              <button onClick={() => handleExportSelected(false, showExportDeleteConfirm.indices)} className="w-full py-4 bg-zinc-800 text-white rounded-2xl font-black text-xs border border-zinc-700">추출 저장만 수행</button>
              <button onClick={() => setShowExportDeleteConfirm(null)} className="pt-4 text-zinc-600 hover:text-zinc-400 font-bold text-[10px] underline">취소</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PdfMergeModal;
