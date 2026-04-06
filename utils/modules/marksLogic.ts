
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
    
    // [EZIMPO STANDARD] 더블 오프셋 보호 (Double-Offset Safety)
    // 렌더링 단계뿐만 아니라 데이터 레벨(Flags)에서도 침범 구역은 비활성화합니다.
    const safeZone = 0.05; // 최소 0.05mm 여유
    
    // 인접 판형이 있는 경우, 가용 공간(Gutter - Offset * 2)이 안전 존보다 커야 표시함
    let sT = r === 0 || (neighbors.distTop !== null && neighbors.distTop - (cropMarkOffset * 2) > safeZone);
    let sB = r === rows - 1 || (neighbors.distBottom !== null && neighbors.distBottom - (cropMarkOffset * 2) > safeZone);
    let sL = c === 0 || (neighbors.distLeft !== null && neighbors.distLeft - (cropMarkOffset * 2) > safeZone);
    let sR = c === cols - 1 || (neighbors.distRight !== null && neighbors.distRight - (cropMarkOffset * 2) > safeZone);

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
