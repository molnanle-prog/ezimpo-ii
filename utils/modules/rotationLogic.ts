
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
export const calculateFinalRotation = (params: RotationParams): number => {
  const { settings, pageWidth, pageHeight, slotWidth, slotHeight, isRotatedByMode, isBackSide, colIndex } = params;
  
  // 1. 제본 파리티 및 특수 회전 (0 or 180)
  // layout.ts에서 이미 홀/짝수 페이지별 제본 방향에 따른 회전이 계산되어 옴
  let baseRotation = isRotatedByMode ? 180 : 0;

  // 2. 수동 회전 및 자동 회전 (뒷면일 경우 ‘반대로’ 회전 적용)
  // [사용자 지침] "주어진 만큼 회전 하고 양면일경우 반대로 회전 하게만 하면되니"
  const multiplier = isBackSide && settings.doubleSided ? -1 : 1;

  // 수동 회전 (0, 90, 180, 270)
  const manualRotation = (settings.contentRotation || 0) * multiplier;

  // 자동 회전 (가로/세로 방향 다를 때 90/270도 보정)
  let autoRotation = 0;
  if (settings.enableAutoRotate) {
    const isImgLandscape = pageWidth > pageHeight;
    const isSlotLandscape = slotWidth > slotHeight;

    if (isImgLandscape !== isSlotLandscape) {
      // [Advanced Auto-Rotate Parity]
      // 사용자의 요청: "홀수/짝수 sheet와 1# / 2#에 따라 회전 방향 구성"
      // 기본적으로 스프레드(무선/중철) 모드에서는 안쪽(Spine)을 향하거나 특정 방향을 유지해야 함.
      const isEvenCol = colIndex % 2 === 0;
      const isSpreadMode = settings.mode === ImpositionMode.SaddleStitch || settings.mode === ImpositionMode.PerfectBinding;
      
      let baseAutoAngle = 270; // [DEFAULT] 낱장 및 일반 모드는 머리 왼쪽(270도)이 기준
      
      if (isSpreadMode) {
        // [Spine-Relative] 무선/중철 등 책자 모드에서는 스프레드 중앙(Spine)을 향해 정렬
        // 1#(Even)은 오른쪽(90), 2#(Odd)은 왼쪽(270)을 향하게 하여 좌우 대칭 유지
        baseAutoAngle = isEvenCol ? 90 : 270;
      } else if (settings.mode === ImpositionMode.CutAndStack) {
        // [Stack-Consistent] 한권재단(Cut & Stack) 모드는 모든 슬롯의 방향이 일관되어야 함
        baseAutoAngle = 270;
      }

      autoRotation = baseAutoAngle * multiplier;
    }
  }

  // 최종 합산 후 정규화 (0 ~ 359)
  return (baseRotation + manualRotation + autoRotation + 7200) % 360;
};
