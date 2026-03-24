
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
  // [Professional Override] #1 회전 체크 시 미러링(180) 적용, 해제 시 모두 정방향(0)으로 유지
  // [MOD] Step & Repeat / N-Up 모드에서는 rotatePage1 설정에 구애받지 않고 backside 회전 적용
  const isPBorCS = (settings.mode === ImpositionMode.PerfectBinding || settings.mode === ImpositionMode.CutAndStack);
  const layoutRotation = (isRotatedByMode && (!isPBorCS || settings.rotatePage1)) ? 180 : 0;

  // 2. Multiplier for Manual Rotation Mirroring on Backside
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 3. Content Auto-Rotation (Standard Head-Left 270° offset)
  let autoRotation = 0;
  let isAuto = false;
  // [HARD BYPASS] 반복 배열 모드에서는 사용자가 직접 방향을 제어하도록 자동 회전을 비활성화합니다.
  if (settings.enableAutoRotate && settings.mode !== ImpositionMode.StepAndRepeat && !settings.twoPageLayoutMode) {
    const isBaseLandscape = pageWidth > (pageHeight + 0.1); 
    const isSlotLandscape = slotWidth > (slotHeight + 0.1);
    const manualSwap = (settings.contentRotation === 90 || settings.contentRotation === 270);
    // [REFINED] 수동 회전이 이미 적용된 후의 방향을 기준으로 자동 회전 필요 여부 판단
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
