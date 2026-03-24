
import { ImpositionMode } from '../../types';

/**
 * 슬롯의 각 방향별 재단선 표시 여부를 결정합니다.
 */
export const calculateCropMarkFlags = (
    r: number,
    c: number,
    context: {
        rows: number;
        cols: number;
        gutterVertical: number;
        safeDist: number;
        isBackSide: boolean;
        mode: ImpositionMode;
        bindingGutter: number;
        gutterHorizontal: number;
        fullBleedMode?: boolean; // [NEW] Added
    },
    isRotated: boolean, // 파라미터 유지
    isShiftMode?: boolean // [NEW] Shift Mode 여부 (PB/CS에서 #1 회전 OFF)
) => {
    const { rows, cols, gutterVertical, safeDist, mode, bindingGutter, gutterHorizontal, fullBleedMode } = context;
    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;
    
    let sT = r === 0 || gutterVertical > safeDist;
    let sB = r === rows - 1 || gutterVertical > safeDist;
    
    // 기본 표시 조건
    let sL = c === 0 || gutterHorizontal > safeDist;
    let sR = c === cols - 1 || gutterHorizontal > safeDist;

    if (isSpreadMode) {
        const isEvenCol = c % 2 === 0;

        if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
            if (isEvenCol) {
                sL = false;
                sR = true;
            } else {
                sL = true;
                sR = false;
            }
        } else {
            // 일반 스프레드 모드 (중앙 무재단 또는 제본 간격 존재)
            const gap = bindingGutter || 0;
            if (isEvenCol && c < cols - 1) { // 스프레드의 왼쪽 페이지인 경우
                sL = (c === 0) || (gutterHorizontal > safeDist);
                // [MOD] Shift Mode이고 간격이 있으면 개별 재단선 표시 (Two-cut)
                // 일반 모드에서는 gap이 아무리 커도 One-cut을 위해 숨김 (CenterMark가 대신함)
                sR = isShiftMode ? (gap > 0.1) : false;
            } else if (!isEvenCol) { // 스프레드의 오른쪽 페이지인 경우
                // [MOD] 위와 동일한 논리 적용
                sL = isShiftMode ? (gap > 0.1) : false;
                sR = (c === cols - 1) || (gutterHorizontal > safeDist);
            }
        }
        
    } else if (mode === ImpositionMode.CutAndStack) {
        // Cut & Stack 모드에서도 Shift Mode일 때 간격이 있으면 개별 표시
        sL = c === 0 || (isShiftMode ? (bindingGutter > 0.1) : (bindingGutter > safeDist));
        sR = c === cols - 1 || (isShiftMode ? (bindingGutter > 0.1) : (bindingGutter > safeDist));
    }

    const { top, bottom, left, right } = { top: sT, bottom: sB, left: sL, right: sR };

    return { top, bottom, left, right };
};
