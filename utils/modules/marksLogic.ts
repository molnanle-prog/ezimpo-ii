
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
        mode: ImpositionMode;
        cropMarkOffset: number;
        markLen: number;
        neighbors: { distLeft: number | null; distRight: number | null; distTop: number | null; distBottom: number | null };
        fullBleedMode?: boolean;
    },
    isShiftMode?: boolean
) => {
    const { rows, cols, mode, cropMarkOffset, markLen, neighbors, fullBleedMode } = context;
    const isSpreadMode = mode === ImpositionMode.SaddleStitch || mode === ImpositionMode.PerfectBinding;
    
    // [UNIVERSAL SAFETY THRESHOLD]
    // 재단선이 이웃 판형의 인쇄 영역(Trim Box) 안으로 파고드는 것을 방지하기 위한 임계값.
    // 오프셋 + 재단선 길이보다 간격이 좁으면 표시하지 않습니다.
    const threshold = cropMarkOffset + markLen + 0.5; // 0.5mm 안전 마진

    // 1. 기본 노출 여부 (에지(Edge)이거나 간격이 충분할 때만 노출)
    let sT = r === 0 || (neighbors.distTop !== null && neighbors.distTop > threshold);
    let sB = r === rows - 1 || (neighbors.distBottom !== null && neighbors.distBottom > threshold);
    let sL = c === 0 || (neighbors.distLeft !== null && neighbors.distLeft > threshold);
    let sR = c === cols - 1 || (neighbors.distRight !== null && neighbors.distRight > threshold);

    // 2. [모드별 특수 예외 처리 - 제본 접합부]
    if (isSpreadMode) {
        const isEvenCol = c % 2 === 0;
        if (mode === ImpositionMode.PerfectBinding && fullBleedMode) {
            // 풀블리드 모드: 제본쪽(안쪽) 재단선 완전 제거
            if (isEvenCol) { sR = false; } else { sL = false; }
        } else {
            // 일반 스프레드 모드: 접합부(Spine) 재단선 제어
            if (isEvenCol && c < cols - 1) { // 왼쪽 페이지의 오른쪽
                // Shift Mode(낱장 재단 형태)가 아닐 때는 접합부 재단선 항상 숨김 (One-cut 원칙)
                if (!isShiftMode) sR = false;
            } else if (!isEvenCol) { // 오른쪽 페이지의 왼쪽
                if (!isShiftMode) sL = false;
            }
        }
    }

    return { top: sT, bottom: sB, left: sL, right: sR };
};
