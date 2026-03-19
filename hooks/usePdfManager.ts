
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
        if (signal.aborted) return;
        if (pageImageUrls[pNum]) { manageCacheMemory(pNum); return; }
        if (isRenderingRef.current.has(pNum)) return;

        isRenderingRef.current.add(pNum);
        try {
            const page = await pdf.getPage(pNum);
            const originalViewport = page.getViewport({ scale: 1 });
            const originalWidthMm = Math.round(originalViewport.width * 25.4 / 72);
            const originalHeightMm = Math.round(originalViewport.height * 25.4 / 72);
            
            // [RESTORED] 흐려짐(Blur) 문제 해결: 원본 72dpi 해상도(scale 1.0) 복구.
            // 속도 문제는 순차적 큐(Sequential Queue)와 Worker 복구로 해결합니다.
            let viewport = page.getViewport({ scale: 1.0 });

            if (viewport.width > MAX_PREVIEW_DIMENSION || viewport.height > MAX_PREVIEW_DIMENSION) {
                const ratio = Math.min(MAX_PREVIEW_DIMENSION / viewport.width, MAX_PREVIEW_DIMENSION / viewport.height);
                viewport = page.getViewport({ scale: ratio });
            }

            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });

            if (ctx) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                (ctx as any).imageSmoothingEnabled = true;
                (ctx as any).imageSmoothingQuality = 'high';
                const renderPromise = page.render({ canvasContext: ctx, viewport } as any).promise;
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout: 페이지 렌더링이 응답하지 않습니다. (15초 초과)")), 15000));
                
                // [FIX]렌더링 무한 대기 현상 방지
                await Promise.race([renderPromise, timeoutPromise]);
                
                if (!signal.aborted) {
                    // [FIX] 비동기 toBlob 콜백 증발로 인한 무한 대기 방지를 위해 동기식 toDataURL 사용
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.80);
                    if (dataUrl && dataUrl.length > 10) {
                        manageCacheMemory(pNum);
                        setPageImageUrls(prev => ({ ...prev, [pNum]: { url: dataUrl, width: originalWidthMm, height: originalHeightMm } }));
                    } else {
                        throw new Error("Canvas 이미지 추출 실패 (메모리 한계 도달 예상)");
                    }
                }
            }
            canvas.width = 0; canvas.height = 0;
            page.cleanup();
        } catch (e: any) {
            console.warn(`Render failed for page ${pNum}:`, e);
            if (!(window as any)._hasAlertedRenderError) {
                (window as any)._hasAlertedRenderError = true;
                alert(`페이지 ${pNum} 렌더링 중 오류가 발생했습니다.\n\n[개발자 전달용 메시지]\n에러 이름: ${e.name}\n상세 내용: ${e.message}\n\n이 메시지 창을 캡처하여 개발자에게 전달해 주시면 즉각적인 원인 파악이 가능합니다.`);
            }
        } finally {
            isRenderingRef.current.delete(pNum);
        }
    };

    const handleFileLoad = async (uploadedFile: File, isReplacement: boolean) => {
        const pdfjsPaths = await initPdfEngine();
        cleanupResources();
        setFile(null);
        setPdfDoc(null);
        setIsProcessing(true);
        setStatusMessage('초기 구조 분석 중...');
        setOriginalFile(uploadedFile);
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
                problemFlag = detectedCorruption;
            }

            setRasterizedPages(recoveredPages);
            setIsProblematic(problemFlag);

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
            if (finalBlob) docUrlRef.current = URL.createObjectURL(finalBlob);

        } catch (e: any) {
            if (e.name === "ActionCancelled") {
                console.log("[PdfManager] Operation cancelled by user.");
            } else {
                console.error("[PdfManager] Load Error:", e);
                let friendlyMsg = e.message;
                const lastError = lastReadErrorRef.current as string | null;
                if (lastError) {
                    if (lastError.includes('EBUSY') || lastError.includes('PERMISSION_DENIED')) {
                        friendlyMsg = "파일이 다른 프로그램(PDF 뷰어 등)에서 열려 있거나 접근이 차단되었습니다. 다른 프로그램을 모두 닫고 다시 시도해 주세요.";
                    } else if (lastError.includes('ENOENT')) {
                        friendlyMsg = "파일을 찾을 수 없거나 경로에 문제가 있습니다. 파일명을 영문/숫자로 바꾸거나 바탕화면으로 옮겨서 시도해 보세요.";
                    } else {
                        friendlyMsg += `\n(시스템 상세 오류: ${lastError})`;
                    }
                }
                alert(`로드 실패: ${friendlyMsg}`);
            }
            handleReset();
        } finally {
            setIsProcessing(false); setStatusMessage('');
        }
    };

    useEffect(() => {
        if (!pdfDoc || isProcessing) return;
        if (renderAbortControllerRef.current) renderAbortControllerRef.current.abort();
        const controller = new AbortController();
        renderAbortControllerRef.current = controller;
        const signal = controller.signal;

        const startSmartScan = async () => {
            const { concurrency } = getMemoryConfig();
            const approxPagesPerSheet = Math.max(1, job.rows * job.cols);
            
            // 1. [High Priority] 현재 시트 페이지 우선 렌더링 (순차 큐로 변경하여 메인 스레드 확보)
            let visiblePages: number[] = [];
            try {
                // [FIX] Imposition 모드에 따라 현재 시트에 필요한 정확한 원본 페이지 번호 추출 (Saddle Stitch, Perfect Binding 대응)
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
                // Fallback to simple calculation if anything fails
                const sheetStart = (ui.currentSheet - 1) * approxPagesPerSheet + 1;
                for (let i = 0; i < approxPagesPerSheet; i++) {
                    const p = sheetStart + i;
                    if (p >= 1 && p <= pdfDoc.numPages && !pageImageUrls[p]) visiblePages.push(p);
                }
            }
            
            const uniqueVisiblePages = Array.from(new Set(visiblePages));

            // 현재 화면 페이지들을 하나식 순차적으로 렌더링 (Acrobat 방식)
            for (const p of uniqueVisiblePages) {
                if (signal.aborted) break;
                await renderSinglePage(p, pdfDoc, signal);
                // 렌더링 사이사이에 UI가 숨쉴 틈을 줌
                await new Promise(r => setTimeout(r, 10));
            }

            // 2. [Background Buffer] 주변부 렌더링 (철저히 순차 처리)
            const targetPages = new Set<number>();
            const centerPages = uniqueVisiblePages.length > 0 ? uniqueVisiblePages : [Math.min((ui.currentSheet - 1) * approxPagesPerSheet + 1, pdfDoc.numPages)];
            const BUFFER = 6; // 대용량 파일일수록 버퍼를 줄여서 반응성 확보
            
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
                await new Promise(r => setTimeout(r, 50)); // 백그라운드 작업은 더 여유롭게
            }
        };

        const timer = setTimeout(startSmartScan, 0); // 딜레이 제거
        return () => { clearTimeout(timer); controller.abort(); };
    }, [pdfDoc, ui.currentSheet, isProcessing, job.rows, job.cols]);

    return {
        originalFile, file, tempPath, pdfDoc, rasterizedPages, pageImageUrls,
        isMixedOrientation, isAllRotated, isPartiallyRotated, // [EXPORT]
        isProcessing, statusMessage, handleFileLoad, handleReset, isProblematic, isDecrypted,
        passwordRequest, respondToPasswordRequest
    };
};
