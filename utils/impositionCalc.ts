
import { JobSettings, ImpositionMode, SheetLayout, SlotLayout, UIState } from '../types';
import { calculateSheetContext, getSlotGeometry } from './modules/layout';
import { getSheetPageNumbers } from './modules/pageNumbering';
import { getSheetNumberingValues } from './modules/numbering';
import { calculate2pLayout } from './modules/2pLayout';
import { calculateFinalRotation } from './modules/rotationLogic';

export const parsePageRange = (input: string): Set<number> => {
    const pages = new Set<number>();
    if (!input) return pages;
    const parts = input.split(',');
    for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        if (trimmed.includes('-')) {
            const [startStr, endStr] = trimmed.split('-').map(s => s.trim());
            const start = parseInt(startStr, 10);
            const end = parseInt(endStr, 10);
            if (!isNaN(start) && !isNaN(end)) {
                for (let i = Math.min(start, end); i <= Math.max(start, end); i++) pages.add(i);
            }
        } else {
            const num = parseInt(trimmed, 10);
            if (!isNaN(num)) pages.add(num);
        }
    }
    return pages;
};

export function generateSheetLayout(
    settings: JobSettings & UIState,
    pageDimensions?: Record<number, { width: number; height: number }>,
    isExportMode: boolean = false // [NEW] 내보내기 모드용 레이아웃 생성 여부
): SheetLayout {
    const isMixedOrientation = settings.isMixedOrientation || false; // 우선 settings에서 가져옴
    const { rotatePaper, currentSheet } = settings;
    const effectivePaperWidth = rotatePaper ? settings.paperHeight : settings.paperWidth;
    const effectivePaperHeight = rotatePaper ? settings.paperWidth : settings.paperHeight;

    const settingsWithRotation = {
        ...settings,
        paperWidth: effectivePaperWidth,
        paperHeight: effectivePaperHeight,
    };

    const context = calculateSheetContext(settingsWithRotation);
    const { rows, cols } = context;

    const effectiveSettings = { ...settingsWithRotation, rows, cols };

    const pageNumbers = getSheetPageNumbers(effectiveSettings);
    const numberingValues = getSheetNumberingValues(effectiveSettings);

    const slots: SlotLayout[] = [];

    // [REFINED] 논리적 총 페이지 수 계산
    const logicalTotalPages = settings.twoPageLayoutMode
        ? Math.ceil(settings.sourcePageCount / 2)
        : settings.sourcePageCount;

    // [NEW] Calculate logical offsetSheet for pagination logic
    const { mode } = settings;
    let offsetSheet = settings.currentSheet;
    if (settings.blankPageConfig?.enabled) {
        const isDoubleSidedJob = settings.doubleSided || mode === ImpositionMode.SaddleStitch ||
            (mode === ImpositionMode.StepAndRepeat && settings.numbering?.enabled && settings.numbering?.doubleSided);
        const multiplier = isDoubleSidedJob ? 2 : 1;
        const frontSheetsUI = (settings.blankPageConfig.frontCount || 0) * multiplier;
        offsetSheet = currentSheet - frontSheetsUI;
    }

    const itemsPerSheet = rows * cols;
    for (let idx = 0; idx < itemsPerSheet; idx++) {
        const r = Math.floor(idx / cols);
        const c = idx % cols;

        const rawPageNumber = pageNumbers[idx];

        let pageNumber: number | null = null;
        let virtualPageNumber: number | null = null;

        if (rawPageNumber !== null && rawPageNumber > 0) {
            const isAlwaysValidSR = settings.mode === ImpositionMode.StepAndRepeat && !settings.numbering?.enabled;

            if (isAlwaysValidSR) {
                pageNumber = (settings.sourcePageCount === 1) ? 1 : rawPageNumber;
            } else if (rawPageNumber <= logicalTotalPages) {
                pageNumber = rawPageNumber;
            } else {
                virtualPageNumber = rawPageNumber;
            }
        }

        // [Zero-Metadata Mixed Size Support]
        // 해당 슬롯에 들어갈 실제 페이지의 크기를 가져옵니다.
        const specificPageSize = (pageNumber && pageDimensions?.[pageNumber]) 
            ? pageDimensions[pageNumber] 
            : undefined;

        const geometry = getSlotGeometry(effectiveSettings, context, r, c, specificPageSize, {
            pageNumber,
            numberingValue: numberingValues[idx],
            offsetSheet
        }, isExportMode);
        const { 
            gridBox, trimBox, bleedClipBox, contentBox, cropMarkFlags, isRotated, 
            centerMarkX, scaleX, scaleY, originalSize, stampItems, isAutoRotated,
            distLeft, distRight, distTop, distBottom
        } = geometry;

        let twoPageLayout: SlotLayout['twoPageLayout'];
        if (settings.twoPageLayoutMode && pageNumber) {
            twoPageLayout = calculate2pLayout(effectiveSettings, pageNumber, trimBox, currentSheet, c, isRotated, isMixedOrientation, pageDimensions);
            if (!twoPageLayout || !twoPageLayout.slides || twoPageLayout.slides.length === 0) {
                pageNumber = null;
                virtualPageNumber = rawPageNumber;
                twoPageLayout = undefined;
            }
        }

        const isExplicitBlank = !!(settings.blankPageIndices && pageNumber && settings.blankPageIndices.includes(pageNumber));
        const isBlank = (!pageNumber && !twoPageLayout) || !settings.filePath || isExplicitBlank;

        slots.push({
            pageNumber,
            virtualPageNumber,
            isBlank,
            isBackDoc: (settings.doubleSided && (settings.currentSheet % 2 === 0) && !!settings.backFilePath),
            numberingValue: numberingValues[idx],
            rotation: geometry.rotation,
            layoutRotation: geometry.layoutRotation,
            isRotated,
            isAutoRotated,
            gridBox,
            trimBox,
            bleedClipBox,
            contentBox,
            twoPageLayout,
            cropMarkFlags,
            centerMarkX,
            scaleX,
            scaleY,
            originalSize,
            stampItems,
            // [NEW] 명시적 위치 및 거리 정보 주입 (내보내기 엔진 동기화)
            colIndex: c,
            rowIndex: r,
            totalCols: cols,
            totalRows: rows,
            distLeft,
            distRight,
            distTop,
            distBottom
        });
    }

    // 2. [강력한 보정] 충돌 감지 및 자동 절단 (Overlap Correction)
    // 두 슬롯의 재단선(TrimBox) 사이 거리를 구하고, 그 중간 지점을 "절대 넘을 수 없는 선"으로 설정합니다.
    const EPSILON = 0.05; // 0.05mm 여유를 두어 겹침을 방지

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const idx = (r * cols) + c;
            const currentSlot = slots[idx];

            // 오른쪽 이웃 확인
            if (c < cols - 1) {
                const rightIdx = (r * cols) + c + 1;
                const rightSlot = slots[rightIdx];

                const currentTrimRight = currentSlot.trimBox.x + currentSlot.trimBox.width;
                const rightTrimLeft = rightSlot.trimBox.x;

                // 중간 지점 (Midpoint)
                const midPoint = (currentTrimRight + rightTrimLeft) / 2;

                // 1. 왼쪽 슬롯(current)의 Bleed가 midPoint를 넘지 못하게 자름 (EPSILON 적용)
                const currentBleedRight = currentSlot.bleedClipBox.x + currentSlot.bleedClipBox.width;
                if (currentBleedRight > midPoint) {
                    currentSlot.bleedClipBox.width = Math.max(0.1, (midPoint - EPSILON) - currentSlot.bleedClipBox.x);
                }

                // 2. 오른쪽 슬롯(right)의 Bleed가 midPoint를 넘지 못하게 시작점 조정
                if (rightSlot.bleedClipBox.x < midPoint) {
                    const originalRight = rightSlot.bleedClipBox.x + rightSlot.bleedClipBox.width;
                    rightSlot.bleedClipBox.x = midPoint + EPSILON;
                    rightSlot.bleedClipBox.width = Math.max(0.1, originalRight - (midPoint + EPSILON));
                }
            }

            // 아래쪽 이웃 확인
            if (r < rows - 1) {
                const bottomIdx = ((r + 1) * cols) + c;
                const bottomSlot = slots[bottomIdx];

                const currentTrimBottom = currentSlot.trimBox.y + currentSlot.trimBox.height;
                const bottomTrimTop = bottomSlot.trimBox.y;

                const midPoint = (currentTrimBottom + bottomTrimTop) / 2;

                // 위쪽 슬롯(current)의 Bleed가 midPoint를 넘지 못하게 자름
                const currentBleedBottom = currentSlot.bleedClipBox.y + currentSlot.bleedClipBox.height;
                if (currentBleedBottom > midPoint) {
                    currentSlot.bleedClipBox.height = Math.max(0.1, (midPoint - EPSILON) - currentSlot.bleedClipBox.y);
                }

                // 아래쪽 슬롯(bottom)의 Bleed가 midPoint를 넘지 못하게 시작점 조정
                if (bottomSlot.bleedClipBox.y < midPoint) {
                    const originalBottom = bottomSlot.bleedClipBox.y + bottomSlot.bleedClipBox.height;
                    bottomSlot.bleedClipBox.y = midPoint + EPSILON;
                    bottomSlot.bleedClipBox.height = Math.max(0.1, originalBottom - (midPoint + EPSILON));
                }
            }
        }
    }

    return {
        sheetNum: currentSheet,
        paperWidth: effectivePaperWidth,
        paperHeight: effectivePaperHeight,
        slots,
        rows,
        cols
    };
}
