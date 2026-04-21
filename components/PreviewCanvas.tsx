
import { JobSettings, ImpositionMode, UIState } from '../types';
import { generateSheetLayout, parsePageRange } from '../utils/impositionCalc';
import { calculateContentScale } from '../utils/modules/scalingLogic';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { getTwoPageDimensionGuideSvg } from '../utils/preview/dimensionGuides';
import { AlertTriangle, Unlock } from 'lucide-react';

interface PreviewCanvasProps {
    jobSettings: JobSettings;
    uiState: UIState;
    pageImageUrls: Record<string, { url: string; width: number; height: number; }>;
    isTrial?: boolean;
    rasterizedPages?: number[];
    onSheetNavigate: (direction: 'next' | 'prev') => void;
    onSheetJump?: (sheet: number) => void;
    sheetNavMax?: number;
    hasFile?: boolean;
    fileName?: string | null;
    isDecrypted?: boolean;
    onNumberingDrag?: (posIdx: number, dx: number, dy: number) => void;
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
    fileName,
    isDecrypted = false,
    onNumberingDrag
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const [transform, setTransform] = useState({ k: 1, x: 0, y: 0 });
    const [hasInitialized, setHasInitialized] = useState(false);
    const isDraggingRef = useRef(false);
    const dragStartRef = useRef<{ x: number, y: number } | null>(null);
    
    // [DRAG-AND-DROP] 가변 넘버링 이동 상태
    const [draggingStamp, setDraggingStamp] = useState<{ 
        posIdx: number, 
        initialDx: number, 
        initialDy: number,
        startX: number,
        startY: number,
        slotCenterX: number,
        slotCenterY: number,
        layoutRotation: number
    } | null>(null);

const wheelTimeoutRef = useRef<number | null>(null);

    // [SECURITY] SVG 내부에 안전하게 텍스트를 삽입하기 위한 이스케이프 유틸리티
    const escapeXml = (unsafe: string) => {
        return unsafe.replace(/[<>&'"]/g, (c) => {
            switch (c) {
                case '<': return '&lt;';
                case '>': return '&gt;';
                case '&': return '&amp;';
                case '\'': return '&apos;';
                case '"': return '&quot;';
                default: return c;
            }
        });
    };

    const rawW = jobSettings.rotatePaper ? jobSettings.paperHeight : jobSettings.paperWidth;
    const rawH = jobSettings.rotatePaper ? jobSettings.paperWidth : jobSettings.paperHeight;
    const effectiveWidth = rawW > 0 ? rawW : 100;
    const effectiveHeight = rawH > 0 ? rawH : 100;

    const calculateFitTransform = React.useCallback(() => {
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
    }, [effectiveWidth, effectiveHeight]);

    useEffect(() => {
        setHasInitialized(false);
    }, [effectiveWidth, effectiveHeight]);

    useEffect(() => {
        if (!hasInitialized && containerRef.current) {
            setTransform(calculateFitTransform());
            setHasInitialized(true);
        }
    }, [hasInitialized, effectiveWidth, effectiveHeight]);

    // [RESIZE FIX] 사용자가 명시적으로 'FIT' 버튼을 누르거나 용지 사이즈가 변할 때만 FIT 실행
    // ResizeObserver와 window resize 리스너를 제거하여 수동 줌 상태가 갑자기 초기화되는 현상을 수정했습니다.

