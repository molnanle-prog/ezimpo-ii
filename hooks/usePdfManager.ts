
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
        let detectedCorruption = false;

        try {
            let initialBuffer: ArrayBuffer | null = null;

            // [NEW] 이미지 파일인 경우 PDF로 가상 변환
            const isImage = uploadedFile.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(uploadedFile.name);

            if (isImage) {
                setStatusMessage('이미지를 PDF로 변환하는 중...');
                const pdfBytes = await convertImageToPdf(uploadedFile);
                initialBuffer = pdfBytes.buffer as ArrayBuffer;
            } else if (isElectron && (uploadedFile as any).path) {
                const filePath = (uploadedFile as any).path;
                let pathForSanitization = filePath;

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
                        else (lastReadErrorRef.current as any) = readResult.error;
                    } else {
                        (lastReadErrorRef.current as any) = result.error;
                        const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                        if (readResult.success) initialBuffer = readResult.buffer;
                        else (lastReadErrorRef.current as any) = readResult.error;
                    }
                } else {
                    const readResult = await electronAPI.readFileBuffer(pathForSanitization);
                    if (readResult.success) initialBuffer = readResult.buffer;
                    else (lastReadErrorRef.current as any) = readResult.error;
                    setTempPath(pathForSanitization);
                }

            } else {
                setStatusMessage('웹 전용 데이터 버퍼링 중...');
                initialBuffer = await uploadedFile.arrayBuffer();
            }

            if (!initialBuffer) {
                const errMsg = (isElectron && lastReadErrorRef.current) ? `데이터 생성 실패 (${lastReadErrorRef.current})` : "데이터 생성 실패";
                throw new Error(errMsg);
            }

            setStatusMessage('3단계: 페이지 정밀 검사...');
            let finalBlob: Blob;
            let recoveredPages: number[] = [];
            let problemFlag = false;
            let wasNormalized = false;
            let finalRotateMap: Record<string, number[]> = {};

            // [NEW] 회전 메타데이터 선제적 감지 - pdfjs를 사용해 비동기/고속으로 변경 (pdf-lib 로딩 단계 제거)
            let hasRotationMetadata = false;
            try {
                // pdfjs가 이미 로드되어 있으므로 numPages 파악 후 1~10페이지 정도만 샘플링하여 회전 감지
                // 혹은 이미 performPreflightScan 결과를 활용할 수도 있음
                const initialPath = (uploadedFile as any).path;
                if (isElectron && initialPath) {
                    const preflight = await electronAPI.performPreflightScan(initialPath);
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
                }
            } catch (e) {
                console.warn("Pre-check failed, assuming problematic");
                hasRotationMetadata = true; 
            }

            // [IMP] QPDF 기반 네이티브 정규화 실행
            if (shouldFix || hasRotationMetadata) {
                try {
                    setStatusMessage('QPDF 네이티브 엔진으로 정밀 분석 및 정규화 중...');
                    const initialPath = (uploadedFile as any).path;
                    
                    if (isElectron && initialPath) {
                        // QPDF에게 회전 베이킹(Baking) 요청
                        const result = await (window as any).electronAPI.nativeNormalizePdf({
                            filePath: initialPath,
                            rotationMap: finalRotateMap
                        });

                        if (result.success && result.path) {
                            const normalizedBuffer = await (window as any).electronAPI.readFileBuffer(result.path);
                            finalBlob = new Blob([normalizedBuffer.buffer], { type: 'application/pdf' });
                            wasNormalized = true;
                        } else {
                            // QPDF 실패 시 Fallback (원본 유지)
                            finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                            problemFlag = true;
                        }
                    } else {
                        // Web 환경 등에서는 기존 JS 방식 유지 (사실상 X64 데스크탑은 위 분기만 탐)
                        const result = await sanitizePdf(initialBuffer, pdfjs, (msg) => setStatusMessage(msg), { ...pdfjsPaths, cMapPacked: true });
                        finalBlob = result.blob;
                        wasNormalized = result.rotationApplied;
                    }
                } catch (sanitizationError) {
                    finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                    problemFlag = true;
                }
            } else {
                finalBlob = new Blob([initialBuffer], { type: 'application/pdf' });
                let detectedCorruption = false;
                if (isElectron && !isImage) {
                    try {
                        const checkResult = await electronAPI.checkPdf((uploadedFile as any).path);
                        if (checkResult && checkResult.needsRepair) {
                            detectedCorruption = true;
                            console.warn("[PdfManager] Structural issues detected in PDF.");
                        }
                    } catch (checkErr) {
                        console.warn("[PdfManager] Preflight check error:", checkErr);
                    }
                }
                setIsProblematic(problemFlag || detectedCorruption);
            }

            setRasterizedPages(recoveredPages);

            let workingPdfPath = (uploadedFile as any).path || uploadedFile.name;

            // [Zero-Metadata Persistence Bridge]
            if (isElectron && finalBlob && (recoveredPages.length > 0 || wasNormalized || isImage)) {
                setStatusMessage('저장 중 (대용량의 경우 시간이 걸릴 수 있습니다)...');
                const flatBuffer = await finalBlob.arrayBuffer();
                const saveRes = await electronAPI.saveTempPdf(flatBuffer);
                if (saveRes.success) {
                    setTempPath(saveRes.path);
                    workingPdfPath = saveRes.path;
                }
            }

            // [Zero-Metadata] 메타데이터 추출 및 무결성 검사
            let remotePageCount = 0;
            if (isElectron) {
                const preflight = await electronAPI.performPreflightScan(workingPdfPath);
                remotePageCount = (preflight.success && preflight.results && preflight.results.summary) 
                    ? preflight.results.summary.pageCount 
                    : 0;
            }

            setStatusMessage('고화질 렌더링 엔진 초기화...');

            let pdf: PDFDocumentProxy;
            const loadPdf = async (pwd?: string) => {
                const freshBuffer = await finalBlob.arrayBuffer();
                return await pdfjs.getDocument({
                    data: new Uint8Array(freshBuffer),
                    password: pwd,
                    disableRange: true, disableStream: true,
                    cMapUrl: pdfjsPaths.cMapUrl, cMapPacked: true,
                    standardFontDataUrl: pdfjsPaths.standardFontDataUrl,
                }).promise;
            };

            try {
                pdf = await loadPdf();
            } catch (e: any) {
                if (e.name === 'PasswordException' || e.message.includes('No password given') || e.message.includes('Incorrect Password')) {
                    const userPass = await askPassword("PDF 뷰어 로드 중 암호가 필요합니다.\n비밀번호를 입력해주세요:");
                    if (userPass) {
                        try {
                            pdf = await loadPdf(userPass);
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

            const page1 = await pdf.getPage(1);
            const vp = page1.getViewport({ scale: 1 });
            // [Zero-Metadata] 이 w, h는 평탄화가 완료된 Blob을 읽은 것이므로 '보이는 크기'와 완벽히 일치합니다.
            const w = Math.round(vp.width * 25.4 / 72);
            const h = Math.round(vp.height * 25.4 / 72);

            // [NEW] 회전 상태 분석 - 병렬 처리 (Chunk Size 20)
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
                    page.cleanup(); // 즉시 정리
                });
                if (hasPortrait && hasLandscape) break; // 조기 종료 가능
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
        if (!electronAPI || !electronAPI.flattenPdf) {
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

        setFlattenProgress({ isOpen: true, current: 0, total: 0, stage: 'rendering', error: '', savePath: '' });
        try {
            // 2. 변환 실행
            const res = await electronAPI.flattenPdf(originalPath, filePath);
            if (res.success && res.path) {
                // [FIX] 성공 시 경로 저장 및 상태 업데이트 (모달 유지)
                setFlattenProgress(prev => ({ 
                    ...prev, 
                    stage: 'completed', 
                    savePath: res.path 
                }));
                
                // 3. 새 파일 개체 생성 (자동 로드용)
                const baseName = filePath.split(/[\\/]/).pop() || "fixed.pdf";
                const newName = `[PDF_X로 변환됨] ${baseName}`;
                const newFile = new File([""], newName, { type: "application/pdf" });
                Object.defineProperty(newFile, 'path', { value: res.path });
                
                // 4. 리로드 (모달은 열어둔 채로 백그라운드 로드)
                await handleFileLoad(newFile, true, originalFile || undefined);
            } else {
                setFlattenProgress(prev => ({ ...prev, stage: 'error', error: res.error }));
            }
        } catch (e: any) {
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
