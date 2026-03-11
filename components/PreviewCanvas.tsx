
import { JobSettings, ImpositionMode, UIState } from '../types';
import { generateSheetLayout, parsePageRange } from '../utils/impositionCalc';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { getTwoPageDimensionGuideSvg } from '../utils/preview/dimensionGuides';
import { AlertTriangle, Unlock } from 'lucide-react';

interface PreviewCanvasProps {
    jobSettings: JobSettings;
    uiState: UIState;
    pageImageUrls: Record<number, { url: string; width: number; height: number; }>;
    isTrial?: boolean;
    rasterizedPages?: number[];
    onSheetNavigate: (direction: 'next' | 'prev') => void;
    onSheetJump?: (sheet: number) => void;
    sheetNavMax?: number;
    hasFile?: boolean;
    isMixedOrientation?: boolean;
    fileName?: string | null;
    isDecrypted?: boolean;
}

// EzImpo Studio Preview Canvas
export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
    jobSettings,
    uiState,
    pageImageUrls,
    isTrial = false,
    rasterizedPages = [],
    onSheetNavigate,
    onSheetJump,
    sheetNavMax = 1,
    hasFile = false,
    isMixedOrientation = false,
    fileName,
    isDecrypted = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const [transform, setTransform] = useState({ k: 1, x: 0, y: 0 });
    const [hasInitialized, setHasInitialized] = useState(false);
    const isDraggingRef = useRef(false);
    const dragStartRef = useRef<{ x: number, y: number } | null>(null);
    const wheelTimeoutRef = useRef<number | null>(null);

    const rawW = jobSettings.rotatePaper ? jobSettings.paperHeight : jobSettings.paperWidth;
    const rawH = jobSettings.rotatePaper ? jobSettings.paperWidth : jobSettings.paperHeight;
    const effectiveWidth = rawW > 0 ? rawW : 100;
    const effectiveHeight = rawH > 0 ? rawH : 100;

    const calculateFitTransform = () => {
        if (containerRef.current) {
            const { clientWidth, clientHeight } = containerRef.current;
            // [SAFETY] 컨테이너 크기가 0이면 계산 중단 (초기 로드 시 발생 가능)
            if (clientWidth === 0 || clientHeight === 0) return { k: 1, x: 0, y: 0 };

            const pad = 60;
            const totalW = effectiveWidth + pad * 2;
            const totalH = effectiveHeight + pad * 2;

            if (totalW <= 0 || totalH <= 0) return { k: 1, x: 0, y: 0 };

            const scaleX = (clientWidth * 0.9) / totalW;
            const scaleY = (clientHeight * 0.9) / totalH;
            const fitScale = Math.min(scaleX, scaleY);

            if (!isFinite(fitScale) || fitScale <= 0) return { k: 1, x: 0, y: 0 };

            const k = Math.max(fitScale * 1.2, 0.5);
            // 중앙 정렬을 위한 x, y 계산
            const x = (clientWidth - effectiveWidth * k) / 2;
            const y = (clientHeight - effectiveHeight * k) / 2;

            return { k, x, y };
        }
        return { k: 1, x: 0, y: 0 };
    };

    useEffect(() => {
        setHasInitialized(false);
    }, [effectiveWidth, effectiveHeight]);

    useEffect(() => {
        if (!hasInitialized && containerRef.current) {
            setTransform(calculateFitTransform());
            setHasInitialized(true);
        }
    }, [hasInitialized, effectiveWidth, effectiveHeight]);

    // [USER REQUEST] 프로그램 시작 시(초기 로드) 레이아웃 안정화 후 강제 맞춤(FIT) 실행
    // 컨테이너 크기가 늦게 잡히는 경우를 대비해 500ms 후에 한 번 더 FIT을 수행합니다.
    // [RESIZE FIX] 창 크기나 사이드바 크기가 변할 때 미리보기를 자동으로 맞춥니다.
    useEffect(() => {
        const handleResize = () => {
            setTransform(calculateFitTransform());
        };

        // Window 레벨 리사이즈 감지 (가장 확실함)
        window.addEventListener('resize', handleResize);

        // 컨테이너 레벨 리사이즈 감지 (사이드바 등 내부 변화 대응)
        const observer = new ResizeObserver(() => {
            handleResize();
        });

        if (containerRef.current) {
            observer.observe(containerRef.current);
        }

        return () => {
            window.removeEventListener('resize', handleResize);
            observer.disconnect();
        };
    }, [calculateFitTransform]); // calculateFitTransform은 내부 로직이므로 의존성을 맞춤

    useEffect(() => {
        const timer = setTimeout(() => {
            setTransform(calculateFitTransform());
        }, 300); // 500ms -> 300ms로 단축
        return () => clearTimeout(timer);
    }, [calculateFitTransform]);

    const handleMouseDown = (e: React.MouseEvent) => {
        isDraggingRef.current = true;
        dragStartRef.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        const dragStart = dragStartRef.current;
        if (isDraggingRef.current && dragStart) {
            setTransform(prev => ({
                ...prev,
                x: e.clientX - dragStart.x,
                y: e.clientY - dragStart.y
            }));
        }
    };

    const handleMouseUp = () => {
        isDraggingRef.current = false;
        dragStartRef.current = null;
    };

    const handleZoom = (isZoomIn: boolean) => {
        const factor = isZoomIn ? 1.1 : 0.9;
        setTransform(prev => {
            const newK = prev.k * factor;
            const cappedK = Math.max(0.01, Math.min(50, newK));
            if (cappedK === prev.k) return prev;

            // 화면 중심을 기준으로 확대/축소하기 위한 보정
            if (containerRef.current) {
                const { clientWidth, clientHeight } = containerRef.current;
                const centerX = clientWidth / 2;
                const centerY = clientHeight / 2;

                // 이전 상태에서의 중심점 상대 위치
                const relX = (centerX - prev.x) / prev.k;
                const relY = (centerY - prev.y) / prev.k;

                // 새로운 k에 따른 새로운 x, y 계산
                const newX = centerX - relX * cappedK;
                const newY = centerY - relY * cappedK;

                return { k: cappedK, x: newX, y: newY };
            }

            return { ...prev, k: cappedK };
        });
    };

    const handleReset = () => {
        setTransform(calculateFitTransform());
    };

    const handleScrollChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (onSheetJump) {
            onSheetJump(parseInt(e.target.value));
        }
    };

    const autoInsertedCount = useMemo(() => {
        if (!hasFile || jobSettings.sourcePageCount <= 0) return 0;

        const { mode, rows, cols, doubleSided, twoPageLayoutMode, sourcePageCount } = jobSettings;

        if (mode !== ImpositionMode.SaddleStitch && mode !== ImpositionMode.CutAndStack) {
            return 0;
        }

        const logicalTotal = twoPageLayoutMode
            ? Math.ceil(sourcePageCount / 2)
            : sourcePageCount;

        if (mode === ImpositionMode.SaddleStitch) {
            const remainder = logicalTotal % 4;
            return remainder === 0 ? 0 : 4 - remainder;
        }

        if (mode === ImpositionMode.CutAndStack) {
            const slotsPerSheet = rows * cols;
            if (slotsPerSheet === 0) return 0;

            const divisor = slotsPerSheet * (doubleSided ? 2 : 1);

            const remainder = logicalTotal % divisor;
            return remainder === 0 ? 0 : divisor - remainder;
        }

        return 0;
    }, [jobSettings, hasFile]);

    const handleWheel = (e: React.WheelEvent) => {
        if (isDraggingRef.current) return;
        if (wheelTimeoutRef.current) return;
        if (Math.abs(e.deltaY) > 5) {
            if (e.deltaY > 0) onSheetNavigate('next'); else onSheetNavigate('prev');
            wheelTimeoutRef.current = window.setTimeout(() => { wheelTimeoutRef.current = null; }, 150);
        }
    };

    const svgInternal = useMemo(() => {
        try {
            let blankSheetLabel = '';
            let offsetSheet = uiState.currentSheet;

            if (jobSettings.blankPageConfig?.enabled) {
                const isDoubleSidedJob = jobSettings.doubleSided ||
                    jobSettings.mode === ImpositionMode.SaddleStitch ||
                    (jobSettings.mode === ImpositionMode.StepAndRepeat && jobSettings.numbering.enabled && jobSettings.numbering.doubleSided);
                const multiplier = isDoubleSidedJob ? 2 : 1;
                const frontSheetsUI = (jobSettings.blankPageConfig.frontCount || 0) * multiplier;
                const backSheetsUI = (jobSettings.blankPageConfig.backCount || 0) * multiplier;
                const totalUI = uiState.totalPageCount;

                if (uiState.currentSheet <= frontSheetsUI) blankSheetLabel = "앞면지";
                else if (uiState.currentSheet > totalUI - backSheetsUI) blankSheetLabel = "뒷면지";
                else offsetSheet = uiState.currentSheet - frontSheetsUI;
            }

            if (blankSheetLabel) {
                return `<rect width="${effectiveWidth}" height="${effectiveHeight}" fill="#f4f4f5" />
                    <text x="${effectiveWidth / 2}" y="${effectiveHeight / 2}" font-size="${Math.min(effectiveWidth, effectiveHeight) * 0.15}" fill="#a1a1aa" text-anchor="middle" dominant-baseline="central" font-weight="900" style="font-family: sans-serif;">${blankSheetLabel}</text>
                    <rect x="0" y="0" width="${effectiveWidth}" height="${effectiveHeight}" fill="none" stroke="#d4d4d8" stroke-width="2" />`;
            }

            const logicalTotalPages = jobSettings.twoPageLayoutMode ? Math.ceil(jobSettings.sourcePageCount / 2) : jobSettings.sourcePageCount;
            const settings = { ...jobSettings, ...uiState, currentSheet: offsetSheet, totalPageCount: logicalTotalPages };

            const layout = generateSheetLayout(settings, new Map());
            if (!layout) return '';
            const { paperWidth, paperHeight, slots } = layout;
            const { numbering, pageNumbering, showBleedMarks, showCropMarks, showJobInfo, bleed, cropMarkOffset, contentRotation } = settings;
            const ptToMm = 25.4 / 72;
            const excludedPages = parsePageRange(pageNumbering.excludePages);

            let s = ``;

            const paperFillColor = '#fff';

            s += `<rect x="3" y="3" width="${paperWidth}" height="${paperHeight}" fill="#000" opacity="0.2" />`;
            s += `<rect x="0" y="0" width="${paperWidth}" height="${paperHeight}" fill="${paperFillColor}" shape-rendering="crispEdges" />`;

            const rulerOff = 15;
            s += `<g stroke="#71717a" stroke-width="0.3" shape-rendering="crispEdges">`;
            s += `<line x1="0" y1="${-rulerOff}" x2="${paperWidth}" y2="${-rulerOff}"/>`;
            s += `<line x1="${-rulerOff}" y1="0" x2="${-rulerOff}" y2="${paperHeight}"/>`;
            for (let i = 0; i <= paperWidth; i += 10) {
                const tick = (i % 50 === 0) ? 8 : 4;
                s += `<line x1="${i}" y1="${-rulerOff}" x2="${i}" y2="${-rulerOff + tick}"/>`;
                if (i % 50 === 0) s += `<text x="${i}" y="${-rulerOff - 5}" text-anchor="middle" font-size="10" fill="#71717a" font-family="sans-serif" stroke="none">${i}</text>`;
            }
            for (let i = 0; i <= paperHeight; i += 10) {
                const tick = (i % 50 === 0) ? 8 : 4;
                s += `<line x1="${-rulerOff}" y1="${i}" x2="${-rulerOff + tick}" y2="${i}"/>`;
                if (i % 50 === 0) s += `<text x="${-rulerOff - 5}" y="${i}" text-anchor="end" dy=".3em" font-size="10" fill="#71717a" font-family="sans-serif" stroke="none">${i}</text>`;
            }
            s += `</g>`;

            if (showJobInfo && uiState.currentSheet % 2 !== 0 && fileName) {
                const textX = 40;
                const textY = 6.5;

                const hasCollision = slots.some(slot => {
                    const { x, y, width, height } = slot.trimBox;
                    return (textX >= x && textX <= x + width && textY >= y && textY <= y + height);
                });

                if (!hasCollision) {
                    const jobText = `작업명 : ${fileName.replace(/\.pdf$/i, '')}`;
                    s += `<text x="${textX}" y="${textY}" font-family="sans-serif" font-size="3.5" fill="#000">${jobText}</text>`;
                }
            }

            s += `<g text-rendering="geometricPrecision">`;
            slots.forEach((slot, idx) => {
                const { trimBox, bleedClipBox, contentBox, isRotated, pageNumber, numberingValue, twoPageLayout, virtualPageNumber } = slot;
                const clipId = `c-${idx}`;
                s += `<clipPath id="${clipId}"><rect x="${bleedClipBox.x}" y="${bleedClipBox.y}" width="${bleedClipBox.width}" height="${bleedClipBox.height}" /></clipPath>`;

                const slotCenterX = trimBox.x + trimBox.width / 2;
                const slotCenterY = trimBox.y + trimBox.height / 2;
                const transform = isRotated ? `transform="rotate(180, ${slotCenterX}, ${slotCenterY})"` : '';

                s += `<g clip-path="url(#${clipId})"><g ${transform}>`;

                if (pageNumber) {
                    if (twoPageLayout) {
                        twoPageLayout.slides.forEach((slide, sIdx) => {
                            const { sourcePage, box, clipBox } = slide;
                            const pageInfo = pageImageUrls[sourcePage];
                            const imgUrl = pageInfo?.url;
                            const slideClipId = `2p-${idx}-${sIdx}`;
                            s += `<clipPath id="${slideClipId}"><rect x="${clipBox?.x || box.x}" y="${clipBox?.y || box.y}" width="${clipBox?.width || box.width}" height="${clipBox?.height || box.height}" /></clipPath>`;
                            s += `<g clip-path="url(#${slideClipId})">`;
                            if (imgUrl) s += `<image class="preview-img" preserveAspectRatio="xMidYMid meet" href="${imgUrl}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" />`;
                            else {
                                s += `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="#18181b" opacity="0.6" />`;
                                if (hasFile) s += `<circle cx="${box.x + box.width / 2}" cy="${box.y + box.height / 2}" r="3" fill="#3b82f6" class="animate-pulse"/>`;
                            }
                            s += `</g>`;

                            if (rasterizedPages.includes(sourcePage)) {
                                s += `<rect x="${box.x + 1.5}" y="${box.y + 1.5}" width="18" height="6.5" rx="0.5" fill="#f59e0b" stroke="#000" stroke-width="0.2" />`;
                                s += `<text x="${box.x + 10.5}" y="${box.y + 4.75}" font-size="3.5" fill="#000" text-anchor="middle" font-weight="bold">이미지변환</text>`;
                            }
                            s += `<text x="${box.x + box.width * 0.05}" y="${box.y + box.height * 0.05}" font-size="${Math.min(box.width, box.height) * 0.16}" fill="#fff" stroke="#000" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none" dominant-baseline="hanging">P${sourcePage}</text>`;
                            if (settings.twoPageBorderEnabled) {
                                let strokeColor = "#000";
                                if (settings.twoPageBorderColor) {
                                    const { c, m, y, k } = settings.twoPageBorderColor;
                                    const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
                                    const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
                                    const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
                                    strokeColor = `rgb(${r},${g},${b})`;
                                }
                                s += `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="none" stroke="${strokeColor}" stroke-width="${Math.max(0.1, settings.twoPageBorderThickness)}" shape-rendering="geometricPrecision" />`;
                            }
                        });
                    } else {
                        const pageInfo = pageImageUrls[pageNumber];
                        const imgUrl = pageInfo?.url;

                        let wasAutoRotated = false;
                        let finalRotation = (contentRotation || 0) % 360;

                        const baseW = pageInfo?.width ?? settings.originalSize?.width ?? 100;
                        const baseH = pageInfo?.height ?? settings.originalSize?.height ?? 100;

                        const isImgLandscape = baseW > baseH;
                        const isSlotLandscape = trimBox.width > trimBox.height;

                        if (settings.enableAutoRotate && (isImgLandscape !== isSlotLandscape)) {
                            // [FIX] C# 배포 엔진은 '단면 / 양면 (반복 배열)' 모드에서 기본적으로 90도 회전을 수행함.
                            // 무선제본/중철제본에서는 시트 좌/우에 따라 헤드 방향을 동적으로 제어함.
                            let addedRot = 90;
                            // 무선제본/중철제본 등 스프레드 모드일 때의 회전 방향 보정 (기존 270도 유지)
                            if (settings.mode === ImpositionMode.SaddleStitch || settings.mode === ImpositionMode.PerfectBinding) {
                                addedRot = 270;
                            }
                            finalRotation = (finalRotation + addedRot) % 360;
                            wasAutoRotated = true;
                        }

                        if (imgUrl) {
                            // [3대 조건 정책 체크] 내보내기와 동일하게 적용
                            const isFacingPerfect = settings.mode === ImpositionMode.PerfectBinding && settings.twoPageLayoutMode;
                            const meetPolicyActive = isFacingPerfect && isMixedOrientation && !settings.enableAutoRotate;

                            const renderW = Math.max(0, (settings.contentScaleX && !isNaN(settings.contentScaleX) && settings.contentScaleX > 0) ? settings.contentScaleX : (baseW || 100));
                            const renderH = Math.max(0, (settings.contentScaleY && !isNaN(settings.contentScaleY) && settings.contentScaleY > 0) ? settings.contentScaleY : (baseH || 100));

                            const effectiveScale = (baseW > 0 && !isNaN(baseW)) ? (renderW / baseW) : 1;
                            const safeScaleStr = isFinite(effectiveScale) ? effectiveScale.toFixed(3) : "1.000";

                            const cx = (trimBox.x || 0) + (trimBox.width || 0) / 2;
                            const cy = (trimBox.y || 0) + (trimBox.height || 0) / 2;

                            const isUserScale = settings.isContentScaleUserDefined === true;

                            let imgW = baseW;
                            let imgH = baseH;

                            if (isUserScale) {
                                imgW = renderW;
                                imgH = renderH;
                            } else {
                                if (meetPolicyActive) {
                                    // 정책 해당 시에만 "Meet" (자동 줄임) 작동
                                    if (wasAutoRotated) {
                                        const scale = Math.min(trimBox.width / baseH, trimBox.height / baseW);
                                        imgW = baseW * scale;
                                        imgH = baseH * scale;
                                    } else {
                                        const scale = Math.min(trimBox.width / baseW, trimBox.height / baseH);
                                        imgW = baseW * scale;
                                        imgH = baseH * scale;
                                    }
                                } else {
                                    // 그 외 모든 경우(낱장반복 등)는 100% 크기 유지 (절대 줄이지 않음)
                                    imgW = baseW;
                                    imgH = baseH;
                                }
                            }

                            const x = cx - imgW / 2;
                            const y = cy - imgH / 2;

                            let transformAttr = '';
                            if (finalRotation !== 0) {
                                transformAttr = `rotate(${finalRotation}, ${cx}, ${cy})`;
                            }

                            const isRatioLocked = settings.keepRatio !== false;
                            // [POLICY] 정책 미해당 시 100% 출력을 위해 meet 대신 none 사용 가능성 열어둠
                            const preserveAspectRatioValue = meetPolicyActive ? (isRatioLocked ? 'xMidYMid meet' : 'none') : 'none';

                            const safeX = isNaN(x) ? 0 : x;
                            const safeY = isNaN(y) ? 0 : y;
                            const safeW = isNaN(imgW) ? 0 : imgW;
                            const safeH = isNaN(imgH) ? 0 : imgH;

                            s += `<image 
                                class="preview-img" 
                                data-scale="${safeScaleStr}"
                                href="${imgUrl}" 
                                x="${safeX}" 
                                y="${safeY}" 
                                width="${safeW}" 
                                height="${safeH}" 
                                transform="${transformAttr}" 
                                preserveAspectRatio="${preserveAspectRatioValue}" 
                              />`;
                        } else {
                            s += `<rect x="${contentBox.x}" y="${contentBox.y}" width="${contentBox.width}" height="${contentBox.height}" fill="${isRotated ? '#4c0519' : '#18181b'}" opacity="0.6" />`;
                            if (hasFile) s += `<circle cx="${contentBox.x + contentBox.width / 2}" cy="${contentBox.y + contentBox.height / 2}" r="5" fill="#3b82f6" class="animate-pulse"/>`;
                        }

                        let indY = 1.5;
                        if (rasterizedPages.includes(pageNumber)) {
                            s += `<rect x="${trimBox.x + 1.5}" y="${trimBox.y + indY}" width="22" height="7.5" rx="0.5" fill="#f59e0b" stroke="#000" stroke-width="0.2"/>`;
                            s += `<text x="${trimBox.x + 12.5}" y="${trimBox.y + indY + 4}" font-size="4.5" fill="#000" text-anchor="middle" font-weight="bold">이미지변환</text>`;
                            indY += 9;
                        }
                        if (wasAutoRotated) {
                            const badgeColor = settings.enableAutoRotate ? "#4f46e5" : "#e11d48";
                            const badgeText = settings.enableAutoRotate ? "자동회전" : "강제회전";
                            s += `<rect x="${trimBox.x + 1.5}" y="${trimBox.y + indY}" width="22" height="7.5" rx="0.5" fill="${badgeColor}" stroke="#000" stroke-width="0.2"/>`;
                            s += `<text x="${trimBox.x + 12.5}" y="${trimBox.y + indY + 4}" font-size="4.5" fill="#fff" text-anchor="middle" font-weight="bold">${badgeText}</text>`;
                        }

                        const label = (settings.mode === ImpositionMode.StepAndRepeat || settings.mode === ImpositionMode.PerfectBinding) ? `P${pageNumber} (#${idx + 1})` : `P${pageNumber}`;
                        s += `<text x="${trimBox.x + trimBox.width * 0.05}" y="${trimBox.y + trimBox.height * 0.05}" font-size="${Math.min(trimBox.width, trimBox.height) * 0.15}" fill="#fff" stroke="#000" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none" dominant-baseline="hanging">${label}</text>`;
                    }
                } else {
                    if (!hasFile) {
                        s += `<rect x="${trimBox.x}" y="${trimBox.y}" width="${trimBox.width}" height="${trimBox.height}" fill="#e5e7eb" shape-rendering="crispEdges" />`;
                    } else {
                        const cx = trimBox.x + trimBox.width / 2;
                        const cy = trimBox.y + trimBox.height / 2;
                        const minDim = Math.min(trimBox.width, trimBox.height);

                        s += `<rect x="${trimBox.x}" y="${trimBox.y}" width="${trimBox.width}" height="${trimBox.height}" fill="#fff1f2" stroke="#fda4af" stroke-width="1" />`;

                        s += `<g stroke="#fecdd3" stroke-width="3">`;
                        s += `<line x="${trimBox.x}" y1="${trimBox.y}" x2="${trimBox.x + trimBox.width}" y2="${trimBox.y + trimBox.height}" />`;
                        s += `<line x="${trimBox.x + trimBox.width}" y1="${trimBox.y}" x2="${trimBox.x}" y2="${trimBox.y + trimBox.height}" />`;
                        s += `</g>`;

                        s += `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="sans-serif">
                            <tspan x="${cx}" dy="-0.2em" font-size="${minDim * 0.13}" font-weight="900" fill="#e11d48">빈 페이지</tspan>
                            <tspan x="${cx}" dy="1.4em" font-size="${minDim * 0.09}" font-weight="bold" fill="#fb7185">(자동 삽입)</tspan>
                          </text>`;

                        if (virtualPageNumber) {
                            s += `<text x="${trimBox.x + trimBox.width * 0.05}" y="${trimBox.y + trimBox.height * 0.05}" font-size="${Math.min(trimBox.width, trimBox.height) * 0.15}" fill="#fb7185" stroke="#fff" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none" dominant-baseline="hanging">P${virtualPageNumber}</text>`;
                        }
                    }
                }

                if (pageNumbering.enabled && pageNumber && !excludedPages.has(pageNumber)) {
                    const logicalIndex = (settings.mode === ImpositionMode.StepAndRepeat ? offsetSheet : pageNumber);
                    const startAt = pageNumbering.startAtPage || 1;
                    if (logicalIndex >= startAt) {
                        const dispNum = (logicalIndex - startAt) + (pageNumbering.pageStartingNumber || 1);

                        let formatToUse = pageNumbering.format;
                        if (dispNum % 2 === 0 && pageNumbering.formatEven && pageNumbering.formatEven.trim() !== '') {
                            formatToUse = pageNumbering.formatEven;
                        }

                        const txt = formatToUse.replace(/{page}/g, String(dispNum)).replace(/{total}/g, String(settings.sourcePageCount));
                        const fs = pageNumbering.fontSize * ptToMm;
                        const pos = pageNumbering.position;
                        let px = trimBox.x + trimBox.width / 2;
                        let py = pos.includes('top') ? trimBox.y + pageNumbering.offsetY : trimBox.y + trimBox.height - pageNumbering.offsetY;
                        let align = 'middle';
                        const isRight = pageNumber % 2 !== 0;
                        if (pos.includes('outside')) { px = isRight ? trimBox.x + trimBox.width - pageNumbering.offsetX : trimBox.x + pageNumbering.offsetX; align = isRight ? 'end' : 'start'; }
                        else if (pos.includes('inside')) { px = isRight ? trimBox.x + pageNumbering.offsetX : trimBox.x + trimBox.width - pageNumbering.offsetX; align = isRight ? 'start' : 'end'; }
                        s += `<text x="${px}" y="${py}" font-family="'${pageNumbering.fontFamily}'" font-size="${fs.toFixed(4)}" fill="${pageNumbering.color}" font-weight="${pageNumbering.bold ? 'bold' : 'normal'}" text-anchor="${align}" dominant-baseline="central" pointer-events="none">${txt}</text>`;
                    }
                }

                if (settings.mode === ImpositionMode.StepAndRepeat && numberingValue !== null && numbering.enabled) {
                    const nStr = (numbering.prefix || '') + String(numberingValue).padStart(numbering.digits, '0') + (numbering.suffix || '');
                    const { c, m, y, k } = numbering.color;
                    const r = Math.round(255 * (1 - c / 100) * (1 - k / 100)), g = Math.round(255 * (1 - m / 100) * (1 - k / 100)), b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
                    numbering.positions.forEach(p => {
                        if (p.enabled) {
                            const tx = slotCenterX + p.x;
                            const ty = slotCenterY + p.y;
                            const scaleX = (numbering.fontScale || 100) / 100;
                            const fs = (p.fontSize || numbering.fontSize) * ptToMm;
                            const anc = p.align === 'L' ? 'start' : (p.align === 'R' ? 'end' : 'middle');
                            const boldStyle = numbering.bold ? `stroke="rgb(${r},${g},${b})" stroke-width="${(fs * 0.02).toFixed(4)}"` : '';
                            s += `<g transform="translate(${tx}, ${ty}) rotate(${p.rotation || 0}) scale(${scaleX}, 1)">
                                <text x="0" y="0" font-family="'${numbering.fontFamily}'" font-size="${fs.toFixed(4)}" fill="rgb(${r},${g},${b})" font-weight="${numbering.bold ? 'bold' : 'normal'}" text-anchor="${anc}" dominant-baseline="central" pointer-events="none" ${boldStyle}>${nStr}</text>
                              </g>`;
                        }
                    });
                }
                s += `</g></g>`;

                if (uiState.currentSheet === 1 && idx === 0 && twoPageLayout) {
                    s += getTwoPageDimensionGuideSvg(jobSettings, slot);
                }
            });
            s += `</g>`;

            if (isTrial) {
                const cx = paperWidth / 2, cy = paperHeight / 2, fs = 20;
                s += `<g opacity="0.25" pointer-events="none" style="user-select:none;">
                <text x="${cx}" y="${cy - 24}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle" stroke="#b91c1c" stroke-width="0.5">TRIAL VERSION</text>
                <text x="${cx}" y="${cy}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle" stroke="#b91c1c" stroke-width="0.5">TRIAL VERSION</text>
                <text x="${cx}" y="${cy + 24}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle" stroke="#b91c1c" stroke-width="0.5">TRIAL VERSION</text>
            </g>`;
            }

            if (showBleedMarks && bleed > 0) {
                s += `<g stroke="#2563eb" stroke-width="0.3" stroke-dasharray="2 2" fill="none" shape-rendering="crispEdges">`;
                slots.forEach(slot => { s += `<rect x="${slot.bleedClipBox.x}" y="${slot.bleedClipBox.y}" width="${slot.bleedClipBox.width}" height="${slot.bleedClipBox.height}" />`; });
                s += `</g>`;
            }

            if (showCropMarks) {
                s += `<g stroke="#000" stroke-width="0.6" shape-rendering="crispEdges">`;
                const off = cropMarkOffset, len = 3;
                slots.forEach(slot => {
                    const { x, y, width, height } = slot.trimBox;
                    if (slot.cropMarkFlags.top) s += `<line x1="${x}" y1="${y - off}" x2="${x}" y2="${y - off - len}"/><line x1="${x + width}" y1="${y - off}" x2="${x + width}" y2="${y - off - len}"/>`;
                    if (slot.cropMarkFlags.bottom) s += `<line x1="${x}" y1="${y + height + off}" x2="${x}" y2="${y + height + off + len}"/><line x1="${x + width}" y1="${y + height + off}" x2="${x + width}" y2="${y + height + off + len}"/>`;
                    if (slot.cropMarkFlags.left) s += `<line x1="${x - off}" y1="${y}" x2="${x - off - len}" y2="${y}"/><line x1="${x - off}" y1="${y + height}" x2="${x - off - len}" y2="${y + height}"/>`;
                    if (slot.cropMarkFlags.right) s += `<line x1="${x + width + off}" y1="${y}" x2="${x + width + off + len}" y2="${y}"/><line x1="${x + width + off}" y1="${y + height}" x2="${x + width + off + len}" y2="${y + height}"/>`;

                    if (slot.centerMarkX != null) {
                        const markX = slot.centerMarkX;
                        const yTop = slot.trimBox.y;
                        const yBottom = slot.trimBox.y + slot.trimBox.height;
                        s += `<line x1="${markX}" y1="${yTop - off}" x2="${markX}" y2="${yTop - off - len}"/>`;
                        s += `<line x1="${markX}" y1="${yBottom + off}" x2="${markX}" y2="${yBottom + off + len}"/>`;
                    }
                });
                s += `</g>`;
            }

            return s || '';
        } catch (e) {
            console.error("CRITICAL: SVG Generation Failed in PreviewCanvas!", e);
            return `<text x="50%" y="50%" text-anchor="middle" fill="red" font-weight="bold">Preview Error: ${e instanceof Error ? e.message : 'Unknown Error'}</text>`;
        }
    }, [jobSettings, uiState, pageImageUrls, isTrial, rasterizedPages, hasFile, isMixedOrientation, effectiveWidth, effectiveHeight, fileName]);

    return (
        <div
            ref={containerRef}
            className="w-full h-full bg-[#52525b]/50 overflow-hidden relative cursor-grab active:cursor-grabbing select-none"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
        >
            {autoInsertedCount > 0 && (
                <div className="absolute top-4 left-4 z-50 flex items-center space-x-3 bg-red-600/90 text-white px-4 py-3 rounded-lg shadow-xl backdrop-blur-sm border border-red-400 animate-in slide-in-from-top-2 fade-in duration-300 pointer-events-auto select-none hover:bg-red-600 transition-colors cursor-help">
                    <div className="bg-white/20 p-1.5 rounded-full animate-pulse">
                        <AlertTriangle size={20} className="text-white" strokeWidth={2.5} />
                    </div>
                    <div>
                        <p className="text-xs font-medium text-red-100 uppercase tracking-wider mb-0.5">Auto Inserted</p>
                        <p className="text-sm font-bold leading-none">
                            총 <span className="text-yellow-300 text-base">{autoInsertedCount}</span>페이지 자동 삽입됨
                        </p>
                    </div>
                </div>
            )}

            {isDecrypted && (
                <div className="absolute top-4 right-4 z-50 flex items-center space-x-2 bg-emerald-600/90 text-white px-3 py-2 rounded-lg shadow-lg backdrop-blur-sm border border-emerald-400/50 animate-in slide-in-from-top-2 fade-in duration-300 pointer-events-none">
                    <div className="bg-white/20 p-1.5 rounded-full">
                        <Unlock size={14} className="text-white" strokeWidth={2.5} />
                    </div>
                    <span className="text-xs font-bold">보안해제됨</span>
                </div>
            )}

            <div
                ref={wrapperRef}
                className="absolute top-0 left-0 origin-top-left"
                style={{
                    width: effectiveWidth * transform.k,
                    height: effectiveHeight * transform.k,
                    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
                    willChange: 'transform, width, height',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                    backgroundColor: 'white'
                }}
            >
                <svg
                    width="100%"
                    height="100%"
                    viewBox={`0 0 ${effectiveWidth} ${effectiveHeight}`}
                    xmlns="http://www.w3.org/2000/svg"
                    style={{ display: 'block', overflow: 'visible' }}
                    dangerouslySetInnerHTML={{ __html: svgInternal }}
                />
            </div>

            {/* Right Side Controls (Navigation + Zoom) */}
            <div className="absolute top-12 bottom-6 right-6 flex flex-col items-center space-y-6 pointer-events-none z-50">
                {/* Vertical Navigation Bar */}
                <div
                    className="flex-1 flex flex-col items-center pointer-events-auto"
                    onMouseDown={(e) => e.stopPropagation()}
                >
                    <div className="text-[10px] font-bold text-zinc-500 mb-2 uppercase tracking-widest opacity-50">Scroll</div>

                    {/* Slim Track */}
                    <div className="flex-1 w-1.5 bg-zinc-800/40 rounded-full border border-zinc-700/30 relative flex items-center justify-center backdrop-blur-[2px] shadow-inner">
                        <input
                            type="range"
                            min="1"
                            max={Math.max(1, sheetNavMax)}
                            value={uiState.currentSheet}
                            onChange={handleScrollChange}
                            className="h-full w-6 accent-emerald-500 cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
                            style={{
                                WebkitAppearance: 'slider-vertical',
                                appearance: 'slider-vertical' as any,
                                transform: 'rotate(180deg)',
                                background: 'transparent'
                            }}
                        />
                    </div>

                    {/* Page Indicator (Fixed size to prevent layout shifts) */}
                    <div className="mt-4 w-16 h-6 bg-zinc-900/95 border border-zinc-700 rounded shadow-2xl backdrop-blur-md flex items-center justify-center overflow-hidden">
                        <span className="text-[10px] font-bold font-mono text-emerald-400 leading-none tracking-tighter">
                            {uiState.currentSheet} / {sheetNavMax}
                        </span>
                    </div>
                </div>

                {/* Zoom Controls */}
                <div
                    className="flex flex-col space-y-2 pointer-events-auto"
                    onMouseDown={(e) => e.stopPropagation()}
                >
                    <button onClick={(e) => { e.stopPropagation(); handleZoom(true); }} className="w-12 h-12 bg-zinc-800 text-white rounded-full shadow-2xl hover:bg-zinc-700 flex items-center justify-center font-bold text-2xl transition-all active:scale-90 border-2 border-zinc-600 hover:border-blue-500" title="확대">+</button>
                    <button onClick={(e) => { e.stopPropagation(); handleReset(); }} className="w-12 h-12 bg-zinc-800 text-white rounded-full shadow-2xl hover:bg-zinc-700 flex items-center justify-center font-bold text-xs transition-all active:scale-90 border-2 border-zinc-600 hover:border-blue-500" title="화면 맞춤">FIT</button>
                    <button onClick={(e) => { e.stopPropagation(); handleZoom(false); }} className="w-12 h-12 bg-zinc-800 text-white rounded-full shadow-2xl hover:bg-zinc-700 flex items-center justify-center font-bold text-2xl transition-all active:scale-90 border-2 border-zinc-600 hover:border-blue-500" title="축소">-</button>
                </div>
            </div>
        </div>
    );
};
