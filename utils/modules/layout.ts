
import { JobSettings, ImpositionMode, UIState, SlotLayout } from '../../types';
import { calculateFinalRotation } from './rotationLogic';
import { calculateTrimBox } from './trimLogic';
import { calculateBleedClipBox } from './bleedLogic';
import { calculateCropMarkFlags } from './marksLogic';
import { calculateContentScale } from './scalingLogic';
import { parsePageRange } from '../rangeHelper';

/**
 * 판형에 들어갈 수 있는 최대 행/열을 계산합니다.
 */
export const calculateBaseLayout = (settings: JobSettings) => {
    const { paperWidth, paperHeight, trimWidth, trimHeight, gutterHorizontal, gutterVertical } = settings;
    // [REFINED] Printable Area Margin (Reduced to 2mm)
    // Indigo A3 (430mm) 등 정규격 용지에서 2단 조판(213mm x 2)이 가능하도록 여유를 확보합니다.
    const margin = 2;
    const availW = Math.max(0, (paperWidth || 0) - (margin * 2));
    const availH = Math.max(0, (paperHeight || 0) - (margin * 2));

    const stepX = Math.max(0.1, (trimWidth || 0) + (gutterHorizontal || 0));
    const stepY = Math.max(0.1, (trimHeight || 0) + (gutterVertical || 0));

    const maxCols = Math.max(1, Math.floor((availW + (gutterHorizontal || 0)) / stepX));
    const maxRows = Math.max(1, Math.floor((availH + (gutterVertical || 0)) / stepY));

    return { rows: maxRows, cols: maxCols };
};

/**
 * 시트 내의 모든 슬롯이 공유하는 공통 컨텍스트를 미리 계산합니다.
 */
export interface SheetContext {
    startX: number;
    startY: number;
    gutterVertical: number;
    rows: number;
    cols: number;
    isBackSide: boolean;
    targetWidth: number;
    targetHeight: number;
    rawSrcW: number;
    rawSrcH: number;
    safeDist: number;
    currentCreep: number;
}

