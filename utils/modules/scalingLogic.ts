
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

    // 1. 사용자가 직접 스케일을 정의한 경우 해당 값 우선 적용
    if (settings.isContentScaleUserDefined) {
        return 1.0; 
    }

    // [STRICT] 가로 문서는 항상 세로 판형(Swapped)을 기준으로 조판되므로 1.0 배율을 강제하여 축소를 방지합니다. (Golden State)
    const isPageLandscape = pageWidth > (pageHeight + 0.1);
    if (isPageLandscape) {
        return 1.0;
    }

    // 2. [CORE] 자동 축소 트리거 조건 확인
    const isPerfectBinding = settings.mode === ImpositionMode.PerfectBinding;
    const isSaddleStitch = settings.mode === ImpositionMode.SaddleStitch;
    const isTwoPage = settings.twoPageLayoutMode;
    const isAutoRotateOff = !settings.enableAutoRotate;

    // [SAFETY] 무선제본/중철 책자 모드가 아니거나 마주보기가 꺼져 있으면 절대 자동 축소하지 않음 (100% 원본 유지)
    if ((!isPerfectBinding && !isSaddleStitch) || !isTwoPage) {
        return 1.0;
    }

    const shouldTriggerAutoShrink = isMixedOrientation && isAutoRotateOff && isPerfectBinding && isTwoPage;

    if (shouldTriggerAutoShrink) {
        // [SAFETY] 분모가 0이 되는 것을 방지
        const safePW = Math.max(0.1, pageWidth);
        const safePH = Math.max(0.1, pageHeight);

        // [Behavior] 가로 문서를 세로 문서 폭에 맞춰 축소
        const scaleW = slotWidth / safePW;
        const scaleH = slotHeight / safePH;
        
        const finalScale = Math.min(scaleW, scaleH, 1.0);
        return Number.isFinite(finalScale) ? finalScale : 1.0;
    }

    // 3. 조건이 맞지 않으면 100% 크기(1.0) 유지 (넘치면 잘림)
    return 1.0;
};
