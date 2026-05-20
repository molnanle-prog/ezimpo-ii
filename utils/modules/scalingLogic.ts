
import { ImpositionMode, JobSettings } from '../../types';

interface ScalingParams {
    settings: JobSettings;
    pageWidth: number;   // mm
    pageHeight: number;  // mm
    slotWidth: number;   // mm
    slotHeight: number;  // mm
    isMixedOrientation: boolean;
    isAutoRotated?: boolean;
    referenceWidth?: number;
    referenceHeight?: number;
}

export const calculateContentScale = (params: ScalingParams): number => {
    const { isMixedOrientation, settings } = params;

    // [FINAL-LOCK-DECOUPLED] 
    // 가로/세로 혼합 문서인 경우 초기 배치를 위해 자동으로 크기를 맞춥니다.
    // 사용자가 '이미지 자동 축소' 옵션을 직접 켰을 때도 허용합니다.
    // 이 모든 계산은 '기준 슬롯(Reference Slot)'을 참조하므로 재단선 조절에 영향을 받지 않습니다.
    if (isMixedOrientation || settings.autoShrinkEnabled) {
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
    const { settings, pageWidth, pageHeight, slotWidth, slotHeight, referenceWidth, referenceHeight, isMixedOrientation } = params;

    // [FINAL-DECOUPLING-SHIELD] 
    // 사용자가 조절 중인 '현재 재단선(slotWidth)'이 아니라, 
    // 파일의 '고정된 원본 크기' 혹은 '최초 로드 시의 기준값'을 목표로 삼습니다.
    let targetW = referenceWidth || settings.originalSize?.width || slotWidth;
    let targetH = referenceHeight || (settings.originalSize ? settings.originalSize.height : slotHeight);

    // [FIX] 혼합 문서일 때는 첫 페이지 크기(originalSize)가 아니라 각 슬롯의 실제 크기를 타겟으로 삼아야 합니다.
    // 그래야지 이미 회전이 완료된 문서나 원래 맞는 문서가 불필요하게 축소(autoShrink)되는 문제를 방지합니다.
    if (isMixedOrientation) {
        targetW = slotWidth;
        targetH = slotHeight;
    }

    const isOversized = (pageWidth > targetW + 0.1) || (pageHeight > targetH + 0.1);
    
    if (isOversized) {
        const safePW = Math.max(0.1, pageWidth);
        const safePH = Math.max(0.1, pageHeight);

        const scaleW = targetW / safePW;
        const scaleH = targetH / safePH;
        
        const finalScale = Math.min(scaleW, scaleH, 1.0);
        return Number.isFinite(finalScale) ? finalScale : 1.0;
    }

    return 1.0;
};
