
export enum ImpositionMode {
  PerfectBinding = 'PERFECT_BINDING',
  SaddleStitch = 'SADDLE_STITCH',
  CutAndStack = 'CUT_AND_STACK',
  StepAndRepeat = 'STEP_AND_REPEAT',
  NUp = 'N_UP',
}

export interface LicenseInfo {
  status: 'active' | 'trial' | 'expired';
  licenseKey: string;
  machineId: string;
  expiryDate?: number;
  pinLen?: number; // [NEW] PIN 자리수 표시용
}

export interface LicenseWithCompany extends LicenseInfo {
  company?: string;
  userName?: string; // [NEW] 사용자/직책 정보
  contact?: string; // [NEW] 연락처 정보 저장
}

export interface NumberingPosition {
  x: number;
  y: number;
  enabled: boolean;
  rotation: 0 | 90 | 180 | 270;
  align: 'L' | 'C' | 'R';
  fontSize: number; // 개별 폰트 크기
}

export interface NumberingSettings {
  enabled: boolean;
  startNumber: number;
  endNumber: number;
  step: number; // 증감 간격
  digits: number;
  prefix: string; // 접두사
  suffix: string; // 접미사
  fontSize: number; // 공통 기본 폰트 크기 (새 위치 생성 시 기본값으로 사용)
  fontFamily: string;
  fontScale: number;
  bold: boolean;
  positions: NumberingPosition[];
  color: { c: number; m: number; y: number; k: number };
  cutAndStack: boolean;
  reverseOrder: boolean;
  doubleSided: boolean;
  frontSide: boolean;
  backSide: boolean;
}

export interface PageNumberingSettings {
  enabled: boolean;
  fontFamily: string;
  fontSize: number;
  color: 'black' | 'white' | 'gray';
  bold: boolean;
  position: 'top-outside' | 'top-center' | 'top-inside' | 'bottom-outside' | 'bottom-center' | 'bottom-inside';
  offsetX: number;
  offsetY: number;
  format: string;
  formatEven?: string; // [NEW] 짝수 페이지용 별도 서식
  startAtPage: number;
  pageStartingNumber: number;
  excludePages: string;
}

export interface BlankPageSettings {
  enabled: boolean;
  frontCount: number; // 앞면지 매수 (Sheet 단위)
  backCount: number; // 뒷면지 매수 (Sheet 단위)
}

export interface UIState {
  currentSheet: number;
  totalPageCount: number;
  selectedPaperId?: string;
  selectedTemplateId?: string;
  showNumberingInspector?: boolean; // 넘버링 패널
  showPageNumberingInspector?: boolean; // 페이지 번호 패널
  showTwoPageInspector?: boolean; // 2P 상하배치 패널
  showBlankPageInspector?: boolean; // [New] 빈페이지 삽입 패널
  isMixedOrientation: boolean; // [NEW] Added for conditional scaling logic
  showKeywordManager?: boolean; // [NEW] 스마트 키워드 관리 모달
  showPdfMergeModal?: boolean; // [NEW] PDF 병합/나누기 모달
  pdfMergeModalTab?: 'combine' | 'split' | 'edit'; // [NEW] 오픈 시 활성화 탭
  privacyAgreed?: boolean; // [NEW] 개인정보 동의 여부
  isEnginePaused?: boolean; // [NEW] PDF 유틸리티 작업 시 엔진 연산 일시정지 플래그
}

export type JobSettingField = keyof Omit<JobSettings, 'numbering' | 'pageNumbering' | 'blankPageConfig'>;

