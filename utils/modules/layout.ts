
import { JobSettings, ImpositionMode, UIState, SlotLayout } from '../../types';
// [VERSION 3.6.6-FINAL-GOLDEN]
import { calculateFinalRotation } from './rotationLogic';
import { calculateTrimBox } from './trimLogic';
import { calculateBleedClipBox } from './bleedLogic';
import { calculateCropMarkFlags } from './marksLogic';
import { calculateContentScale } from './scalingLogic';
import { calculate2pLayout } from './2pLayout';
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

    // [REVERT] 회전 여부에 따라 레이아웃이 요동치는 버그 수정을 위해 자동 시프트 모드(isShiftMode)를 비활성화합니다.
    // 이제 제본 여백은 rotatePage1 설정과 무관하게 bindingGutter 값을 일관되게 유지합니다.
    const isShiftMode = false; 
    const effectiveSpineGap = (bindingGutter || 0);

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
    
    const isPageLandscape = (originalSize?.width || 210) > ((originalSize?.height || 297) + 0.1);
    const APP_VERSION = "3.7.2";
    // [VERSION 3.6.8-FINAL-GOLDEN] 가로 문서라도 자동 회전 토글이 꺼져 있으면 차원을 스왑하지 않습니다.
    // 이를 통해 프리뷰에서 가로 상태 그대로 축소(Fit)되는 모습을 볼 수 있습니다.
    const totalSwap = isRotated90or270_manual || (isPageLandscape && settings.enableAutoRotate);

    // [FINAL-LOCK] 사용자가 스케일을 명시적으로 설정하지 않은 경우, 재단 사이즈(trimWidth)가 아닌
    // '원본 이미지 크기(originalSize)'를 기본 스케일 기준으로 삼습니다.
    // 이를 통해 재단선을 줄이더라도 이미지가 함께 축소되는 현상을 원천적으로 차단합니다.
    const defaultW = originalSize?.width || 210;
    const defaultH = originalSize?.height || 297;
    let safeScaleX = (contentScaleX && !isNaN(contentScaleX) && contentScaleX > 0) ? contentScaleX : defaultW;
    let safeScaleY = (contentScaleY && !isNaN(contentScaleY) && contentScaleY > 0) ? contentScaleY : defaultH;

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
        isMixedOrientation: false, // 가이드 선은 기본적으로 1:1로 표시
        isAutoRotated: (isPageLandscape && settings.enableAutoRotate)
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
 * 현재 레이아웃을 모두 수용하기 위해 필요한 최소 물리적 용지 크기를 계산합니다.
 * (재단선, 도련, 작업 정보 등을 모두 포함)
 */
