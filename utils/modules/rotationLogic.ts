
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
 * 모든 회전 로직(제본 파리티, 수동 회전)을 하나로 통합하여 계산합니다.
 * [Zero-Metadata] 더 이상 메타데이터 기반의 자동 보정(Auto-Rotate)은 수행하지 않습니다.
 */
export const calculateFinalRotation = (params: RotationParams): { angle: number; layoutRotation: number; isAutoRotated: boolean } => {
  const { settings, isRotatedByMode, isBackSide, pageWidth, pageHeight, slotWidth, slotHeight, colIndex } = params;
  
  // 1. Auto-Rotate (Landscape to Portrait) - [INTELLIGENT ALIGNMENT]
  let autoRotateAngle = 0;
  let isAutoRotated = false;

  // [STRICT] 가로 문서 자동 회전 옵션이 켜져 있고, '이미지와 슬롯의 방향이 다를 때만' 회전합니다.
  const isPageLandscape = pageWidth > (pageHeight + 0.1);
  const isSlotLandscape = slotWidth > (slotHeight + 0.1);

  if (settings.enableAutoRotate && isPageLandscape && !isSlotLandscape) {
      // 가로형 문서가 세로형 슬롯에 들어갈 때만 머리를 왼쪽(270도)으로 세웁니다.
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
