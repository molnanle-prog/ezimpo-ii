
import { JobSettings, ImpositionMode, UIState } from '../../types';
import { calculateTotalSheets } from '../sheetCalc';

export const getSheetPageNumbers = (settings: JobSettings & UIState): (number | null)[] => {
    const { mode, totalPageCount, currentSheet, rows, cols, doubleSided, sourcePageCount = 1, numbering, nUpStackOrder, nUpReverseOrder } = settings;

    if (rows < 1 || cols < 1) return [];

    const itemsPerSheet = rows * cols;
    const isCurrentSheetBack = currentSheet % 2 === 0;

    // N-Up Logic
    if (mode === ImpositionMode.NUp) {
        const pageNumbers: (number | null)[] = new Array(itemsPerSheet).fill(null);

        // Items per single side
        const itemsPerSide = itemsPerSheet;
        // How many source pages are consumed per physical sheet unit (Front+Back or just Front)
        const pagesPerSheetUnit = doubleSided ? itemsPerSide * 2 : itemsPerSide;

        // Current Physical Sheet Index (0-based)
        // If double sided, currentSheet 1=Front, 2=Back -> both are part of Physical Sheet 0
        const physicalSheetIdx = doubleSided ? Math.floor((currentSheet - 1) / 2) : (currentSheet - 1);

        // Is this the back side of a double-sided sheet?
        const isBack = doubleSided && (currentSheet % 2 === 0);

        // Base page index for this physical sheet
        const basePageIndex = physicalSheetIdx * pagesPerSheetUnit;

        // Total Physical Sheets Needed
        const totalPhysicalSheets = calculateTotalSheets(settings, sourcePageCount);

        for (let i = 0; i < itemsPerSheet; i++) {
            let logicalIndex = i;

            // 1. Stack Order (Vertical Flow)
            if (nUpStackOrder) {
                const r = Math.floor(i / cols);
                const c = i % cols;
                // Transpose index within the sheet layout
                logicalIndex = c * rows + r;
            }

            // 2. Reverse Order (Invert sequence on the page)
            if (nUpReverseOrder) {
                logicalIndex = (itemsPerSide - 1) - logicalIndex;
            }

            // 3. Determine actual Source Page Number
            let pNum = 0;
            if (nUpStackOrder) {
                // [FIX] True Cut & Stack across sheets
                // Each slot position forms a vertical stack through the sheets.
                // Page jumps by totalPhysicalSheets for each slot index.
                if (!doubleSided) {
                    pNum = (logicalIndex * totalPhysicalSheets) + physicalSheetIdx + 1;
                } else {
                    // Double Sided: 
                    // logicalIndex 0: Page 1 (Front), Page 2 (Back)
                    // logicalIndex 1: Page (1 + 2*totalSheets), Page (2 + 2*totalSheets)
                    // etc.
                    if (!isBack) {
                        pNum = (logicalIndex * totalPhysicalSheets * 2) + (physicalSheetIdx * 2) + 1;
                    } else {
                        pNum = (logicalIndex * totalPhysicalSheets * 2) + (physicalSheetIdx * 2) + 2;
                    }
                }
            } else {
                // Original Sequential Flow
                if (!doubleSided) {
                    pNum = basePageIndex + logicalIndex + 1;
                } else {
                    if (!isBack) {
                        pNum = basePageIndex + (logicalIndex * 2) + 1;
                    } else {
                        pNum = basePageIndex + (logicalIndex * 2) + 2;
                    }
                }
            }

            // [FIX] 유효 범위 체크를 여기서 하지 않고 그대로 반환하여, 호출자(impositionCalc)가 Blank 처리하도록 함
            pageNumbers[i] = pNum;
        }

        // Mirror back side for alignment (standard geometric flip)
        // Back side slots are physically mirrored (Left<->Right)
        if (doubleSided && isBack) {
            const mirrored: (number | null)[] = [];
            for (let r = 0; r < rows; r++) {
                const rowStart = r * cols;
                const rowItems = pageNumbers.slice(rowStart, rowStart + cols);
                mirrored.push(...rowItems.reverse());
            }
            return mirrored;
        }

        return pageNumbers;
    }

    // --- Legacy Modes Logic Below ---

    const isEffectivelyDouble = doubleSided || (numbering?.enabled && numbering.doubleSided);

    if (mode === ImpositionMode.SaddleStitch) {
        const pageNumbers: (number | null)[] = new Array(itemsPerSheet).fill(null);
        if (itemsPerSheet < 2 || itemsPerSheet % 2 !== 0) return pageNumbers;

        const paddedTotalPages = Math.ceil(totalPageCount / 4) * 4;
        const spreadsPerSheet = itemsPerSheet / 2;

        // [NEW] 복제 기능: 한 시트 내에서 동일한 스프레드를 여러 개 배치하도록 처리
        const isDuplicated = !!settings.saddleStitchCopy;
        const effectiveSpreadsPerSheet = isDuplicated ? 1 : spreadsPerSheet;

        const signatureIndex = Math.floor((currentSheet - 1) / 2);
        const isBackOfSignature = (currentSheet % 2 === 0);

        for (let i = 0; i < spreadsPerSheet; i++) {
            // 복제 모드인 경우 내부 인덱스를 0으로 고정하여 같은 스프레드 번호를 가져옴
            const internalSpreadIdx = isDuplicated ? 0 : i;
            const lowPageBase = 2 * (signatureIndex * effectiveSpreadsPerSheet + internalSpreadIdx);
            const highPageBase = paddedTotalPages - 1 - lowPageBase;
            const p1 = isBackOfSignature ? lowPageBase + 2 : highPageBase + 1;
            const p2 = isBackOfSignature ? highPageBase : lowPageBase + 1;

            pageNumbers[i * 2] = (p1 > 0) ? p1 : null;
            pageNumbers[i * 2 + 1] = (p2 > 0) ? p2 : null;
        }
        return pageNumbers;
    }

    const pageNumbers: (number | null)[] = new Array(itemsPerSheet).fill(null);

    for (let i = 0; i < itemsPerSheet; i++) {
        let pageNum: number | null = null;
        switch (mode) {
            case ImpositionMode.StepAndRepeat:
                if (numbering?.enabled) {
                    if (isEffectivelyDouble) {
                        pageNum = isCurrentSheetBack ? 2 : 1;
                    } else {
                        pageNum = 1;
                    }
                } else {
                    if (isEffectivelyDouble) {
                        const physicalSheetIndex = Math.floor((currentSheet - 1) / 2);
                        const frontPage = physicalSheetIndex * 2 + 1;
                        const backPage = physicalSheetIndex * 2 + 2;
                        pageNum = isCurrentSheetBack ? backPage : frontPage;
                    } else {
                        pageNum = currentSheet;
                    }
                }
                break;
            case ImpositionMode.PerfectBinding:
                pageNum = currentSheet;
                break;
            case ImpositionMode.CutAndStack:
                const sheetCountForStack = calculateTotalSheets({ ...settings, blankPageConfig: { enabled: false, frontCount: 0, backCount: 0 } }, settings.sourcePageCount);
                const r = Math.floor(i / cols), c = i % cols;
                const stackIndex = c * rows + r;
                pageNum = currentSheet + (stackIndex * sheetCountForStack);
                break;
        }

        // [FIX] 여기서 null 처리를 하지 않고 숫자를 그대로 반환 (범위 초과 시 impositionCalc에서 virtualPageNumber로 처리)
        pageNumbers[i] = pageNum;
    }

    if (isEffectivelyDouble && isCurrentSheetBack) {
        const mirrored: (number | null)[] = [];
        for (let r = 0; r < rows; r++) {
            const rowStart = r * cols;
            const rowItems = pageNumbers.slice(rowStart, rowStart + cols);
            mirrored.push(...rowItems.reverse());
        }
        return mirrored;
    }
    return pageNumbers;
};
