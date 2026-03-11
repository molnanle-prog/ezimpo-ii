
import { JobSettings, ImpositionMode, UIState } from '../../types';
import { calculateTrimBox } from './trimLogic';
import { calculateBleedClipBox } from './bleedLogic';
import { calculateCropMarkFlags } from './marksLogic';

/**
 * 판형에 들어갈 수 있는 최대 행/열을 계산합니다.
 */
export const calculateBaseLayout = (settings: JobSettings) => {
    const { paperWidth, paperHeight, trimWidth, trimHeight, gutterHorizontal, gutterVertical } = settings;

    const stepX = Math.max(0.1, (trimWidth || 0) + (gutterHorizontal || 0));
    const stepY = Math.max(0.1, (trimHeight || 0) + (gutterVertical || 0));

    const maxCols = Math.max(1, Math.floor(((paperWidth || 0) + (gutterHorizontal || 0)) / stepX));
    const maxRows = Math.max(1, Math.floor(((paperHeight || 0) + (gutterVertical || 0)) / stepY));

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

    let gridWidth;
    if (isSpreadMode) {
        const numSpines = Math.floor(cols / 2);
        const numOuters = Math.floor((cols - 1) / 2);
        gridWidth = (cols * trimWidth) + (numSpines * bindingGutter) + (numOuters * gutterHorizontal);
    } else if (mode === ImpositionMode.CutAndStack) {
        gridWidth = (cols * trimWidth) + ((cols - 1) * bindingGutter);
    } else {
        gridWidth = (cols * trimWidth) + ((cols - 1) * gutterHorizontal);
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
    } else if (mode === ImpositionMode.StepAndRepeat && numbering?.enabled) {
        finalDoubleSided = numbering.doubleSided;
    }

    const isBackSide = finalDoubleSided && (currentSheet % 2 === 0);

    const isRotated90or270 = contentRotation === 90 || contentRotation === 270;

    // [REFINED] Calculate target dimensions based on keepRatio setting
    let safeScaleX = (contentScaleX && !isNaN(contentScaleX) && contentScaleX > 0) ? contentScaleX : (trimWidth || 210);
    let safeScaleY = (contentScaleY && !isNaN(contentScaleY) && contentScaleY > 0) ? contentScaleY : (trimHeight || 297);

    // If keepRatio is true (default), we should ensure the target dimensions match the original aspect ratio
    // but usually the UI handles this. Here we ensure the contentBox is exactly what's requested.
    const targetWidth = isRotated90or270 ? safeScaleY : safeScaleX;
    const targetHeight = isRotated90or270 ? safeScaleX : safeScaleY;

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
        if (totalPhysicalSheets > 1) {
            currentCreep = (physicalSheetIdx / (totalPhysicalSheets - 1)) * creepMargin;
        }
    }

    if (isNaN(currentCreep)) currentCreep = 0;


    return {
        startX, startY, gutterVertical, rows, cols, isBackSide,
        targetWidth, targetHeight, rawSrcW, rawSrcH, safeDist,
        currentCreep
    };
};

/**
 * 특정 슬롯(행 r, 열 c)의 지오메트리를 계산합니다.
 */
