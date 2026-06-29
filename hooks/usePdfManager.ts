
import { PDFDocument } from 'pdf-lib';
import { useState, useRef, useEffect, useMemo } from 'react';
import { convertImageToPdf } from '../utils/imageToPdf';
import { useSettings } from '../state/AppContext';
import { sanitizePdf } from '../utils/pdfHelpers';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { initPdfEngine } from '../utils/pdfEngine';
import { getSheetPageNumbers } from '../utils/modules/pageNumbering';

const MAX_CONCURRENT_RENDERS = 6; // 동시에 렌더링할 최대 페이지 수

const pdfjs = pdfjsLib;

// [스마트 렌더링 설정 - 극강의 효율화]
const getMemoryConfig = () => {
    const isX64 = (window as any).electronAPI?.arch === 'x64';
    // [MOD] 화질 개선을 위해 2.0으로 전환 (이전 1.0)
    const PREVIEW_QUALITY_SCALE = 2.0; 

    if (isX64) {
        return { concurrency: 4, maxCacheSize: 60, renderScale: PREVIEW_QUALITY_SCALE };
    } else {
        return { concurrency: 2, maxCacheSize: 30, renderScale: PREVIEW_QUALITY_SCALE };
    }
};


const MAX_PREVIEW_DIMENSION = 8192;