export const calculateSheetContext = (settings: JobSettings & UIState): SheetContext => {
    const {
        paperWidth, paperHeight, trimWidth, trimHeight, gutterHorizontal, gutterVertical,
        mode, rotatePage1, originalSize, doubleSided, currentSheet, contentScaleX, contentScaleY, numbering,
        bleed, cropMarkOffset, creepMargin, totalPageCount, contentRotation, bindingGutter
    } = settings;

    const baseLayout = calculateBaseLayout(settings);
    const rows = settings.autoFlow ? baseLayout.rows : settings.rows;
    const cols = settings.autoFlow ? baseLayout.cols : settings.cols;

    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;

    const isShiftMode = (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack) && !rotatePage1;
    const effectiveSpineGap = (bindingGutter || 0) + (isShiftMode ? (settings.shiftModeGap ?? 4) : 0);

    let gridWidth;
    if (isSpreadMode) {
        const numSpines = Math.floor(cols / 2);
        const numOuters = Math.floor((cols - 1) / 2);
        gridWidth = (cols * trimWidth) + (numSpines * effectiveSpineGap) + (numOuters * gutterHorizontal);
    } else if (mode === ImpositionMode.CutAndStack) {
        gridWidth = (cols * trimWidth) + ((cols - 1) * effectiveSpineGap);
    } else {
        gridWidth = (cols * trimWidth) + ((cols - 1) * (isShiftMode ? 0 : gutterHorizontal));
    }

    const gridHeight = (rows * trimHeight) + ((rows - 1) * gutterVertical);

    const pW = paperWidth || 210;
    const pH = paperHeight || 297;
    const gW = gridWidth || 0;
    const gH = gridHeight || 0;

    // 대지 중앙에 배치하기 위한 시작 좌표 계산
    const startX = (pW - gW) / 2;
    const startY = (pH - gH) / 2;

    let finalDoubleSided = doubleSided;
    if (mode === ImpositionMode.SaddleStitch) {
        finalDoubleSided = true;
    }

    const isBackSide = finalDoubleSided && (currentSheet % 2 === 0);

    const isRotated90or270_manual = contentRotation === 90 || contentRotation === 270;
    
    // [STRICT GUARD] 자동 회전 3대 조건이 충족될 때만 swap 여부를 판단합니다.
    let autoRotateSwap = false;
    const isAQualified = settings.enableAutoRotate && !!settings.isMixedOrientation && !settings.twoPageLayoutMode;

    if (isAQualified && originalSize) {
        const isBaseLandscape = originalSize.width > originalSize.height;
        const isSlotLandscape = trimWidth > trimHeight;
        const manualSwap = (contentRotation === 90 || contentRotation === 270);
        const effectiveIsLandscape = manualSwap ? !isBaseLandscape : isBaseLandscape;
        
        if (effectiveIsLandscape !== isSlotLandscape) {
            autoRotateSwap = true;
        }
    }

    // 수동 회전과 자동 회전의 합계가 90/270도인지 확인 (배타적 논리합 개념)
    const totalSwap = isRotated90or270_manual !== autoRotateSwap;

    // [REFINED] Calculate target dimensions based on keepRatio setting
    let safeScaleX = (contentScaleX && !isNaN(contentScaleX) && contentScaleX > 0) ? contentScaleX : (trimWidth || 210);
    let safeScaleY = (contentScaleY && !isNaN(contentScaleY) && contentScaleY > 0) ? contentScaleY : (trimHeight || 297);

    const targetWidth = totalSwap ? safeScaleY : safeScaleX;
    const targetHeight = totalSwap ? safeScaleX : safeScaleY;

    // [Zero-Metadata Isolated Scaling]
    // 레이아웃 엔진에서도 이미지와 동일한 스케일 로직을 사용하여 가이드(Artboard) 선을 정확히 그립니다.
    // ※ 믹스드 오리엔테이션 여부는 상위 impositionCalc 혹은 state에서 판단하지만, 
    // 여기서는 안전하게 false를 기본값으로 넘기거나(단순 가이드), 
    // 필요시 settings에 이 플래그를 추가하여 전달받아야 합니다. 
    // 현재는 '항시 축소'를 방지하는 것이 주 목적이므로 1.0이 반환되도록 유도합니다.
    const guideScale = calculateContentScale({
        settings,
        pageWidth: targetWidth,
        pageHeight: targetHeight,
        slotWidth: trimWidth,
        slotHeight: trimHeight,
        isMixedOrientation: false // 가이드 선은 기본적으로 1:1로 표시
    });

    const finalTargetW = targetWidth * guideScale;
    const finalTargetH = targetHeight * guideScale;

    const rawSrcW = originalSize?.width || 210;
    const rawSrcH = originalSize?.height || 297;

    const markLen = 3;
    const safeDist = (Math.max(bleed, cropMarkOffset) * 2) + markLen + 1;

    // FIX: Declare isSaddle before it is used.
    const isSaddle = mode === ImpositionMode.SaddleStitch;

    let currentCreep = 0;
    if (isSaddle && creepMargin > 0) {
        const physicalSheetIdx = Math.floor((currentSheet - 1) / 2);
        const totalPhysicalSheets = Math.ceil((totalPageCount || 0) / 4);
        if (totalPhysicalSheets > 1 && (totalPageCount || 0) <= 100) {
            currentCreep = (physicalSheetIdx / (totalPhysicalSheets - 1)) * creepMargin;
        } else {
            currentCreep = 0; // Disable creep for extremely thick books (>100 pages)
        }
    }

    if (isNaN(currentCreep)) currentCreep = 0;


    return {
        startX, startY, gutterVertical, rows, cols, isBackSide,
        targetWidth: finalTargetW, targetHeight: finalTargetH, rawSrcW, rawSrcH, safeDist,
        currentCreep
    };
};

/**
 * 특정 슬롯(행 r, 열 c)의 지오메트리를 계산합니다.
 */
