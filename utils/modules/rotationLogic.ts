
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
  const { settings, isRotatedByMode, isBackSide } = params;
  
  // 1. Layout Rotation (ONLY Binding Flip 180 for spreads/stacks)
  const isPBorCS = (settings.mode === ImpositionMode.PerfectBinding || settings.mode === ImpositionMode.CutAndStack);
  
  const layoutRotation = (isRotatedByMode && (!isPBorCS || settings.rotatePage1)) ? 180 : 0;

  // 2. Multiplier for Manual Rotation Mirroring on Backside
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 3. Final Content Angle (Layout + Manual)
  const angle = (layoutRotation + manualRotation + 7200) % 360;

  return { angle, layoutRotation, isAutoRotated: false }; // [CLEANED] Always false
};
