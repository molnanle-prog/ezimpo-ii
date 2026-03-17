import { JobSettings, SlotLayout, ImpositionMode } from '../../types';
import { calculateContentScale } from './scalingLogic';
import { calculateFinalRotation } from './rotationLogic';

export const calculate2pLayout = (
    settings: JobSettings, 
    pageNumber: number,
    trimBox: { x: number; y: number; width: number; height: number },
    currentSheet: number,
    columnIndex: number,
    isMixedOrientation: boolean = false,
    pageDimensions?: Record<number, { width: number; height: number }>
): SlotLayout['twoPageLayout'] => {
    const { 
        twoPageSlideWidth, 
        twoPageGap, 
        twoPageVerticalOffset,
        twoPageHorizontalOffset,
        sourcePageCount,
        contentScaleX,
        contentScaleY,
        mode,
        enableAutoRotate,
        trimWidth,
        trimHeight
    } = settings;
    
    // 1. 비율(Ratio) 결정: 원본 스케일에 입력된 mm 수치 기반
    const baseW = contentScaleX > 0 ? contentScaleX : 210;
    const baseH = contentScaleY > 0 ? contentScaleY : 297;
    const shapeRatio = baseH / baseW;

    // 2. 최종 크기 결정: 2P 슬라이드 기본값은 '원본 크기'를 유지합니다. (기존 180mm 강제 축소 제거)
    const baseTargetW = twoPageSlideWidth || baseW;
    const baseTargetH = baseTargetW * shapeRatio;

    // [Zero-Metadata Isolated Scaling]
    // 2P 모드에서도 특정 조건(혼합/자동회전OFF 등)일 때만 축소되도록 스케일을 계산합니다.
    const scale = calculateContentScale({
        settings,
        pageWidth: baseTargetW,
        pageHeight: baseTargetH,
        slotWidth: trimBox.width, // 2P는 슬롯 폭에 맞추는 것이 목적
        slotHeight: trimBox.height / 2, // 상하 분할이므로 절반 기준
        isMixedOrientation
    });

    const targetW = baseTargetW * scale;
    const targetH = baseTargetH * scale;

    // [REVERT] 내부 컨텐츠 이동 로직은 제거 (이제 layout.ts에서 슬롯 자체가 통째로 움직임)
    const centerX = trimBox.x + (trimBox.width - targetW) / 2;
    const hOffset = twoPageHorizontalOffset || 0;
    const vOffset = twoPageVerticalOffset || 0;
    const isEvenSheet = currentSheet % 2 === 0;
    const gapVal = twoPageGap || 0; 

    // [LOGIC] 상하 이동 (Y축)
    const totalGroupH = (targetH * 2) + gapVal;
    const centerY = trimBox.y + (trimBox.height / 2);
    const groupY = centerY - (totalGroupH / 2) - vOffset;

    let effectiveXOffset = 0;

    if (mode === ImpositionMode.SaddleStitch) {
        const isLeftColumn = columnIndex % 2 === 0;
        effectiveXOffset = isLeftColumn ? hOffset : -hOffset;
    } else {
        // 무선제본, 한권재단 등
        effectiveXOffset = isEvenSheet ? -hOffset : hOffset;
    }

    const slide1X = centerX + effectiveXOffset;
    const slide2X = centerX + effectiveXOffset; // [FIX] 상하 슬라이드 동일하게 이동하여 수평 정렬 유지

    let clipAmount = 0;
    if (gapVal < 0) clipAmount = Math.abs(gapVal) / 2;
    
    const twoPageLayout: SlotLayout['twoPageLayout'] = { slides: [] };

    const srcIdx1 = (pageNumber - 1) * 2 + 1;
    if (srcIdx1 <= sourcePageCount) {
        let slideClipBox;
        if (clipAmount > 0) {
            slideClipBox = { x: slide1X, y: groupY, width: targetW, height: targetH - clipAmount };
        }
        
        const isBackSide = settings.doubleSided && currentSheet % 2 === 0;

        let isAuto = false;
        if (enableAutoRotate && pageDimensions?.[srcIdx1]) {
            const pSize = pageDimensions[srcIdx1];
            const { isAutoRotated } = calculateFinalRotation({
                settings,
                pageNumber: srcIdx1,
                currentSheet,
                colIndex: columnIndex,
                isBackSide,
                pageWidth: pSize.width,
                pageHeight: pSize.height,
                slotWidth: targetW, // Using the target slide width
                slotHeight: targetH, // Using the target slide height
                isRotatedByMode: false // We check the pure auto-rotation for the slide orientation
            });
            isAuto = isAutoRotated;
        }

        twoPageLayout.slides.push({
            sourcePage: srcIdx1,
            box: { x: slide1X, y: groupY, width: targetW, height: targetH },
            clipBox: slideClipBox,
            isAutoRotated: isAuto
        });
    }

    const srcIdx2 = (pageNumber - 1) * 2 + 2;
    if (srcIdx2 <= sourcePageCount) {
        let slideClipBox;
        if (clipAmount > 0) {
            slideClipBox = { x: slide2X, y: groupY + targetH + gapVal + clipAmount, width: targetW, height: targetH - clipAmount };
        }

        const isBackSide = settings.doubleSided && currentSheet % 2 === 0;
        let isAuto = false;
        if (enableAutoRotate && pageDimensions?.[srcIdx2]) {
            const pSize = pageDimensions[srcIdx2];
            const { isAutoRotated } = calculateFinalRotation({
                settings,
                pageNumber: srcIdx2,
                currentSheet,
                colIndex: columnIndex,
                isBackSide,
                pageWidth: pSize.width,
                pageHeight: pSize.height,
                slotWidth: targetW,
                slotHeight: targetH,
                isRotatedByMode: false
            });
            isAuto = isAutoRotated;
        }

        twoPageLayout.slides.push({
            sourcePage: srcIdx2,
            box: { x: slide2X, y: groupY + targetH + gapVal, width: targetW, height: targetH },
            clipBox: slideClipBox,
            isAutoRotated: isAuto
        });
    }

    return twoPageLayout;
};