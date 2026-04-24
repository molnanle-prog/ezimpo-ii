
import { ImpositionMode, JobSettings } from '../../types';

interface ScalingParams {
    settings: JobSettings;
    pageWidth: number;   // mm
    pageHeight: number;  // mm
    slotWidth: number;   // mm
    slotHeight: number;  // mm
    isMixedOrientation: boolean;
    isAutoRotated?: boolean;
}

export const calculateContentScale = (params: ScalingParams): number => {
    const { isMixedOrientation, settings } = params;

    // [FINAL-LOCK] 재단선과 이미지 크기를 완벽하게 분리합니다.
    // '이미지 자동 축소' 옵션이 켜져 있고, 가로/세로 혼합 작업인 경우에만 예외적으로 축소를 허용합니다.
    if (settings.autoShrinkEnabled && isMixedOrientation) {
        return calculateStandardFit(params);
    }

    // [2] 그 외 모든 일반적인 상황 (재단 사이즈 조절 등)에서는 무조건 100% 원본 스케일을 유지합니다.
    // 이미지가 슬롯보다 크더라도 축소하지 않고 '재단(Crop)' 하는 것이 원칙입니다.
    return 1.0;
};

/**
 * 표준 슬롯 맞춤 로직 (유일하게 남겨둔 축소 지점)
 */
const calculateStandardFit = (params: ScalingParams): number => {
    const { pageWidth, pageHeight, slotWidth, slotHeight } = params;

    const isOversized = (pageWidth > slotWidth + 0.1) || (pageHeight > slotHeight + 0.1);
    
    if (isOversized) {
        const safePW = Math.max(0.1, pageWidth);
        const safePH = Math.max(0.1, pageHeight);

        const scaleW = slotWidth / safePW;
        const scaleH = slotHeight / safePH;
        
        const finalScale = Math.min(scaleW, scaleH, 1.0);
        return Number.isFinite(finalScale) ? finalScale : 1.0;
    }

    return 1.0;
};