export interface JobSettings {
  paperWidth: number;
  paperHeight: number;
  paperName: string;
  rotatePaper?: boolean;
  trimWidth: number;
  trimHeight: number;
  originalSize?: { width: number; height: number };
  sourcePageCount: number;
  contentScaleX?: number;
  contentScaleY?: number;
  keepRatio: boolean; // [NEW] 원본 비율 유지 여부
  trimAspectRatioLocked: boolean; // [NEW] 재단 사이즈 비율 유지 여부
  autoShrinkEnabled: boolean; // [NEW] 이미지 자동 축소 허용 여부
  referenceWidth?: number; // [NEW] 자동 축소 계산용 기준 슬롯 너비
  referenceHeight?: number; // [NEW] 자동 축소 계산용 기준 슬롯 높이
  contentRotation: 0 | 90 | 180 | 270; // [NEW] 원본 회전 (0, 90, 180, 270)
  isContentScaleUserDefined?: boolean; // [NEW] 사용자가 원본 스케일을 직접 설정했는지 여부
  mode: ImpositionMode;
  autoFlow: boolean;
  rows: number;
  cols: number;
  // [NEW] N-Up Options
  nUpStackOrder?: boolean;   // 세로 우선 (Stack direction)
  nUpReverseOrder?: boolean; // 역순
  // ------------------
  twoPageLayoutMode: boolean;
  twoPageSlideWidth: number;
  twoPageGap: number;
  twoPageVerticalOffset: number;
  twoPageHorizontalOffset: number; // [NEW]
  twoPageBorderEnabled: boolean;
  twoPageBorderThickness: number;
  twoPageBorderColor: { c: number, m: number, y: number, k: number }; // [NEW] 외곽선 색상
  pageNumbering: PageNumberingSettings;
  blankPageConfig: BlankPageSettings; // [Modified] middlePages removed
  bleed: number;
  cropMarkOffset: number;
  gutterHorizontal: number;
  gutterVertical: number;
  bindingGutter: number;
  fullBleedMode: boolean; // [NEW] 풀블리드 (양쪽 끝 정렬)
  creepMargin: number;
  creepPaperWeight: number; // [NEW] 자동 밀림 보정을 위한 용지 무게 (gsm)
  rotatePage1: boolean;
  doubleSided: boolean;
  showCropMarks: boolean;
  showBleedMarks: boolean;
  showJobInfo: boolean; // [NEW] 작업 파일명 표시
  skipBlankMarks: boolean; // [NEW] 빈 페이지 재단선 표시 제외
  fixPageGeometry: boolean;
  enableAutoRotate: boolean; // [NEW] 가로 문서 자동 회전 기능 제어
  isExported?: boolean; // [GOLDEN STATE] 내보내기 여부 플래그
  shiftModeGap: number; // [NEW] 판형 이동 모드에서의 중앙 간격 (제본 여백과는 별도)
  saddleStitchCopy?: boolean; // [NEW] 중철 복제 기능
  stepAndRepeatRotateBackside?: boolean; // [NEW] 뒷면 180도 회전 기능
  numbering: NumberingSettings;
  blankPageIndices?: number[];
  userPresets: PaperPreset[];
  jobTemplates: JobTemplate[];
  preTwoPageTrimWidth?: number;
  preTwoPageTrimHeight?: number;
  fileName?: string; // [NEW] 스마트 학습을 위한 파일명 저장
  filePath?: string; // [NEW] 실제 PDF 엔진에서 사용할 파일 경로 (교체 시 유지 목적)
  // [NEW] Dual-Doc (Separate Front/Back) Support
  backFilePath?: string;
  backFileName?: string;
  backSourcePageCount?: number;
  backOriginalSize?: { width: number; height: number };
  repeatBackPage?: boolean; // [NEW] 뒷면 한 장을 모든 앞면에 반복할지 여부
}

export interface ExportSettings {
  targetDpi: 'original' | 300 | 150;
  imageQuality: number; // 0.1 ~ 1.0
}

export interface PaperPreset {
  name: string;
  width: number;
  height: number;
  isCustom?: boolean;
  id?: string;
}

export interface JobTemplate {
  name: string;
  settings: StorableJobSettings;
  createdAt: number;
  isDefault?: boolean;
}

