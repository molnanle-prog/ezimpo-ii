
import { useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
import { useSettings } from '../state/AppContext';
import { LicenseInfo, ImpositionMode, ExportSettings, SheetLayout } from '../types';
import { generateSheetLayout } from '../utils/impositionCalc';
import { calculateTotalSheets } from '../utils/sheetCalc';
import { SMART_KEYWORDS } from '../constants';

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
            setExportStatus('원본 파일 분석: 페이지별 회전 및 크기 정보 추출 중...');
            const pageRotations = new Map<number, number>();
            const pageDimensions = new Map<number, { width: number; height: number }>();

            let pdfDataSource: any;
            let objectUrlToRevoke = null;

            if (isElectron && workingSourcePath) {
                pdfDataSource = { url: `file:///${workingSourcePath.replace(/\\/g, '/')}` };
            } else {
                objectUrlToRevoke = URL.createObjectURL(originalFile);
                pdfDataSource = { url: objectUrlToRevoke };
            }

            const pdfDocjs = await pdfjsLib.getDocument(pdfDataSource).promise;

            let hasPortrait = false;
            let hasLandscape = false;

            for (let i = 1; i <= pdfDocjs.numPages; i++) {
                const page = await pdfDocjs.getPage(i);
                pageRotations.set(i, page.rotate);

                const vp = page.getViewport({ scale: 1 });
                const pw = Math.round(vp.width * 25.4 / 72);
                const ph = Math.round(vp.height * 25.4 / 72);
                pageDimensions.set(i, { width: pw, height: ph });

                if (vp.width > vp.height) hasLandscape = true;
                else hasPortrait = true;

                page.cleanup();
            }
            pdfDocjs.destroy();

            const isMixed = hasPortrait && hasLandscape;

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
                            let finalRotation = ((slot.rotation || 0) + (job.contentRotation || 0)) % 360;

                            const tw = slot.trimBox?.width || job.trimWidth || 210;
                            const th = slot.trimBox?.height || job.trimHeight || 297;

                            // [FIX] 각 슬롯의 실제 페이지 번호에 맞는 원본 사이즈를 가져옴
                            const actualPageSize = (slot.pageNumber && pageDimensions.has(slot.pageNumber))
                                ? pageDimensions.get(slot.pageNumber)!
                                : (job.originalSize || { width: 210, height: 297 });

                            const ow = actualPageSize.width;
                            const oh = actualPageSize.height;

                            const isImgLandscape = ow > oh;
                            const isSlotLandscape = tw > th;
                            const autoRotateActive = job.enableAutoRotate && (isImgLandscape !== isSlotLandscape);

                            // [3대 조건 정책 체크]
                            // 1. 무선제본 + 마주보기 && 2. 가로세로 혼합 && 3. 자동회전 OFF
                            const isFacingPerfect = job.mode === ImpositionMode.PerfectBinding && job.twoPageLayoutMode;
                            const meetPolicyActive = isFacingPerfect && isMixed && !job.enableAutoRotate;

                            let finalW = ow;
                            let finalH = oh;

                            if (state.job.isContentScaleUserDefined) {
                                // 유저가 수동으로 크기를 늘리거나 줄였을 때 
                                finalW = state.job.contentScaleX || ow;
                                finalH = state.job.contentScaleY || oh;
                                sX = (ow > 0) ? (finalW / ow) : 1;
                                sY = (oh > 0) ? (finalH / oh) : 1;
                            } else {
                                if (autoRotateActive) {
                                    // [자동회전 ON] -> 90도 회전 후 1:1 배치 (Meet 아님)
                                    let addedRot = 90;
                                    if (job.mode === ImpositionMode.SaddleStitch || job.mode === ImpositionMode.PerfectBinding) {
                                        addedRot = 270;
                                    }
                                    finalRotation = (finalRotation + addedRot) % 360;

                                    if (meetPolicyActive) {
                                        const scale = Math.min(tw / oh, th / ow);
                                        finalW = ow * scale;
                                        finalH = oh * scale;
                                        sX = scale;
                                        sY = scale;
                                    } else {
                                        // 정책 미해당 시 100% 크기 유지
                                        finalW = ow;
                                        finalH = oh;
                                        sX = 1;
                                        sY = 1;
                                    }
                                } else {
                                    // [자동회전 OFF]
                                    if (meetPolicyActive) {
                                        const scale = Math.min(tw / ow, th / oh);
                                        finalW = ow * scale;
                                        finalH = oh * scale;
                                        sX = scale;
                                        sY = scale;
                                    } else {
                                        // 정책 미해당 시 100% 크기 유지 (낱장반복 등 90% 이상은 여기임)
                                        finalW = ow;
                                        finalH = oh;
                                        sX = 1;
                                        sY = 1;
                                    }
                                }
                            }

                            // [ULTIMATE FIX: THE ENGINE BOUNDING BOX PARADIGM]
                            // 웹 브라우저의 SVG는 <image>를 원래 크기(w, h)로 그리고 중심축을 기준으로 전체를 회전(CSS Transform)시킵니다.
                            // 하지만 대부분의 C# PDF 합성 엔진(iText, PdfSharp 등)은
                            // x, y, width, height를 "출력될 최종 페이지의 물리적 대상 위치(Destination Rect)"로 간주합니다.
                            // 즉, 가로 명함(90x50)을 90도 회전시켜 세로(50x90)로 찍어내려 할 때, 
                            // 엔진에게 width=90, height=50을 전달하면, 엔진은 "회전된 세로(50x90) 형태를 가로상자(90x50) 안에 억지로 우겨넣어야 한다"고 판단해버립니다.
                            // (이때 높이 90이 상자의 50 높이에 막혀 약 40% 크기로 쪼그라드는 현상이 발생)
                            //
                            // 따라서 회전이 90/270도일 때는 최종 대상 영역(Bounding Box)의 너비와 높이를 스왑(Swap)해서 전달해야만
                            // 엔진이 축소 없이 1:1 (50x90 영역에 50x90 이미지 배치) 크기로 렌더링합니다.

                            let targetW = finalW;
                            let targetH = finalH;

                            if (Math.abs(finalRotation) % 180 === 90) {
                                targetW = finalH;
                                targetH = finalW;
                            }

                            const cx = (slot.trimBox?.x || 0) + (tw / 2);
                            const cy = (slot.trimBox?.y || 0) + (th / 2);
                            const finalX = cx - targetW / 2;
                            const finalY = cy - targetH / 2;

                            return {
                                ...slot,
                                rotation: finalRotation,
                                Rotation: finalRotation,
                                originalSize: actualPageSize,
                                trimBox: slot.trimBox, // [REVERT] 재단선은 원래대로 유지 (재단 마크 정상화)
                                contentBox: { x: finalX, y: finalY, width: targetW, height: targetH },
                                width: targetW,
                                height: targetH,
                                scaleX: sX,
                                scaleY: sY,
                                aspectRatioMode: meetPolicyActive ? 'Meet' : 'None',
                                keepRatio: true,
                                stretch: false,
                                forceStretch: false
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
                        const lowerName = job.fileName?.toLowerCase() || "";

                        // 1. 키워드 매칭 확인 및 적응형 학습(Override)
                        const matchedKeyword = SMART_KEYWORDS.find(sk => lowerName.includes(sk.keyword));
                        if (matchedKeyword) {
                            const overrideKey = `keyword_override_${matchedKeyword.keyword}`;
                            const currentSettings = {
                                mode: job.mode,
                                rows: job.rows,
                                cols: job.cols,
                                paper: job.paperName,
                                trimWidth: job.trimWidth,
                                trimHeight: job.trimHeight,
                                gutterHorizontal: job.gutterHorizontal,
                                gutterVertical: job.gutterVertical,
                                contentRotation: job.contentRotation,
                                enableAutoRotate: job.enableAutoRotate,
                                doubleSided: job.doubleSided,
                                rotatePage1: job.rotatePage1,
                                nUpStackOrder: job.nUpStackOrder,
                                nUpReverseOrder: job.nUpReverseOrder,
                                twoPageLayoutMode: job.twoPageLayoutMode,
                                numbering: job.numbering // Save full numbering config
                            };

                            // 기존 오버라이드 데이터 로드
                            const existingJson = localStorage.getItem(overrideKey);
                            let overrideData = existingJson ? JSON.parse(existingJson) : { settings: currentSettings, consistencyCount: 0 };

                            // 현재 설정이 저장된(혹은 기본) 설정과 일치하는지 확인 (객체 비교를 위해 JSON.stringify 사용)
                            const isSameAsStored = JSON.stringify(overrideData.settings) === JSON.stringify(currentSettings);

                            if (isSameAsStored) {
                                // 5회 이상 동일하게 사용하면 고착화
                                overrideData.consistencyCount += 1;
                            } else {
                                // 설정이 바뀌면 카운트 초기화 및 새로운 설정으로 교체 준비
                                overrideData = { settings: currentSettings, consistencyCount: 1 };
                            }

                            localStorage.setItem(overrideKey, JSON.stringify(overrideData));
                            console.log(`[Adaptive Learning] Updated consistency for "${matchedKeyword.keyword}": ${overrideData.consistencyCount}/5`, overrideData.settings);
                        }

                        // 2. 일반 규격별 학습 (기존 로직 확장)
                        const isA4Like = (w: number, h: number) => (Math.abs(w - 210) <= 15 && Math.abs(h - 297) <= 15) || (Math.abs(w - 297) <= 15 && Math.abs(h - 210) <= 15);
                        const isBizCardLike = (w: number, h: number) => (Math.abs(w - 90) <= 15 && Math.abs(h - 50) <= 15) || (Math.abs(w - 50) <= 15 && Math.abs(h - 90) <= 15);

                        let fuzzySizeKey = 'custom';
                        if (isA4Like(ow, oh)) fuzzySizeKey = '210x297';
                        else if (isBizCardLike(ow, oh)) fuzzySizeKey = '90x50';

                        const categoryKey = isShort ? 'Short' : 'Long';
                        const learningKey = `smart_v361_${fuzzySizeKey}_${categoryKey}`;

                        const learnedData = {
                            mode: job.mode,
                            rows: job.rows,
                            cols: job.cols,
                            width: job.paperWidth,
                            height: job.paperHeight,
                            trimWidth: job.trimWidth,
                            trimHeight: job.trimHeight,
                            gutterHorizontal: job.gutterHorizontal,
                            gutterVertical: job.gutterVertical,
                            contentRotation: job.contentRotation,
                            enableAutoRotate: job.enableAutoRotate,
                            doubleSided: job.doubleSided,
                            rotatePage1: job.rotatePage1,
                            nUpStackOrder: job.nUpStackOrder,
                            nUpReverseOrder: job.nUpReverseOrder,
                            twoPageLayoutMode: job.twoPageLayoutMode,
                            numbering: job.numbering,
                            timestamp: Date.now()
                        };
                        localStorage.setItem(learningKey, JSON.stringify(learnedData));
                    } catch (learnErr) {
                        console.warn("Failed to learn expanded settings:", learnErr);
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
