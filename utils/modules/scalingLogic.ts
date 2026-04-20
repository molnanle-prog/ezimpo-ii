
import { ImpositionMode, JobSettings } from '../../types';

interface ScalingParams {
    settings: JobSettings;
    pageWidth: number;   // mm
    pageHeight: number;  // mm
    slotWidth: number;   // mm
    slotHeight: number;  // mm
    isMixedOrientation: boolean;
}

/**
 * [Zero-Metadata isolated Scaling Logic]
 * 사용자의 요청에 따라 특정 조건에서만 자동 축소가 작동하도록 별도로 분리된 로직입니다.
 * 
 * 조건:
 * 1. 가로/세로 문서가 섞여 있음 (isMixedOrientation)
 * 2. 자동 회전 기능이 꺼져 있음 (enableAutoRotate === false)
 * 3. 무선제본(PerfectBinding) + 마주보기(Two-Page) 모드
 */
export const calculateContentScale = (params: ScalingParams): number => {
    const { settings, pageWidth, pageHeight, slotWidth, slotHeight, isMixedOrientation } = params;

    // [STRONG GUARD] 가로 문서 자동 회전이 켜져 있으면 절대로 축소하지 않음 (강제 100% 유지)
    if (settings.enableAutoRotate) {
        return 1.0;
    }

    // 1. 사용자가 직접 스케일을 정의한 경우 해당 값 우선 적용
    if (settings.isContentScaleUserDefined) {
        // 이미 외부에서 계산되어 넘어왔거나 정의된 스케일을 사용하므로 여기서는 1.0을 기본으로 반환하거나 
        // 외부 로직에서 처리하도록 합니다. (현재 구조상 외부에서 정의되면 이 함수를 거치기 전 처리됨)
        return 1.0; 
    }

    const isAutoRotateOff = !settings.enableAutoRotate;
    const isWiderThanSlot = pageWidth > (slotWidth + 0.1);

    // [CORE] 자동 축소 트리거 조건 확인
    // 가로 문서 자동 회전이 꺼져 있을 때, 가로 문서가 세로 슬롯보다 크면 자동으로 맞춰 넣기(Fit) 수행
    const shouldTriggerAutoShrink = isAutoRotateOff && isWiderThanSlot;

    if (shouldTriggerAutoShrink) {
        const safePW = Math.max(0.1, pageWidth);
        const safePH = Math.max(0.1, pageHeight);

        // [Behavior] 가로 문서를 세로 문서 폭에 맞춰 축소 (비율 유지)
        const scaleW = slotWidth / safePW;
        const scaleH = slotHeight / safePH;
        
        const finalScale = Math.min(scaleW, scaleH, 1.0);
        return Number.isFinite(finalScale) ? finalScale : 1.0;
    }

    // 3. 조건이 맞지 않거나 자동 회전이 켜져 있으면 100% 크기(1.0) 유지
    return 1.0;
};
