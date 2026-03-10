
import { useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
import { useSettings } from '../state/AppContext';
import { LicenseInfo, ImpositionMode, ExportSettings, SheetLayout } from '../types';
import { generateSheetLayout } from '../utils/impositionCalc';
import { calculateTotalSheets } from '../utils/sheetCalc';

export const usePdfExport = (
    originalFile: File | null,
    file: Blob | null,
    totalSheets: number,
    licenseInfo: LicenseInfo,
    tempPath: string | null,
    rotationStatus: 'none' | 'partial' | 'all', // [CHANGED] Enum형태로 변경
    isProblematic: boolean
) => {
    const { state } = useSettings();
    const [isExporting, setIsExporting] = useState(false);
    const [exportStatus, setExportStatus] = useState('');
    const [showSuccessToast, setShowSuccessToast] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);

    const startExportProcess = useCallback(() => {
        if ((!file && !tempPath) || !originalFile) { alert('PDF 파일을 먼저 불러와주세요.'); return; }
        setShowExportModal(true);
    }, [file, tempPath, originalFile]);

    const handleExport = useCallback(async (exportSettings: ExportSettings) => {
        if (!originalFile) return;
        setShowExportModal(false);
        setIsExporting(true);
        setExportStatus('엔진 모드 감지 중...');

        try {
            const electronAPI = (window as any).electronAPI;
            const isElectron = !!electronAPI;

            const { job, ui } = state;

            setExportStatus('원본 파일 파일 시스템 매핑 중...');

            let workingSourcePath = tempPath || (originalFile as any).path;

            // [Optimization] If the file is only in memory (Blob from MergeUtility), save it to a real temp file first to bypass arraybuffer limits later
            if (isElectron && !workingSourcePath) {
                const tempBuf = await originalFile.arrayBuffer();
                const saveRes = await electronAPI.saveTempPdf(tempBuf);
                if (saveRes.success) {
                    workingSourcePath = saveRes.path;
                } else {
                    throw new Error("Failed to save memory blob to temp path.");
                }
            }

            // [NEW] 1단계: 모든 페이지의 회전 정보를 미리 추출
            setExportStatus('원본 파일 분석: 페이지별 회전 정보 추출 중...');
            const pageRotations = new Map<number, number>();

            let pdfDataSource: any;
            let objectUrlToRevoke = null;

            if (isElectron && workingSourcePath) {
                // Electron Optimization: Use local file path to stream without exceeding V8 Renderer limits via IPC buffers
                // webSecurity: false allows loading this file URL.
                pdfDataSource = { url: `file:///${workingSourcePath.replace(/\\/g, '/')}` };
            } else {
                // 일반 웹 환경이거나 파일 경로가 없는 경우
                objectUrlToRevoke = URL.createObjectURL(originalFile);
                pdfDataSource = { url: objectUrlToRevoke };
            }

            const pdfDocjs = await pdfjsLib.getDocument(pdfDataSource).promise;
            for (let i = 1; i <= pdfDocjs.numPages; i++) {
                const page = await pdfDocjs.getPage(i);
                pageRotations.set(i, page.rotate);
                page.cleanup(); // [Optimization]
            }
            pdfDocjs.destroy(); // [Optimization]

            if (objectUrlToRevoke) {
                URL.revokeObjectURL(objectUrlToRevoke);
            }

            const logicalTotalPages = job.twoPageLayoutMode ? Math.ceil(job.sourcePageCount / 2) : job.sourcePageCount;
            const calculatedTotalSheets = calculateTotalSheets({ ...job, blankPageConfig: { enabled: false, frontCount: 0, backCount: 0 } }, job.sourcePageCount);

            let startSheet = 1;
            let exportSheetCount = calculatedTotalSheets;

            if (job.mode === ImpositionMode.StepAndRepeat && !job.numbering.enabled) {
                if (job.doubleSided) {
                    const pairIndex = Math.floor((ui.currentSheet - 1) / 2);
                    startSheet = (pairIndex * 2) + 1;
                    exportSheetCount = 2;
                } else {
                    startSheet = ui.currentSheet;
                    exportSheetCount = 1;
                }
            }

            const blankFront = job.blankPageConfig?.enabled ? job.blankPageConfig.frontCount * (job.doubleSided || job.mode === ImpositionMode.SaddleStitch ? 2 : 1) : 0;
            const blankBack = job.blankPageConfig?.enabled ? job.blankPageConfig.backCount * (job.doubleSided || job.mode === ImpositionMode.SaddleStitch ? 2 : 1) : 0;
            const totalExportSheets = blankFront + exportSheetCount + blankBack;

            // [FIX] 면지 생성 시 회전 설정 반영 (rotatePaper가 true면 가로/세로 스왑)
            const effectivePaperWidth = job.rotatePaper ? job.paperHeight : job.paperWidth;
            const effectivePaperHeight = job.rotatePaper ? job.paperWidth : job.paperHeight;

            const allLayouts: SheetLayout[] = [];
            for (let i = 0; i < blankFront; i++) allLayouts.push({ sheetNum: 0, paperWidth: effectivePaperWidth, paperHeight: effectivePaperHeight, slots: [], rows: 0, cols: 0 });

            for (let i = 0; i < exportSheetCount; i++) {
                const currentSheetIndex = startSheet + i;
                allLayouts.push(generateSheetLayout({ ...job, ...ui, currentSheet: currentSheetIndex, totalPageCount: logicalTotalPages }, pageRotations));
            }

            for (let i = 0; i < blankBack; i++) allLayouts.push({ sheetNum: 0, paperWidth: effectivePaperWidth, paperHeight: effectivePaperHeight, slots: [], rows: 0, cols: 0 });

            if (isElectron) {
                setExportStatus('네이티브 C# 엔진 초기화 중...');
                // electronAPI.clearTempFiles(); // [REMOVED] Deletes the source if it's in Temp (Merge result)

                let sourcePath = workingSourcePath;


                if (!sourcePath) throw new Error("입력 파일 경로를 찾을 수 없습니다.");

                let finalDpi = exportSettings.targetDpi;

                // 1. 파일이 깨졌거나(isProblematic) -> 원본 내보내기 선택 시 300DPI로 강제 전환 (안전 모드)
                if (isProblematic && finalDpi === 'original') {
                    console.warn("Corruption detected. Forcing 300 DPI export.");
                    finalDpi = 300;
                    setExportStatus('안전 모드 활성화: 전체 페이지 300DPI 이미지 변환 중...');
                    await new Promise(r => setTimeout(r, 1500));
                }

                // 2. finalDpi가 300이면 (사용자 선택 or 강제 전환) -> 전체 래스터화 실행
                if (finalDpi !== 'original') {
                    setExportStatus(`이미지 최적화 및 평탄화 처리 중 (${finalDpi} DPI)...`);
                    const optimizeRes = await electronAPI.createOptimizedPdf(sourcePath, finalDpi, exportSettings.imageQuality);
                    if (optimizeRes.success) {
                        sourcePath = optimizeRes.path;
                    } else {
                        throw new Error(`이미지 최적화 실패: ${optimizeRes.error}`);
                    }
                }
                // 3. 'original' 선택 시 -> 원본 유지
                else {
                    // [FIX] 수동 평탄화(flattenPdf) 및 정규화(normalizePdfRotation)가 
                    // 원본의 회전값을 가진 문서의 좌표계를 망가뜨려 화면 밖으로 이탈시키는 치명적인 버그가 있었습니다.
                    // 해당 로직을 완전히 삭제하여 C# 엔진이 순수한 메타데이터 회전 정보를 온전히 전달받아 처리하도록 위임합니다.
                    setExportStatus('원본 벡터 데이터를 추출하여 네이티브 엔진으로 전달 중...');
                    await new Promise(r => setTimeout(r, 600));
                }

                const fontAssets: Record<string, string> = {};
                const totalBatches = 1;
                const chunkPaths: string[] = [];

                const finalExportSettings = {
                    ...job,
                    autoRotate: job.enableAutoRotate,
                    contentScaleX: state.job.contentScaleX,
                    contentScaleY: state.job.contentScaleY,
                    // [KEEP] originalSize는 절대 수정하지 않음 (재단선 유지)
                    originalSize: job.originalSize,

                    // [NEW] 엔진이 인식할 수 있는 모든 형태의 개별 스케일 파라미터 계산
                    // [기존의 강제 Stretch(왜곡) 현상을 제거하고, PreviewCanvas와 동일한 Auto-Shrink(비율 유지 축소) 로직 적용]
                    ScaleX: 1,
                    ScaleY: 1,
                    HorizontalScale: 1,
                    VerticalScale: 1,
                    keepRatio: true,
                    stretch: false,
                    forceStretch: false,
                    aspectRatioMode: 'Meet',
                    fillMode: 'Uniform',
                    IsStretch: false,
                    MaintainAspectRatio: true,
                    StretchContent: false
                };

                for (let b = 0; b < totalBatches; b++) {
                    const batchLayouts = allLayouts.map(layout => ({
                        ...layout,
                        slots: layout.slots.map(slot => {
                            let sX = 1;
                            let sY = 1;

                            if (state.job.isContentScaleUserDefined) {
                                // 유저가 수동으로 크기를 늘리거나 줄였을 때 
                                // (이 경우 기존 로직대로 비율을 무시하고 강제 왜곡을 허용하도록 설정 가능하나, 
                                // 보통은 contentScaleX/Y 자체가 새로운 bounds를 형성하므로 그에 맞는 배율 적용)
                                sX = (state.job.contentScaleX && job.originalSize?.width) ? (state.job.contentScaleX / job.originalSize.width) : 1;
                                sY = (state.job.contentScaleY && job.originalSize?.height) ? (state.job.contentScaleY / job.originalSize.height) : 1;
                            } else {
                                // [Auto-Fit 수학]
                                const tw = slot.trimBox?.width || job.trimWidth || 210;
                                const th = slot.trimBox?.height || job.trimHeight || 297;
                                const ow = job.originalSize?.width || 210;
                                const oh = job.originalSize?.height || 297;

                                const isImgLandscape = ow > oh;
                                const isSlotLandscape = tw > th;
                                const autoRotateActive = job.enableAutoRotate && (isImgLandscape !== isSlotLandscape);

                                if (autoRotateActive) {
                                    // 90도 회전 시 폭과 높이가 서로 뒤바뀜
                                    const scale = Math.min(tw / oh, th / ow);
                                    sX = scale;
                                    sY = scale;
                                } else {
                                    // 회전 없이 원본 그대로 삽입
                                    const scale = Math.min(tw / ow, th / oh);
                                    sX = scale;
                                    sY = scale;
                                }
                            }

                            return {
                                ...slot,
                                // [RESTORE] PreviewCanvas와 완전히 동일한 비율(Auto-Shrink) 동작을 위해 재단선 유지
                                originalSize: job.originalSize,
                                scaleX: sX,
                                scaleY: sY,
                                ScaleX: sX,
                                ScaleY: sY,
                                horizontalScale: sX,
                                verticalScale: sY,
                                keepRatio: true,
                                stretch: false,
                                forceStretch: false,
                                aspectRatioMode: 'Meet',
                                IsStretch: false,
                                MaintainAspectRatio: true,
                                StretchContent: false
                            };
                        })
                    }));

                    setExportStatus(`[C# 엔진] 전체 ${totalExportSheets} 페이지 고속 처리 중...`);

                    const result = await electronAPI.processImpositionChunk({
                        chunkIndex: b,
                        layouts: batchLayouts,
                        originalFilePath: sourcePath,
                        originalFileName: originalFile.name,
                        assets: { fonts: fontAssets },
                        settings: finalExportSettings,
                        licenseInfo: licenseInfo
                    });

                    if (result.success) {
                        chunkPaths.push(result.path);
                    } else {
                        throw new Error(`Engine Error: ${result.error}`);
                    }
                }

                setExportStatus('최종 파일 저장 중...');

                const baseName = originalFile.name.replace(/\.pdf$/i, '');

                const modeSuffixMap: Record<string, string> = {
                    [ImpositionMode.StepAndRepeat]: '_StepRepeat',
                    [ImpositionMode.SaddleStitch]: '_Saddle',
                    [ImpositionMode.PerfectBinding]: '_Perfect',
                    [ImpositionMode.CutAndStack]: '_CutStack'
                };
                const modeSuffix = modeSuffixMap[job.mode] || '_Impo';

                let qualitySuffix = '';
                if (finalDpi === 'original') {
                    // [SUFFIX] 하이브리드인 경우 표시
                    if (rotationStatus === 'partial') qualitySuffix = '_Hybrid';
                    else qualitySuffix = '_Original';
                }
                else if (finalDpi === 300) qualitySuffix = '_300dpi';
                else if (finalDpi === 150) qualitySuffix = '_150mark';

                const finalFileName = `${baseName}${modeSuffix}${qualitySuffix}.pdf`;

                const mergeRes = await electronAPI.mergePdfChunks(chunkPaths, finalFileName);

                if (mergeRes.success) {
                    setShowSuccessToast(true);

                    // ✨ 스마트 세팅(학습형) 지능형 학습 로직 (내보내기 성공 시 기록)
                    try {
                        const { width: ow, height: oh } = job.originalSize || { width: job.trimWidth, height: job.trimHeight };
                        const isShort = job.sourcePageCount <= 2;

                        // 문서 크기 그룹화 (Fuzzy Matching)
                        const isA4Like = (w: number, h: number) => (Math.abs(w - 210) <= 15 && Math.abs(h - 297) <= 15) || (Math.abs(w - 297) <= 15 && Math.abs(h - 210) <= 15);
                        const isBizCardLike = (w: number, h: number) => (Math.abs(w - 90) <= 10 && Math.abs(h - 50) <= 10) || (Math.abs(w - 50) <= 10 && Math.abs(h - 90) <= 10);

                        let fuzzySizeKey = 'custom';
                        if (isA4Like(ow, oh)) fuzzySizeKey = '210x297';
                        else if (isBizCardLike(ow, oh)) fuzzySizeKey = '90x50';

                        const categoryKey = isShort ? 'Short' : 'Long';
                        const learningKey = `smart_paper_${fuzzySizeKey}_${categoryKey}`;

                        // 현재 사용자가 선택한 용지 크기를 '정확하게' 저장
                        const learnedData = { width: job.paperWidth, height: job.paperHeight, timestamp: Date.now() };
                        localStorage.setItem(learningKey, JSON.stringify(learnedData));
                        console.log(`[Smart Setting] Learned new paper size for ${learningKey}:`, learnedData);
                    } catch (learnErr) {
                        console.warn("Failed to learn paper preference:", learnErr);
                    }

                    setTimeout(() => setShowSuccessToast(false), 3000);
                } else if (!mergeRes.cancelled) {
                    throw new Error(mergeRes.error || "저장 실패");
                }
            } else {
                alert("이 기능은 Electron(설치형) 환경에서만 지원됩니다.");
                setIsExporting(false);
                return;
            }

        } catch (e: any) {
            alert(`내보내기 오류: ${e.message}`);
            console.error(e);
        } finally {
            setIsExporting(false);
            // const electronAPI = (window as any).electronAPI;
            // if (electronAPI) try { electronAPI.clearTempFiles(); } catch (e) { }
        }
    }, [originalFile, file, tempPath, state, totalSheets, licenseInfo, rotationStatus, isProblematic]);

    return { isExporting, exportStatus, showSuccessToast, handleExport: startExportProcess, actualExport: handleExport, showExportModal, setShowExportModal };
};
