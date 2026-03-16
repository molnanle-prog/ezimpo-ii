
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
 * [Single Source of Truth]
 * 모든 회전 로직(제본 파리티, 자동 회전, 수동 회전)을 하나로 통합하여 계산합니다.
 */
export const calculateFinalRotation = (params: RotationParams): { angle: number; layoutRotation: number; isAutoRotated: boolean } => {
  const { settings, pageWidth, pageHeight, slotWidth, slotHeight, isRotatedByMode, isBackSide, colIndex } = params;
  
  // 1. Layout Rotation (ONLY Binding Flip 180 for spreads/stacks)
  // These modes require physical 180 rotation for one side of the spread to match binding.
  const layoutRotation = isRotatedByMode ? 180 : 0;

  // 2. Multiplier for Manual Rotation Mirroring on Backside
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 3. Content Auto-Rotation (Standard Head-Left 270° offset)
  // Note: Per user instruction: "가로 문서의 경우 270를 돌려야 머리가 왼쪽으로 되는것".
  let autoRotation = 0;
  let isAuto = false;
  if (settings.enableAutoRotate) {
    const isImgLandscape = pageWidth > (pageHeight + 0.1); 
    const isSlotLandscape = slotWidth > (slotHeight + 0.1);
    if (isImgLandscape !== isSlotLandscape) {
      isAuto = true;
      // Normal (Standard Head-Left): 0 (Layout) + 270 (Auto) = 270.
      // Mirrored (Summation): 180 (Layout) + 270 (Auto) = 450 -> 90 (Head-Right).
      autoRotation = 270; 
    }
  }

  // 4. Final Content Angle (Layout + Manual + Auto)
  const angle = (layoutRotation + manualRotation + autoRotation + 7200) % 360;

  return { angle, layoutRotation, isAutoRotated: isAuto };
};
