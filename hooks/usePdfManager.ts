
import { PDFDocument } from 'pdf-lib';
import { useState, useRef, useEffect, useMemo } from 'react';
import { convertImageToPdf } from '../utils/imageToPdf';
import { useSettings } from '../state/AppContext';
import { sanitizePdf } from '../utils/pdfHelpers';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { initPdfEngine } from '../App';
import { getSheetPageNumbers } from '../utils/modules/pageNumbering';

const MAX_CONCURRENT_RENDERS = 6; // 동시에 렌더링할 최대 페이지 수

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

// [스마트 렌더링 설정 - 극강의 효율화]
const getMemoryConfig = () => {
    const isX64 = (window as any).electronAPI?.arch === 'x64';
    // [MOD] 72 DPI로 추가 하향 조정 (대용량 파일 핸들링 최적화)
    const LOW_RES_SCALE = 1.0; 

    if (isX64) {
        return { concurrency: 4, maxCacheSize: 60, renderScale: LOW_RES_SCALE };
    } else {
        return { concurrency: 2, maxCacheSize: 30, renderScale: LOW_RES_SCALE };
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

    // [STATE] 회전 상태 세분화
    const [isMixedOrientation, setIsMixedOrientation] = useState(false); // 시각적 혼합 (가로/세로 섞임)
    const [isAllRotated, setIsAllRotated] = useState(false);           // 메타데이터상 모든 페이지가 회전됨 (Rotate != 0)
    const [isPartiallyRotated, setIsPartiallyRotated] = useState(false); // 메타데이터상 일부 페이지가 회전됨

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
        setIsMixedOrientation(false);
        setIsAllRotated(false);
        setIsPartiallyRotated(false);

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

                await page.render({ canvasContext: canvasCtx, viewport: viewport }).promise;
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
            const page = await pdf.getPage(pNum);
            const originalVp = page.getViewport({ scale: 1 });
            originalWidthMm = (originalVp.width / 72) * 25.4;
            originalHeightMm = (originalVp.height / 72) * 25.4;

            let viewport = page.getViewport({ scale: 1.0 });
            if (viewport.width > 4096 || viewport.height > 4096) {
                const ratio = Math.min(4096 / viewport.width, 4096 / viewport.height);
                viewport = page.getViewport({ scale: ratio });
            }
            
            const canvas = document.createElement('canvas');
            currentCanvas = canvas;
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d', { alpha: false });
            if (!ctx) throw new Error("Canvas Context 생성 실패");

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            (ctx as any).imageSmoothingEnabled = true;
            (ctx as any).imageSmoothingQuality = 'high';
            
            await page.render({ canvasContext: ctx, viewport } as any).promise;
            
            if (!signal?.aborted) {
                const dataUrl = canvas.toDataURL('image/jpeg', 0.80);
                if (dataUrl && dataUrl.length > 10) {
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
                                 await rescuedPage.render({ canvasContext: rCtx, viewport: rVp }).promise;
                                 const rDataUrl = rCanvas.toDataURL('image/jpeg', 0.85);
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

    const handleFileLoad = async (uploadedFile: File, isReplacement: boolean, trueOriginalFile?: File) => {
        const pdfjsPaths = await initPdfEngine();
        cleanupResources();

        setIsProcessing(true);
        setStatusMessage('초기 구조 분석 중...');
        
        if (trueOriginalFile) {
            Object.defineProperty(trueOriginalFile, 'isTrueOriginal', { value: true, writable: true });
        }
        setOriginalFile(trueOriginalFile || uploadedFile);
        
        const electronAPI = (window as any).electronAPI;
        const isElectron = !!electronAPI;
        const shouldFix = job.fixPageGeometry;
        
        try {
            let initialBuffer: ArrayBuffer | null = null;
            let finalBlob: Blob | null = null;
            let workingPdfPath: string = (uploadedFile as any).path || uploadedFile.name;
            let recoveredPages: number[] = [];
            let problemFlag = false;
            let wasNormalized = false;
            let detectedCorruption = false;

            const isImage = uploadedFile.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(uploadedFile.name);

            if (isImage) {
                const pdfBytes = await convertImageToPdf(uploadedFile);
                initialBuffer = pdfBytes.buffer as ArrayBuffer;
                finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
            } else if (isElectron && (uploadedFile as any).path) {
                const filePath = (uploadedFile as any).path;
                let pathForSanitization = filePath;

                if (trueOriginalFile) {
                    const readResult = await electronAPI.readFileBuffer(filePath);
                    if (readResult.success) {
                        initialBuffer = readResult.buffer;
                        setTempPath(filePath);
                        if (initialBuffer) finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                        workingPdfPath = filePath;
                    } else throw new Error(`파일 읽기 실패: ${readResult.error}`);
                } else {
                    const checkResult = await electronAPI.checkPdf(filePath);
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

                    if (decryptRes.success && decryptRes.decrypted) pathForSanitization = decryptRes.path;

                    if (shouldFix) {
                        const result = await electronAPI.sanitizePdf(pathForSanitization);
                        if (result.success) {
                            setTempPath(result.tempPath);
                            const readResult = await electronAPI.readFileBuffer(result.tempPath);
                            if (readResult.success) initialBuffer = readResult.buffer;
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
                    let hasRotationMetadata = checkResult.hasRotation;
                    const needsBaking = checkResult.isLargePage;
                    
                    // [MOD] 회전 메타데이터가 포함된 경우에도 '결함'으로 간주하여 내보내기 시 안전 모드(300dpi)가 작동하도록 합니다.
                    problemFlag = detectedCorruption || needsBaking || hasRotationMetadata;

                    if (hasRotationMetadata || needsBaking) {
                        // [MOD] 회전 메타데이터가 있거나 굽기가 필요한 경우 모두 Rescue(Flattening) 여부를 묻습니다.
                        let rescueMessage = "";
                        if (needsBaking) {
                            rescueMessage = "문서 본문의 논리적 크기가 출력 가능 범위를 초과(스프레드 등)하는 것으로 감지되었습니다.\n\n가장 안전한 처리를 위해 300dpi 이미지 방식으로 강제로 파일을 세탁(Flattening) 하시겠습니까?\n\n※ '아니오'를 누르면 원본 품질(벡터)을 최대한 유지하며 물리적 구조만 정규화합니다.";
                        } else if (hasRotationMetadata) {
                            rescueMessage = "문서에 회전 메타데이터가 포함되어 있습니다.\n\n일부 환경에서 회전이 어긋나는 것을 방지하기 위해, 가장 안전한 300dpi 이미지 방식으로 강제로 파일을 세탁(Flattening) 하시겠습니까?\n\n※ '아니오'를 누르면 원본 품질(벡터)을 최대한 유지하며 물리적 구조만 정규화합니다.";
                        }

                        if (rescueMessage) {
                            setIsProcessing(false);
                            const doRescue = await askRescue(rescueMessage, uploadedFile.name);
                            if (doRescue) { handleFlatten(); return; }
                            setIsProcessing(true);
                        }
                    }

                        // QPDF 무손실 정규화 시도 (회전 물리적 고정)
                        if (hasRotationMetadata) {
                            setStatusMessage('고화질 무손실 회전 정규화 중... (QPDF)');
                            const qRes = await electronAPI.normalizePdfWithQpdf({ filePath: pathForSanitization });
                                if (qRes.success && qRes.outputPath) {
                                    pathForSanitization = qRes.outputPath;
                                    setTempPath(qRes.outputPath);
                                    wasNormalized = true;
                                    const readAgain = await electronAPI.readFileBuffer(qRes.outputPath);
                                    if (readAgain.success && readAgain.buffer) {
                                        initialBuffer = readAgain.buffer;
                                        finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                                        workingPdfPath = qRes.outputPath;
                                        // 정규화 후에는 Rotate가 0이 되었으므로 추가 sanitize 불필요
                                        hasRotationMetadata = false; 
                                    }
                                }
                            }

                            // QPDF 처리 후에도 Box 오차(spread)가 남았거나 QPDF가 실패한 경우 기존 sanitizePdfFallback 수행
                            if (needsBaking && !wasNormalized) {
                                setStatusMessage('고급 벡터 물리 박제 중... (JS Baking)');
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
                        }

                    if (!finalBlob && initialBuffer) {
                        finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                        workingPdfPath = pathForSanitization;
                    }
                } else {
                initialBuffer = await uploadedFile.arrayBuffer();
                finalBlob = new Blob([initialBuffer!], { type: 'application/pdf' });
                workingPdfPath = uploadedFile.name;
            }

            if (!finalBlob) throw new Error("PDF 로딩 데이터 생성 실패");

            setRasterizedPages(recoveredPages);
            setIsProblematic(problemFlag || detectedCorruption); 

            if (isElectron && (recoveredPages.length > 0 || wasNormalized || isImage)) {
                setStatusMessage('저장 중...');
                const saveRes = await electronAPI.saveTempPdf(await finalBlob.arrayBuffer());
                if (saveRes.success) { setTempPath(saveRes.path); workingPdfPath = saveRes.path; }
            }

            const pdf: PDFDocumentProxy = await pdfjs.getDocument({
                data: new Uint8Array(await finalBlob!.arrayBuffer()),
                disableRange: true, disableStream: true,
                cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
                standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
            }).promise;

            setPdfDoc(pdf);
            const page1 = await pdf.getPage(1);
            const vp = page1.getViewport({ scale: 1 });
            const w = Math.round(vp.width * 25.4 / 72);
            const h = Math.round(vp.height * 25.4 / 72);

            dispatch({ 
                type: isReplacement ? 'REPLACE_FILE_SUCCESS' : 'LOAD_FILE_SUCCESS', 
                payload: { numPages: pdf.numPages, width: w, height: h, filePath: workingPdfPath, originalFileName: uploadedFile.name } 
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
            const result = await electronAPI.readFileBuffer((uploadedFile as any).path);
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
                payload: { numPages: pdf.numPages, width: w, height: h, filePath: (uploadedFile as any).path, originalFileName: uploadedFile.name }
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
        if (!pdfDoc || isProcessing) return;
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
    }, [pdfDoc, backPdfDoc, ui.currentSheet, isProcessing, job.rows, job.cols, job.mode, job.doubleSided, job.twoPageLayoutMode, job.backFilePath]);

    useEffect(() => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.onFlattenProgress) {
            electronAPI.onFlattenProgress((data: any) => setFlattenProgress(prev => ({ ...prev, ...data })));
        }
    }, []);

    return {
        originalFile, file, tempPath, pdfDoc, rasterizedPages, pageImageUrls,
        isMixedOrientation, isAllRotated, isPartiallyRotated, 
        isProcessing, statusMessage, handleFileLoad, handleBackFileLoad, handleReset, handleForceRescue, handleFlatten, 
        flattenProgress, setFlattenProgress,
        isProblematic, isDecrypted,
        passwordRequest, respondToPasswordRequest,
        rescueRequest, respondToRescueRequest
    };
};
