/**
 * 슬롯의 도련 허용 영역(Bleed Clip Box)을 계산합니다.
 * 이웃한 슬롯과의 물리적 거리를 기반으로 정확히 중간 지점(50%)에서 클리핑합니다.
 */
export const calculateBleedClipBox = (
    trimBox: { x: number; y: number; width: number; height: number },
    bleed: number,
    neighbors: {
        distLeft: number | null;   // 좌측 이웃과의 거리 (음수면 겹침)
        distRight: number | null;  // 우측 이웃과의 거리
        distTop: number | null;    // 상단 이웃과의 거리
        distBottom: number | null; // 하단 이웃과의 거리
    }
) => {
    // 1. 기본: 모든 방향으로 도련(Bleed)만큼 확장 (최대 허용 범위)
    let cLeft = trimBox.x - bleed;
    let cRight = trimBox.x + trimBox.width + bleed;
    let cTop = trimBox.y - bleed;
    let cBot = trimBox.y + trimBox.height + bleed;

    const EPSILON = 0.001; // 부동소수점 오차 보정

    // 2. 이웃 간섭 체크 및 클리핑
    // dist가 음수(겹침)이거나 0(맞닿음)일 때, 정확히 중간 지점을 경계로 삼습니다.
    
    // [좌측 이웃]
    if (neighbors.distLeft !== null) {
        // limit: 거리의 절반 (음수면 안쪽으로, 양수면 바깥쪽으로)
        const limit = neighbors.distLeft / 2; 
        const boundary = trimBox.x - limit;
        // boundary가 cLeft보다 안쪽(더 큰 값)이라면 boundary를 따름
        // 예: 맞닿음(0) -> boundary = x -> cLeft = x (도련 제거)
        // 예: 겹침(-2) -> boundary = x+1 -> cLeft = x+1 (겹침 1mm 제거)
        cLeft = Math.max(cLeft, boundary - EPSILON);
    }

    // [우측 이웃]
    if (neighbors.distRight !== null) {
        const limit = neighbors.distRight / 2;
        const boundary = trimBox.x + trimBox.width + limit;
        cRight = Math.min(cRight, boundary + EPSILON);
    }

    // [상단 이웃]
    if (neighbors.distTop !== null) {
        const limit = neighbors.distTop / 2;
        const boundary = trimBox.y - limit;
        cTop = Math.max(cTop, boundary - EPSILON);
    }

    // [하단 이웃]
    if (neighbors.distBottom !== null) {
        const limit = neighbors.distBottom / 2;
        const boundary = trimBox.y + trimBox.height + limit;
        cBot = Math.min(cBot, boundary + EPSILON);
    }

    // 유효성 검사 (너비/높이가 0보다 작아지지 않도록 최소값 보장)
    const finalWidth = Math.max(0.1, cRight - cLeft);
    const finalHeight = Math.max(0.1, cBot - cTop);

    return {
        x: cLeft,
        y: cTop,
        width: finalWidth,
        height: finalHeight
    };
};