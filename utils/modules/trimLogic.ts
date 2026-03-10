
/**
 * 슬롯의 물리적 재단 영역(Trim Box)을 계산합니다. (Creep 보정 포함)
 */
export const calculateTrimBox = (
    gridBox: { x: number; y: number; width: number; height: number },
    currentCreep: number,
    isEvenCol: boolean
) => {
    // 짝수 열(왼쪽 페이지)은 오른쪽으로, 홀수 열(오른쪽 페이지)은 왼쪽으로 이동하여 제본 밀림 보정
    const creepX = isEvenCol ? currentCreep : -currentCreep;
    return {
        ...gridBox,
        x: gridBox.x + creepX
    };
};
