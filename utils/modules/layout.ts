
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

    const isRotated90or270_manual = contentRotation === 90 || contentRotation === 270;
    
    // [Zero-Metadata Single Source of Truth Alignment]
    // 자동 회전(AutoRotate)이 활성화된 경우, 원본 페이지와 슬롯의 방향이 다르면 90도 회전이 추가로 발생합니다.
    // 이 회전까지 고려하여 targetWidth/Height를 스왑해야 contentBox 가이드가 정확하게 보입니다.
    let autoRotateSwap = false;
    if (settings.enableAutoRotate && originalSize) {
        const isPageLandscape = originalSize.width > originalSize.height;
        const isSlotLandscape = trimWidth > trimHeight;
        if (isPageLandscape !== isSlotLandscape) {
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
export const getSlotGeometry = (
    settings: JobSettings & UIState, 
    context: SheetContext, 
    r: number, 
    c: number,
    specificPageSize?: { width: number; height: number }
) => {
    const {
        trimWidth, trimHeight, bleed, gutterHorizontal, bindingGutter, rotatePage1, mode, fullBleedMode, paperWidth
    } = settings;

    const {
        startX, startY, gutterVertical, isBackSide,
        targetWidth: baseTargetW, targetHeight: baseTargetH, currentCreep, rows, cols
    } = context;

    // [Zero-Metadata Mixed Size Support]
    // 인자로 넘어온 specificPageSize가 있으면 그것을 사용하고, 없으면 context의 기본 크기를 사용합니다.
    const pageSize = specificPageSize || { width: context.rawSrcW, height: context.rawSrcH };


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

    // [Zero-Metadata Single Source of Truth Alignment]
    // 자동 회전(AutoRotate)이 활성화된 경우, '해당 페이지'와 슬롯의 방향이 다르면 90도 회전이 발생합니다.
    let autoRotateSwap = false;
    if (settings.enableAutoRotate) {
        const isPageLandscape = pageSize.width > pageSize.height;
        const isSlotLandscape = trimWidth > trimHeight;
        if (isPageLandscape !== isSlotLandscape) {
            autoRotateSwap = true;
        }
    }

    const isRotated90or270_manual = settings.contentRotation === 90 || settings.contentRotation === 270;
    const totalSwap = isRotated90or270_manual !== autoRotateSwap;

    const actualTargetW = totalSwap ? baseTargetH : baseTargetW;
    const actualTargetH = totalSwap ? baseTargetW : baseTargetH;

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

    // [Zero-Metadata logical rotation compensation]
    // 내용물이 180도 회전(isRotated)된 경우, 제본되는 면(안쪽)과 바깥쪽의 물리적 위치가 반전됩니다.
    // 따라서 클리핑 시 사용할 이웃 데이터를 스왑하여, 회전 후에도 의도한 면이 잘리도록 합니다.
    let logicalNeighbors = isRotated ? {
        distLeft: distRight,
        distRight: distLeft,
        distTop: distBottom,
        distBottom: distTop
    } : { distLeft, distRight, distTop, distBottom };

    // [NEW] 제본 측(Spine Edge) 강제 도련 삭제 (Force Clipping at Spine)
    // 무선/중철 제본 시 책등 쪽은 이웃 거리에 상관없이 도련을 제거하여 정합성을 높입니다.
    if (isSpreadMode) {
        const isLeftPage = c % 2 === 0;
        if (isRotated) {
            // 회전된 상태에서는 논리적 책등이 물리적 반대편
            if (isLeftPage) logicalNeighbors.distLeft = 0;   // 원래 오른쪽에 있던 책등이 회전 후 왼쪽으로 옴
            else logicalNeighbors.distRight = 0;             // 원래 왼쪽에 있던 책등이 회전 후 오른쪽으로 옴
        } else {
            if (isLeftPage) logicalNeighbors.distRight = 0;  // 책등이 오른쪽
            else logicalNeighbors.distLeft = 0;              // 책등이 왼쪽
        }
    }

    // [NEW] fullBleedMode 시 종이 끝 방향 도련 강제 제거
    if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
        const isLeftPage = c % 2 === 0;
        if (isRotated) {
            if (isLeftPage) logicalNeighbors.distRight = 0; // 회전된 왼쪽 페이지의 '원래 왼쪽(종이 끝)'은 이제 오른쪽
            else logicalNeighbors.distLeft = 0; // 회전된 오른쪽 페이지의 '원래 오른쪽(종이 끝)'은 이제 왼쪽
        } else {
            if (isLeftPage) logicalNeighbors.distLeft = 0; // 종이 왼쪽 끝
            else logicalNeighbors.distRight = 0; // 종이 오른쪽 끝
        }
    }

    const bleedClipBox = calculateBleedClipBox(
        trimBox,
        bleed,
        logicalNeighbors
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
        x: trimBox.x + (trimWidth - actualTargetW) / 2,
        y: trimBox.y + (trimHeight - actualTargetH) / 2,
        width: actualTargetW,
        height: actualTargetH
    };

    return {
        gridBox,
        trimBox,
        bleedClipBox,
        contentBox,
        cropMarkFlags,
        isRotated,
        centerMarkX,
        originalSize: pageSize
    };
};