export const usePdfManager = () => {
    const { state: { job, ui }, dispatch } = useSettings();
    const [originalFile, setOriginalFile] = useState<File | null>(null);
    const [file, setFile] = useState<Blob | null>(null);
    const [tempPath, setTempPath] = useState<string | null>(null);
    const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
    const [backPdfDoc, setBackPdfDoc] = useState<PDFDocumentProxy | null>(null);
    const [rasterizedPages, setRasterizedPages] = useState<number[]>([]);
    const [pageImageUrls, setPageImageUrls] = useState<Record<string, { url: string; width: number; height: number; }>>({});


    const [isProblematic, setIsProblematic] = useState(false);
    const [isDecrypted, setIsDecrypted] = useState(false);

    const [passwordRequest, setPasswordRequest] = useState<{
        isOpen: boolean;
        message: string;
        resolve: ((value: string | null) => void) | null;
    }>({ isOpen: false, message: '', resolve: null });

    const [rescueRequest, setRescueRequest] = useState<{
        isOpen: boolean;
        message: string;
        originalFileName: string;
        resolve: ((value: boolean) => void) | null;
    }>({ isOpen: false, message: '', originalFileName: '', resolve: null });

    const accessHistory = useRef<number[]>([]);
    const isRenderingRef = useRef<Set<number>>(new Set());
    const renderAbortControllerRef = useRef<AbortController | null>(null);
    const canonicalPdfPathRef = useRef<string | null>(null);
    const usePdfiumPreviewRef = useRef(false);

    const [isProcessing, setIsProcessing] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const docUrlRef = useRef<string | null>(null);
    const lastReadErrorRef = useRef<string | null>(null);

    const [flattenProgress, setFlattenProgress] = useState({ 
        isOpen: false, current: 0, total: 0, stage: 'rendering' as 'rendering' | 'merging' | 'completed' | 'error', error: '', savePath: ''
    });

    const askPassword = (message: string): Promise<string | null> => {
        return new Promise((resolve) => {
            setPasswordRequest({ isOpen: true, message, resolve });
        });
    };

    const respondToPasswordRequest = (password: string | null) => {
        if (passwordRequest.resolve) {
            passwordRequest.resolve(password);
        }
        setPasswordRequest({ isOpen: false, message: '', resolve: null });
    };

    const askRescue = (message: string, originalFileName: string): Promise<boolean> => {
        return new Promise((resolve) => {
            setRescueRequest({ isOpen: true, message, originalFileName, resolve });
        });
    };

    const respondToRescueRequest = (confirm: boolean) => {
        if (rescueRequest.resolve) rescueRequest.resolve(confirm);
        setRescueRequest(prev => ({ ...prev, isOpen: false, resolve: null }));
    };

    useEffect(() => {
        return () => cleanupResources();
    }, []);

    const cleanupResources = () => {
        if (renderAbortControllerRef.current) renderAbortControllerRef.current.abort();
        if (pdfDoc) { try { pdfDoc.destroy(); } catch (e) { } setPdfDoc(null); }
        if (backPdfDoc) { try { backPdfDoc.destroy(); } catch (e) { } setBackPdfDoc(null); }

        Object.values(pageImageUrls).forEach((info: any) => {
            if (info?.url && info.url.startsWith('blob:')) URL.revokeObjectURL(info.url);
        });

        accessHistory.current = [];
        isRenderingRef.current.clear(); // [NOTE] numeric Set remains for front or use string set
        setPageImageUrls({});
        setRasterizedPages([]);

        // State Reset

        setIsProblematic(false);
        setIsDecrypted(false);
        if (docUrlRef.current && docUrlRef.current.startsWith('blob:')) URL.revokeObjectURL(docUrlRef.current);
        docUrlRef.current = null;
        
        // Reset global alert flags
        (window as any)._hasAlertedRenderError = false;
        (window as any)._hasPromptedRenderRescue = false;
        
        // Modal reset
        if (passwordRequest.resolve) passwordRequest.resolve(null);
        if (rescueRequest.resolve) rescueRequest.resolve(false);
        setPasswordRequest({ isOpen: false, message: '', resolve: null });
        setRescueRequest({ isOpen: false, message: '', originalFileName: '', resolve: null });
    };

    const handleReset = () => {
        cleanupResources();
        setOriginalFile(null); setFile(null); setTempPath(null);
        dispatch({ type: 'RESET_SETTINGS' });
    };

    const manageCacheMemory = (key: string) => {
        const { maxCacheSize } = getMemoryConfig();
        // [MOD] numeric pNum -> string key
        const idx = accessHistory.current.findIndex(p => String(p) === key);
        if (idx !== -1) accessHistory.current.splice(idx, 1);
        (accessHistory.current as any).push(key);

        if (accessHistory.current.length > maxCacheSize) {
            const keysToRemove = accessHistory.current.slice(0, accessHistory.current.length - maxCacheSize);
            accessHistory.current = accessHistory.current.slice(-maxCacheSize);
            setPageImageUrls(prev => {
                const next = { ...prev };
                keysToRemove.forEach(k => {
                    if (next[String(k)]) {
                        if (next[String(k)].url.startsWith('blob:')) URL.revokeObjectURL(next[String(k)].url);
                        delete next[String(k)];
                    }
                });
                return next;
            });
        }
    };

    // [MODIFIED] Moved up handleFlatten to resolve hoisting issues
    const handleFlatten = async () => {
        const electronAPI = (window as any).electronAPI;
        if (!electronAPI || !electronAPI.imageToPdfStart) {
          alert("오류: PDF 처리 엔진(Electron API)이 아직 활성화되지 않았거나 구버전입니다. 프로그램을 완전히 종료 후 다시 시작해주세요.");
          return;
        }

        const originalPath = (originalFile as any)?.path || job.filePath;
        const activeFileName = (originalFile as any)?.name || job.fileName || "document.pdf";

        if (!originalPath) {
          alert("오류: 현재 불러온 파일의 경로 정보를 찾을 수 없습니다. 파일을 다시 한 번 드래그해서 넣어주세요.");
          return;
        }
        
        const cleanName = activeFileName.replace(/\.pdf$/i, '');
        const defaultSaveName = `${cleanName}_PDF_X로_변환됨.pdf`;

        // 원본과 같은 폴더를 기본값으로 제안
        const lastSlashIndex = Math.max(originalPath.lastIndexOf('\\'), originalPath.lastIndexOf('/'));
        const originalDir = lastSlashIndex !== -1 ? originalPath.substring(0, lastSlashIndex + 1) : '';
        const defaultSavePath = originalDir + defaultSaveName;

        // 1. 저장 위치 먼저 묻기
        const { filePath, canceled } = await electronAPI.showSaveDialog(defaultSavePath);
        if (canceled || !filePath) return;

        setFlattenProgress({ isOpen: true, current: 0, total: pdfDoc!.numPages, stage: 'rendering', error: '', savePath: '' });
        
        try {
            const pageCount = pdfDoc!.numPages;
            const sessionId = await electronAPI.imageToPdfStart(filePath);

            for (let i = 1; i <= pageCount; i++) {
                setFlattenProgress(prev => ({ ...prev, current: i, total: pageCount }));
                const page = await pdfDoc!.getPage(i);
                const scale = 4.166666666666667; // 300 DPI (Standard High Quality Rendering)
                const viewport = page.getViewport({ scale });
                
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const canvasCtx = canvas.getContext('2d');
                if (!canvasCtx) throw new Error("Canvas context creation failed");
                canvasCtx.fillStyle = 'white';
                canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({ canvasContext: canvasCtx, viewport: viewport, intent: 'print' } as any).promise;
                const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                const base64Data = dataUrl.split(',')[1];
                const buffer = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)).buffer;
                const originalViewport = page.getViewport({ scale: 1.0 });

                await electronAPI.imageToPdfAdd(sessionId, {
                    buffer, type: 'image/jpeg',
                    width: originalViewport.width, height: originalViewport.height,
                    pixelWidth: viewport.width, pixelHeight: viewport.height
                });
                page.cleanup();
            }

            setFlattenProgress(prev => ({ ...prev, stage: 'merging' }));
            const res = await (window as any).electronAPI.imageToPdfFinalize(sessionId);
            
            if (res.success && res.path) {
                setFlattenProgress(prev => ({ ...prev, stage: 'completed', savePath: res.path }));
                const baseName = filePath.split(/[\\/]/).pop() || "fixed.pdf";
                const newName = `[복원됨] ${baseName}`;
                const newFile = new File([""], newName, { type: "application/pdf" });
                Object.defineProperty(newFile, 'path', { value: res.path });
                setStatusMessage('새로 저장된 파일을 불러오는 중...');
                handleFileLoad(newFile, true, (originalFile as any)?.isTrueOriginal ? (originalFile as any) : (originalFile || undefined));
            } else {
                setFlattenProgress(prev => ({ ...prev, stage: 'error', error: res.error }));
            }
        } catch (e: any) {
            console.error("[HandleFlatten] Error:", e);
            setFlattenProgress(prev => ({ ...prev, stage: 'error', error: e.message }));
        }
    };

    const renderSinglePage = async (pNum: number, pdf: PDFDocumentProxy, signal: AbortSignal, isBack: boolean = false) => {
        if (signal?.aborted) return;
        const cacheKey = isBack ? `back_${pNum}` : `p${pNum}`;
        if (pageImageUrls[cacheKey]) { manageCacheMemory(cacheKey); return; }
        // isRenderingRef usage needs string or separate set
        if ((isRenderingRef.current as any).has(cacheKey)) return;
        (isRenderingRef.current as any).add(cacheKey);
        let currentCanvas: HTMLCanvasElement | null = null;
        let originalWidthMm = 0;
        let originalHeightMm = 0;

        try {
            const { renderScale } = getMemoryConfig();
            const page = await pdf.getPage(pNum);
            const originalVp = page.getViewport({ scale: 1 });
            originalWidthMm = (originalVp.width / 72) * 25.4;
            originalHeightMm = (originalVp.height / 72) * 25.4;

            // [FIX] 기기 픽셀 비중(DPI)과 설정된 스케일을 조합하여 선명도 확보
            const dpr = window.devicePixelRatio || 1;
            const finalScale = renderScale * (dpr > 1.5 ? 1.2 : 1.0);

            const electronAPI = (window as any).electronAPI;
            const previewPdfPath = canonicalPdfPathRef.current || tempPath || job.filePath;
            const needsPdfium = !isBack && usePdfiumPreviewRef.current && electronAPI?.renderPagePreviewPng && previewPdfPath;

            // SMask·그림자 PDF — pdf.js는 회색 박스 → PDFium IPC 우선 (Acrobat급)
            if (needsPdfium) {
                try {
                    const zoomFactor = Math.min(finalScale * dpr, 2.5);
                    const res = await electronAPI.renderPagePreviewPng({
                        filePath: previewPdfPath,
                        pageIndex: pNum,
                        zoomFactor
                    });
                    if (res.success && res.buffer && !signal?.aborted) {
                        const bytes = res.buffer instanceof Uint8Array ? res.buffer : new Uint8Array(res.buffer);
                        if (bytes.length >= 40000 && res.pixelWidth > 64 && res.pixelHeight > 64) {
                            const blob = new Blob([bytes], { type: 'image/png' });
                            const dataUrl = await new Promise<string>((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(reader.result as string);
                                reader.onerror = reject;
                                reader.readAsDataURL(blob);
                            });
                            if (dataUrl.length > 20) {
                                let wMm = originalWidthMm;
                                let hMm = originalHeightMm;
                                if (res.pageWidthPt && res.pageHeightPt) {
                                    wMm = (res.pageWidthPt / 72) * 25.4;
                                    hMm = (res.pageHeightPt / 72) * 25.4;
                                } else if (res.pixelWidth && res.pixelHeight) {
                                    hMm = wMm * (res.pixelHeight / res.pixelWidth);
                                }
                                manageCacheMemory(cacheKey);
                                setPageImageUrls(prev => ({
                                    ...prev,
                                    [cacheKey]: { url: dataUrl, width: wMm, height: hMm }
                                }));
                                console.log(`[Preview] Page ${pNum} via ${res.engine || 'pdfium'}`);
                                page.cleanup();
                                return;
                            }
                        }
                    }
                    console.warn(`[Preview] PDFium IPC failed for page ${pNum}, fallback pdf.js (shadows may degrade):`, res?.error);
                } catch (pdfiumErr) {
                    console.warn(`[Preview] PDFium IPC error for page ${pNum}:`, pdfiumErr);
                }
            }

            let viewport = page.getViewport({ scale: finalScale });
            if (viewport.width > MAX_PREVIEW_DIMENSION || viewport.height > MAX_PREVIEW_DIMENSION) {
                const ratio = Math.min(MAX_PREVIEW_DIMENSION / viewport.width, MAX_PREVIEW_DIMENSION / viewport.height);
                viewport = page.getViewport({ scale: finalScale * ratio });
            }
            
            const canvas = document.createElement('canvas');
            currentCanvas = canvas;
            canvas.width = Math.floor(viewport.width);
            canvas.height = Math.floor(viewport.height);
            const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
            if (!ctx) throw new Error("Canvas Context 생성 실패");

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            
            await page.render({ canvasContext: ctx, viewport, intent: 'print' } as any).promise;
            
            if (!signal?.aborted) {
                const dataUrl = canvas.toDataURL('image/png');
                if (dataUrl && dataUrl.length > 20) {
                    manageCacheMemory(cacheKey);
                    setPageImageUrls(prev => ({ 
                        ...prev, 
                        [cacheKey]: { url: dataUrl, width: originalWidthMm, height: originalHeightMm } 
                    }));
                } else {
                    throw new Error("Canvas 이미지 추출 실패");
                }
            }
            canvas.width = 0; canvas.height = 0;
            page.cleanup();
            return;
        } catch (e: any) {
            console.warn(`Render failed for page ${pNum}:`, e);
            const electronAPI = (window as any).electronAPI;
            
            if (electronAPI && originalFile && (originalFile as any).path) {
                if (!(originalFile as any).isTrueOriginal && !signal?.aborted) {
                    try {
                        const res = await electronAPI.rescuePdfPage((originalFile as any).path, pNum);
                        if (res.success && res.buffer) {
                             const rescuedDoc = await pdfjs.getDocument({ 
                                 data: res.buffer,
                                 cMapUrl: pdfjs.GlobalWorkerOptions.cMapUrl,
                                 cMapPacked: true,
                                 standardFontDataUrl: pdfjs.GlobalWorkerOptions.standardFontDataUrl
                             }).promise;
                             const rescuedPage = await rescuedDoc.getPage(1);
                             const rVp = rescuedPage.getViewport({ scale: 2.0 });
                             const rCanvas = document.createElement('canvas');
                             rCanvas.width = rVp.width; rCanvas.height = rVp.height;
                             const rCtx = rCanvas.getContext('2d', { alpha: false });
                             if (rCtx) {
                                 rCtx.fillStyle = '#ffffff';
                                 rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);
                                 await rescuedPage.render({ canvasContext: rCtx, viewport: rVp, intent: 'print' } as any).promise;
                                 const rDataUrl = rCanvas.toDataURL('image/png');
                                 setPageImageUrls(prev => ({ ...prev, [cacheKey]: { url: rDataUrl, width: originalWidthMm || 210, height: originalHeightMm || 297 } }));
                                 return;
                             }
                        }
                    } catch (resErr) { }
                }

                if (!(window as any)._hasPromptedRenderRescue && !signal?.aborted) {
                    (window as any)._hasPromptedRenderRescue = true;
                    askRescue(
                        `특정 페이지(P.${pNum})의 화면 렌더링에 실패했습니다. (폰트/데이터 결함)\n\n내장 웹 엔진(PDFium)을 통해 화면 표시용으로 파일을 강제로 세탁(Flattening) 하시겠습니까?`,
                        originalFile.name
                    ).then(async (doRescue) => { if (doRescue) handleFlatten(); });
                }
            }
        } finally {
            if (currentCanvas) { currentCanvas.width = 0; currentCanvas.height = 0; }
            (isRenderingRef.current as any).delete(cacheKey);
        }
    };

    const handleFileLoad = async (uploadedFile: File, isReplacement: boolean, trueOriginalFile?: File, forcedNormalizedPath?: string, newWidth?: number, newHeight?: number, blankPageIndices?: number[]) => {
        const pdfjsPaths = await initPdfEngine();
        cleanupResources();

        setIsProcessing(true);
        setStatusMessage('초기 구조 분석 중...');
        
        if (trueOriginalFile && typeof trueOriginalFile !== 'string') {
            Object.defineProperty(trueOriginalFile, 'isTrueOriginal', { value: true, writable: true });
        }
        setOriginalFile(trueOriginalFile || uploadedFile);
        
        const electronAPI = (window as any).electronAPI;
        const isElectron = !!electronAPI;
        const shouldFix = job.fixPageGeometry;
        
        try {
            let initialBuffer: ArrayBuffer | null = null;
            let finalBlob: Blob | null = null;
            let workingPdfPath: string = forcedNormalizedPath || (uploadedFile as any).path || uploadedFile.name;
            let recoveredPages: number[] = [];
            let problemFlag = false;
            let wasNormalized = !!forcedNormalizedPath; 
            let detectedCorruption = false;
            let needsBaking = false;
            let hasRotationMetadata = false;

            const isImage = uploadedFile.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(uploadedFile.name);

            let checkResult: any = null;

            if (isImage) {
                const pdfBytes = await convertImageToPdf(uploadedFile);
                initialBuffer = pdfBytes.buffer as ArrayBuffer;
                finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
            } else if (isElectron && workingPdfPath) {
                const filePath = workingPdfPath;
                let pathForSanitization = filePath;

                if (forcedNormalizedPath) {
                    const readResult = await electronAPI.readFileBuffer(forcedNormalizedPath);
                    if (readResult.success) {
                        initialBuffer = readResult.buffer;
                        setTempPath(forcedNormalizedPath);
                        if (initialBuffer) finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                    } else throw new Error(`정규화 파일 읽기 실패: ${readResult.error}`);
                    checkResult = await electronAPI.checkPdf(forcedNormalizedPath);
                    usePdfiumPreviewRef.current = !!(checkResult?.hasComplexTransparency);
                    canonicalPdfPathRef.current = forcedNormalizedPath;
                } else if (trueOriginalFile) {
                    checkResult = await electronAPI.checkPdf(filePath);
                    let decryptRes = await electronAPI.decryptPdf(filePath, '');
                    if (!decryptRes.success && decryptRes.error === 'PASSWORD_REQUIRED') {
                        const userPass = await askPassword("이 파일은 비밀번호로 보호되어 있습니다.\n파일을 열기 위한 비밀번호를 입력해주세요.");
                        if (userPass) decryptRes = await electronAPI.decryptPdf(filePath, userPass);
                    }
                    if (decryptRes.success && decryptRes.decrypted) pathForSanitization = decryptRes.path;

                    setStatusMessage('작업용 PDF 표준화 중 (회전·자르기 반영)...');
                    const canonRes = await electronAPI.normalizePdfStandalone({ filePath: pathForSanitization });
                    if (canonRes.success && canonRes.outputPath) {
                        pathForSanitization = canonRes.outputPath;
                        workingPdfPath = canonRes.outputPath;
                        setTempPath(canonRes.outputPath);
                        wasNormalized = true;
                        const readResult = await electronAPI.readFileBuffer(canonRes.outputPath);
                        if (readResult.success) {
                            initialBuffer = readResult.buffer;
                            finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                        }
                    } else {
                        const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                        if (readResult.success) {
                            initialBuffer = readResult.buffer;
                            setTempPath(pathForSanitization);
                            if (initialBuffer) finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                            workingPdfPath = pathForSanitization;
                        } else throw new Error(`파일 읽기 실패: ${readResult.error}`);
                    }
                    usePdfiumPreviewRef.current = !!(checkResult?.hasComplexTransparency);
                    canonicalPdfPathRef.current = workingPdfPath;
                } else {
                    checkResult = await electronAPI.checkPdf(filePath);
                    if (checkResult.needsRepair) {
                        detectedCorruption = true;
                        if (shouldFix) {
                            const fixResult = await electronAPI.fixPdf(filePath);
                            if (fixResult.success) pathForSanitization = fixResult.path;
                        }
                    }

                     // [LAZY DECRYPT] 
                     // 일단 빈 암호로 시도하고, '정말로' 암호가 필요한 경우에만 묻습니다.
                     let decryptRes = await electronAPI.decryptPdf(pathForSanitization, '');
                     
                     if (!decryptRes.success) {
                         if (decryptRes.error === 'PASSWORD_REQUIRED') {
                             const userPass = await askPassword("이 파일은 비밀번호로 보호되어 있습니다.\n파일을 열기 위한 비밀번호를 입력해주세요.");
                             if (userPass) {
                                 decryptRes = await electronAPI.decryptPdf(pathForSanitization, userPass);
                                 if (!decryptRes.success) throw new Error("비밀번호가 일치하지 않거나 처리에 실패했습니다.");
                             } else { 
                                 const err = new Error("비밀번호 입력이 취소되었습니다."); 
                                 err.name = "ActionCancelled"; 
                                 throw err; 
                             }
                         } else {
                             // 암호 문제가 아닌 다른 로딩 실패 사유 처리
                             throw new Error(`파일 분석 실패: ${decryptRes.error || '알 수 없는 오류'}`);
                         }
                     }

                    if (decryptRes.success && decryptRes.decrypted) {
                        pathForSanitization = decryptRes.path;
                        // [RE-CHECK] 암호 해제로 지도가 열렸으므로, 메타데이터를 다시 정밀 분석합니다.
                        console.log(`[Bridge-Diag] Triggering re-check after decryption: ${pathForSanitization}`);
                        const reCheck = await electronAPI.checkPdf(pathForSanitization);
                        checkResult.hasRotation = reCheck.hasRotation;
                        checkResult.isLargePage = reCheck.isLargePage;
                        checkResult.hasComplexTransparency = reCheck.hasComplexTransparency;
                        checkResult.pages = reCheck.pages;
                    }

                    if (shouldFix) {
                        const result = await electronAPI.sanitizePdf(pathForSanitization);
                        if (result.success) {
                            pathForSanitization = result.tempPath;
                            setTempPath(result.tempPath);
                            const readResult = await electronAPI.readFileBuffer(result.tempPath);
                            if (readResult.success) initialBuffer = readResult.buffer;
                            
                            // [RE-CHECK] 복구가 완료된 깨끗한 데이터에서 다시 메타데이터를 정규화 대상으로 선정할지 판단
                            console.log(`[Bridge-Diag] Triggering re-check after sanitization: ${pathForSanitization}`);
                            const reCheckPostFix = await electronAPI.checkPdf(pathForSanitization);
                            checkResult.hasRotation = reCheckPostFix.hasRotation;
                            checkResult.isLargePage = reCheckPostFix.isLargePage;
                            checkResult.hasComplexTransparency = reCheckPostFix.hasComplexTransparency;
                            checkResult.pages = reCheckPostFix.pages;
                        } else {
                            const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                            if (readResult.success) initialBuffer = readResult.buffer;
                        }
                    } else {
                        const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                        if (readResult.success) initialBuffer = readResult.buffer;
                        setTempPath(pathForSanitization);
                    }

                    if (!initialBuffer) throw new Error("데이터 읽기 실패");

                    // [UPGRADED] 메인 프로세스(QPDF)의 정밀 분석 결과 사용
                    hasRotationMetadata = checkResult.hasRotation;
                    needsBaking = checkResult.isLargePage;
                    
                    // [Canonical Gate] 회전·Crop 물리 bake — 미리보기·export 공통 작업 PDF (멱등)
                    if (!forcedNormalizedPath && !isImage) {
                        setStatusMessage('작업용 PDF 표준화 중 (회전·자르기 반영)...');
                        console.log(`[CanonicalGate] Processing: ${pathForSanitization}`);
                        const canonRes = await electronAPI.normalizePdfStandalone({ filePath: pathForSanitization });
                        if (canonRes.success && canonRes.outputPath) {
                            pathForSanitization = canonRes.outputPath;
                            workingPdfPath = canonRes.outputPath;
                            setTempPath(canonRes.outputPath);
                            wasNormalized = true;
                            hasRotationMetadata = false;
                            const readAgain = await electronAPI.readFileBuffer(canonRes.outputPath);
                            if (readAgain.success && readAgain.buffer) {
                                initialBuffer = readAgain.buffer;
                                finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                            }
                            console.log(`[CanonicalGate] Success${canonRes.alreadyCanonical ? ' (already canonical)' : ''}: ${canonRes.outputPath}`);
                        } else {
                            console.error(`[CanonicalGate] Failed: ${canonRes.error}`);
                        }
                    }

                    usePdfiumPreviewRef.current = !!(checkResult?.hasComplexTransparency);
                    canonicalPdfPathRef.current = workingPdfPath;

                    // Spread 처리 (기존대로 묻기)
                    if (needsBaking && !wasNormalized) {
                        setIsProcessing(false);
                        const doRescue = await askRescue("문서 본문의 논리적 크기가 출력 가능 범위를 초과(스프레드 등)하는 것으로 감지되었습니다.\n\n가장 안전한 처리를 위해 300dpi 이미지 방식으로 강제로 파일을 세탁(Flattening) 하시겠습니까?\n\n※ '아니오'를 누르면 원본 품질(벡터)을 최대한 유지하며 물리적 구조만 정규화합니다.", uploadedFile.name);
                        if (doRescue) { handleFlatten(); return; }
                        setIsProcessing(true);
                    }

                    // --- [Step 2: Large Page / Spread Baking Fallback] ---
                    if (needsBaking && !wasNormalized) {
                        setStatusMessage('고급 벡터 물리 박제 중... (JS Baking)');
                        console.log("[Bridge-Diag] Falling back to JS Baking (Flattening requested/needed)");
                        const result = await sanitizePdf(initialBuffer!, pdfjs, (msg) => setStatusMessage(msg), pdfjsPaths, pathForSanitization);
                        if (!result.isProblematic) {
                            const saveRes = await electronAPI.saveTempPdf(await result.blob.arrayBuffer());
                            if (saveRes.success) {
                                pathForSanitization = saveRes.path;
                                setTempPath(saveRes.path);
                                wasNormalized = true;
                                const readAgain = await electronAPI.readFileBuffer(saveRes.path);
                                if (readAgain.success && readAgain.buffer) {
                                    initialBuffer = readAgain.buffer;
                                    finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                                    workingPdfPath = saveRes.path;
                                }
                            }
                        }
                    }

                    // --- [Step 3: Final Buffer to Blob Bridge] ---
                    if (!finalBlob && initialBuffer) {
                        finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                        workingPdfPath = pathForSanitization;
                    }

                    problemFlag = detectedCorruption || (needsBaking && !wasNormalized) || hasRotationMetadata;
                }
            } else {
                initialBuffer = await uploadedFile.arrayBuffer();
                finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                workingPdfPath = uploadedFile.name;
            }

            if (!finalBlob) throw new Error("PDF 로딩 데이터 생성 실패");

            // [RELAXED] 정규화(wasNormalized)가 성공적으로 완료되었다면, 원본의 회전/좌표 문제는 해결된 것이므로 
            // detectedCorruption(단순 QPDF 경고 등)이 있더라도 문제 없는 파일로 간주합니다.
            const isReallyProblematic = (detectedCorruption && !wasNormalized) || (needsBaking && !wasNormalized) || hasRotationMetadata;
            
            setRasterizedPages(recoveredPages);
            setIsProblematic(isReallyProblematic); 

            if (isElectron && (recoveredPages.length > 0 || wasNormalized || isImage)) {
                setStatusMessage('임시 저장 중...');
                const saveRes = await electronAPI.saveTempPdf(await finalBlob.arrayBuffer());
                if (saveRes.success) { 
                    console.log(`[Bridge-Diag] Final session temp file saved: ${saveRes.path}`);
                    setTempPath(saveRes.path); 
                    workingPdfPath = saveRes.path; 
                } else {
                    console.error(`[Bridge-Diag] Final temp save failed: ${saveRes.error}`);
                }
            }

            // --- [PDF.js Loading Core] ---
            console.log(`[Bridge-Diag] Proceeding to PDF.js loading with path: ${workingPdfPath}`);
            const pdf: PDFDocumentProxy = await pdfjs.getDocument({
                data: new Uint8Array(await finalBlob!.arrayBuffer()),
                disableRange: true, disableStream: true,
                cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
                standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
            }).promise;

            // [Bridge-Diag] Backend Scan Result Logging
            if (checkResult && (checkResult as any).pages) {
                console.log(`[Bridge-Diag] Backend Raw Scan (Page 1):`, (checkResult as any).pages[0]);
            }

            setPdfDoc(pdf);
            
            // [Zero-Metadata Dimension Sync & DOUBLE GUARD]
            let isPhysicalMixed = false;
            let firstW = 0, firstH = 0;
            let previewRotationDetected = false;

            const autoBlankIndices: number[] = [];
            for (let i = 1; i <= pdf.numPages; i++) {
                const pg = await pdf.getPage(i);
                
                // [NEW] 자동 빈 페이지 감지 (Operator List 기반)
                const ops = await pg.getOperatorList();
                // [REFINED] 유효 컨텐츠 중심 감지 로직 (텍스트, 이미지, 실제 채우기/선긋기 명령어가 있어야 내용이 있는 것으로 간주)
                const hasPaintingOps = ops.fnArray.some(fn => {
                    return fn === pdfjs.OPS.showText || 
                           fn === pdfjs.OPS.showSpacedText || 
                           fn === pdfjs.OPS.showTextJS ||
                           fn === pdfjs.OPS.paintImageXObject || 
                           fn === pdfjs.OPS.paintInlineImageXObject || 
                           fn === pdfjs.OPS.paintImageMaskXObject ||
                           fn === pdfjs.OPS.fill || 
                           fn === pdfjs.OPS.eoFill || 
                           fn === pdfjs.OPS.stroke || 
                           fn === pdfjs.OPS.fillAndStroke ||
                           fn === pdfjs.OPS.shadingFill;
                });
                if (!hasPaintingOps) {
                    autoBlankIndices.push(i);
                }

                const vp = pg.getViewport({ scale: 1 });
                const curW = Math.round(vp.width * 25.4 / 72);
                const curH = Math.round(vp.height * 25.4 / 72);

                if (pg.rotate !== 0 && !wasNormalized) {
                    previewRotationDetected = true;
                }

                if (i === 1) {
                    firstW = curW; firstH = curH;
                } else {
                    const isCurLandscape = curW > (curH + 0.5);
                    const isFirstLandscape = firstW > (firstH + 0.5);
                    if (isCurLandscape !== isFirstLandscape) {
                        isPhysicalMixed = true;
                        // [OPTIMIZATION] 방향 혼합이 발견되면 나머지 페이지 검사 중단
                        break;
                    }
                }
            }

            // [Canonical Gate] Preview Guard 제거 — Gate에서 회전·Crop 이미 bake됨
            if (previewRotationDetected && !wasNormalized) {
                console.warn(`[Bridge-Diag] Residual rotation metadata on page after canonical gate — check PDF structure.`);
            }

            canonicalPdfPathRef.current = workingPdfPath;

            console.log(`[Bridge-Diag] Final Dispatch Details - Path: ${workingPdfPath}, Size: ${firstW}x${firstH} (External: ${newWidth}x${newHeight}), PDFium: ${usePdfiumPreviewRef.current}`);

            dispatch({ 
                type: isReplacement ? 'REPLACE_FILE_SUCCESS' : 'LOAD_FILE_SUCCESS', 
                payload: { 
                    numPages: pdf.numPages, 
                    width: newWidth || firstW, 
                    height: newHeight || firstH, 
                    filePath: workingPdfPath, 
                    originalFileName: uploadedFile.name,
                    isMixedOrientation: isPhysicalMixed,
                    blankPageIndices: Array.from(new Set([...(blankPageIndices || []), ...autoBlankIndices]))
                } 
            });

            setFile(finalBlob);
            if (finalBlob) docUrlRef.current = URL.createObjectURL(finalBlob);
        } catch (e: any) {
            if (e.name !== "ActionCancelled") {
                alert(`로드 실패: ${e.message}`);
                handleReset();
            }
        } finally {
            setIsProcessing(false); setStatusMessage('');
        }
    };

    const handleBackFileLoad = async (uploadedFile: File) => {
        const electronAPI = (window as any).electronAPI;
        if (!electronAPI || !uploadedFile) return;
        
        setIsProcessing(true);
        setStatusMessage('뒷면 데이터 분석 중...');
        
        try {
            const filePath = (uploadedFile as any).path;
            let finalPath = filePath;

            setStatusMessage('뒷면 PDF 표준화 중...');
            const normRes = await electronAPI.normalizePdfStandalone({ filePath });
            if (normRes.success && normRes.outputPath) {
                finalPath = normRes.outputPath;
            }

            const result = await electronAPI.readFileBuffer(finalPath);
            if (!result.success) throw new Error(result.error);
            
            const pdf: PDFDocumentProxy = await pdfjs.getDocument({
                data: new Uint8Array(result.buffer),
                disableRange: true, disableStream: true,
                cMapUrl: pdfjs.GlobalWorkerOptions.cMapUrl, cMapPacked: true,
                standardFontDataUrl: pdfjs.GlobalWorkerOptions.standardFontDataUrl,
            }).promise;
            
            setBackPdfDoc(pdf);
            const page1 = await pdf.getPage(1);
            const vp = page1.getViewport({ scale: 1 });
            const w = Math.round(vp.width * 25.4 / 72);
            const h = Math.round(vp.height * 25.4 / 72);
            
            dispatch({
                type: 'LOAD_BACK_FILE_SUCCESS',
                payload: { 
                    numPages: pdf.numPages, 
                    width: w, 
                    height: h, 
                    filePath: finalPath, 
                    originalFileName: uploadedFile.name 
                }
            });
        } catch (e: any) {
            alert(`뒷면 파일 로드 실패: ${e.message}`);
            // 뒷면 로드 실패 시 상태 초기화
            dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'backFilePath', value: undefined } });
        } finally {
            setIsProcessing(false); setStatusMessage('');
        }
    };

    const handleForceRescue = async () => { handleFlatten(); };

    useEffect(() => {
        if (!pdfDoc || isProcessing || ui.isEnginePaused) return; // [MOD] v1.9.36 - 엔진 일시정지 시 연산 건너뜀
        const controller = new AbortController();
        renderAbortControllerRef.current = controller;
        const signal = controller.signal;

        const startSmartScan = async () => {
            if (signal.aborted) return;
            const priorityPages = new Set<number>();
            const prefetchPages = new Set<number>();

            const addPageWith2P = (p: number, targetSet: Set<number>) => {
                if (p === null || p <= 0) return;
                if (job.twoPageLayoutMode) {
                    const p1 = (p - 1) * 2 + 1;
                    const p2 = (p - 1) * 2 + 2;
                    if (p1 <= pdfDoc.numPages) targetSet.add(p1);
                    if (p2 <= pdfDoc.numPages) targetSet.add(p2);
                } else {
                    if (p <= pdfDoc.numPages) targetSet.add(p);
                }
            };
            
            // 1. 현재 시트 (최우선순위)
            const currentSheetPages = getSheetPageNumbers({ ...job, ...ui, currentSheet: ui.currentSheet });
            currentSheetPages.forEach(p => { if(p) addPageWith2P(p, priorityPages); });

            // 2. 주변 시트 (앞뒤 3시트, 프리페치 범위 확대)
            const startSheet = Math.max(1, ui.currentSheet - 3);
            const endSheet = Math.min(ui.totalPageCount, ui.currentSheet + 3);

            for (let s = startSheet; s <= endSheet; s++) {
                const sheetPages = getSheetPageNumbers({ ...job, ...ui, currentSheet: s });
                sheetPages.forEach(p => { if(p) addPageWith2P(p, prefetchPages); });
            }

            // 3. 초기 1~20페이지 (기본 미리보기 보장 범위 확대)
            const initialLimit = Math.min(pdfDoc.numPages, 20);
            for (let i = 1; i <= initialLimit; i++) prefetchPages.add(i);

            // [ORDERING] Priority(현재 시트) -> Prefetch(주변 및 초기) 순서로 큐 생성
            const queue = [
                ...Array.from(priorityPages),
                ...Array.from(prefetchPages).filter(p => !priorityPages.has(p))
            ];

            // 4. 병렬 렌더링 (Concurrent Loop)
            const activePromises = new Set<Promise<void>>();
            
            for (const pNum of queue) {
                if (signal.aborted) break;
                const cacheKey = `p${pNum}`;
                if (pageImageUrls[cacheKey]) continue;

                if (activePromises.size >= MAX_CONCURRENT_RENDERS) {
                    await Promise.race(activePromises);
                }

                const p = renderSinglePage(pNum, pdfDoc, signal, false).finally(() => {
                    activePromises.delete(p);
                });
                activePromises.add(p);
            }

            // 5. 뒷면 문서 렌더링 (이중 문서일 경우)
            if (backPdfDoc) {
                for (let i = 1; i <= backPdfDoc.numPages; i++) {
                    if (signal.aborted) break;
                    const bCacheKey = `back_p${i}`;
                    if (pageImageUrls[bCacheKey]) continue;

                    if (activePromises.size >= MAX_CONCURRENT_RENDERS) {
                        await Promise.race(activePromises);
                    }

                    const p = renderSinglePage(i, backPdfDoc, signal, true).finally(() => {
                        activePromises.delete(p);
                    });
                    activePromises.add(p);
                }
            }

            await Promise.all(activePromises);
        };

        const timer = setTimeout(startSmartScan, 100);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [pdfDoc, backPdfDoc, ui.currentSheet, isProcessing, ui.isEnginePaused, job.rows, job.cols, job.mode, job.doubleSided, job.twoPageLayoutMode, job.backFilePath]);

    useEffect(() => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.onFlattenProgress) {
            electronAPI.onFlattenProgress((data: any) => setFlattenProgress(prev => ({ ...prev, ...data })));
        }
    }, []);

    return {
        originalFile, file, pdfDoc, rasterizedPages, pageImageUrls,
        isProcessing, statusMessage, handleFileLoad, handleBackFileLoad, handleReset, handleForceRescue, handleFlatten, 
        flattenProgress, setFlattenProgress,
        isProblematic, isDecrypted, tempPath,
        passwordRequest, respondToPasswordRequest,
        rescueRequest, respondToRescueRequest
    };
};