export type StorableJobSettings = Pick<JobSettings,
  'paperWidth' | 'paperHeight' | 'paperName' | 'rotatePaper' |
  'trimWidth' | 'trimHeight' |
  'keepRatio' | 'trimAspectRatioLocked' | 'autoShrinkEnabled' | 'referenceWidth' | 'referenceHeight' | 'contentRotation' | 'contentScaleX' | 'contentScaleY' | 'isContentScaleUserDefined' |
  'mode' | 'autoFlow' | 'rows' | 'cols' |
  'nUpStackOrder' | 'nUpReverseOrder' | // [NEW]
  'twoPageLayoutMode' | 'twoPageSlideWidth' | 'twoPageGap' | 'twoPageVerticalOffset' | 'twoPageHorizontalOffset' | 'twoPageBorderEnabled' | 'twoPageBorderThickness' | 'twoPageBorderColor' |
  'pageNumbering' | 'blankPageConfig' |
  'bleed' | 'cropMarkOffset' | 'gutterHorizontal' | 'gutterVertical' | 'bindingGutter' | 'fullBleedMode' | 'creepMargin' | 'creepPaperWeight' |
  'rotatePage1' | 'doubleSided' | 'shiftModeGap' |
  'showCropMarks' | 'showBleedMarks' | 'showJobInfo' | 'skipBlankMarks' | 'fixPageGeometry' | 'enableAutoRotate' | 'saddleStitchCopy' | 'stepAndRepeatRotateBackside' |
  'numbering' |
  'backFilePath' | 'backFileName' | 'backSourcePageCount' | 'repeatBackPage'
>;

export interface UserKeyword {
  keyword: string;
  description?: string; // [NEW] 키워드에 대한 설명
  settings: StorableJobSettings;
}

export interface ExportHistoryItem {
  timestamp: number;
  settings: StorableJobSettings;
  originalSize: { width: number; height: number };
}

export interface SlotLayout {
  pageNumber: number | null;
  virtualPageNumber?: number | null; // [NEW] 실제 컨텐츠는 없지만 논리적인 페이지 번호 (빈 페이지 표시용)
  isBlank?: boolean;
  isBackDoc?: boolean; // [NEW] 해당 슬롯이 뒷면 로드된 파일(backPdfDoc)에서 온 것인지 여부
  numberingValue: number | null;
  rotation: number; // [NEW] 최종 회전 각도 (자동 회전 + 메타데이터 회전)
  layoutRotation: number; // [NEW] 레이아웃 기준 회전 각도 (자동 회전 제외)
  isRotated: boolean;
  isAutoRotated?: boolean; // [NEW] 자동 회전이 적용되었는지 여부
  referenceWidth?: number;  // [NEW] 기준 슬롯 너비
  referenceHeight?: number; // [NEW] 기준 슬롯 높이
  gridBox: { x: number; y: number; width: number; height: number };
  trimBox: { x: number; y: number; width: number; height: number };
  bleedClipBox: { x: number; y: number; width: number; height: number };
  contentBox: { x: number; y: number; width: number; height: number };
  scaleX: number; // [NEW] Unified scale from geometry
  scaleY: number; // [NEW] Unified scale from geometry
  originalSize: { width: number; height: number }; // [NEW] Per-slot source size
    stampItems?: {
      text: string;
      dx: number; // relative to slot center
      dy: number;
      fontSize: number;
      fontFamily: string;
      color: string;
      bold: boolean;
      align: 'start' | 'middle' | 'end';
      rotation: number;
      isSheetFixed: boolean; // Whether it stays fixed on sheet or rotates with content
      fontScale?: number; // [NEW] Scaling purely for the font itself
      posIdx?: number; // [NEW] For identifying which NumberingPosition this belongs to
      type?: 'pageNumbering' | 'numbering'; // [NEW] Identifying type
    }[];
  twoPageLayout?: {
    slides: {
      sourcePage: number;
      box: { x: number; y: number; width: number; height: number };
      clipBox?: { x: number; y: number; width: number; height: number };
      isAutoRotated?: boolean; // [NEW] 각 슬라이드별 자동 회전 여부
      rotation?: number;       // [NEW] 각 슬라이드별 회전 값
    }[];
  };
  colIndex?: number;
  rowIndex?: number;
  totalCols?: number;
  totalRows?: number;
  distLeft?: number | null;
  distRight?: number | null;
  distTop?: number | null;
  distBottom?: number | null;
  cropMarkFlags: { top: boolean; bottom: boolean; left: boolean; right: boolean };
  centerMarkX?: number | null;
}

export interface SheetLayout {
  sheetNum: number;
  paperWidth: number;
  paperHeight: number;
  slots: SlotLayout[];
  rows: number;
  cols: number;
}