    const handleMouseDown = (e: React.MouseEvent) => {
        isDraggingRef.current = true;
        dragStartRef.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (draggingStamp && onNumberingDrag) {
            const dx = (e.clientX - draggingStamp.startX) / transform.k;
            const dy = (e.clientY - draggingStamp.startY) / transform.k;
            
            // 레이아웃 회전이 적용된 경우 마우스 이동 방향 보정 (Optional, but improved UX)
            // 현재는 단순하게 절대 좌표계에서의 dx, dy를 원본 좌표에 더합니다.
            // slot.layoutRotation에 따라 dx, dy를 회전시켜야 할 수도 있지만, 
            // 사용자는 '화면상에서' 움직이는 것을 원하므로 일단 단순 합산 후 필요시 보정합니다.
            
            onNumberingDrag(
                draggingStamp.posIdx,
                draggingStamp.initialDx + dx,
                draggingStamp.initialDy + dy
            );
            return;
        }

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
        setDraggingStamp(null);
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

            const pageDimensions: Record<number, { width: number; height: number }> = {};
            Object.entries(pageImageUrls).forEach(([key, info]) => {
                if (key.startsWith('p')) {
                    const pNum = Number(key.substring(1));
                    if (!isNaN(pNum)) pageDimensions[pNum] = { width: info.width, height: info.height };
                }
            });

            const layout = generateSheetLayout(settings, pageDimensions);
            if (!layout) return '';
            const { paperWidth, paperHeight, slots } = layout;
            const { pageNumbering, showBleedMarks, showCropMarks, showJobInfo, bleed, cropMarkOffset, twoPageBorderEnabled, twoPageBorderColor, twoPageBorderThickness } = settings;
            
            const cmykToColor = (cmyk?: {c: number, m: number, y: number, k: number}) => {
                if (!cmyk) return '#000000';
                const { c, m, y, k } = cmyk;
                const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
                const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
                const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
                return `rgb(${r}, ${g}, ${b})`;
            };

            let s = ``;
            s += `<rect x="3" y="3" width="${paperWidth}" height="${paperHeight}" fill="#000" opacity="0.2" />`;
            s += `<rect x="0" y="0" width="${paperWidth}" height="${paperHeight}" fill="#fff" shape-rendering="crispEdges" />`;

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
                const textX = 40, textY = 6.5;
                const hasCollision = slots.some(slot => {
                    const { x, y, width, height } = slot.trimBox;
                    return (textX >= x && textX <= x + width && textY >= y && textY <= y + height);
                });
                if (!hasCollision) {
                    s += `<text x="${textX}" y="${textY}" font-family="sans-serif" font-size="3.5" fill="#000">작업명 : ${fileName.replace(/\.pdf$/i, '')}</text>`;
                }
            }

