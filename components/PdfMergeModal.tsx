import React, { useState, useRef } from 'react';
import { X, FilePlus, ArrowRight, ArrowDown, Shuffle, RotateCw, Trash2, FileText, Check, AlertTriangle, Loader2, GripVertical, PlusSquare, Columns, Rows, FolderOpen, ExternalLink, CheckCircle2 } from 'lucide-react';
import { PDFDocument, degrees } from 'pdf-lib';
import { useSettings } from '../state/AppContext';

interface PdfMergeModalProps {
  onClose: () => void;
  onFileLoad: (file: File, isReplacement: boolean) => void;
}

type MergeMode = 'merge' | 'interleave' | 'reverse';

interface FileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
}

export const PdfMergeModal: React.FC<PdfMergeModalProps> = ({ onClose, onFileLoad }) => {
  const [activeTab, setActiveTab] = useState<'combine' | 'split' | 'edit'>('combine');
  const [splitMode, setSplitMode] = useState<'horizontal' | 'vertical' | 'saddle'>('horizontal');
  const [centerBleed, setCenterBleed] = useState(0);
  const [targetPages, setTargetPages] = useState('');
  const [insertCount, setInsertCount] = useState(1);
  const [pageRange, setPageRange] = useState('');
  
  const [files, setFiles] = useState<FileItem[]>([]);
  const [mode, setMode] = useState<MergeMode>('merge');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [repeatMode, setRepeatMode] = useState<'none' | 'front' | 'back'>('none');
  const [insertBlankPage, setInsertBlankPage] = useState(false);
  const [blankPageCount, setBlankPageCount] = useState(1);
  const [layoutMode, setLayoutMode] = useState<'default' | 'horizontal' | 'vertical'>('default');
  const [resetConfirm, setResetConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setIsProcessing(true);
      setStatusMessage('파일 정보 읽는 중...');

      const newFiles: FileItem[] = [];
      const inputFiles = Array.from(e.target.files);

      for (const file of inputFiles) {
        // [Safety Check] Skip page count for files larger than 100MB to prevent OOM
        if (file.size > 100 * 1024 * 1024) {
          newFiles.push({
            file,
            id: Math.random().toString(36).substring(2, 9),
            pageCount: undefined,
            rotation: 0
          });
          continue;
        }

        try {
          const buffer = await file.arrayBuffer();
          // ignoreEncryption: true allows reading page count even if encrypted (metadata access)
          const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          newFiles.push({
            file,
            id: Math.random().toString(36).substring(2, 9),
            pageCount: pdf.getPageCount(),
            rotation: 0
          });
        } catch (err) {
          console.warn("Failed to read page count", err);
          newFiles.push({
            file,
            id: Math.random().toString(36).substring(2, 9),
            pageCount: undefined,
            rotation: 0
          });
        }
      }

      setFiles(prev => [...prev, ...newFiles]);
      setIsProcessing(false);
      setStatusMessage('');
    }
    e.target.value = ''; // Reset input
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const rotateFile = (id: string) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id) {
        const newRotation = (f.rotation + 90) % 360;
        return { ...f, rotation: newRotation };
      }
      return f;
    }));
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index > 0) {
      const newFiles = [...files];
      [newFiles[index - 1], newFiles[index]] = [newFiles[index], newFiles[index - 1]];
      setFiles(newFiles);
    } else if (direction === 'down' && index < files.length - 1) {
      const newFiles = [...files];
      [newFiles[index], newFiles[index + 1]] = [newFiles[index + 1], newFiles[index]];
      setFiles(newFiles);
    }
  };

  // Drag and Drop Handlers
  const onDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    dragItem.current = index;
    e.dataTransfer.effectAllowed = "move";
    // Set a transparent drag image or custom styling if needed
  };

  const onDragEnter = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    dragOverItem.current = index;
    e.preventDefault();
  };

  const onDragEnd = () => {
    const startIdx = dragItem.current;
    const endIdx = dragOverItem.current;

    if (startIdx !== null && endIdx !== null && startIdx !== endIdx) {
      const newFiles = [...files];
      const draggedItem = newFiles[startIdx];
      newFiles.splice(startIdx, 1);
      newFiles.splice(endIdx, 0, draggedItem);
      setFiles(newFiles);
    }

    dragItem.current = null;
    dragOverItem.current = null;
  };

  const handleReset = () => {
    if (!resetConfirm) {
      setResetConfirm(true);
      setTimeout(() => setResetConfirm(false), 3000); // 3초 후 자동 취소
      return;
    }

    setFiles([]);
    setMode('merge');
    setRepeatMode('none');
    setInsertBlankPage(false);
    setBlankPageCount(1);
    setLayoutMode('default');
    setStatusMessage('');
    setProgress(0);
    setResetConfirm(false);
  };

  const handleMerge = async (shouldLoad: boolean) => {
    if (files.length === 0) return;

    setIsProcessing(true);
    setStatusMessage('PDF 처리 중...');
    setProgress(10);

      const getOutputFilename = () => {
        if (files.length === 0) return `ezimpo_${new Date().getTime()}.pdf`;
        const firstFile = files[0];
        const originalName = firstFile.file.name.replace(/\.[^/.]+$/, "");
        
        let actionName = '결과';
        if (activeTab === 'combine') actionName = '합치기';
        else if (activeTab === 'split') actionName = '나누기';
        else if (activeTab === 'edit') actionName = '편집';
        
        return `${originalName}_${actionName}.pdf`;
      };

    const outputName = getOutputFilename();

    try {
      const electronAPI = (window as any).electronAPI;

      if (electronAPI) {
        // [Electron Optimization] Offload to Main Process to prevent V8 2GB memory Allocation Failure

        // Listen to progress from main process
        const progressHandler = (data: { status: string, progress: number }) => {
          setStatusMessage(data.status);
          setProgress(data.progress);
        };
        electronAPI.onMergeProgress(progressHandler);

        // [REFINED] Always calculate target path to save to original folder
        let targetPath = undefined;
        if ((files[0].file as any).path) {
          const fullPath = (files[0].file as any).path;
          const dir = fullPath.substring(0, fullPath.lastIndexOf('\\') + 1 || fullPath.lastIndexOf('/') + 1);
          targetPath = dir + outputName;
        }

        const options = {
          files: files.map(f => ({ path: (f.file as any).path, rotation: f.rotation, name: f.file.name })),
          mode,
          layoutMode,
          repeatMode,
          insertBlankPage,
          blankPageCount,
          activeTab,
          splitMode,
          centerBleed,
          pageRange,
          targetPages,
          insertCount,
          targetPath,
          openFolder: !shouldLoad // Only open folder for direct save, not for 'Save and Load'
        };

        const result = await electronAPI.mergePdfsNative(options);

        if (!result.success) {
          throw new Error(result.error || "Native Error");
        }

        if (shouldLoad) {
          setStatusMessage('저장된 파일을 불러오는 중...');
          // Use false for isReplacement to trigger a fresh load and reset old state
          const file = new File([], outputName, { type: 'application/pdf' });
          Object.defineProperty(file, 'path', { value: result.path });
          onFileLoad(file, false); 
          
          setProgress(100);
          setTimeout(() => {
            setIsProcessing(false);
            onClose();
          }, 500);
        } else {
          setIsProcessing(false);
          setProgress(100);
          setStatusMessage('');
        }

        return; // Exit here
      }

      // [Web Fallback] For browser-only environments without electronAPI
      const mergedPdf = await PDFDocument.create();

      const loadedPdfs: PDFDocument[] = [];
      const copiedPagesMap: any[][] = [];
      const embeddedPagesMap: any[][] = [];

      // [Optimization] Pre-load and pre-copy/embed all pages to prevent
      // exponential file size growth and memory leaks (V8 2GB limit prevention)
      for (let i = 0; i < files.length; i++) {
        setStatusMessage(`${files[i].file.name} 구조 해석 중... (${i + 1}/${files.length})`);
        const fileBuffer = await files[i].file.arrayBuffer();
        // ignoreEncryption: true enables reading form encrypted documents if they don't have user passwords
        const pdf = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
        loadedPdfs.push(pdf);

        const indices = pdf.getPageIndices();

        // Pre-copy all pages at once (crucial for sharing fonts/images across pages)
        const copied = await mergedPdf.copyPages(pdf, indices);
        if (files[i].rotation !== 0) {
          for (const page of copied) {
            const existing = page.getRotation().angle;
            page.setRotation(degrees(existing + files[i].rotation));
          }
        }
        copiedPagesMap.push(copied);

        // Pre-embed for 2in1 modes
        if (layoutMode !== 'default') {
          const embedded = await mergedPdf.embedPages(pdf.getPages());
          embeddedPagesMap.push(embedded);
        }

        setProgress(((i + 1) / files.length) * 20); // 0~20% for preparation
      }

      // [Layout Logic] Buffer for 2-up imposition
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
            // Merge pendingPage and current page
            const p1 = pendingPage;
            const p2 = { emb, fileIndex, pageIndex, rotation: userRotation, srcPage: sourceDoc.getPages()[pageIndex] };

            // Calculate dimensions with rotation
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
            } else { // vertical
              canvasW = Math.max(d1.w, d2.w);
              canvasH = d1.h + d2.h;
            }

            const page = mergedPdf.addPage([canvasW, canvasH]);

            const draw = (embObj: any, d: any, x: number, y: number) => {
              let drawOpts: any = { x, y, width: embObj.width, height: embObj.height, rotate: degrees(d.rot) };

              // Adjust origin for rotation
              if (d.rot === 90) {
                drawOpts.x += d.w;
              } else if (d.rot === 180) {
                drawOpts.x += d.w;
                drawOpts.y += d.h;
              } else if (d.rot === 270) {
                drawOpts.y += d.h;
              }

              // Center alignment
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
              // Top (p1), Bottom (p2)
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
          setStatusMessage(`${files[i].file.name} 병합 중... (${i + 1}/${files.length})`);
          const pageCount = loadedPdfs[i].getPageCount();
          const targetIndices = new Set(
            (pageRange || "").split(',').map(p => parseInt(p.trim()) - 1).filter(p => !isNaN(p))
          );
          const copied = copiedPagesMap[i];
          const insertPositions = new Set(
            (targetPages || "").split(',').map(p => parseInt(p.trim())).filter(p => !isNaN(p))
          );

          for (let j = 0; j < pageCount; j++) {
            if (!pageRange || targetIndices.has(j)) {
              processPage(i, j);
            }
            if (insertPositions.has(j + 1)) {
              const pageSize = (copied[j] || copied[0]).getSize();
              for (let b = 0; b < (insertCount || 0); b++) {
                mergedPdf.addPage([pageSize.width, pageSize.height]);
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
          maxPages = loadedPdfs[1].getPageCount(); // 뒷 파일 기준
        } else if (repeatMode === 'back') {
          maxPages = loadedPdfs[0].getPageCount(); // 앞 파일 기준
        } else {
          maxPages = Math.max(...loadedPdfs.map(p => p.getPageCount()));
        }

        for (let i = 0; i < maxPages; i++) {
          setStatusMessage(`페이지 교차 병합 중... (${i + 1}/${maxPages})`);
          for (let j = 0; j < files.length; j++) {
            const pageCount = loadedPdfs[j].getPageCount();
            let sourcePageIndex = i;

            // [Feature] Repeat Logic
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
        onFileLoad(file, true); // [MODIFIED] Use replacement mode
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
      // [MODIFIED] Removed auto-close
      setTimeout(() => {
        setIsProcessing(false);
      }, 1000);

    } catch (error: any) {
      console.error(error);
      let msg = error.message || '알 수 없는 오류';
      if (msg.includes('Array buffer allocation failed') || msg.includes('Out of memory')) {
        msg = "메모리 부족으로 작업을 완료할 수 없습니다. 파일 크기가 너무 크거나 파일 수가 많습니다.";
      }
      setStatusMessage('오류 발생: ' + msg);
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-[600px] max-h-[80vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 bg-zinc-950">
          <div className="flex items-center space-x-2 text-zinc-100">
            <FilePlus className="text-blue-500" size={20} />
            <h2 className="font-bold text-lg">PDF 전문 유틸리티 (PDF Utility)</h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleReset}
              className={`text-xs px-3 py-1.5 rounded border transition-all cursor-pointer z-10 ${resetConfirm
                ? 'bg-red-600 border-red-500 text-white hover:bg-red-500'
                : 'text-zinc-400 border-zinc-700 hover:text-red-400 hover:border-red-500/50'
                }`}
              title="모든 설정 초기화"
            >
              {resetConfirm ? '정말 초기화?' : '초기화'}
            </button>
            <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-zinc-950 border-b border-zinc-800 p-1">
          <button
            onClick={() => setActiveTab('combine')}
            className={`flex-1 flex items-center justify-center space-x-2 py-2.5 rounded-lg transition-all text-xs font-bold ${
              activeTab === 'combine'
                ? 'bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/50'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <PlusSquare size={16} />
            <span>합치기</span>
          </button>
          <button
            onClick={() => setActiveTab('split')}
            className={`flex-1 flex items-center justify-center space-x-2 py-2.5 rounded-lg transition-all text-xs font-bold ${
              activeTab === 'split'
                ? 'bg-orange-600/20 text-orange-400 ring-1 ring-orange-500/50'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <Columns size={16} />
            <span>나누기</span>
          </button>
          <button
            onClick={() => setActiveTab('edit')}
            className={`flex-1 flex items-center justify-center space-x-2 py-2.5 rounded-lg transition-all text-xs font-bold ${
              activeTab === 'edit'
                ? 'bg-emerald-600/20 text-emerald-400 ring-1 ring-emerald-500/50'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <Rows size={16} />
            <span>추출/삭제/삽입</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">

          {/* Tab Specific Content */}
          {activeTab === 'combine' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
              {/* Mode Selection */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setMode('merge')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${mode === 'merge'
                    ? 'bg-blue-600/20 border-blue-500 text-blue-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <ArrowRight size={24} className="mb-2" />
                  <span className="text-xs font-bold">단순 병합</span>
                  <span className="text-[10px] opacity-60 mt-1">순서대로 연결</span>
                </button>

                <button
                  onClick={() => setMode('interleave')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${mode === 'interleave'
                    ? 'bg-purple-600/20 border-purple-500 text-purple-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Shuffle size={24} className="mb-2" />
                  <span className="text-xs font-bold">교차 병합</span>
                  <span className="text-[10px] opacity-60 mt-1">페이지 섞기 (앞/뒤)</span>
                </button>

                <button
                  onClick={() => setMode('reverse')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${mode === 'reverse'
                    ? 'bg-orange-600/20 border-orange-500 text-orange-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <RotateCw size={24} className="mb-2" />
                  <span className="text-xs font-bold">역순 병합</span>
                  <span className="text-[11px] opacity-60 mt-1">페이지 순서 반전</span>
                </button>
              </div>

              {/* Layout Selection */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setLayoutMode('default')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${layoutMode === 'default'
                    ? 'bg-zinc-600/20 border-zinc-400 text-zinc-200'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <FileText size={24} className="mb-2" />
                  <span className="text-xs font-bold">기본 (페이지 유지)</span>
                  <span className="text-[11px] opacity-60 mt-1">1페이지 = 1페이지</span>
                </button>

                <button
                  onClick={() => setLayoutMode('horizontal')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${layoutMode === 'horizontal'
                    ? 'bg-teal-600/20 border-teal-500 text-teal-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Columns size={24} className="mb-2" />
                  <span className="text-xs font-bold">좌우 합치기 (2in1)</span>
                  <span className="text-[11px] opacity-60 mt-1">2페이지를 가로로 배치</span>
                </button>

                <button
                  onClick={() => setLayoutMode('vertical')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${layoutMode === 'vertical'
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Rows size={24} className="mb-2" />
                  <span className="text-xs font-bold">상하 합치기 (2in1)</span>
                  <span className="text-[11px] opacity-60 mt-1">2페이지를 세로로 배치</span>
                </button>
              </div>

              {/* Options based on Mode */}
              {mode === 'interleave' && (
                <div className="bg-purple-900/20 border border-purple-500/30 rounded px-3 py-2">
                  <div className="text-xs text-zinc-400 mb-2 font-bold">반복 옵션 (1페이지 파일 반복)</div>
                  <div className="flex items-center space-x-4">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="repeatMode"
                        checked={repeatMode === 'none'}
                        onChange={() => setRepeatMode('none')}
                        className="text-purple-500"
                      />
                      <span className="text-xs text-zinc-300">반복 없음</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="repeatMode"
                        checked={repeatMode === 'front'}
                        onChange={() => setRepeatMode('front')}
                        className="text-purple-500"
                      />
                      <span className="text-xs text-zinc-300">앞면 반복</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="repeatMode"
                        checked={repeatMode === 'back'}
                        onChange={() => setRepeatMode('back')}
                        className="text-purple-500"
                      />
                      <span className="text-xs text-zinc-300">뒷면 반복</span>
                    </label>
                  </div>
                </div>
              )}

              {mode === 'merge' && (
                <div className="bg-blue-900/20 border border-blue-500/30 rounded px-3 py-2 flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="insertBlank"
                      checked={insertBlankPage}
                      onChange={(e) => setInsertBlankPage(e.target.checked)}
                      className="rounded bg-zinc-800 border-zinc-600 text-blue-500"
                    />
                    <label htmlFor="insertBlank" className="text-xs text-zinc-300 cursor-pointer select-none">
                      간지 삽입 (파일 사이)
                    </label>
                  </div>
                  {insertBlankPage && (
                    <div className="flex items-center space-x-2">
                      <input
                        type="number"
                        min="1"
                        value={blankPageCount}
                        onChange={(e) => setBlankPageCount(parseInt(e.target.value) || 1)}
                        className="w-12 bg-zinc-800 border border-zinc-600 rounded px-1 py-0.5 text-xs text-center"
                      />
                      <span className="text-xs text-zinc-500">장</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'split' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setSplitMode('horizontal')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${splitMode === 'horizontal'
                    ? 'bg-orange-600/20 border-orange-500 text-orange-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Columns size={24} className="mb-2" />
                  <span className="text-xs font-bold">좌우 나누기</span>
                  <span className="text-[11px] opacity-60 mt-1">중앙 수직 분할</span>
                </button>

                <button
                  onClick={() => setSplitMode('vertical')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${splitMode === 'vertical'
                    ? 'bg-orange-600/20 border-orange-500 text-orange-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Rows size={24} className="mb-2" />
                  <span className="text-xs font-bold">상하 나누기</span>
                  <span className="text-[11px] opacity-60 mt-1">중앙 수평 분할</span>
                </button>

                <button
                  onClick={() => setSplitMode('saddle')}
                  className={`flex flex-col items-center justify-center p-3 rounded-lg border transition-all ${splitMode === 'saddle'
                    ? 'bg-orange-600/20 border-orange-500 text-orange-400'
                    : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700'
                    }`}
                >
                  <Shuffle size={24} className="mb-2" />
                  <span className="text-xs font-bold">중철 해체</span>
                  <span className="text-[11px] opacity-60 mt-1">1, 2, 3... 순서 재구성</span>
                </button>
              </div>

              {/* Center Bleed Option (Available for All Split Modes) */}
              {(splitMode === 'horizontal' || splitMode === 'vertical' || splitMode === 'saddle') && (
                <div className="bg-orange-900/20 border border-orange-500/30 rounded px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-2 h-2 bg-orange-500 rounded-full animate-pulse shadow-glow shadow-orange-500/50"></div>
                    <span className="text-xs text-orange-200 font-bold">중앙 중첩 도련 (이미지 연속성 보정)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min="0"
                      max="10"
                      step="0.1"
                      value={centerBleed}
                      onChange={(e) => setCenterBleed(parseFloat(e.target.value) || 0)}
                      className="w-16 bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-xs text-white text-center focus:outline-none focus:border-orange-500"
                    />
                    <span className="text-[11px] text-zinc-500 font-bold uppercase">mm</span>
                  </div>
                </div>
              )}

              <div className="bg-orange-900/10 border border-orange-500/20 rounded-lg p-4">
                <p className="text-[11px] text-orange-300 leading-relaxed">
                  {splitMode === 'saddle' 
                    ? "※ 중철 조판된 페이지 순서를 분석하여 다시 낱장 순서로 되돌립니다. 가로나누기 작업이 자동으로 포함되며, 중앙 중첩 도련을 설정할 수 있습니다."
                    : "※ 나누기 기능은 2in1으로 합쳐진 페이지를 다시 낱장으로 분리할 때 사용합니다. 정확한 중앙선을 기준으로 잘리며, 중첩 도련을 설정하면 중앙에서 지정한 만큼 겹치게 잘립니다."}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'edit' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-zinc-800/50 border border-zinc-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-center space-x-2 text-emerald-400 font-bold text-xs">
                    <FileText size={14} />
                    <span>페이지 추출 / 삭제</span>
                  </div>
                  <div className="mt-2">
                    <textarea
                      placeholder="예: 1-5, 10, 15-20"
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      rows={6}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500/50 resize-none transition-all"
                    />
                  </div>
                  <p className="text-xs text-zinc-500 leading-tight">지정한 페이지 범위만 추출하거나 삭제합니다.</p>
                </div>

                <div className="bg-zinc-800/50 border border-zinc-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-center space-x-2 text-emerald-400 font-bold text-xs">
                    <PlusSquare size={14} />
                    <span>빈 페이지 삽입</span>
                  </div>
                  <div className="flex flex-col space-y-3">
                    <div className="flex items-center space-x-3">
                      <span className="text-xs text-zinc-400 font-medium">삽입 장수</span>
                      <input
                        type="number"
                        min="1"
                        value={insertCount}
                        onChange={(e) => setInsertCount(parseInt(e.target.value) || 1)}
                        className="w-16 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-emerald-400 font-bold focus:outline-none focus:border-emerald-500 text-center"
                      />
                    </div>
                    <div className="flex flex-col space-y-1.5">
                      <span className="text-xs text-zinc-400 font-medium">삽입 위치 (페이지 뒤, 예: 1, 3, 5)</span>
                      <textarea
                        placeholder="예: 1, 3, 5"
                        value={targetPages}
                        onChange={(e) => setTargetPages(e.target.value)}
                        rows={5}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500/50 resize-none transition-all"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500 leading-tight">지정한 페이지 뒤에 빈 페이지를 삽입합니다.</p>
                </div>
              </div>
            </div>
          )}

          {/* File List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-300">파일 목록 <span className="text-[10px] font-normal text-zinc-500 ml-1">(드래그하여 순서 변경 가능)</span></h3>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-xs bg-zinc-800 hover:bg-zinc-700 text-white px-2 py-1 rounded border border-zinc-600 flex items-center space-x-1"
              >
                <FilePlus size={12} />
                <span>파일 추가</span>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                accept=".pdf"
                multiple
              />
            </div>

            <div className="bg-zinc-950/50 rounded-lg border border-zinc-800 min-h-[150px] p-2 space-y-2">
              {files.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-zinc-600 py-10">
                  <FileText size={32} className="mb-2 opacity-50" />
                  <span className="text-xs">PDF 파일을 추가해주세요</span>
                </div>
              ) : (
                files.map((file, index) => (
                  <div
                    key={file.id}
                    draggable
                    onDragStart={(e) => onDragStart(e, index)}
                    onDragEnter={(e) => onDragEnter(e, index)}
                    onDragEnd={onDragEnd}
                    onDragOver={(e) => e.preventDefault()}
                    className={`flex items-center justify-between bg-zinc-800 p-2 rounded border border-zinc-700 group cursor-move transition-colors ${dragOverItem.current === index ? 'border-blue-500 bg-zinc-700' : ''
                      }`}
                  >
                    <div className="flex items-center space-x-3 overflow-hidden">
                      <div className="cursor-grab active:cursor-grabbing text-zinc-500 hover:text-zinc-300">
                        <GripVertical size={14} />
                      </div>
                      <div className="w-6 h-6 bg-red-900/30 rounded flex items-center justify-center text-red-400 shrink-0">
                        <span className="text-[10px] font-bold">PDF</span>
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs text-zinc-300 truncate max-w-[200px]">{file.file.name}</span>
                        <div className="flex items-center space-x-2 text-[10px] text-zinc-500">
                          <span>{(file.file.size / 1024 / 1024).toFixed(2)} MB</span>
                          {file.pageCount !== undefined && (
                            <>
                              <span className="w-0.5 h-2 bg-zinc-700"></span>
                              <span className="text-zinc-400">{file.pageCount} Pages</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1">
                      <button
                        onClick={() => rotateFile(file.id)}
                        className={`p-1 hover:text-white transition-colors flex items-center ${file.rotation > 0 ? 'text-blue-400' : 'text-zinc-500'}`}
                        title="시계 방향 회전 (90도)"
                      >
                        <RotateCw size={12} />
                        {file.rotation > 0 && <span className="text-[9px] ml-0.5 font-bold">{file.rotation}°</span>}
                      </button>
                      <div className="w-px h-3 bg-zinc-700 mx-1"></div>
                      <button
                        onClick={() => removeFile(file.id)}
                        className="p-1 text-zinc-500 hover:text-red-400"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Progress Overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-[60] bg-zinc-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
            <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mb-4 ring-2 ring-blue-500/50">
              <Loader2 className="text-blue-500 animate-spin" size={32} />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">{statusMessage || 'PDF 처리 중...'}</h3>
            <div className="w-64 h-2 bg-zinc-800 rounded-full overflow-hidden mb-2">
              <div 
                className="h-full bg-blue-500 transition-all duration-300 ease-out" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <span className="text-xs text-zinc-500 font-mono">{progress}%</span>
          </div>
        )}

        {/* Footer */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950 flex items-center justify-between">
          <div className="text-xs text-zinc-500">
            {files.length}개 파일 선택됨
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-3 py-2 rounded bg-zinc-800 text-zinc-300 text-xs font-bold hover:bg-zinc-700 transition-colors"
            >
              취소
            </button>

            <button
              onClick={() => handleMerge(false)}
              disabled={files.length === 0 || isProcessing}
              className="px-3 py-2 rounded bg-zinc-700 text-zinc-200 text-xs font-bold hover:bg-zinc-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isProcessing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ArrowDown size={14} />
              )}
              <span>PDF 저장하기</span>
            </button>

            <button
              onClick={() => handleMerge(true)}
              disabled={files.length === 0 || isProcessing}
              className="px-4 py-2 rounded bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2 shadow-lg shadow-blue-900/20"
            >
              {isProcessing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <FilePlus size={14} />
              )}
              <span>저장후 불러오기</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
