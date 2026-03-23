
import { PDFDocument } from 'pdf-lib';
import { useState, useRef, useEffect } from 'react';
import { convertImageToPdf } from '../utils/imageToPdf';
import { useSettings } from '../state/AppContext';
import { sanitizePdf } from '../utils/pdfHelpers';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { initPdfEngine } from '../App';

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
    const [rasterizedPages, setRasterizedPages] = useState<number[]>([]);
    const [pageImageUrls, setPageImageUrls] = useState<Record<number, { url: string; width: number; height: number; }>>({});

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

        Object.values(pageImageUrls).forEach((info: any) => {
            if (info?.url && info.url.startsWith('blob:')) URL.revokeObjectURL(info.url);
        });

        accessHistory.current = [];
        isRenderingRef.current.clear();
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

    const manageCacheMemory = (newPageNum: number) => {
        const { maxCacheSize } = getMemoryConfig();
        accessHistory.current = accessHistory.current.filter(p => p !== newPageNum);
        accessHistory.current.push(newPageNum);
        if (accessHistory.current.length > maxCacheSize) {
            const pagesToRemove = accessHistory.current.slice(0, accessHistory.current.length - maxCacheSize);
            accessHistory.current = accessHistory.current.slice(-maxCacheSize);
            setPageImageUrls(prev => {
                const next = { ...prev };
                pagesToRemove.forEach(p => {
                    if (next[p]) {
                        if (next[p].url.startsWith('blob:')) URL.revokeObjectURL(next[p].url);
                        delete next[p];
                    }
                });
                return next;
            });
        }
    };

    const renderSinglePage = async (pNum: number, pdf: PDFDocumentProxy, signal: AbortSignal) => {
        if (signal?.aborted) return;
        if (pageImageUrls[pNum]) { manageCacheMemory(pNum); return; }
        if (isRenderingRef.current.has(pNum)) return;

        isRenderingRef.current.add(pNum);
        let currentCanvas: HTMLCanvasElement | null = null;
        let originalWidthMm = 0;
        let originalHeightMm = 0;

        try {
            const page = await pdf.getPage(pNum);
            const originalVp = page.getViewport({ scale: 1 });
            originalWidthMm = (originalVp.width / 72) * 25.4;
            originalHeightMm = (originalVp.height / 72) * 25.4;

            // [RESTORED] 원본 72dpi 해상도(scale 1.0) 기준 렌더링.
            // 너무 크면 스케일 조정 (MAX_PREVIEW_DIMENSION: 4096 등)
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
            
            const renderPromise = page.render({ canvasContext: ctx, viewport } as any).promise;
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error("Timeout: 페이지 렌더링이 응답하지 않습니다. (7초 초과)")), 7000)
            );
            
            await Promise.race([renderPromise, timeoutPromise]);
            
            if (!signal?.aborted) {
                const dataUrl = canvas.toDataURL('image/jpeg', 0.80);
                if (dataUrl && dataUrl.length > 10) {
                    manageCacheMemory(pNum);
                    setPageImageUrls(prev => ({ 
                        ...prev, 
                        [pNum]: { url: dataUrl, width: originalWidthMm, height: originalHeightMm } 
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
                // [HYBRID RESCUE] 특정 페이지만 PDFium으로 긴급 복구 시도
                if (!(originalFile as any).isTrueOriginal && !signal?.aborted) {
                    try {
                        console.log(`[Rescue] Attempting single-page hybrid rescue for P.${pNum}...`);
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
                                 
                                 setPageImageUrls(prev => ({ 
                                     ...prev, 
                                     [pNum]: { url: rDataUrl, width: originalWidthMm || 210, height: originalHeightMm || 297 } 
                                 }));
                                 console.log(`[Rescue] Successfully recovered P.${pNum} via PDFium Hybrid Track.`);
                                 return;
                             }
                        }
                    } catch (resErr) {
                        console.warn(`[Rescue] Single-page hybrid rescue failed for P.${pNum}`, resErr);
                    }
                }

                if ((originalFile as any).isTrueOriginal) {
                    if (!(window as any)._hasAlertedRenderError) {
                        (window as any)._hasAlertedRenderError = true;
                        alert(`페이지 ${pNum} 렌더링 중 오류가 발생했습니다.\n이미 복원된 파일이므로 더 이상 복구할 수 없습니다.`);
                    }
                    return;
                }
                
                if (!(window as any)._hasPromptedRenderRescue && !signal?.aborted) {
                    (window as any)._hasPromptedRenderRescue = true;
                    askRescue(
                        `특정 페이지(P.${pNum})의 화면 렌더링에 실패했습니다. (폰트/데이터 결함)\n\n내장 웹 엔진(PDFium)을 통해 화면 표시용으로 파일을 강제로 세탁(Flattening) 하시겠습니까?\n\n※ 화면을 보며 작업하셔도, 실제 인쇄(내보내기)는 원래의 '원본 파일(CMYK)'로 안전하게 조립됩니다!`,
                        originalFile.name
                    ).then(async (doRescue) => {
                        if (doRescue) {
                            handleFlatten();
                        }
                    });
                }
            } else {
                if (!(window as any)._hasAlertedRenderError) {
                    (window as any)._hasAlertedRenderError = true;
                    alert(`페이지 ${pNum} 렌더링 중 오류가 발생했습니다.\n\n[개발자 전달용 메시지]\n에러 이름: ${e.name}\n상세 내용: ${e.message}`);
                }
            }
        } finally {
            if (currentCanvas) { currentCanvas.width = 0; currentCanvas.height = 0; }
            isRenderingRef.current.delete(pNum);
        }
    };

    const handleFileLoad = async (uploadedFile: File, isReplacement: boolean, trueOriginalFile?: File) => {
        const pdfjsPaths = await initPdfEngine();
        cleanupResources();
        setFile(null);
        setPdfDoc(null);
        setIsProcessing(true);
        setStatusMessage('초기 구조 분석 중...');
        
        // [DUAL-TRACK] Preserve original CMYK file
        if (trueOriginalFile) {
            Object.defineProperty(trueOriginalFile, 'isTrueOriginal', { value: true, writable: true });
        }
        setOriginalFile(trueOriginalFile || uploadedFile);
        
        lastReadErrorRef.current = null;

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

            // [NEW] 이미지 파일인 경우 PDF로 가상 변환
            const isImage = uploadedFile.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(uploadedFile.name);

            if (isImage) {
                setStatusMessage('이미지를 PDF로 변환하는 중...');
                const pdfBytes = await convertImageToPdf(uploadedFile);
                initialBuffer = pdfBytes.buffer as ArrayBuffer;
                finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
            } else if (isElectron && (uploadedFile as any).path) {
                const filePath = (uploadedFile as any).path;
                let pathForSanitization = filePath;

                // [OPTIMIZATION] 만약 이미 '복원된' 파일(Dual-Track의 UI용 파일)이라면 모든 검사를 생략합니다.
                if (trueOriginalFile) {
                    console.log("[PdfManager] Auto-loading 'Rescued' UI file:", filePath);
                    setStatusMessage('복원된 데이터 로드 중...');
                    const readResult = await electronAPI.readFileBuffer(filePath);
                    if (readResult.success) {
                        initialBuffer = readResult.buffer;
                        setTempPath(filePath);
                        if (initialBuffer) {
                            finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                        }
                        workingPdfPath = filePath;
                        console.log("[PdfManager] Bypass all normalization for rescued file.");
                    } else {
                        throw new Error(`파일 읽기 실패: ${readResult.error}`);
                    }
                } else {
                    setStatusMessage('1단계: 파일 무결성 및 암호화 진단...');
                    const checkResult = await electronAPI.checkPdf(filePath);

                    if (checkResult.needsRepair) {
                        detectedCorruption = true;
                        if (shouldFix) {
                            setStatusMessage('오류 발견: 구조 자동 복구 실행 중...');
                            const fixResult = await electronAPI.fixPdf(filePath);
                            if (!fixResult.success) console.warn("Fix failed");
                            else pathForSanitization = fixResult.path;
                        }
                    }

                    setStatusMessage('보안 설정 확인 중...');
                    let decryptRes = await electronAPI.decryptPdf(pathForSanitization, '');

                    if (!decryptRes.success) {
                        if (decryptRes.error === 'ENGINE_NOT_FOUND') {
                            throw new Error(decryptRes.message || "PDF 처리 엔진을 찾을 수 없습니다.");
                        }

                        const userPass = await askPassword("이 파일은 암호화되어 있습니다.\n비밀번호를 입력해주세요.");
                        if (userPass) {
                            setStatusMessage('입력된 비밀번호로 해제 시도 중...');
                            decryptRes = await electronAPI.decryptPdf(pathForSanitization, userPass);
                        } else {
                            const err = new Error("비밀번호 입력이 취소되었습니다.");
                            err.name = "ActionCancelled";
                            throw err;
                        }
                    }

                    if (decryptRes.success && decryptRes.decrypted) {
                        pathForSanitization = decryptRes.path;
                        setIsDecrypted(true);
                    }

                    if (shouldFix) {
                        setStatusMessage('2단계: 데이터 스트림 교정 (Sanitize)...');
                        const result = await electronAPI.sanitizePdf(pathForSanitization);
                        if (result.success) {
                            setTempPath(result.tempPath);
                            const readResult = await electronAPI.readFileBuffer(result.tempPath);
                            if (readResult.success) initialBuffer = readResult.buffer;
                            else lastReadErrorRef.current = readResult.error;
                        } else {
                            lastReadErrorRef.current = result.error;
                            const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                            if (readResult.success) initialBuffer = readResult.buffer;
                            else lastReadErrorRef.current = readResult.error;
                        }
                    } else {
                        const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                        if (readResult.success) initialBuffer = readResult.buffer;
                        else lastReadErrorRef.current = readResult.error;
                        setTempPath(pathForSanitization);
                    }

                    if (!initialBuffer) {
                        const errMsg = (isElectron && lastReadErrorRef.current) ? `데이터 생성 실패 (${lastReadErrorRef.current})` : "데이터 생성 실패";
                        throw new Error(errMsg);
                    }

                    setStatusMessage('3단계: 페이지 정밀 검사...');
                    let finalRotateMap: Record<string, number[]> = {};
                    let hasRotationMetadata = false;

                    try {
                        const preflight = await electronAPI.performPreflightScan(pathForSanitization);
                        if (preflight.success && preflight.results?.pages) {
                            hasRotationMetadata = preflight.results.pages.some((p: any) => p.rotate !== 0);
                            if (hasRotationMetadata) {
                                preflight.results.pages.forEach((p: any, idx: number) => {
                                    if (p.rotate !== 0) {
                                        const angle = String(p.rotate);
                                        if (!finalRotateMap[angle]) finalRotateMap[angle] = [];
                                        finalRotateMap[angle].push(idx + 1);
                                    }
                                });
                            }
                        }
                    } catch (e) {
                        console.warn("Pre-check failed, assuming problematic");
                        hasRotationMetadata = true; 
                    }

                    // [SILENT AUTO-NORMALIZE] 
                    // 회전 메타데이터가 발견되면 사용자 개입 없이 즉시 물리적으로 0도 정규화를 수행합니다. (벡터 품질 유지)
                    if (hasRotationMetadata) {
                        setStatusMessage('회전 정보 자동 정규화 및 대지 세탁 중 (벡터 품질 유지)...');
                        try {
                            const result = await electronAPI.nativeNormalizePdf({
                                filePath: pathForSanitization,
                                rotationMap: finalRotateMap
                            });

                            if (result.success && result.path) {
                                const normalizedBuffer = await (window as any).electronAPI.readFileBuffer(result.path);
                                finalBlob = new Blob([normalizedBuffer.buffer], { type: 'application/pdf' });
                                workingPdfPath = result.path;
                                wasNormalized = true;
                                // 정규화로 회전 문제가 해결되었으므로 안내 메시지 초기화
                                hasRotationMetadata = false; 
                            } else {
                                finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                                workingPdfPath = pathForSanitization;
                                problemFlag = true;
                            }
                        } catch (sanitizationError) {
                            finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                            workingPdfPath = pathForSanitization;
                            problemFlag = true;
                        }
                    } else if (shouldFix) {
                        // 회전은 없지만 구조적 오류가 있는 경우 (Rescue 버튼 유도)
                        finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                        workingPdfPath = pathForSanitization;
                        problemFlag = true;
                    } else {
                        finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                        workingPdfPath = pathForSanitization;
                    }
                }
            } else {
                setStatusMessage('웹 전용 데이터 버퍼링 중...');
                initialBuffer = await uploadedFile.arrayBuffer();
                finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                workingPdfPath = uploadedFile.name;
            }

            if (!finalBlob) throw new Error("PDF 로딩 데이터 생성 실패");

            setRasterizedPages(recoveredPages);
            setIsProblematic(problemFlag || detectedCorruption); 

            // [Zero-Metadata Persistence Bridge]
            if (isElectron && (recoveredPages.length > 0 || wasNormalized || isImage)) {
                setStatusMessage('저장 중 (대용량의 경우 시간이 걸릴 수 있습니다)...');
                const flatBuffer = await finalBlob.arrayBuffer();
                const saveRes = await electronAPI.saveTempPdf(flatBuffer);
                if (saveRes.success) {
                    setTempPath(saveRes.path);
                    workingPdfPath = saveRes.path;
                }
            }

            setStatusMessage('고화질 렌더링 엔진 초기화...');

            const pdf: PDFDocumentProxy = await (async () => {
                const freshBuffer = await finalBlob!.arrayBuffer();
                let loadedPdf: PDFDocumentProxy;
                try {
                    loadedPdf = await pdfjs.getDocument({
                        data: new Uint8Array(freshBuffer),
                        disableRange: true, disableStream: true,
                        cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
                        standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
                    }).promise;
                } catch (e: any) {
                    if (e.name === 'PasswordException' || e.message.includes('No password given') || e.message.includes('Incorrect Password')) {
                        const userPass = await askPassword("PDF 뷰어 로드 중 암호가 필요합니다.\n비밀번호를 입력해주세요:");
                        if (userPass) {
                            try {
                                loadedPdf = await pdfjs.getDocument({
                                    data: new Uint8Array(freshBuffer),
                                    password: userPass,
                                    disableRange: true, disableStream: true,
                                    cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
                                    standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
                                }).promise;
                                setIsDecrypted(true);
                            } catch (retryE: any) {
                                if (retryE.name === 'PasswordException' || retryE.message.includes('Incorrect Password')) {
                                    throw new Error("비밀번호가 일치하지 않습니다.");
                                }
                                throw retryE;
                            }
                        } else {
                            const err = new Error("비밀번호 입력이 취소되었습니다.");
                            err.name = "ActionCancelled";
                            throw err;
                        }
                    } else {
                        throw e;
                    }
                }
                return loadedPdf;
            })();

            const page1 = await pdf.getPage(1);
            const vp = page1.getViewport({ scale: 1 });
            const w = Math.round(vp.width * 25.4 / 72);
            const h = Math.round(vp.height * 25.4 / 72);

            let hasPortrait = false;
            let hasLandscape = false;
            const CHUNK_SIZE = 20;
            for (let i = 1; i <= pdf.numPages; i += CHUNK_SIZE) {
                const chunk = [];
                for (let j = i; j < i + CHUNK_SIZE && j <= pdf.numPages; j++) {
                    chunk.push(pdf.getPage(j));
                }
                const pages = await Promise.all(chunk);
                pages.forEach(page => {
                    const pageVp = page.getViewport({ scale: 1 });
                    if (pageVp.width > pageVp.height) hasLandscape = true;
                    else hasPortrait = true;
                    page.cleanup();
                });
                if (hasPortrait && hasLandscape) break;
            }

            setIsMixedOrientation(hasPortrait && hasLandscape);
            
            if (recoveredPages.length === pdf.numPages && pdf.numPages > 0) {
                setIsAllRotated(true);
            } else if (recoveredPages.length > 0 || wasNormalized) {
                setIsPartiallyRotated(true);
            } else {
                setIsAllRotated(false);
                setIsPartiallyRotated(false);
            }

            // [IMPORTANT] payload의 filePath를 반드시 workingPdfPath(평탄화된 경로)로 전달해야 
            // 나중에 내보내기 시 엔진이 이 정제된 파일을 읽습니다.
            const commonPayload = { 
                numPages: pdf.numPages, 
                width: w, 
                height: h, 
                filePath: workingPdfPath,
                originalFileName: uploadedFile.name,
                isMixedOrientation: hasPortrait && hasLandscape 
            };

            if (isReplacement) {
                dispatch({ type: 'REPLACE_FILE_SUCCESS', payload: commonPayload });
            } else {
                dispatch({ type: 'LOAD_FILE_SUCCESS', payload: commonPayload });
            }

            setFile(finalBlob);
            setPdfDoc(pdf);
            setOriginalFile(trueOriginalFile || uploadedFile);
            if (finalBlob) docUrlRef.current = URL.createObjectURL(finalBlob);

        } catch (e: any) {
            let shouldReset = true;
            if (e.name === "ActionCancelled") {
                console.log("[PdfManager] Operation cancelled by user.");
            } else {
                console.error("[PdfManager] Load Error:", e);
                let friendlyMsg = e.message;
                const lastError = lastReadErrorRef.current as string | null;
                const uploadedPath = (uploadedFile as any).path;

                if (lastError) {
                    if (lastError.includes('EBUSY') || lastError.includes('PERMISSION_DENIED')) {
                        friendlyMsg = "파일이 다른 프로그램(PDF 뷰어 등)에서 열려 있거나 접근이 차단되었습니다. 다른 프로그램을 모두 닫고 다시 시도해 주세요.";
                    } else if (lastError.includes('ENOENT')) {
                        friendlyMsg = "파일을 찾을 수 없거나 경로에 문제가 있습니다. 파일명을 영문/숫자로 바꾸거나 바탕화면으로 옮겨서 시도해 보세요.";
                    } else {
                        friendlyMsg += `\n(시스템 상세 오류: ${lastError})`;
                    }
                }

                // [NEW] Rescue Logic Fallback (Dual-Track)
                if (isElectron && uploadedPath && !friendlyMsg.includes('비밀번호') && !friendlyMsg.includes('열려 있거나')) {
                    setIsProcessing(false); // Prompt를 위해 Loading 잠시 해제
                    const doRescue = await askRescue(
                        "이 PDF 문서 구조에 복잡한 오류가 있어 일반적인 방식으로 로딩할 수 없습니다.\n내장 PDFium 엔진을 통해 화면 표시용으로 강제 복원(Flattening) 하시겠습니까?\n\n※ '예'를 눌러 화면을 보며 작업하셔도, 최종 내보내기 시에는 원래의 '원본 파일(CMYK)'로 안전하게 인쇄물이 생성됩니다!",
                        uploadedFile.name
                    );

                    if (doRescue) {
                        handleFlatten();
                    } else {
                        // User cancelled rescue or it failed
                        setIsProcessing(true); // reset back for finally block
                    }
                }
                
                if (shouldReset) alert(`로드 실패: ${friendlyMsg}`);
            }
            if (shouldReset) handleReset();
        } finally {
            setIsProcessing(false); setStatusMessage('');
        }
    };

    const handleForceRescue = async () => {
        handleFlatten();
    };

    useEffect(() => {
        if (!pdfDoc || isProcessing) return;
        if (renderAbortControllerRef.current) renderAbortControllerRef.current.abort();
        const controller = new AbortController();
        renderAbortControllerRef.current = controller;
        const signal = controller.signal;

        const startSmartScan = async () => {
            const approxPagesPerSheet = Math.max(1, job.rows * job.cols);
            
            // 1. [High Priority] 현재 시트 페이지 우선 렌더링
            let visiblePages: number[] = [];
            try {
                const { generateSheetLayout } = require('../utils/impositionCalc');
                const layout = generateSheetLayout({ ...job, ...ui, isMixedOrientation });
                
                layout.slots.forEach((slot: any) => {
                    if (slot.twoPageLayout) {
                        slot.twoPageLayout.slides.forEach((slide: any) => {
                            if (slide.sourcePage >= 1 && slide.sourcePage <= pdfDoc.numPages && !pageImageUrls[slide.sourcePage]) {
                                visiblePages.push(slide.sourcePage);
                            }
                        });
                    } else if (slot.pageNumber !== null && slot.pageNumber >= 1 && slot.pageNumber <= pdfDoc.numPages && !pageImageUrls[slot.pageNumber]) {
                        visiblePages.push(slot.pageNumber);
                    }
                });
            } catch (err) {
                console.error("Layout map sync failed:", err);
                const sheetStart = (ui.currentSheet - 1) * approxPagesPerSheet + 1;
                for (let i = 0; i < approxPagesPerSheet; i++) {
                    const p = sheetStart + i;
                    if (p >= 1 && p <= pdfDoc.numPages && !pageImageUrls[p]) visiblePages.push(p);
                }
            }
            
            const uniqueVisiblePages = Array.from(new Set(visiblePages));

            for (const p of uniqueVisiblePages) {
                if (signal.aborted) break;
                await renderSinglePage(p, pdfDoc, signal);
                await new Promise(r => setTimeout(r, 10));
            }

            // 2. [Background Buffer] 주변부 렌더링
            const targetPages = new Set<number>();
            const centerPages = uniqueVisiblePages.length > 0 ? uniqueVisiblePages : [Math.min((ui.currentSheet - 1) * approxPagesPerSheet + 1, pdfDoc.numPages)];
            const BUFFER = 6;
            
            centerPages.forEach(centerP => {
                for (let i = Math.max(1, centerP - BUFFER); i <= Math.min(pdfDoc.numPages, centerP + BUFFER); i++) {
                    if (!uniqueVisiblePages.includes(i)) targetPages.add(i);
                }
            });

            const mainCenter = centerPages[0] || 1;
            const sortedTargets = Array.from(targetPages).sort((a, b) => Math.abs(a - mainCenter) - Math.abs(b - mainCenter));

            for (const p of sortedTargets) {
                if (signal.aborted) break;
                if (pageImageUrls[p]) continue;
                await renderSinglePage(p, pdfDoc, signal);
                await new Promise(r => setTimeout(r, 50));
            }
        };

        const timer = setTimeout(startSmartScan, 0);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [pdfDoc, ui.currentSheet, isProcessing, job.rows, job.cols, pageImageUrls]);

    const [flattenProgress, setFlattenProgress] = useState({ 
        isOpen: false, current: 0, total: 0, stage: 'rendering' as 'rendering' | 'merging' | 'completed' | 'error', error: '', savePath: ''
    });

    useEffect(() => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI && electronAPI.onFlattenProgress) {
            electronAPI.onFlattenProgress((data: any) => {
                setFlattenProgress(prev => ({ ...prev, ...data }));
            });
        }
    }, []);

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

        // 원본과 같은 폴더를 기본값으로 제안 (경로 구분자 \ 또는 / 대응)
        const lastSlashIndex = Math.max(originalPath.lastIndexOf('\\'), originalPath.lastIndexOf('/'));
        const originalDir = lastSlashIndex !== -1 ? originalPath.substring(0, lastSlashIndex + 1) : '';
        const defaultSavePath = originalDir + defaultSaveName;

        // 1. 저장 위치 먼저 묻기
        const { filePath, canceled } = await electronAPI.showSaveDialog(defaultSavePath);
        if (canceled || !filePath) return;

        setFlattenProgress({ isOpen: true, current: 0, total: pdfDoc!.numPages, stage: 'rendering', error: '', savePath: '' });
        
        try {
            setFlattenProgress(prev => ({ ...prev, stage: 'rendering' }));
            const pageCount = pdfDoc!.numPages;

            // 1. 세션 시작
            const sessionId = await (window as any).electronAPI.imageToPdfStart(filePath);

            for (let i = 1; i <= pageCount; i++) {
                setFlattenProgress(prev => ({ ...prev, current: i, total: pageCount }));
                
                const page = await pdfDoc!.getPage(i);
                const scale = 3.0; // 216 DPI (High Quality)
                const viewport = page.getViewport({ scale });
                
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const canvasCtx = canvas.getContext('2d');
                
                if (!canvasCtx) throw new Error("Canvas context creation failed");
                canvasCtx.fillStyle = 'white';
                canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({
                    canvasContext: canvasCtx,
                    viewport: viewport
                }).promise;

                // JPEG 90% Quality로 캡처
                const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                const base64Data = dataUrl.split(',')[1];
                const buffer = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0)).buffer;

                // 원본 사이즈 (72dpi 기준 포인트) 정보 계산
                const originalViewport = page.getViewport({ scale: 1.0 });

                // 2. 개별 페이지 전송 (순차적)
                await (window as any).electronAPI.imageToPdfAdd(sessionId, {
                    buffer,
                    type: 'image/jpeg',
                    width: originalViewport.width,   // 포인트 단위 원본 너비
                    height: originalViewport.height, // 포인트 단위 원본 높이
                    pixelWidth: viewport.width,      // 렌더링된 실제 픽셀 너비
                    pixelHeight: viewport.height     // 렌더링된 실제 픽셀 높이
                });
                
                page.cleanup();
            }

            setFlattenProgress(prev => ({ ...prev, stage: 'merging' }));

            // 3. 최종 병합 및 파일 저장
            const res = await (window as any).electronAPI.imageToPdfFinalize(sessionId);
            
            if (res.success && res.path) {
                // [FIX] 성공 시 '완료' 상태로 전이하고 잠시 대기 후 자동 로드 시작
                setFlattenProgress(prev => ({ 
                    ...prev, 
                    stage: 'completed', 
                    savePath: res.path 
                }));
                
                // 3. 새 파일 개체 생성 (자동 로드용)
                const baseName = filePath.split(/[\\/]/).pop() || "fixed.pdf";
                const newName = `[복원됨] ${baseName}`;
                const newFile = new File([""], newName, { type: "application/pdf" });
                Object.defineProperty(newFile, 'path', { value: res.path });
                
                // 4. 리로드 (백그라운드에서 파일 로드 시작 - 창은 유지됨)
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

    return {
        originalFile, file, tempPath, pdfDoc, rasterizedPages, pageImageUrls,
        isMixedOrientation, isAllRotated, isPartiallyRotated, 
        isProcessing, statusMessage, handleFileLoad, handleReset, handleForceRescue, handleFlatten, 
        flattenProgress, setFlattenProgress,
        isProblematic, isDecrypted,
        passwordRequest, respondToPasswordRequest,
        rescueRequest, respondToRescueRequest
    };
};