            let badgeLayer = '';
            slots.forEach((slot, idx) => {
                const { trimBox, bleedClipBox, contentBox, pageNumber, twoPageLayout, virtualPageNumber } = slot;
                const clipId = `c-${idx}`;
                s += `<clipPath id="${clipId}"><rect x="${bleedClipBox.x}" y="${bleedClipBox.y}" width="${bleedClipBox.width}" height="${bleedClipBox.height}" /></clipPath>`;

                const finalRotation = (slot.rotation || 0) % 360;
                const slotCenterX = trimBox.x + trimBox.width / 2;
                const slotCenterY = trimBox.y + trimBox.height / 2;
                
                // [ENTITY-MODEL] 2P 블록은 JS(2pLayout.ts)에서 이미 물리적 좌표 스왑이 완료됨
                // 따라서 그룹 전체를 돌리면 다시 원래자리로 돌아가버리므로, 2P일 때는 그룹 회전을 0으로 처리하거나 조정 필요
                const groupTransform = (finalRotation !== 0 && !twoPageLayout) ? `transform="rotate(${finalRotation}, ${slotCenterX}, ${slotCenterY})"` : '';

                s += `<g clip-path="url(#${clipId})">`;
                s += `<g ${groupTransform}>`;

                if (pageNumber) {
                    if (twoPageLayout) {
                        twoPageLayout.slides.forEach((slide, sIdx) => {
                            const { sourcePage, box, clipBox } = slide;
                            const imgKey = slot.isBackDoc ? `back_p${sourcePage}` : `p${sourcePage}`;
                            const pageInfo = pageImageUrls[imgKey];
                            const imgUrl = pageInfo?.url;
                            const slideClipId = `2p-${idx}-${sIdx}`;
                            s += `<clipPath id="${slideClipId}"><rect x="${clipBox?.x || box.x}" y="${clipBox?.y || box.y}" width="${clipBox?.width || box.width}" height="${clipBox?.height || box.height}" /></clipPath>`;
                            s += `<g clip-path="url(#${slideClipId})">`;
                            const slideRot = (finalRotation !== 0 && twoPageLayout) ? `transform="rotate(${finalRotation}, ${box.x + box.width / 2}, ${box.y + box.height / 2})"` : '';
                            if (imgUrl) s += `<image class="preview-img" preserveAspectRatio="none" href="${imgUrl}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" ${slideRot} />`;
                            else {
                                s += `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="#18181b" opacity="0.6" ${slideRot} />`;
                                if (hasFile) s += `<circle cx="${box.x + box.width / 2}" cy="${box.y + box.height / 2}" r="3" fill="#3b82f6" class="animate-pulse"/>`;
                            }

                            s += `</g>`;
                            // [FIX] 외각선이 클립 패스에 의해 잘리지 않도록 <g> 태그 밖으로 이동
                            if (twoPageBorderEnabled) {
                                const bColor = cmykToColor(twoPageBorderColor);
                                const bThick = twoPageBorderThickness || 0.1;
                                // [FIX] 외각선이 이미지와 겹치지 않도록 밖으로(Outward) 두께 형성
                                s += `<rect x="${box.x - bThick / 2}" y="${box.y - bThick / 2}" width="${box.width + bThick}" height="${box.height + bThick}" fill="none" stroke="${bColor}" stroke-width="${bThick}" pointer-events="none" />`;
                            }
                        });
                    } else {
                        const imgKey = slot.isBackDoc ? `back_p${pageNumber}` : `p${pageNumber}`;
                        const pageInfo = pageImageUrls[imgKey];
                        const imgUrl = pageInfo?.url;
                        if (imgUrl) {
                            const { x, y, width: imgW, height: imgH } = contentBox;
                            s += `<image class="preview-img" href="${imgUrl}" x="${x.toFixed(3)}" y="${y.toFixed(3)}" width="${imgW.toFixed(3)}" height="${imgH.toFixed(3)}" preserveAspectRatio="none" />`;
                        } else {
                            s += `<rect x="${contentBox.x}" y="${contentBox.y}" width="${contentBox.width}" height="${contentBox.height}" fill="#18181b" opacity="0.6" />`;
                            if (hasFile) s += `<circle cx="${contentBox.x + contentBox.width / 2}" cy="${contentBox.y + contentBox.height / 2}" r="5" fill="#3b82f6" class="animate-pulse"/>`;
                        }
                    }
                } else if (hasFile) {
                    const cx = trimBox.x + trimBox.width / 2, cy = trimBox.y + trimBox.height / 2, minDim = Math.min(trimBox.width, trimBox.height);
                    s += `<rect x="${trimBox.x}" y="${trimBox.y}" width="${trimBox.width}" height="${trimBox.height}" fill="#fff1f2" stroke="#fda4af" stroke-width="1" />`;
                    s += `<g stroke="#fecdd3" stroke-width="3"><line x1="${trimBox.x}" y1="${trimBox.y}" x2="${trimBox.x + trimBox.width}" y2="${trimBox.y + trimBox.height}" /><line x1="${trimBox.x + trimBox.width}" y1="${trimBox.y}" x2="${trimBox.x}" y2="${trimBox.y + trimBox.height}" /></g>`;
                    s += `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="sans-serif"><tspan x="${cx}" dy="-0.2em" font-size="${minDim * 0.13}" font-weight="900" fill="#e11d48">빈 페이지</tspan><tspan x="${cx}" dy="1.4em" font-size="${minDim * 0.09}" font-weight="bold" fill="#fb7185">(자동 삽입)</tspan></text>`;
                } else {
                    s += `<rect x="${trimBox.x}" y="${trimBox.y}" width="${trimBox.width}" height="${trimBox.height}" fill="#e5e7eb" shape-rendering="crispEdges" />`;
                }

                s += `</g>`; // End groupTransform (Content rotation)
                
                // Numbering (stampItems): Rotate by LAYOUT rotation only
                if (slot.stampItems) {
                    const ptToMm = 25.4 / 72;
                    slot.stampItems.filter(st => !st.isSheetFixed).forEach(st => {
                        const { text, dx, dy, fontSize, fontFamily, color, bold, align, rotation, fontScale } = st;
                        const fs = fontSize * ptToMm, fScale = (fontScale || 100) / 100;
                        let fill = color;
                        if (color.startsWith('cmyk')) {
                            const m = color.match(/cmyk\((\d+),(\d+),(\d+),(\d+)\)/);
                            if (m) {
                                const [cv, mv, yv, kv] = m.slice(1).map(Number);
                                fill = `rgb(${Math.round(255 * (1 - cv / 100) * (1 - kv / 100))},${Math.round(255 * (1 - mv / 100) * (1 - kv / 100))},${Math.round(255 * (1 - yv / 100) * (1 - kv / 100))})`;
                            }
                        }
                        // Absolute positioning relative to slot center, then apply layoutRotation
                        const gTrans = `transform="rotate(${slot.layoutRotation}, ${slotCenterX}, ${slotCenterY}) translate(${slotCenterX + dx}, ${slotCenterY + dy}) rotate(${rotation}) scale(${fScale}, 1)"`;
                        
                        // [DRAG-AND-DROP] Interaction handlers for serial numbering
                        const isDraggable = st.type === 'numbering' && st.posIdx !== undefined;
                        const dragAttrs = isDraggable ? `
                            onmousedown="window.dispatchEvent(new CustomEvent('stamp-drag-start', { detail: { 
                                posIdx: ${st.posIdx}, dx: ${st.dx}, dy: ${st.dy}, 
                                slotCenterX: ${slotCenterX}, slotCenterY: ${slotCenterY}, 
                                layoutRotation: ${slot.layoutRotation},
                                clientX: event.clientX, clientY: event.clientY 
                            } }))"
                            style="cursor: move;"
                        ` : '';

                        s += `<g ${gTrans} ${dragAttrs}><text x="0" y="0" font-family="'${fontFamily}'" font-size="${fs.toFixed(6)}" fill="${fill}" font-weight="${bold ? 'bold' : 'normal'}" text-anchor="${align}" dominant-baseline="central" pointer-events="${isDraggable ? 'auto' : 'none'}">${text}</text></g>`;
                    });
                }
                s += `</g>`; // End clipPath

                // Collect Badges/Labels for Top Layer Rendering (Z-index Top)
                // 1. Geometry Helpers: Mapping points to visual (rotated) sheet coordinates
                const slotRot = (slot.rotation || 0) % 360;
                const slotRad = (slotRot * Math.PI) / 180;
                
                // Maps a point (px, py) relative to the sheet, rotating it around the current slot's center
                const getVisualPoint = (px: number, py: number) => {
                    const ox = px - slotCenterX;
                    const oy = py - slotCenterY;
                    return {
                        x: slotCenterX + ox * Math.cos(slotRad) - oy * Math.sin(slotRad),
                        y: slotCenterY + ox * Math.sin(slotRad) + oy * Math.cos(slotRad)
                    };
                };

                // Helper: Render Status Badges (Conversion, Auto-Rotate) - Always Upright at Perceived Top-Left of Box
                    const renderStatusBadges = (box: {x: number, y: number, width: number, height: number}, pNum: number, isAuto: boolean) => {
                        const bW = 27, bH = 7.5, bPadding = 1.5;
                        let finalAuto = isAuto;
                        if (settings.enableAutoRotate && pNum) {
                            const pW = pageDimensions?.[pNum]?.width || settings.contentScaleX || 210;
                            const pH = pageDimensions?.[pNum]?.height || settings.contentScaleY || 297;
                            if ((pW > (pH + 0.1)) !== (settings.trimWidth > (settings.trimHeight + 0.1))) finalAuto = true;
                        }

                        const badgeConfigs = [];
                        if (rasterizedPages.includes(pNum)) badgeConfigs.push({ text: "이미지변환", color: "#f59e0b", textColor: "#000" });
                        if (finalAuto) badgeConfigs.push({ text: "자동회전", color: "#2563eb", textColor: "#fff" });
                        if (badgeConfigs.length === 0) return "";

                        // [FIXED] Stability: Anchor badges to the slot/slide coordinate system.
                        // For 180 deg (Professional Mirroring), anchor to Bottom-Right.
                        // For 0/90/270 deg (Normal/Auto-Rotate), anchor to Top-Left for visibility stability.
                        const isFlipped = slotRot === 180;
                        const bx = isFlipped ? (box.x + box.width - bW - bPadding) : (box.x + bPadding);
                        const by = isFlipped ? (box.y + box.height - bH - bPadding) : (box.y + bPadding);
                        
                        let res = "";
                        badgeConfigs.forEach((b, i) => {
                            const rx = bx, ry = isFlipped ? (by - (i * (bH + 1.2))) : (by + (i * (bH + 1.2)));
                            res += `<rect x="${rx}" y="${ry}" width="${bW}" height="${bH}" rx="1" fill="${b.color}" stroke="${b.textColor === '#fff' ? '#fff' : '#000'}" stroke-width="0.3"/><text x="${rx + bW/2}" y="${ry + bH/2}" font-size="5.2" fill="${b.textColor}" text-anchor="middle" font-weight="700" dominant-baseline="central" ${b.text === "자동회전" ? 'style="letter-spacing: -0.1mm;"' : ''}>${b.text}</text>`;
                        });
                        return res;
                    };

                // 2. Render All Indicators (Badges + Page Labels)
                if (pageNumber || virtualPageNumber) {
                    const numVal = (settings.mode === ImpositionMode.StepAndRepeat || settings.mode === ImpositionMode.PerfectBinding) ? (idx + 1) : null;
                    const copyIndicator = numVal !== null ? ` (#${numVal})` : '';
                    const labelTxt = pageNumber ? `P${pageNumber}${copyIndicator}` : `P${virtualPageNumber} (V)`;
                    
                    const labelSize = Math.min(trimBox.width, trimBox.height) * 0.15;
                    const safePadding = 7; 

                    // [REVISED] Truly Relative Logic:
                    // 1. Labels follow the actual slot rotation (0, 90, 180, 270)
                    // 2. Anchors are adjusted so the label stays near the 'reading' top-left of the rotated content.
                    const is90 = slotRot === 90;
                    const is180 = slotRot === 180;
                    const is270 = slotRot === 270;
                    
                    let anchorX = trimBox.x + safePadding;
                    let anchorY = trimBox.y + safePadding;
                    if (is180) {
                        anchorX = trimBox.x + trimBox.width - safePadding;
                        anchorY = trimBox.y + trimBox.height - safePadding;
                    } else if (is90) {
                        anchorX = trimBox.x + trimBox.width - safePadding;
                        anchorY = trimBox.y + safePadding;
                    } else if (is270) {
                        anchorX = trimBox.x + safePadding;
                        anchorY = trimBox.y + trimBox.height - safePadding;
                    }

                    if (twoPageLayout) {
                        twoPageLayout.slides.forEach((slide, sIdx) => {
                            const { sourcePage, box, isAutoRotated: slideAuto } = slide;
                            badgeLayer += renderStatusBadges(box, sourcePage, !!slideAuto);
                            
                            const saX = is180 ? (box.x + box.width - safePadding*0.8) : 
                                       (is90 ? (box.x + box.width - safePadding*0.8) : (box.x + safePadding*0.8));
                            const saY = is180 ? (box.y + box.height - safePadding*0.8) : 
                                       (is270 ? (box.y + box.height - safePadding*0.8) : (box.y + safePadding*0.8));
                            
                            const finalLabel = sIdx === 0 ? `P${sourcePage}${copyIndicator}` : `P${sourcePage}`;
                            const gTrans = `transform="rotate(${slotRot}, ${saX}, ${saY})"`;
                            badgeLayer += `<g ${gTrans}><text x="${saX}" y="${saY}" text-anchor="start" dominant-baseline="hanging" font-size="${Math.min(box.width, box.height) * 0.16}" fill="#fff" stroke="#000" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none">${finalLabel}</text></g>`;
                        });
                    } else if (pageNumber) {
                        badgeLayer += renderStatusBadges(trimBox, pageNumber, !!slot.isAutoRotated);
                        const gTrans = `transform="rotate(${slotRot}, ${anchorX}, ${anchorY})"`;
                        badgeLayer += `<g ${gTrans}><text x="${anchorX}" y="${anchorY}" text-anchor="start" dominant-baseline="hanging" font-size="${labelSize}" fill="#fff" stroke="#000" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none">${labelTxt}</text></g>`;
                    } else {
                        const gTrans = `transform="rotate(${slotRot}, ${anchorX}, ${anchorY})"`;
                        badgeLayer += `<g ${gTrans}><text x="${anchorX}" y="${anchorY}" text-anchor="start" dominant-baseline="hanging" font-size="${labelSize}" fill="#fb7185" stroke="#fff" stroke-width="0.3" font-weight="900" font-family="sans-serif" pointer-events="none">P${virtualPageNumber}</text></g>`;
                    }

                }

                if (slot.stampItems) {
                    const ptToMm = 25.4 / 72;
                    slot.stampItems.filter(st => st.isSheetFixed).forEach(st => {
                        const { text, dx, dy, fontSize, fontFamily, color, bold, align, rotation } = st;
                        const fs = fontSize * ptToMm;
                        let fColor = color;
                        if (color === 'black') fColor = '#000000'; else if (color === 'white') fColor = '#ffffff'; else if (color === 'gray') fColor = '#71717a';
                        s += `<g transform="translate(${slotCenterX + dx}, ${slotCenterY + dy}) rotate(${rotation})"><text x="0" y="0" font-family="'${fontFamily}'" font-size="${fs.toFixed(6)}" fill="${fColor}" font-weight="${bold ? 'bold' : 'normal'}" text-anchor="${align}" dominant-baseline="central" pointer-events="none">${text}</text></g>`;
                    });
                }
                if (uiState.currentSheet === 1 && idx === 0 && twoPageLayout) {
                    // [FIXED] 치수선은 내용물의 회전과 무관하게 항상 '정방향'으로 고정하여 표시합니다.
                    // 더 이상 visualTrimBox를 계산하지 않고 원본 trimBox와 slides 데이터를 그대로 전달합니다.
                    s += getTwoPageDimensionGuideSvg(trimBox, twoPageLayout.slides);
                }
            });

