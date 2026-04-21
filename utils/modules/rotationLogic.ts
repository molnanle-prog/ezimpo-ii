import { JobSettings, ImpositionMode } from '../../types';
// [VERSION 3.6.6-FINAL-GOLDEN]


export interface RotationParams {
  settings: JobSettings;
  pageNumber: number | null;
  currentSheet: number;
  colIndex: number;
  isBackSide: boolean;
  pageWidth: number;   // Normalised page width (0 deg)
  pageHeight: number;  // Normalised page height (0 deg)
  slotWidth: number;   // Trim width
  slotHeight: number;  // Trim height
  isRotatedByMode: boolean; // From layout.ts (180 deg parity flip)
  isExported?: boolean; // [GOLDEN STATE] 내보내기 여부 플래그
}

/**
 * [Single Source of Truth]
 * 모든 회전 로직(제본 파리티, 수동 회전)을 하나로 통합하여 계산합니다.
 */
export const calculateFinalRotation = (params: RotationParams): { angle: number; layoutRotation: number; isAutoRotated: boolean } => {
  const { settings, isRotatedByMode, isBackSide, pageWidth, pageHeight, isExported } = params;
  
  // 1. Auto-Rotation logic (Reconstructed for Golden State 18:40)
  let autoRotateAngle = 0;
  let isAutoRotated = false;

  const isPageLandscape = pageWidth > (pageHeight + 0.1);

  if (isPageLandscape) {
    // [VERSION 3.6.6-FINAL-GOLDEN] 모든 상태(프리뷰/내보내기)에서 사용자의 자동 회전 토글 설정을 존중합니다.
    const effectiveAutoRotate = settings.enableAutoRotate;

    if (effectiveAutoRotate) {
        autoRotateAngle = 270;
        isAutoRotated = true;
    }
  }

  // 2. Layout Rotation (ONLY Binding Flip 180 for spreads/stacks)
  const layoutRotation = isRotatedByMode ? 180 : 0;

  // 3. Multiplier for Manual Rotation Mirroring on Backside
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 4. Final Content Angle (Auto + Layout + Manual)
  const angle = (autoRotateAngle + layoutRotation + manualRotation + 7200) % 360;

  return { angle, layoutRotation, isAutoRotated };
};