export const getSlotGeometry = (
    settings: JobSettings & UIState, 
    context: SheetContext, 
    r: number, 
    c: number,
    specificPageSize?: { width: number; height: number },
    pageInfo?: { pageNumber: number | null; numberingValue: number | null; offsetSheet: number }
) => {
    const {
        trimWidth, trimHeight, bleed, gutterHorizontal, bindingGutter, rotatePage1, mode, fullBleedMode, paperWidth,
        gutterVertical, enableAutoRotate, contentRotation, isMixedOrientation, stepAndRepeatRotateBackside,
        cropMarkOffset
    } = settings;

    const {
        startX, startY, isBackSide, currentCreep, rows, cols
    } = context;

    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;
    const isEvenCol = c % 2 === 0;
    const isShiftMode = (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack) && !settings.rotatePage1;

    const pageSize = specificPageSize || { width: context.rawSrcW, height: context.rawSrcH };

    // [MOD] Shift Mode일 때 그리드 전체 이동값 계산 (상단으로 이동하여 헬퍼 함수에서 사용 가능하도록 함)
    let shiftX = 0;
    let shiftY = 0;
    if (isShiftMode) {
        const rawShiftX = gutterHorizontal || 0;
        const rawShiftY = -(gutterVertical || 0); // (+) 상단 이동
        shiftX = isBackSide ? -rawShiftX : rawShiftX;
        shiftY = rawShiftY;
    }

    const calcGridBoxX = (col: number) => {
        let baseX = 0;
        if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
            baseX = (col % 2 === 0) ? 0 : (paperWidth - trimWidth);
        } else if (isSpreadMode) {
            const effectiveSpineGap = (bindingGutter || 0) + (isShiftMode ? (settings.shiftModeGap ?? 4) : 0);
            const spineOffset = Math.floor((col + 1) / 2) * effectiveSpineGap;
            const outerOffset = Math.floor(col / 2) * (isShiftMode ? 0 : gutterHorizontal);
            baseX = startX + (col * trimWidth) + spineOffset + outerOffset;
        } else if (mode === ImpositionMode.CutAndStack) {
            baseX = startX + (col * (trimWidth + bindingGutter));
        } else {
            baseX = startX + (col * (trimWidth + (isShiftMode ? 0 : gutterHorizontal)));
        }
        
        // [MOD] 전체 이동값 합산 (이동 모드일 때만)
        let finalX = baseX + shiftX;
        // [Clamp] X 경계 제한
        return Math.max(0, Math.min(paperWidth - trimWidth, finalX));
    };

    const calcSlotTrim = (row: number, col: number) => {
        const baseY = startY + (row * (trimHeight + (isShiftMode ? 0 : gutterVertical)));
        let finalY = baseY + shiftY;
        // [Clamp] Y 경계 제한
        finalY = Math.max(0, Math.min(settings.paperHeight - trimHeight, finalY));

        const gBox = {
            x: calcGridBoxX(col),
            y: finalY,
            width: trimWidth,
            height: trimHeight
        };
        return calculateTrimBox(gBox, currentCreep, col % 2 === 0);
    };

    const gridBox = {
        x: calcGridBoxX(c),
        y: startY + (r * (trimHeight + (isShiftMode ? 0 : gutterVertical))) + shiftY,
        width: trimWidth,
        height: trimHeight
    };
    // y 좌표도 헬퍼 함수와 동일하게 Clamp 적용
    gridBox.y = Math.max(0, Math.min(settings.paperHeight - trimHeight, gridBox.y));

    const trimBox = calculateTrimBox(gridBox, currentCreep, isEvenCol);

    // 1. Clipping Distances (Physical Model)
    let distLeft: number | null = (c > 0) ? (trimBox.x - (calcSlotTrim(r, c - 1).x + calcSlotTrim(r, c - 1).width)) : null;
    let distRight: number | null = (c < cols - 1) ? (calcSlotTrim(r, c + 1).x - (trimBox.x + trimBox.width)) : null;
    let distTop: number | null = (r > 0) ? (trimBox.y - (calcSlotTrim(r - 1, c).y + calcSlotTrim(r - 1, c).height)) : null;
    let distBottom: number | null = (r < rows - 1) ? (calcSlotTrim(r + 1, c).y - (trimBox.y + trimBox.height)) : null;

    const finalNeighbors = { distLeft, distRight, distTop, distBottom };
    if (finalNeighbors.distLeft !== null && finalNeighbors.distLeft < 0.1) finalNeighbors.distLeft = 0;
    if (finalNeighbors.distRight !== null && finalNeighbors.distRight < 0.1) finalNeighbors.distRight = 0;
    if (finalNeighbors.distTop !== null && finalNeighbors.distTop < 0.1) finalNeighbors.distTop = 0;
    if (finalNeighbors.distBottom !== null && finalNeighbors.distBottom < 0.1) finalNeighbors.distBottom = 0;

    if (isSpreadMode) {
        if (isEvenCol && finalNeighbors.distRight === null && bindingGutter > 0) finalNeighbors.distRight = bindingGutter;
        if (!isEvenCol && finalNeighbors.distLeft === null && bindingGutter > 0) finalNeighbors.distLeft = bindingGutter;
    }

    const bleedClipBox = calculateBleedClipBox(trimBox, bleed, finalNeighbors);

    // 2. Rotation & Scaling (Unified Single Source of Truth)
    let autoRotateSwap = false;
    const isAQualified = settings.enableAutoRotate && !!settings.isMixedOrientation && !settings.twoPageLayoutMode;

    if (isAQualified) {
        const isBaseLandscape = pageSize.width > pageSize.height;
        const isSlotLandscape = trimWidth > trimHeight;
        const manualSwap = (contentRotation === 90 || contentRotation === 270);
        const effectiveIsLandscape = manualSwap ? !isBaseLandscape : isBaseLandscape;
        
        if (effectiveIsLandscape !== isSlotLandscape) {
            autoRotateSwap = true;
        }
    }
    const isRotated90or270_manual = (contentRotation === 90 || contentRotation === 270);
    const totalSwap = isRotated90or270_manual !== autoRotateSwap;

    const visW = totalSwap ? pageSize.height : pageSize.width;
    const visH = totalSwap ? pageSize.width : pageSize.height;

    let sX = 1, sY = 1;
    if (settings.isContentScaleUserDefined) {
        // [FIX] Rotation-Aware Manual Scaling: 
        // If rotated 90deg (totalSwap), the sheet-width matches the source height, and sheet-height matches source width.
        const targetW = settings.contentScaleX || pageSize.width;
        const targetH = settings.contentScaleY || pageSize.height;
        
        if (totalSwap) {
            sX = (pageSize.width > 0) ? (targetH / pageSize.width) : 1;
            sY = (pageSize.height > 0) ? (targetW / pageSize.height) : 1;
        } else {
            sX = (pageSize.width > 0) ? (targetW / pageSize.width) : 1;
            sY = (pageSize.height > 0) ? (targetH / pageSize.height) : 1;
        }
    } else {
        const scale = calculateContentScale({
            settings,
            pageWidth: visW,
            pageHeight: visH,
            slotWidth: trimWidth,
            slotHeight: trimHeight,
            isMixedOrientation: isMixedOrientation
        });
        sX = sY = scale;
    }

    // [FIX] Anti-Squeeze Logic: 
    // contentBox의 너비와 높이는 소스의 로컬 좌표계(0도 기준)를 유지해야 합니다.
    // 렌더러(PreviewCanvas/Engine)에서 transform="rotate(90)"을 적용할 때 
    // 이 소스 비율이 유지된 상태로 회전되어야 찌그러짐이 발생하지 않습니다.
    const bboxWidth = (pageSize.width * sX);
    const bboxHeight = (pageSize.height * sY);

    const contentBox = {
        x: trimBox.x + (trimWidth - bboxWidth) / 2,
        y: trimBox.y + (trimHeight - bboxHeight) / 2,
        width: bboxWidth,
        height: bboxHeight
    };

    // 3. Imposition Rotation Logic (Professional Mirroring - Sequential)
    // Rule: Mirroring only applies to Perfect Binding and Cut & Stack.
    // Front(Odd): Left(#1) flips 180. Back(Even): Right(#2) flips 180.
    const isStrictMirror = (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack);
    
    // c % 2 === 0: Column #1, c % 2 !== 0: Column #2
    let targetRotCol = isBackSide ? (c % 2 !== 0) : (c % 2 === 0);
    let isRotated = isStrictMirror && targetRotCol;

    // Special: Step & Repeat and N-Up backside full rotation (if enabled)
    if ((mode === ImpositionMode.StepAndRepeat || mode === ImpositionMode.NUp) && stepAndRepeatRotateBackside && isBackSide) isRotated = true;

    // 4. Marks & Center Marks
    const markLen = 3; // [FIXED] Default length used in rendering
    const threshold = cropMarkOffset + markLen + 0.5;

    const cropMarkContext = { 
        rows, cols, mode, fullBleedMode,
        cropMarkOffset, markLen,
        neighbors: finalNeighbors
    };
    const cropMarkFlags = calculateCropMarkFlags(r, c, cropMarkContext, isShiftMode);

    let centerMarkX: number | null = null;
    const effectiveGap = (bindingGutter || 0) + (isShiftMode ? (settings.shiftModeGap ?? 4) : 0);
    // [MOD] 중앙 수직선(centerMarkX) 또한 간격이 임계값(Threshold)보다 넓을 때만 표시하여 인쇄 영역 침범 방지
    const shouldAddCenterMark = ((isSpreadMode && isEvenCol && c < cols - 1) || (mode === ImpositionMode.CutAndStack && c < cols - 1)) && (!isShiftMode || effectiveGap < 0.1) && (effectiveGap > threshold);
    
    if (shouldAddCenterMark) {
        const gap = calcSlotTrim(r, c + 1).x - (trimBox.x + trimBox.width);
        centerMarkX = (trimBox.x + trimBox.width) + (gap / 2);
    }

    // 5. [NEW] Unified Stamp calculation (Page Numbering & Serial Numbering)
    const stampItems: SlotLayout['stampItems'] = [];
    const pNum = pageInfo?.pageNumber;
    const nVal = pageInfo?.numberingValue;
    const offsetSheet = pageInfo?.offsetSheet || settings.currentSheet;

    // Page Numbering (Folios) - Sheet-Fixed
    if (settings.pageNumbering.enabled && pNum) {
        const { pageNumbering } = settings;
        const excludedPages = parsePageRange(pageNumbering.excludePages);
        if (!excludedPages.has(pNum)) {
            const logicalIndex = (mode === ImpositionMode.StepAndRepeat ? offsetSheet : pNum);
            if (logicalIndex >= (pageNumbering.startAtPage || 1)) {
                const dispNum = (logicalIndex - (pageNumbering.startAtPage || 1)) + (pageNumbering.pageStartingNumber || 1);
                const formatToUse = (dispNum % 2 === 0 && pageNumbering.formatEven) ? pageNumbering.formatEven : pageNumbering.format;
                const txt = formatToUse.replace(/{page}/g, String(dispNum)).replace(/{total}/g, String(settings.sourcePageCount));
                
                const pos = pageNumbering.position;
                let rx = 0; // Relative to center
                let ry = pos.includes('top') ? (pageNumbering.offsetY - trimHeight / 2) : (trimHeight / 2 - pageNumbering.offsetY);
                let align: 'start' | 'middle' | 'end' = 'middle';
                
                const isRight = pNum % 2 !== 0;
                if (pos.includes('outside')) {
                    rx = isRight ? (trimWidth / 2 - pageNumbering.offsetX) : (-trimWidth / 2 + pageNumbering.offsetX);
                    align = isRight ? 'end' : 'start';
                } else if (pos.includes('inside')) {
                    rx = isRight ? (-trimWidth / 2 + pageNumbering.offsetX) : (trimWidth / 2 - pageNumbering.offsetX);
                    align = isRight ? 'start' : 'end';
                }

                stampItems.push({
                    text: txt, dx: Number(rx.toFixed(4)), dy: Number(ry.toFixed(4)), 
                    fontSize: pageNumbering.fontSize, fontFamily: pageNumbering.fontFamily,
                    color: pageNumbering.color, bold: pageNumbering.bold, align,
                    rotation: 0, isSheetFixed: false, // [REFINE] Follow imposition rotation
                    type: 'pageNumbering'
                } as any);
            }
        }
    }

    // Serial Numbering (Step & Repeat) - Content-Fixed
    if (mode === ImpositionMode.StepAndRepeat && nVal !== null && settings.numbering.enabled) {
        const { numbering } = settings;
        const nStr = (numbering.prefix || '') + String(nVal).padStart(numbering.digits, '0') + (numbering.suffix || '');
        const { c, m, y, k } = numbering.color;
        const colorStr = `cmyk(${c},${m},${y},${k})`; // Logic handles conversion in preview

        numbering.positions.forEach((p, pIdx) => {
            if (p.enabled) {
                stampItems.push({
                    text: nStr, dx: Number(p.x.toFixed(4)), dy: Number(p.y.toFixed(4)),
                    fontSize: p.fontSize || numbering.fontSize, fontFamily: numbering.fontFamily,
                    color: colorStr, bold: numbering.bold,
                    align: p.align === 'L' ? 'start' : (p.align === 'R' ? 'end' : 'middle'),
                    rotation: p.rotation || 0, 
                    isSheetFixed: false,
                    fontScale: numbering.fontScale || 100, // [NEW] Essential for parity
                    posIdx: pIdx,
                    type: 'numbering'
                } as any);
            }
        });
    }

    const rotationResult = calculateFinalRotation({
        settings,
        pageNumber: pNum || null,
        currentSheet: offsetSheet,
        colIndex: c,
        isBackSide,
        pageWidth: pageSize.width,
        pageHeight: pageSize.height,
        slotWidth: trimWidth,
        slotHeight: trimHeight,
        isRotatedByMode: isRotated,
        isMixedOrientation: !!settings.isMixedOrientation
    });

    return { 
        gridBox, trimBox, bleedClipBox, contentBox, cropMarkFlags, 
        distLeft, distRight, distTop, distBottom,
        isRotated: rotationResult.isAutoRotated || isRotated, 
        rotation: rotationResult.angle,
        layoutRotation: rotationResult.layoutRotation,
        centerMarkX, 
        originalSize: pageSize, scaleX: sX, scaleY: sY, stampItems,
        isAutoRotated: rotationResult.isAutoRotated
    };
};
