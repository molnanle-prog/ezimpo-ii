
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
// [VERSION 3.6.6-FINAL-GOLDEN]
// 가로 문서는 어떤 상황에서도 1.0 배율을 강제하여 축소를 원천 방지합니다.
export const calculateContentScale = (params: ScalingParams): number => {
    const { settings, pageWidth, pageHeight, slotWidth, slotHeight, isMixedOrientation } = params;

    // [REVERT] 가로 문서는 자동 회전이 켜져 있을 때만 1.0 배율을 보장합니다.
    // 자동 회전이 꺼져 있다면, 사용자의 의도에 따라 슬롯에 맞춰 축소(Fit)될 수 있어야 합니다.
    const rawW = settings.originalSize?.width || pageWidth;
    const rawH = settings.originalSize?.height || pageHeight;
    const isReallyLandscape = rawW > (rawH + 0.1);

    if (isReallyLandscape && settings.enableAutoRotate) {
        return 1.0;
    }

    // 2. [CORE] 자동 축소 트리거 조건 확인
    const isPerfectBinding = settings.mode === ImpositionMode.PerfectBinding;
    const isSaddleStitch = settings.mode === ImpositionMode.SaddleStitch;
    const isAutoRotateOff = !settings.enableAutoRotate;

    // [REFINED] 가로 문서이고 자동 회전이 꺼져 있다면, 제본 모드(Perfect/Saddle)에서 항상 슬롯에 맞춰 축소합니다.
    // 또한 가로 문서가 아니더라도 이미지가 슬롯보다 큰 경우(Oversized) 축소를 트리거하여 잘림을 방지합니다.
    const isOversized = (pageWidth > slotWidth + 0.1) || (pageHeight > slotHeight + 0.1);
    const shouldTriggerAutoShrink = (isReallyLandscape && isAutoRotateOff && (isPerfectBinding || isSaddleStitch)) || isOversized;

    if (shouldTriggerAutoShrink) {
        // [SAFETY] 분모가 0이 되는 것을 방지
        const safePW = Math.max(0.1, pageWidth);
        const safePH = Math.max(0.1, pageHeight);

        // [Behavior] 슬롯 가로/세로 중 더 많이 줄어야 하는 쪽에 맞춰 축소 비율 결정
        const scaleW = slotWidth / safePW;
        const scaleH = slotHeight / safePH;
        
        const finalScale = Math.min(scaleW, scaleH, 1.0);
        return Number.isFinite(finalScale) ? finalScale : 1.0;
    }

    // 3. 조건이 맞지 않으면 100% 크기(1.0) 유지 (넘치면 잘림)
    return 1.0;
};

