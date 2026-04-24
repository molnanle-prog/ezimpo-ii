import { JobSettings, SlotLayout, ImpositionMode } from '../../types';
import { calculateContentScale } from './scalingLogic';
import { calculateFinalRotation } from './rotationLogic';

export const calculate2pLayout = (
    settings: JobSettings, 
    pageNumber: number,
    trimBox: { x: number; y: number; width: number; height: number },
    currentSheet: number,
    columnIndex: number,
    isRotatedByMode: boolean = false,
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
    
    // 1. 비율(Ratio) 결정: 원본 스케일에 입력된 mm 수치 혹은 파일의 원본 크기 기반
    const defaultW = settings.originalSize?.width || 210;
    const defaultH = settings.originalSize?.height || 297;
    const baseW = (contentScaleX || 0) > 0 ? (contentScaleX || defaultW) : defaultW;
    const baseH = (contentScaleY || 0) > 0 ? (contentScaleY || defaultH) : defaultH;
    const shapeRatio = baseH / baseW;

    // 2. 최종 크기 결정: 2P 슬라이드 기본값은 '원본 크기'를 유지합니다.
    // [FIX] 하드코딩된 180mm 대신 원본 이미지 너비(baseW)를 기본값으로 사용하여 자동 축소를 방지합니다.
    const baseTargetW = twoPageSlideWidth || baseW;
    const baseTargetH = (baseTargetW || 0) * shapeRatio;

    // [Zero-Metadata Isolated Scaling]
    // 2P 모드에서도 특정 조건(혼합/자동회전OFF 등)일 때만 축소되도록 스케일을 계산합니다.
    const scale = calculateContentScale({
        settings,
        pageWidth: baseTargetW,
        pageHeight: baseTargetH,
        slotWidth: trimBox.width, // 2P는 슬롯 폭에 맞추는 것이 목적
        slotHeight: trimBox.height / 2, // 상하 분할이므로 절반 기준
        referenceWidth: settings.referenceWidth || settings.originalSize?.width,
        referenceHeight: (settings.referenceHeight ? settings.referenceHeight / 2 : (settings.originalSize ? settings.originalSize.height / 2 : trimHeight / 2)),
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

    // [CLEANUP] 특수 기능(2P)은 조판 모드(SaddleStitch 등)에 의존하지 않고 독립적으로 작동해야 합니다.
    // 조판 엔진(layout.ts)이 이미 슬롯의 위치(trimBox)를 제본 여백에 맞춰 계산해 주므로, 2P는 그 안에서만 움직입니다.
    const effectiveXOffset = hOffset;


    // [ENTITY-MODEL] 180도 회전(마주보기) 시 슬라이드 위치를 물리적으로 Swap
    // 사용자님의 지침에 따라 2P를 단일 블록으로 취급하여, 위아래 자리를 교체합니다.
    const isRotated = isRotatedByMode; 
    const effectiveVOffset = isRotated ? -vOffset : vOffset;

    const totalGroupH = (targetH * 2) + gapVal;
    const centerY = trimBox.y + (trimBox.height / 2);
    const groupY = centerY - (totalGroupH / 2) - effectiveVOffset;

    const twoPageLayout: SlotLayout['twoPageLayout'] = { slides: [] };

    // [FIX] centerX 변수를 활용하여 수평 정렬 일원화
    const sX = centerX + effectiveXOffset;
    const s1Y = isRotated ? (groupY + targetH + gapVal) : groupY;
    const s2Y = isRotated ? groupY : (groupY + targetH + gapVal);

    const srcIdx1 = (pageNumber - 1) * 2 + 1;
    if (srcIdx1 <= sourcePageCount) {
        const p1Dim = pageDimensions?.[srcIdx1];
        const p1Width = p1Dim ? p1Dim.width : baseW;
        const p1Height = p1Dim ? p1Dim.height : baseH;

        // [SYNCHRONIZED] rotationLogic.ts와 동일한 수직/수평 판정 로직 사용
        const isP1Portrait = p1Width < (p1Height - 0.1);
        const isSlotLandscape = trimBox.width > (trimBox.height + 0.1);
        const p1Auto = enableAutoRotate && (isP1Portrait && isSlotLandscape);

        twoPageLayout.slides.push({
            sourcePage: srcIdx1,
            box: { x: sX, y: s1Y, width: targetW, height: targetH },
            isAutoRotated: p1Auto,
            rotation: undefined // Inherit from system
        });
    }

    const srcIdx2 = (pageNumber - 1) * 2 + 2;
    if (srcIdx2 <= sourcePageCount) {
        const p2Dim = pageDimensions?.[srcIdx2];
        const p2Width = p2Dim ? p2Dim.width : baseW;
        const p2Height = p2Dim ? p2Dim.height : baseH;

        // [SYNCHRONIZED] rotationLogic.ts와 동일한 수직/수평 판정 로직 사용
        const isP2Portrait = p2Width < (p2Height - 0.1);
        const isSlotLandscape = trimBox.width > (trimBox.height + 0.1);
        const p2Auto = enableAutoRotate && (isP2Portrait && isSlotLandscape);

        twoPageLayout.slides.push({
            sourcePage: srcIdx2,
            box: { x: sX, y: s2Y, width: targetW, height: targetH },
            isAutoRotated: p2Auto,
            rotation: undefined
        });
    }

    return twoPageLayout;
};