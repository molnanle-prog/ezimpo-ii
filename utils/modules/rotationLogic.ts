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
  const { settings, isRotatedByMode, isBackSide, pageWidth, pageHeight, isExported, slotWidth, slotHeight } = params;
  
  // 1. Auto-Rotation logic (Universal Orientation Matcher v3.6.6)
  // 1. Auto-Rotation logic (Universal Orientation Matcher v3.6.7)
  let autoRotateAngle = 0;
  let isAutoRotated = false;

  const isPageLandscape = pageWidth > (pageHeight + 0.1);
  const isSlotLandscape = slotWidth > (slotHeight + 0.1);

  const APP_VERSION = "3.6.7";
  // [REFINED] 재단선(Slot)의 방향에 상관없이, 원본이 가로 문서(Landscape)라면 
  // '가로 문서 자동 회전' 설정이 켜져 있을 때 무조건 회전시킵니다.
  // 이를 통해 재단 사이즈를 조절하더라도 갑자기 회전이 풀리거나 축소되는 현상을 방지합니다.
  if (settings.enableAutoRotate && isPageLandscape) {
      autoRotateAngle = 270;
      isAutoRotated = true;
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