            // 4. Append Badge Layer at the end (Top Layer - Rendered after all slots)
            s += badgeLayer;
            if (isTrial) {
                const cx = paperWidth / 2, cy = paperHeight / 2, fs = 20;
                const text = escapeXml("TRIAL VERSION");
                s += `<g opacity="0.25" pointer-events="none"><text x="${cx}" y="${cy - 24}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle">${text}</text><text x="${cx}" y="${cy}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle">${text}</text><text x="${cx}" y="${cy + 24}" font-size="${fs}" font-weight="900" fill="#ef4444" text-anchor="middle">${text}</text></g>`;
            }

            if (showBleedMarks && bleed > 0) {
                s += `<g stroke="#2563eb" stroke-width="0.3" stroke-dasharray="2 2" fill="none" shape-rendering="crispEdges">`;
                slots.forEach(slot => { s += `<rect x="${slot.bleedClipBox.x}" y="${slot.bleedClipBox.y}" width="${slot.bleedClipBox.width}" height="${slot.bleedClipBox.height}" />`; });
                s += `</g>`;
            }

            if (showCropMarks) {
                s += `<g stroke="#000" stroke-width="0.6" shape-rendering="crispEdges">`;
                const off = cropMarkOffset, len = 3;
                const bleedVal = bleed || 0;
                const safeDist = (Math.max(bleedVal, off) * 2) + len + 1; // Match layout.ts
                
                slots.forEach((slot, idx) => {
                    const { x, y, width, height } = slot.trimBox;
                    
                    // [FIX] 주입된 위치 정보를 우선 사용 (추측 배제)
                    const c = slot.colIndex ?? (idx % (jobSettings.cols || 1));
                    const r = slot.rowIndex ?? Math.floor(idx / (jobSettings.cols || 1));
                    const tCols = slot.totalCols ?? (jobSettings.cols || 1);
                    const tRows = slot.totalRows ?? (jobSettings.rows || 1);
                    
                    const hGap = jobSettings.gutterHorizontal || 0;
                    const vGap = jobSettings.gutterVertical || 0;
                    const bindingGutter = jobSettings.bindingGutter || 0;
                    
                    // [REFINED] 모드별 유효 간격 계산
                    const isNUpMode = jobSettings.mode === ImpositionMode.StepAndRepeat || jobSettings.mode === ImpositionMode.NUp || jobSettings.mode === ImpositionMode.CutAndStack;
                    const effectiveHGap = isNUpMode ? hGap : bindingGutter;
                    const effectiveVGap = isNUpMode ? vGap : 0;
                    
                    if (slot.cropMarkFlags.top) {
                        const hasTopNeighbor = r > 0;
                        const avail = hasTopNeighbor ? (effectiveVGap - (off * 2)) : len;
                        if (avail > 0) {
                            const actLen = Math.min(len, avail);
                            s += `<line x1="${x}" y1="${y - off}" x2="${x}" y2="${y - off - actLen}"/>`;
                            s += `<line x1="${x + width}" y1="${y - off}" x2="${x + width}" y2="${y - off - actLen}"/>`;
                        }
                    }
                    if (slot.cropMarkFlags.bottom) {
                        const hasBottomNeighbor = r < tRows - 1;
                        const avail = hasBottomNeighbor ? (effectiveVGap - (off * 2)) : len;
                        if (avail > 0) {
                            const actLen = Math.min(len, avail);
                            s += `<line x1="${x}" y1="${y + height + off}" x2="${x}" y2="${y + height + off + actLen}"/>`;
                            s += `<line x1="${x + width}" y1="${y + height + off}" x2="${x + width}" y2="${y + height + off + actLen}"/>`;
                        }
                    }

                    if (slot.cropMarkFlags.left) {
                        const hasLeftNeighbor = c > 0;
                        const avail = hasLeftNeighbor ? (effectiveHGap - (off * 2)) : len;
                        if (avail > 0) {
                            const actLen = Math.min(len, avail);
                            s += `<line x1="${x - off}" y1="${y}" x2="${x - off - actLen}" y2="${y}"/>`;
                            s += `<line x1="${x - off}" y1="${y + height}" x2="${x - off - actLen}" y2="${y + height}"/>`;
                        }
                    }
                    if (slot.cropMarkFlags.right) {
                        const hasRightNeighbor = c < tCols - 1;
                        const avail = hasRightNeighbor ? (effectiveHGap - (off * 2)) : len;
                        if (avail > 0) {
                            const actLen = Math.min(len, avail);
                            s += `<line x1="${x + width + off}" y1="${y}" x2="${x + width + off + actLen}" y2="${y}"/>`;
                            s += `<line x1="${x + width + off}" y1="${y + height}" x2="${x + width + off + actLen}" y2="${y + height}"/>`;
                        }
                    }
                    
                    if (slot.centerMarkX != null) {
                        const midX = slot.centerMarkX;
                        // Top center
                        if (slot.cropMarkFlags.top) {
                            const hasTopNeighbor = r > 0;
                            const avail = hasTopNeighbor ? (effectiveVGap - (off * 2)) : len;
                            if (avail > 0) {
                                const actLen = Math.min(len, avail);
                                s += `<line x1="${midX}" y1="${y - off}" x2="${midX}" y2="${y - off - actLen}"/>`;
                            }
                        }
                        // Bottom center
                        if (slot.cropMarkFlags.bottom) {
                            const hasBottomNeighbor = r < tRows - 1;
                            const avail = hasBottomNeighbor ? (effectiveVGap - (off * 2)) : len;
                            if (avail > 0) {
                                const actLen = Math.min(len, avail);
                                s += `<line x1="${midX}" y1="${y + height + off}" x2="${midX}" y2="${y + height + off + actLen}"/>`;
                            }
                        }
                    }
                });
                s += `</g>`;
            }

            return s || '';
        } catch (e) {
            console.error("CRITICAL: SVG Generation Failed in PreviewCanvas!", e);
            return `<text x="50%" y="50%" text-anchor="middle" fill="red" font-weight="bold">Preview Error</text>`;
        }
    }, [jobSettings, uiState, pageImageUrls, isTrial, rasterizedPages, hasFile, effectiveWidth, effectiveHeight, fileName]);

    // [DRAG-AND-DROP] Listen for custom events from dangerouslySetInnerHTML SVG
    useEffect(() => {
        const handleDragStart = (e: any) => {
            const { posIdx, dx, dy, slotCenterX, slotCenterY, layoutRotation, clientX, clientY } = e.detail;
            setDraggingStamp({
                posIdx,
                initialDx: dx,
                initialDy: dy,
                slotCenterX,
                slotCenterY,
                layoutRotation,
                startX: clientX,
                startY: clientY
            });
        };

        window.addEventListener('stamp-drag-start', handleDragStart);
        return () => window.removeEventListener('stamp-drag-start', handleDragStart);
    }, []);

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
