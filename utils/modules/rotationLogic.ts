
import { JobSettings, ImpositionMode } from '../../types';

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
}

/**
 * [STRICT GUARD] 자동 회전 가동을 위한 3대 필수 조건을 확인합니다.
 * 1. 사용자가 자동 회전 기능을 켰는가 (enableAutoRotate)
 * 2. 문서가 가로/세로 혼합 문서인가 (isMixedOrientation)
 * 3. 2p 상하배치 모드가 꺼져 있는가 (!twoPageLayoutMode)
 */
export const canApplyAutoRotate = (settings: JobSettings, isMixedOrientation: boolean): boolean => {
  return !!settings.enableAutoRotate && !!isMixedOrientation && !settings.twoPageLayoutMode;
};

/**
 * [Single Source of Truth]
 * 모든 회전 로직(제본 파리티, 자동 회전, 수동 회전)을 하나로 통합하여 계산합니다.
 */
export const calculateFinalRotation = (params: RotationParams & { isMixedOrientation: boolean }): { angle: number; layoutRotation: number; isAutoRotated: boolean } => {
  const { settings, pageWidth, pageHeight, slotWidth, slotHeight, isRotatedByMode, isBackSide, isMixedOrientation } = params;
  
  // 1. Layout Rotation (ONLY Binding Flip 180 for spreads/stacks)
  const isPBorCS = (settings.mode === ImpositionMode.PerfectBinding || settings.mode === ImpositionMode.CutAndStack);
  const layoutRotation = (isRotatedByMode && (!isPBorCS || settings.rotatePage1)) ? 180 : 0;

  // 2. Multiplier for Manual Rotation Mirroring on Backside
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 3. Content Auto-Rotation (Standard Head-Left 270° offset)
  let autoRotation = 0;
  let isAuto = false;

  // [STRICT GUARD APPLY] 3대 조건이 모두 충족될 때만 자동 회전 로직 진입
  if (canApplyAutoRotate(settings, isMixedOrientation)) {
    const isBaseLandscape = pageWidth > (pageHeight + 0.1); 
    const isSlotLandscape = slotWidth > (slotHeight + 0.1);
    const manualSwap = (settings.contentRotation === 90 || settings.contentRotation === 270);
    const effectiveIsLandscape = manualSwap ? !isBaseLandscape : isBaseLandscape;

    if (effectiveIsLandscape !== isSlotLandscape) {
      isAuto = true;
      autoRotation = 270; 
    }
  }

  // 4. Final Content Angle (Layout + Manual + Auto)
  const angle = (layoutRotation + manualRotation + autoRotation + 7200) % 360;

  return { angle, layoutRotation, isAutoRotated: isAuto };
};
