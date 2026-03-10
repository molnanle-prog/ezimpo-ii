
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
            // 외곽(종이 끝)은 재단선 숨김, 안쪽(책등)은 무조건 표시
            if (isEvenCol) {
                // 왼쪽 페이지: 왼쪽(외곽) 숨김, 오른쪽(책등) 표시
                sL = false;
                sR = true;
            } else {
                // 오른쪽 페이지: 왼쪽(책등) 표시, 오른쪽(외곽) 숨김
                sL = true;
                sR = false;
            }
        } else {
            // 기존 모드 (스프레드)
            if (isEvenCol && c < cols - 1) { // 스프레드의 왼쪽 페이지인 경우
                sL = (c === 0) || (gutterHorizontal > safeDist);
                sR = false; // 안쪽(오른쪽) 재단선 표시 안함 (중앙 마크가 대신함)
            } else if (!isEvenCol) { // 스프레드의 오른쪽 페이지인 경우
                sL = false; // 안쪽(왼쪽) 재단선 표시 안함
                sR = (c === cols - 1) || (gutterHorizontal > safeDist);
            }
        }
        
    } else if (mode === ImpositionMode.CutAndStack) {
        // Cut & Stack 모드에서는 모든 가로 여백이 bindingGutter를 사용합니다.
        sL = c === 0 || bindingGutter > safeDist;
        sR = c === cols - 1 || bindingGutter > safeDist;
    }

    return { top: sT, bottom: sB, left: sL, right: sR };
};
