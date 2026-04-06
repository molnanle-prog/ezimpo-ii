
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
        // 뒷면 반복/별도 파일인 경우 물리 시트 당 앞면 슬롯만큼만 소모함
        const isDualDoc = !!settings.backFilePath || !!settings.repeatBackPage;
        const pagesPerSheetUnit = (doubleSided && !isDualDoc) ? itemsPerSide * 2 : itemsPerSide;

        // Current Physical Sheet Index (0-based)
        // If double sided, currentSheet 1=Front, 2=Back -> both are part of Physical Sheet 0
        const physicalSheetIdx = doubleSided ? Math.floor((currentSheet - 1) / 2) : (currentSheet - 1);

        // Is this the back side of a double-sided sheet?
        const isBack = doubleSided && (currentSheet % 2 === 0);

        // Base page index for this physical sheet
        const basePageIndex = physicalSheetIdx * pagesPerSheetUnit;

        // Total Physical Sheets Needed
        const totalPhysicalSheets = calculateTotalSheets(settings, sourcePageCount);

        // [Dual-Doc / Repeat-Back Logic Integration]
        const hasBackFile = !!settings.backFilePath && (settings.backSourcePageCount || 0) > 0;
        const bPageCount = settings.backSourcePageCount || 0;

        for (let i = 0; i < itemsPerSheet; i++) {
            let logicalIndex = i;

            // 1. 내부 인덱스 계산 (Stack/Reverse)
            if (nUpStackOrder) {
                const r = Math.floor(i / cols);
                const c = i % cols;
                logicalIndex = c * rows + r;
            }
            if (nUpReverseOrder) {
                logicalIndex = (itemsPerSide - 1) - logicalIndex;
            }

            // 2. 물리적 위치 기반의 절대 선형 인덱스 (0-based)
            // 적재순 배열(Stack Order)일 경우: 각 슬롯이 시트를 관통하며 쌓임
            // 일반 배열일 경우: 시트 내 슬롯을 채우고 다음 시트로 넘어감
            let absoluteIndex = 0;
            if (nUpStackOrder) {
                 // [FIX] 물리 시트 당 1, 5, 9... 식의 건너뛰기를 위해서는 "총 물리 시트 수"가 멀티플라이어가 되어야 함
                 const realPhysicalSheets = (doubleSided && !isDualDoc) ? Math.floor(totalPhysicalSheets / 2) : (doubleSided ? Math.round(totalPhysicalSheets / 2) : totalPhysicalSheets);
                 absoluteIndex = (logicalIndex * realPhysicalSheets) + physicalSheetIdx;
            } else {
                 // 일반 배열은 "물리 시트 단위 소비량"만큼 건너뜀
                 absoluteIndex = (physicalSheetIdx * pagesPerSheetUnit) + logicalIndex;
            }

            let pNum: number | null = 0;

            if (hasBackFile) {
                // [CASE A] 앞면 파일 + 뒷면 파일 분리 모드
                if (!isBack) {
                    pNum = absoluteIndex + 1;
                } else {
                    // 뒷면은 뒷면 파일에서 사이클링 (M:N)
                    pNum = (absoluteIndex % bPageCount) + 1;
                }
            } else if (settings.repeatBackPage) {
                // [CASE B] 단일 파일 내 뒷면 고정 반복 모드
                if (!isBack) {
                    pNum = absoluteIndex + 1;
                } else {
                    // 뒷면은 무조건 원본의 마지막 페이지 고정
                    pNum = sourcePageCount; 
                }
            } else {
                // [CASE C] 표준 순차 조판 (1:1 페어링)
                if (!doubleSided) {
                    pNum = absoluteIndex + 1;
                } else {
                    if (!isBack) {
                        pNum = (absoluteIndex * 2) + 1;
                    } else {
                        pNum = (absoluteIndex * 2) + 2;
                    }
                }
            }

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