export const getSlotGeometry = (settings: JobSettings & UIState, context: SheetContext, r: number, c: number) => {
    const {
        trimWidth, trimHeight, bleed, gutterHorizontal, bindingGutter, rotatePage1, mode, fullBleedMode, paperWidth
    } = settings;

    const {
        startX, startY, gutterVertical, isBackSide,
        targetWidth, targetHeight, currentCreep, rows, cols
    } = context;

    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;

    const calcGridBoxX = (col: number) => {
        // [NEW] 풀블리드 모드 (무선제본 + FullBleed 옵션)
        // 변경 요청: 도련이 아니라 재단선(TrimBox)을 기준으로 종이 끝(0 또는 Width)에 맞춥니다.
        if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
            const isLeftPage = col % 2 === 0;
            if (isLeftPage) {
                // 왼쪽 페이지 -> 종이 왼쪽 끝 (0)
                return 0;
            } else {
                // 오른쪽 페이지 -> 종이 오른쪽 끝 - 재단폭
                return paperWidth - trimWidth;
            }
        }

        if (isSpreadMode) {
            const spineOffset = Math.floor((col + 1) / 2) * bindingGutter;
            const outerOffset = Math.floor(col / 2) * gutterHorizontal;
            return startX + (col * trimWidth) + spineOffset + outerOffset;
        } else if (mode === ImpositionMode.CutAndStack) {
            return startX + (col * (trimWidth + bindingGutter));
        }
        return startX + (col * (trimWidth + gutterHorizontal));
    };

    // Helper: 이웃 슬롯의 TrimBox 계산 (좌표 확인용)
    const calcSlotTrim = (row: number, col: number) => {
        const gBox = {
            x: calcGridBoxX(col),
            y: startY + (row * (trimHeight + gutterVertical)),
            width: trimWidth,
            height: trimHeight
        };
        const evenCol = col % 2 === 0;
        return calculateTrimBox(gBox, currentCreep, evenCol);
    };

    // 1. 현재 슬롯의 위치 계산
    const gridBox = {
        x: calcGridBoxX(c),
        y: startY + (r * (trimHeight + gutterVertical)),
        width: trimWidth,
        height: trimHeight
    };

    const isEvenCol = c % 2 === 0;

    // [NEW] 풀블리드 모드 시 회전 로직 반전 (Swap)
    // 기존: isBackSide ? !isEvenCol : isEvenCol
    // 풀블리드: (isBackSide ? !isEvenCol : isEvenCol)의 반대 -> isBackSide ? isEvenCol : !isEvenCol
    let targetRotCol = isBackSide ? !isEvenCol : isEvenCol;

    if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
        targetRotCol = !targetRotCol;
    }

    // [FIX] 백엔드(C# 엔진)에서 지원하는 flattenPdf가 이미 원본 PDF 메타데이터의 회전을 
    // 물리적으로 정방향(0도) 평탄화(Bake) 해두기 때문에 더 이상 메타데이터 회전을 추출해서 더하면 안 됩니다.
    // 기존에 있던 metadataRotation 추출 로직은 오히려 이중 회전을 발생시키므로 삭제했습니다.
    let isRotated = rotatePage1 && (mode === ImpositionMode.PerfectBinding || mode === ImpositionMode.CutAndStack) && targetRotCol;

    // [NEW] 뒷면 180도 회전 기능 (단면/양면(반복 배열) 모드 전용)
    if (mode === ImpositionMode.StepAndRepeat && settings.stepAndRepeatRotateBackside && isBackSide) {
        isRotated = true;
    }

    const trimBox = calculateTrimBox(gridBox, currentCreep, isEvenCol);

    // 2. 이웃과의 거리 계산 (Distance)
    let distLeft: number | null = null;
    let distRight: number | null = null;
    let distTop: number | null = null;
    let distBottom: number | null = null;

    if (c > 0) {
        const leftTrim = calcSlotTrim(r, c - 1);
        distLeft = trimBox.x - (leftTrim.x + leftTrim.width);
    }

    if (c < cols - 1) {
        const rightTrim = calcSlotTrim(r, c + 1);
        distRight = rightTrim.x - (trimBox.x + trimBox.width);
    }

    if (r > 0) {
        const topTrim = calcSlotTrim(r - 1, c);
        distTop = trimBox.y - (topTrim.y + topTrim.height);
    }
    if (r < rows - 1) {
        const bottomTrim = calcSlotTrim(r + 1, c);
        distBottom = bottomTrim.y - (trimBox.y + trimBox.height);
    }

    // 3. Bleed Clip Box 계산 (이웃과의 거리 반영)
    const bleedClipBox = calculateBleedClipBox(
        trimBox,
        bleed,
        { distLeft, distRight, distTop, distBottom }
    );

    // [FIX] fullBleedMode를 Context에 포함하여 전달
    const cropMarkContext = { ...context, mode, bindingGutter, gutterHorizontal, fullBleedMode };
    const cropMarkFlags = calculateCropMarkFlags(r, c, cropMarkContext, isRotated);

    let centerMarkX: number | null = null;
    const shouldAddCenterMark =
        (isSpreadMode && isEvenCol && c < cols - 1) || // For Saddle/Perfect, between pairs
        (mode === ImpositionMode.CutAndStack && c < cols - 1); // For Cut & Stack, between all columns

    // [MODIFIED] 풀블리드 모드에서도 중앙 마크(centerMarkX)를 표시하도록 수정 (원컷 재단용)
    if (shouldAddCenterMark) {
        // This slot is to the left of a gutter that needs a center mark.
        const rightNeighborTrimBox = calcSlotTrim(r, c + 1);
        const gap = rightNeighborTrimBox.x - (trimBox.x + trimBox.width);
        centerMarkX = (trimBox.x + trimBox.width) + (gap / 2);
    }

    const contentBox = {
        x: trimBox.x + (trimWidth - targetWidth) / 2,
        y: trimBox.y + (trimHeight - targetHeight) / 2,
        width: targetWidth,
        height: targetHeight
    };

    return {
        gridBox,
        trimBox,
        bleedClipBox,
        contentBox,
        cropMarkFlags,
        isRotated,
        centerMarkX,
        originalSize: { width: context.rawSrcW, height: context.rawSrcH }
    };
};
