
import { JobSettings, ImpositionMode } from '../types';
import { calculateBaseLayout } from './modules/layout';

/**
 * 설정과 페이지 수를 기반으로 총 필요한 시트 수를 계산하는 순수 함수입니다.
 * @param settings 현재 조판 설정
 * @param pageCount 계산의 기준이 되는 원본 페이지 수 (파일 미로드 시 0)
 */
export const calculateTotalSheets = (settings: JobSettings, pageCount: number): number => {
    const layout = calculateBaseLayout(settings);
    const itemsPerSheet = settings.autoFlow ? layout.rows * layout.cols : settings.rows * settings.cols;

    // 2P 모드일 경우 논리적 페이지 수는 절반으로 계산
    const logicalTotalPages = settings.twoPageLayoutMode ? Math.ceil(pageCount / 2) : pageCount;

    let contentSheets = 1;

    // 1. 순수 컨텐츠 조판에 필요한 시트 수 계산
    if (pageCount > 0 && itemsPerSheet > 0) {
        if (settings.mode === ImpositionMode.NUp) {
            // [N-Up Logic]
            // 단면: 페이지들을 순서대로 채움. (Total / ItemsPerSheet)
            // 양면: 페이지들을 앞/뒤로 채움. (Total / (ItemsPerSheet * 2))
            const pagesPerSheet = settings.doubleSided ? itemsPerSheet * 2 : itemsPerSheet;
            contentSheets = Math.ceil(logicalTotalPages / pagesPerSheet);

        } else if (settings.mode === ImpositionMode.SaddleStitch) {
            const paddedPages = Math.ceil(logicalTotalPages / 4) * 4;
            const spreadsPerSheet = Math.floor(itemsPerSheet / 2);
            // [FIX] 복제(Copy) 모드일 경우 시트당 1개의 고유 스프레드만 소모하므로 계산식 조정
            const effectiveSpreads = settings.saddleStitchCopy ? 1 : spreadsPerSheet;
            contentSheets = effectiveSpreads > 0 ? Math.ceil(Math.ceil(paddedPages / 4) / effectiveSpreads) * 2 : 1;

        } else if (settings.mode === ImpositionMode.StepAndRepeat && settings.numbering?.enabled) {
            const totalItems = (settings.numbering?.endNumber || 0) - (settings.numbering?.startNumber || 0) + 1;
            const surfacesNeeded = Math.ceil(totalItems / itemsPerSheet);
            contentSheets = settings.numbering?.doubleSided ? surfacesNeeded * 2 : surfacesNeeded;

        } else if (settings.mode === ImpositionMode.StepAndRepeat && !settings.numbering?.enabled) {
            // [EXPANDED] 일반 판배열 모드에서 모든 페이지를 볼 수 있도록 시트 수 제한 해제
            contentSheets = settings.doubleSided ? Math.ceil(logicalTotalPages / 2) * 2 : logicalTotalPages;

        } else if (settings.mode === ImpositionMode.CutAndStack) {
            const isDouble = settings.doubleSided || (settings.numbering?.enabled && settings.numbering?.doubleSided);
            const paddedTotal = isDouble ? Math.ceil(logicalTotalPages / 4) * 4 : logicalTotalPages;

            if (isDouble) {
                const totalLeaves = Math.ceil(paddedTotal / (itemsPerSheet * 2));
                contentSheets = totalLeaves * 2;
            } else {
                contentSheets = Math.ceil(paddedTotal / itemsPerSheet);
            }
        } else {
            if (settings.doubleSided && settings.mode !== ImpositionMode.PerfectBinding) {
                contentSheets = Math.ceil(logicalTotalPages / 2) * 2;
            } else {
                contentSheets = logicalTotalPages || 1;
            }
        }
    }

    // 2. 면지(빈 시트) 추가
    let frontSheetsToAdd = 0;
    let backSheetsToAdd = 0;

    if (settings.blankPageConfig?.enabled) {
        const isDoubleSidedJob = settings.doubleSided ||
            settings.mode === ImpositionMode.SaddleStitch ||
            (settings.mode === ImpositionMode.StepAndRepeat && settings.numbering?.enabled && settings.numbering.doubleSided);

        const multiplier = isDoubleSidedJob ? 2 : 1;

        frontSheetsToAdd = (settings.blankPageConfig.frontCount || 0) * multiplier;
        backSheetsToAdd = (settings.blankPageConfig.backCount || 0) * multiplier;
    }

    return Math.max(1, contentSheets) + frontSheetsToAdd + backSheetsToAdd;
};