export const calculateRequiredPaperSize = (settings: JobSettings & UIState) => {
    const context = calculateSheetContext(settings);
    const { rows, cols, safeDist } = context;
    const { trimWidth, trimHeight, gutterHorizontal, gutterVertical, mode, bindingGutter, showCropMarks, showJobInfo, bleed } = settings;

    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;
    const effectiveSpineGap = (bindingGutter || 0);

    let gridWidth;
    if (isSpreadMode) {
        const numSpines = Math.floor(cols / 2);
        const numOuters = Math.floor((cols - 1) / 2);
        gridWidth = (cols * trimWidth) + (numSpines * effectiveSpineGap) + (numOuters * gutterHorizontal);
    } else if (mode === ImpositionMode.CutAndStack) {
        gridWidth = (cols * trimWidth) + ((cols - 1) * effectiveSpineGap);
    } else {
        gridWidth = (cols * trimWidth) + ((cols - 1) * gutterHorizontal);
    }

    const gridHeight = (rows * trimHeight) + ((rows - 1) * gutterVertical);

    // 재단선 및 마크가 차지하는 추가 공간 (상하좌우 safeDist)
    const margin = showCropMarks ? (safeDist * 2) : 4; // 재단선이 없더라도 최소한의 여유(2mm씩) 확보
    const jobInfoHeight = showJobInfo ? 10 : 0; // 작업 정보가 있으면 상단에 약 10mm 추가

    // [NEW] 순수 작업물 + 도련(Bleed) 영역 (재단선 제외)
    const contentWidth = gridWidth + (bleed * 2);
    const contentHeight = gridHeight + (bleed * 2);

    return {
        requiredWidth: gridWidth + margin,
        requiredHeight: gridHeight + margin + jobInfoHeight,
        gridWidth,
        gridHeight,
        contentWidth,
        contentHeight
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
    pageInfo?: { pageNumber: number | null; numberingValue: number | null; offsetSheet: number },
    isExportMode: boolean = false // [NEW] 내보내기 모드인지 여부 (엔진 최적화용)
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
    const isShiftMode = false; // [REVERT] 자동 레이아웃 변동 방지

    const pageSize = specificPageSize || { width: context.rawSrcW, height: context.rawSrcH };

    // [MOD] Shift Mode일 때 그리드 전체 이동값 계산 (상단으로 이동하여 헬퍼 함수에서 사용 가능하도록 함)
    let shiftX = 0;
    let shiftY = 0;
    const isShiftModeFix = (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack) && !settings.rotatePage1;
    if (isShiftModeFix) {
        // [LEGACY] 이전 버전과의 호환을 위해 값의 존재만 확인 (실제 좌표 시프트는 억제됨)
    }

    const calcGridBoxX = (col: number) => {
        let baseX = 0;
        if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
            baseX = (col % 2 === 0) ? 0 : (paperWidth - trimWidth);
        } else if (isSpreadMode) {
            const effectiveSpineGap = (bindingGutter || 0);
            const spineOffset = Math.floor((col + 1) / 2) * effectiveSpineGap;
            const outerOffset = Math.floor(col / 2) * (isShiftMode ? 0 : gutterHorizontal);
            baseX = startX + (col * trimWidth) + spineOffset + outerOffset;
        } else if (mode === ImpositionMode.CutAndStack) {
            baseX = startX + (col * (trimWidth + bindingGutter));
        } else {
            baseX = startX + (col * (trimWidth + (isShiftMode ? 0 : gutterHorizontal)));
        }
        
        // [MOD] Clamp 제거: 내용이 용지보다 크면 밖으로 삐져나가도록 허용 (사용자 직관성 강화)
        return baseX + shiftX;
    };

    const calcSlotTrim = (row: number, col: number) => {
        const baseY = startY + (row * (trimHeight + (isShiftMode ? 0 : gutterVertical)));
        let finalY = baseY + shiftY;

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

    // 2. Rotation Calculation (Moved early for synchronization)
    const pNum = pageInfo?.pageNumber;
    const offsetSheet = pageInfo?.offsetSheet || settings.currentSheet;

    // Rule: Mirroring only applies to Perfect Binding and Cut & Stack.
    const isStrictMirror = (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack);
    let isRotated = rotatePage1 && isStrictMirror && (isBackSide ? (c % 2 !== 0) : (c % 2 === 0));
    if (mode === ImpositionMode.SaddleStitch) isRotated = false;

    const rotationResult = calculateFinalRotation({
        settings, pageNumber: pNum || null, currentSheet: offsetSheet, colIndex: c, isBackSide,
        pageWidth: pageSize.width, pageHeight: pageSize.height, slotWidth: trimWidth, slotHeight: trimHeight,
        isRotatedByMode: isRotated, isExported: (settings as any).isExported
    });

    const finalAngle = rotationResult.angle;

    // 3. Scaling & Layout (Zero-Metadata)
    const isRotated90or270_manual = (contentRotation === 90 || contentRotation === 270);
    // [SYNCHRONIZED] rotationResult.isAutoRotated를 사용하여 정확한 스왑 판단
    const totalSwap = isRotated90or270_manual || rotationResult.isAutoRotated;

    const visW = totalSwap ? pageSize.height : pageSize.width;
    const visH = totalSwap ? pageSize.width : pageSize.height;

    let sX = 1, sY = 1;
    if (settings.isContentScaleUserDefined) {
        const targetW = settings.contentScaleX || pageSize.width;
        const targetH = settings.contentScaleY || pageSize.height;
        sX = (pageSize.width > 0) ? (targetW / pageSize.width) : 1;
        sY = (pageSize.height > 0) ? (targetH / pageSize.height) : 1;
    } else {
        const scale = calculateContentScale({
            settings,
            pageWidth: visW,
            pageHeight: visH,
            slotWidth: trimWidth,
            slotHeight: trimHeight,
            referenceWidth: settings.referenceWidth || settings.originalSize?.width,
            referenceHeight: settings.referenceHeight || settings.originalSize?.height,
            isMixedOrientation: isMixedOrientation,
            isAutoRotated: rotationResult.isAutoRotated
        });
        sX = sY = scale;
    }

    // [TWIN-MODEL] 미리보기(SVG)는 그룹 회전 기능을 사용하므로 원본 차원을 그대로 유지해야 찌그러지지 않습니다.
    // 내보내기(PDF) 엔진의 경우에만 물리적 차원을 스왑하여 좌표계를 맞춥니다.
    const bboxWidth = (totalSwap && isExportMode) ? (pageSize.height * sY) : (pageSize.width * sX);
    const bboxHeight = (totalSwap && isExportMode) ? (pageSize.width * sX) : (pageSize.height * sY);

    const contentBox = {
        x: trimBox.x + (trimWidth - bboxWidth) / 2,
        y: trimBox.y + (trimHeight - bboxHeight) / 2,
        width: bboxWidth,
        height: bboxHeight
    };

    // 4. Marks & Center Marks
    const cropMarkContext = { rows, cols, mode, fullBleedMode, cropMarkOffset, markLen: 3, neighbors: finalNeighbors };
    const rawFlags = calculateCropMarkFlags(r, c, cropMarkContext, isShiftMode);
    
    // [REFINED] 빈 페이지 재단선 제외 로직 강화 (유틸리티 빈 페이지 리스트 반영)
    const hasFile = !!settings.filePath;
    const isExplicitBlank = settings.blankPageIndices && pageInfo?.pageNumber && settings.blankPageIndices.includes(pageInfo.pageNumber);
    const isBlankSlot = (!pageInfo?.pageNumber || pageInfo.pageNumber <= 0) || !hasFile || isExplicitBlank;
    const shouldSkipMarks = !!settings.skipBlankMarks && isBlankSlot;

    // [FIX] 전역 재단선 설정(showCropMarks)이 꺼져 있거나 빈 페이지 제외 대상이면 모든 플래그를 비활성화합니다.
    const cropMarkFlags = (settings.showCropMarks && !shouldSkipMarks) ? rawFlags : { top: false, bottom: false, left: false, right: false };

    let centerMarkX: number | null = null;
    const threshold = cropMarkOffset + 3 + 0.5;
    const effectiveGap = (bindingGutter || 0) + (isShiftMode ? (settings.shiftModeGap ?? 4) : 0);
    
    // 센터 마크도 빈 페이지 제외 설정이 켜져 있으면 생성하지 않음
    if (!shouldSkipMarks && ((isSpreadMode && isEvenCol && c < cols - 1) || (mode === ImpositionMode.CutAndStack && c < cols - 1)) && (!isShiftMode || effectiveGap < 0.1) && (effectiveGap > threshold)) {
        const gap = calcSlotTrim(r, c + 1).x - (trimBox.x + trimBox.width);
        centerMarkX = (trimBox.x + trimBox.width) + (gap / 2);
    }

    const nVal = pageInfo?.numberingValue;
    const stampItems: SlotLayout['stampItems'] = [];

    // Local Helper: Rotate stamp coordinates relative to content angle
    const transformStamp = (dx: number, dy: number, baseRot: number) => {
        let nx = dx, ny = dy;
        if (finalAngle === 90) { nx = -dy; ny = dx; }
        else if (finalAngle === 180) { nx = -dx; ny = -dy; }
        else if (finalAngle === 270) { nx = dy; ny = -dx; }
        return { dx: nx, dy: ny, rotation: (baseRot + finalAngle) % 360 };
    };

    // Serial Numbering (Step & Repeat Only)
    if (mode === ImpositionMode.StepAndRepeat && nVal !== null && settings.numbering.enabled) {
        const { numbering } = settings;
        const nStr = (numbering.prefix || '') + String(nVal).padStart(numbering.digits, '0') + (numbering.suffix || '');
        const { c: cyan, m, y, k } = numbering.color;
        const colorStr = `cmyk(${cyan},${m},${y},${k})`;

        numbering.positions.forEach((p, pIdx) => {
            if (p.enabled) {
                const transformed = transformStamp(p.x, p.y, p.rotation || 0);
                stampItems.push({
                    text: nStr, dx: Number(transformed.dx.toFixed(4)), dy: Number(transformed.dy.toFixed(4)),
                    fontSize: p.fontSize || numbering.fontSize, fontFamily: numbering.fontFamily,
                    color: colorStr, bold: numbering.bold,
                    align: p.align === 'L' ? 'start' : (p.align === 'R' ? 'end' : 'middle'),
                    rotation: transformed.rotation, isSheetFixed: false, fontScale: numbering.fontScale || 100,
                    posIdx: pIdx, type: 'numbering'
                } as any);
            }
        });
    }

    // [NEW] Page Numbering (Universal - All Modes)
    if (settings.pageNumbering?.enabled && pNum) {
        const pn = settings.pageNumbering;
        const hasFiles = !!settings.filePath;
        const totalP = settings.sourcePageCount;
        
        // [2P MODE POLICY] 2P 상하배치는 '2페이지를 1장으로 합치는' 기능이므로, 
        // 번호는 개별 원본 페이지가 아닌 '합쳐진 1페이지(Slot)' 단위로 매깁니다.
        const targetBox = trimBox;
        const currentP = pNum; // 블록 번호(1, 2, 3...)를 기준으로 사용

        const excluded = parsePageRange(pn.excludePages || '');
        if (!excluded.has(currentP) && currentP >= pn.startAtPage) {
            const displayPageNum = (currentP - pn.startAtPage) + pn.pageStartingNumber;
            const isEven = displayPageNum % 2 === 0;
            const rawFormat = (isEven && pn.formatEven) ? pn.formatEven : pn.format;
            const text = rawFormat.replace('{page}', String(displayPageNum)).replace('{total}', String(totalP));
            
            const pos = pn.position || 'bottom-center';
            let lx = 0, ly = 0, align: 'start' | 'middle' | 'end' = 'middle';
            let baseRot = 0;

            const ptToMm = 25.4 / 72;
            const fsImm = pn.fontSize * ptToMm;
            const ox = pn.offsetX || 0;
            const oy = pn.offsetY || 0;

            // Y-Anchor
            if (pos.includes('top')) ly = -(trimHeight / 2) + oy + (fsImm / 2);
            else ly = (trimHeight / 2) - oy - (fsImm / 2);

            // X-Anchor & Align
            const isRightSide = (currentP % 2 !== 0);
            if (pos.includes('outside')) {
                if (isRightSide) { lx = (trimWidth / 2) - ox; align = 'end'; }
                else { lx = -(trimWidth / 2) + ox; align = 'start'; }
            } else if (pos.includes('inside')) {
                if (isRightSide) { lx = -(trimWidth / 2) + ox; align = 'start'; }
                else { lx = (trimWidth / 2) - ox; align = 'end'; }
            } else {
                lx = ox; // 중앙 배치 시에도 X 이동(ox)을 반영
                align = 'middle';
            }

            const transformed = transformStamp(lx, ly, baseRot);
            
            let colorStr = '#000000';
            if (pn.color === 'white') colorStr = '#ffffff';
            else if (pn.color === 'gray') colorStr = '#71717a';

            stampItems.push({
                text,
                dx: Number(transformed.dx.toFixed(4)),
                dy: Number(transformed.dy.toFixed(4)),
                fontSize: pn.fontSize,
                fontFamily: pn.fontFamily,
                color: colorStr,
                bold: pn.bold,
                align,
                rotation: transformed.rotation,
                isSheetFixed: false,
                type: 'pageNumbering'
            });
        }
    }

    return { 
        gridBox, trimBox, bleedClipBox, contentBox, cropMarkFlags, 
        distLeft, distRight, distTop, distBottom,
        isRotated: rotationResult.isAutoRotated || isRotated, 
        rotation: rotationResult.angle, layoutRotation: rotationResult.layoutRotation,
        centerMarkX, originalSize: pageSize, scaleX: sX, scaleY: sY, stampItems,
        isAutoRotated: rotationResult.isAutoRotated, twoPageLayout: undefined
    };
};

