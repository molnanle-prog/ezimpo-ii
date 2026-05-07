
import { useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
import { useSettings } from '../state/AppContext';
import { LicenseInfo, ImpositionMode, ExportSettings, SheetLayout, StorableJobSettings, ExportHistoryItem } from '../types';
import { generateSheetLayout } from '../utils/impositionCalc';
import { calculateContentScale } from '../utils/modules/scalingLogic';
import { calculateTotalSheets } from '../utils/sheetCalc';
import { sanitizePdf } from '../utils/pdfHelpers';
import { initPdfEngine } from '../App';
import { SMART_KEYWORDS } from '../constants';

export const usePdfExport = (
    originalFile: File | null,
    file: Blob | null,
    totalSheets: number,
    licenseInfo: LicenseInfo,
    tempPath: string | null
) => {
    const { state, dispatch } = useSettings();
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

            if (isElectron) {
                setExportStatus('라이선스 상태 최종 확인 중...');
                const licenseCheck = await electronAPI.license.check();
                if (licenseCheck.status === 'expired') {
                    throw new Error("라이선스 기간이 만료되었습니다. 관리자에게 문의하거나 체험판 모드로 계속해주세요.");
                }
            }

            const { job, ui } = state;

            setExportStatus('원본 파일 파일 시스템 매핑 중...');

            // [Zero-Metadata Path Integrity]
            // 만약 정규화된 임시 파일(tempPath)이 있다면, 엔진은 반드시 그것만을 소스로 사용해야 합니다.
            let workingSourcePath = tempPath || job.filePath || (originalFile as any).path;
            
            console.log(`[Zero-Metadata Export] --- EXPORT PIPELINE START ---`);
            console.log(`[Zero-Metadata Export] state.job.filePath: ${job.filePath}`);
            console.log(`[Zero-Metadata Export] manager.tempPath: ${tempPath}`);
            console.log(`[Zero-Metadata Export] FINAL SOURCE PATH SENT TO C# ENGINE: ${workingSourcePath}`);
            
            if (tempPath) {
                console.log(`[Zero-Metadata Export] STATUS: Successfully Locked to NORMALIZED temporary file.`);
            } else {
                console.log(`[Zero-Metadata Export] STATUS: No tempPath found, using original session path.`);
            }

            // [Optimization] If the file is only in memory (Blob from MergeUtility), save it to a real temp file first 
            if (isElectron && !workingSourcePath) {
                const tempBuf = await originalFile.arrayBuffer();
                const saveRes = await electronAPI.saveTempPdf(tempBuf);
                if (saveRes.success) {
                    workingSourcePath = saveRes.path;
                } else {
                    throw new Error("Failed to save memory blob to temp path.");
                }
            }
            
            // [DUAL-TRACK RESCUE OVERRIDE] - REMOVED TO ENSURE PREVIEW PARITY
            // 만약 화면 로딩용으로 PDFium Rescue 과정을 거쳤다면, 
            // 이제는 해당 복원된 파일을 그대로 내보내기에 사용하여 미리보기와 100% 일치하도록 합니다.
            /*
            if (isElectron && originalFile && (originalFile as any).isTrueOriginal && (originalFile as any).path) {
                workingSourcePath = (originalFile as any).path;
                console.log("[Dual-Track] Using True CMYK Original Source for Export:", workingSourcePath);
            }
            */

            // [Zero-Metadata] 정규화된 데이터를 기반으로 시각적 크기 정보만 추출합니다.
            setExportStatus('원본 파일 분석: 정규화된 크기 정보 추출 중...');
            const pageDimensions = new Map<number, { width: number; height: number }>();

            let pdfDataSource: any;
            if (isElectron && workingSourcePath) {
                pdfDataSource = { url: `file:///${workingSourcePath.replace(/\\/g, '/')}` };
            } else {
                pdfDataSource = { data: await originalFile.arrayBuffer() };
            }

            const pdfDocjs = await pdfjsLib.getDocument(pdfDataSource).promise;
            for (let i = 1; i <= pdfDocjs.numPages; i++) {
                const page = await pdfDocjs.getPage(i);
                // [IMP] 정규화 결과로 page.rotate는 무조건 0이어야 함 (보장됨)
                const vp = page.getViewport({ scale: 1 });
                pageDimensions.set(i, { 
                    width: Math.round(vp.width * 25.4 / 72), 
                    height: Math.round(vp.height * 25.4 / 72) 
                });
                page.cleanup();
            }
            pdfDocjs.destroy();
            
            // [Dual-Doc Analysis] 뒷면 파일 분석
            const backPageDimensions = new Map<number, { width: number; height: number }>();
            if (isElectron && job.backFilePath) {
                try {
                    const backPdfDataSource = { url: `file:///${job.backFilePath.replace(/\\/g, '/')}` };
                    const backPdfDocjs = await pdfjsLib.getDocument(backPdfDataSource).promise;
                    for (let i = 1; i <= backPdfDocjs.numPages; i++) {
                        const page = await backPdfDocjs.getPage(i);
                        const vp = page.getViewport({ scale: 1 });
                        backPageDimensions.set(i, { 
                            width: Math.round(vp.width * 25.4 / 72), 
                            height: Math.round(vp.height * 25.4 / 72) 
                        });
                        page.cleanup();
                    }
                    backPdfDocjs.destroy();
                } catch (be) {
                    console.error("Back file analysis failed:", be);
                }
            }

            const logicalTotalPages = job.twoPageLayoutMode ? Math.ceil(job.sourcePageCount / 2) : job.sourcePageCount;
            const calculatedTotalSheets = calculateTotalSheets({ ...job, blankPageConfig: { enabled: false, frontCount: 0, backCount: 0 } }, job.sourcePageCount);

            let startSheet = 1;
            let exportSheetCount = calculatedTotalSheets;

            // [FIX] 반복 배열 모드 전체 페이지 내보내기 제한 해제
            // 이전에는 StepAndRepeat 시 현재 보고 있는 페이지만 내보냈으나, 모든 소스 페이지를 내보내도록 제한을 삭제함.

            const blankFront = job.blankPageConfig?.enabled ? job.blankPageConfig.frontCount * (job.doubleSided || job.mode === ImpositionMode.SaddleStitch ? 2 : 1) : 0;
            const blankBack = job.blankPageConfig?.enabled ? job.blankPageConfig.backCount * (job.doubleSided || job.mode === ImpositionMode.SaddleStitch ? 2 : 1) : 0;
            const totalExportSheets = blankFront + exportSheetCount + blankBack;

            const effectivePaperWidth = job.rotatePaper ? job.paperHeight : job.paperWidth;
            const effectivePaperHeight = job.rotatePaper ? job.paperWidth : job.paperHeight;

            const allLayouts: SheetLayout[] = [];
            for (let i = 0; i < blankFront; i++) allLayouts.push({ sheetNum: 0, paperWidth: effectivePaperWidth, paperHeight: effectivePaperHeight, slots: [], rows: 0, cols: 0 });

            for (let i = 0; i < exportSheetCount; i++) {
                const currentSheetIndex = startSheet + i;
                // pageDimensions(mm 단위)를 전달하여 혼합 크기 문서의 자동 회전이 정확하게 계산되도록 함
                const mmPageDimensions: Record<number, { width: number; height: number }> = {};
                pageDimensions.forEach((dim, pNum) => { mmPageDimensions[pNum] = dim; });
                // [IMP] 뒷면 문서의 차원도 앞면과 겹치지 않는 가상 번호나 명시적 구분이 필요할 수 있으나,
                // 현재 generateSheetLayout은 pNum을 키로 사용하므로, 뒷면용 차원 전달은 엔진 내부 로직에 맡기거나 별도 처리

                allLayouts.push(generateSheetLayout(
                    { ...job, ...ui, currentSheet: currentSheetIndex, totalPageCount: logicalTotalPages, isExported: true } as any,
                    mmPageDimensions,
                    true // [TWIN-MODEL] 내보내기 전용 레이아웃 생성
                ));
            }

            for (let i = 0; i < blankBack; i++) allLayouts.push({ sheetNum: 0, paperWidth: effectivePaperWidth, paperHeight: effectivePaperHeight, slots: [], rows: 0, cols: 0 });

            if (isElectron) {
                setExportStatus('네이티브 C# 엔진 초기화 중...');
                // electronAPI.clearTempFiles(); // [REMOVED] Deletes the source if it's in Temp (Merge result)

                let sourcePath = workingSourcePath;


                if (!sourcePath) throw new Error("입력 파일 경로를 찾을 수 없습니다.");

                let finalDpi = exportSettings.targetDpi;

                // 2. finalDpi가 300이면 (사용자 선택 or 강제 전환) -> 전체 래스터화 실행
                if (finalDpi !== 'original') {
                    setExportStatus(`이미지 최적화 및 평탄화 처리 중 (${finalDpi} DPI)...`);
                    
                    // [PROGRESS] Listen for real-time progress updates
                    const removeListener = electronAPI.onOptimizationProgress((progress: { current: number; total: number }) => {
                        setExportStatus(`이미지 최적화 처리 중 (${finalDpi} DPI)... (${progress.current}/${progress.total})`);
                    });

                    try {
                        const optimizeRes = await electronAPI.createOptimizedPdf(sourcePath, finalDpi, exportSettings.imageQuality);
                        if (optimizeRes.success) {
                            sourcePath = optimizeRes.path;
                        } else {
                            throw new Error(`이미지 최적화 실패: ${optimizeRes.error}`);
                        }
                    } finally {
                        if (removeListener) removeListener();
                    }
                }
                // 3. 'original' 선택 시 -> 이미 로딩 단계에서 정규화(QPDF)가 완료된 경로를 그대로 사용
                else {
                    setExportStatus('정규화된 벡터 데이터를 엔진으로 전달 중...');
                    await new Promise(r => setTimeout(r, 300));
                }

                const fontAssets: Record<string, string> = {};
                const sheetsPerBatch = 50; // [STALL-PROTECTION] 50매 단위로 나누어 엔진 호출
                const totalBatches = Math.ceil(allLayouts.length / sheetsPerBatch);
                const chunkPaths: string[] = [];

                const finalExportSettings = {
                    ...job,
                    autoRotate: false, 
                    AutoRotate: false, 
                    contentScaleX: state.job.contentScaleX,
                    contentScaleY: state.job.contentScaleY,
                    originalSize: job.originalSize,
                    keepRatio: state.job.enableAutoRotate ? true : false,
                    stretch: state.job.enableAutoRotate ? false : true,
                    forceStretch: state.job.enableAutoRotate ? false : true,
                    aspectRatioMode: state.job.enableAutoRotate ? 'Letterbox' : 'None',
                    fillMode: state.job.enableAutoRotate ? 'PreserveAspectRatio' : 'Stretch',
                    IsStretch: state.job.enableAutoRotate ? false : true,
                    MaintainAspectRatio: state.job.enableAutoRotate ? true : false,
                    StretchContent: state.job.enableAutoRotate ? false : true
                };

                for (let b = 0; b < totalBatches; b++) {
                    const batchLayouts = allLayouts.slice(b * sheetsPerBatch, (b + 1) * sheetsPerBatch).map(layout => ({
                        ...layout,
                        slots: layout.slots.map(slot => {
                            // [Zero-Metadata PERFECT PARITY]
                            const finalRotation = (slot.rotation || 0) % 360;
                            const curCB = slot.contentBox;
                            const cx = curCB.x + curCB.width / 2;
                            const cy = curCB.y + curCB.height / 2;

                            return {
                                ...slot,
                                keepRatio: false, 
                                stretch: false,
                                forceStretch: false,
                                aspectRatioMode: 'None',
                                IsStretch: false,
                                MaintainAspectRatio: false,
                                StretchContent: false,
                                FillMode: 'None',
                                width: curCB.width,
                                height: curCB.height,
                                x: cx - curCB.width / 2,
                                originalSize: undefined, 
                                scaleX: slot.scaleX,
                                scaleY: slot.scaleY,
                                keepsRatio: true,
                                isRotated: slot.isRotated,
                                isBackDoc: slot.isBackDoc,
                                IsBackDoc: slot.isBackDoc, 
                                CropMarkFlags: {
                                    Top: slot.cropMarkFlags.top,
                                    Bottom: slot.cropMarkFlags.bottom,
                                    Left: slot.cropMarkFlags.left,
                                    Right: slot.cropMarkFlags.right
                                },
                                ShowTop: slot.cropMarkFlags.top,
                                ShowBottom: slot.cropMarkFlags.bottom,
                                ShowLeft: slot.cropMarkFlags.left,
                                ShowRight: slot.cropMarkFlags.right,
                                centerMarkX: (slot.cropMarkFlags.top || slot.cropMarkFlags.bottom) ? slot.centerMarkX : null,
                                CenterMarkX: (slot.cropMarkFlags.top || slot.cropMarkFlags.bottom) ? slot.centerMarkX : null,
                                TwoPageLayout: slot.twoPageLayout ? {
                                    Slides: slot.twoPageLayout.slides.map(slide => ({
                                        SourcePage: slide.sourcePage,
                                        Box: slide.box,
                                        ClipBox: slide.clipBox,
                                        Rotation: (slide.rotation !== undefined) ? slide.rotation : finalRotation
                                    }))
                                } : undefined,
                                stampItems: slot.stampItems
                            };
                        })
                    }));

                    setExportStatus(`[C# 엔진] 데이터 그룹 생성 중 (${b + 1}/${totalBatches})...`);

                    const result = await electronAPI.processImpositionChunk({
                        chunkIndex: b,
                        layouts: batchLayouts,
                        originalFilePath: sourcePath,
                        backFilePath: job.backFilePath, // [NEW] 뒷면 소스 경로 추가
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
                    qualitySuffix = '_Original';
                }
                else if (finalDpi === 300) qualitySuffix = '_300dpi';
                else if (finalDpi === 150) qualitySuffix = '_150mark';

                const finalFileName = `${baseName}${modeSuffix}${qualitySuffix}.pdf`;

                const mergeRes = await electronAPI.mergePdfChunks(chunkPaths, finalFileName);

                if (mergeRes.success) {
                    setShowSuccessToast(true);

                    // ✨ [NEW] 스마트 세팅 이력 기록 (사용자 정의 키워드용)
                    try {
                        const { 
                          userPresets, jobTemplates, fileName, filePath, 
                          preTwoPageTrimWidth, preTwoPageTrimHeight, 
                          originalSize, sourcePageCount, ...storableRest 
                        } = job as any;
                        const storableSettings: StorableJobSettings = storableRest;

                        const historyItem: ExportHistoryItem = {
                            timestamp: Date.now(),
                            settings: storableSettings,
                            originalSize: { 
                                width: job.originalSize?.width ?? job.trimWidth, 
                                height: job.originalSize?.height ?? job.trimHeight 
                            }
                        };

                        dispatch({ type: 'PUSH_EXPORT_HISTORY', payload: historyItem });
                        console.log("[Smart Setting] Export history pushed:", historyItem);
                    } catch (learnErr) {
                        console.warn("Failed to push export history:", learnErr);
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
    }, [originalFile, file, tempPath, state, totalSheets, licenseInfo]);

    return { isExporting, exportStatus, showSuccessToast, handleExport: startExportProcess, actualExport: handleExport, showExportModal, setShowExportModal };
};
