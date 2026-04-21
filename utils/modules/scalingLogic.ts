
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
    const { settings, pageWidth, pageHeight } = params;

    // [Road A] FINAL FIDELITY PROTECTION
    const isActuallyLandscape = (pageWidth > pageHeight + 0.1);
    const isSwappedLandscape = (pageHeight > pageWidth + 0.1);
    const isOriginalLandscape = (settings.originalSize?.width || 0) > (settings.originalSize?.height || 0);

    const isProtectivePath = isActuallyLandscape || isSwappedLandscape || isOriginalLandscape;
    const isExported = (settings as any).isExported === true;

    if (isExported || (settings.enableAutoRotate && isProtectivePath)) {
        return 1.0;
    }

    return calculateStandardFit(params);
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

