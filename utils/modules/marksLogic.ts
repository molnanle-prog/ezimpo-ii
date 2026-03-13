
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
    isRotated: boolean // 파라미터 유지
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
            // [NEW] 풀블리드 모드 전용 로직
            // 기본 설계: 안쪽(Inside)은 재단선 표시(재단용), 바깥쪽(Outside)은 숨김(종이 끝)
            // 하지만 페이지가 180도 회전(isRotated)되면 안쪽과 바깥쪽의 물리적 위치가 반전됩니다.
            if (isEvenCol) {
                // 왼쪽 페이지 -> 기본: 왼쪽(Outside) 숨김, 오른쪽(Inside) 표시
                sL = false;
                sR = true;
            } else {
                // 오른쪽 페이지 -> 기본: 왼쪽(Inside) 표시, 오른쪽(Outside) 숨김
                sL = true;
                sR = false;
            }
        } else {
            // 일반 스프레드 모드 (중앙 무재단 또는 제본 간격 존재)
            if (isEvenCol && c < cols - 1) { // 스프레드의 왼쪽 페이지인 경우
                sL = (c === 0) || (gutterHorizontal > safeDist);
                // 책등 간격(bindingGutter)이 충분하면 표시, 아니면 숨김
                sR = bindingGutter > safeDist;
            } else if (!isEvenCol) { // 스프레드의 오른쪽 페이지인 경우
                // 책등 간격(bindingGutter)이 충분하면 표시, 아니면 숨김
                sL = bindingGutter > safeDist;
                sR = (c === cols - 1) || (gutterHorizontal > safeDist);
            }
        }
        
    } else if (mode === ImpositionMode.CutAndStack) {
        // Cut & Stack 모드에서는 모든 가로 여백이 bindingGutter를 사용합니다.
        sL = c === 0 || bindingGutter > safeDist;
        sR = c === cols - 1 || bindingGutter > safeDist;
    }

    const { top, bottom, left, right } = { top: sT, bottom: sB, left: sL, right: sR };

    // [FIX] 만약 슬롯이 180도 회전(isRotated)된 상태라면, 재단선 플래그도 상하/좌우 반전되어야 합니다.
    // 이는 '책등' 방향이 회전으로 인해 반대로 바뀌었을 때 재단선 숨김 로직을 정확하게 유지하기 위함입니다.
    if (isRotated) {
        return {
            top: bottom,
            bottom: top,
            left: right,
            right: left
        };
    }

    return { top, bottom, left, right };
};
