
import { JobSettings, ImpositionMode, PaperPreset, UIState, JobSettingField, JobTemplate, StorableJobSettings, NumberingPosition } from '../types';
import { getPaperPresets, savePaperPresets, getJobTemplates, saveJobTemplates } from '../utils/presetManager';
import { PAPER_PRESETS, SMART_KEYWORDS } from '../constants';

export interface AppState {
  job: JobSettings;
  ui: UIState;
  past: { job: JobSettings; ui: UIState }[];
  future: { job: JobSettings; ui: UIState }[];
  userFonts: { name: string; fileName: string; path: string; data: Uint8Array }[];
}

export type Action =
  | { type: 'SET_JOB_SETTING'; payload: { field: JobSettingField; value: any } }
  | { type: 'SET_UI_SETTING'; payload: { field: keyof UIState; value: any } }
  | { type: 'SET_NESTED_SETTING'; payload: { parent: string; field: string; value: any } }
  | { type: 'SET_NUMBERING_DOUBLESIDED'; payload: { checked: boolean } }
  | { type: 'SET_PAPER_PRESET'; payload: PaperPreset }
  | { type: 'SET_PAPER_DIMENSION'; payload: { dimension: 'paperWidth' | 'paperHeight'; value: number } }
  | { type: 'ADD_PAPER_PRESET'; payload: PaperPreset }
  | { type: 'DELETE_PAPER_PRESET'; payload: { id: string } }
  | { type: 'ADD_JOB_TEMPLATE'; payload: { template: JobTemplate; uniqueKey: string } }
  | { type: 'DELETE_JOB_TEMPLATE'; payload: { createdAt: number } }
  | { type: 'SET_SELECTED_PAPER'; payload: string }
  | { type: 'SET_SELECTED_TEMPLATE'; payload: string }
  | { type: 'APPLY_TEMPLATE', payload: { templateSettings: StorableJobSettings; sourcePageCount: number; originalSize?: { width: number; height: number }; fileName?: string; filePath?: string } }
  | { type: 'LOAD_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string; originalFileName?: string; isMixedOrientation?: boolean } }
  | { type: 'REPLACE_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string; originalFileName?: string; isMixedOrientation?: boolean } }
  | { type: 'TOGGLE_TWO_PAGE_LAYOUT'; payload: { enabled: boolean } }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET_SETTINGS' }
  | { type: 'RESET_TO_ORIGINAL_SIZE' }
  | { type: 'SET_USER_FONTS'; payload: { name: string; fileName: string; path: string; data: Uint8Array }[] };

const STICKY_SETTINGS_KEY = 'ezimpo_sticky_settings_v361';
const FIX_GEOMETRY_KEY = 'ezimpo_pref_fix_geometry';

const getStickySettings = () => {
  try {
    const saved = localStorage.getItem(STICKY_SETTINGS_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
};

const getInitialFixGeometry = (): boolean => {
  try {
    const saved = localStorage.getItem(FIX_GEOMETRY_KEY);
    if (!saved || saved.trim() === '') return true;
    return JSON.parse(saved);
  } catch {
    return true;
  }
};

const sticky = getStickySettings();

// [NEW] 공장 출하 초기값 (Factory Default) - 로컬 스토리지 등에 구애받지 않는 절대 기준
export const FACTORY_INITIAL_JOB: JobSettings = {
  paperName: 'Indigo A3',
  paperWidth: 430,
  paperHeight: 305,
  rotatePaper: false,
  trimWidth: 210,
  trimHeight: 297,
  sourcePageCount: 1,
  contentScaleX: 210,
  contentScaleY: 297,
  contentRotation: 0,
  isContentScaleUserDefined: false,
  keepRatio: true,
  bleed: 3,
  cropMarkOffset: 3,
  gutterHorizontal: 4,
  gutterVertical: 10,
  bindingGutter: 0,
  fullBleedMode: false,
  creepMargin: 0,
  creepPaperWeight: 0,
  rotatePage1: false,
  doubleSided: false,
  showCropMarks: true,
  showBleedMarks: true,
  showJobInfo: false,
  fixPageGeometry: true,
  enableAutoRotate: true,
  saddleStitchCopy: false,
  stepAndRepeatRotateBackside: false,
  numbering: {
    enabled: false,
    startNumber: 1,
    endNumber: 100,
    step: 1,
    digits: 3,
    prefix: '',
    suffix: '',
    fontSize: 45,
    fontFamily: 'NotoSansKR',
    fontScale: 100,
    bold: false,
    color: { c: 0, m: 0, y: 0, k: 100 },
    cutAndStack: false,
    reverseOrder: false,
    doubleSided: false,
    frontSide: true,
    backSide: false,
    positions: [
      { x: 0, y: 0, enabled: true, rotation: 0, align: 'C', fontSize: 45 },
      { x: 35, y: 0, enabled: false, rotation: 0, align: 'C', fontSize: 45 },
      { x: 0, y: 15, enabled: false, rotation: 0, align: 'C', fontSize: 45 }
    ]
  },
  mode: ImpositionMode.StepAndRepeat,
  autoFlow: false,
  rows: 1,
  cols: 2,
  nUpStackOrder: false,
  nUpReverseOrder: false,
  twoPageLayoutMode: false,
  twoPageSlideWidth: 180,
  twoPageGap: 20,
  twoPageVerticalOffset: 0,
  twoPageHorizontalOffset: 0,
  twoPageBorderEnabled: false,
  twoPageBorderThickness: 0.2,
  twoPageBorderColor: { c: 0, m: 0, y: 0, k: 100 },
  pageNumbering: {
    enabled: false,
    fontFamily: 'NotoSansKR',
    fontSize: 12,
    color: 'black',
    bold: false,
    position: 'bottom-center',
    offsetX: 15,
    offsetY: 16,
    format: '{page}',
    formatEven: '',
    startAtPage: 1,
    pageStartingNumber: 1,
    excludePages: '',
  },
  blankPageConfig: {
    enabled: false,
    frontCount: 0,
    backCount: 0
  },
  userPresets: getPaperPresets(),
  jobTemplates: getJobTemplates(),
  fileName: '',
  filePath: '',
};

function ensureNumberingValidity(numbering: any): any {
  const base = FACTORY_INITIAL_JOB.numbering;
  const effectiveNumbering = numbering || {};
  const validated = { ...base, ...effectiveNumbering };

  validated.positions = (effectiveNumbering.positions || base.positions).map((p: any, idx: number) => ({
    ...base.positions[idx] || base.positions[0],
    ...p,
    rotation: p.rotation !== undefined ? p.rotation : 0,
    align: p.align || 'C',
    fontSize: p.fontSize || effectiveNumbering.fontSize || base.fontSize
  }));

  if (validated.step === undefined) validated.step = 1;
  if (validated.prefix === undefined) validated.prefix = '';
  if (validated.suffix === undefined) validated.suffix = '';
  return validated;
}

export const initialState: AppState = {
  job: {
    ...FACTORY_INITIAL_JOB,
    // 초기 로딩 시에만 Sticky 설정 적용 (이후 리셋은 FACTORY 기준)
    bleed: sticky.bleed !== undefined ? sticky.bleed : FACTORY_INITIAL_JOB.bleed,
    cropMarkOffset: sticky.cropMarkOffset !== undefined ? sticky.cropMarkOffset : FACTORY_INITIAL_JOB.cropMarkOffset,
    gutterHorizontal: sticky.gutterHorizontal !== undefined ? sticky.gutterHorizontal : FACTORY_INITIAL_JOB.gutterHorizontal,
    gutterVertical: sticky.gutterVertical !== undefined ? sticky.gutterVertical : FACTORY_INITIAL_JOB.gutterVertical,
    fixPageGeometry: sticky.fixPageGeometry !== undefined ? sticky.fixPageGeometry : FACTORY_INITIAL_JOB.fixPageGeometry,
    stepAndRepeatRotateBackside: sticky.stepAndRepeatRotateBackside !== undefined ? sticky.stepAndRepeatRotateBackside : FACTORY_INITIAL_JOB.stepAndRepeatRotateBackside,
    numbering: sticky.numbering ? ensureNumberingValidity(sticky.numbering) : FACTORY_INITIAL_JOB.numbering,
    twoPageSlideWidth: sticky.twoPageSlideWidth !== undefined ? sticky.twoPageSlideWidth : FACTORY_INITIAL_JOB.twoPageSlideWidth,
    twoPageGap: sticky.twoPageGap !== undefined ? sticky.twoPageGap : FACTORY_INITIAL_JOB.twoPageGap,
    twoPageVerticalOffset: sticky.twoPageVerticalOffset !== undefined ? sticky.twoPageVerticalOffset : FACTORY_INITIAL_JOB.twoPageVerticalOffset,
    twoPageHorizontalOffset: sticky.twoPageHorizontalOffset !== undefined ? sticky.twoPageHorizontalOffset : FACTORY_INITIAL_JOB.twoPageHorizontalOffset,
    twoPageBorderEnabled: sticky.twoPageBorderEnabled !== undefined ? sticky.twoPageBorderEnabled : FACTORY_INITIAL_JOB.twoPageBorderEnabled,
    twoPageBorderThickness: sticky.twoPageBorderThickness !== undefined ? sticky.twoPageBorderThickness : FACTORY_INITIAL_JOB.twoPageBorderThickness,
    twoPageBorderColor: sticky.twoPageBorderColor || FACTORY_INITIAL_JOB.twoPageBorderColor,
    pageNumbering: sticky.pageNumbering || FACTORY_INITIAL_JOB.pageNumbering,
    blankPageConfig: sticky.blankPageConfig ? { ...sticky.blankPageConfig, enabled: false } : FACTORY_INITIAL_JOB.blankPageConfig,
  },
  ui: {
    totalPageCount: 1,
    currentSheet: 1,
    selectedPaperId: 'Indigo A3',
    selectedTemplateId: '',
    showNumberingInspector: false,
    showBlankPageInspector: false,
    showPageNumberingInspector: false,
    showTwoPageInspector: false,
    isMixedOrientation: false
  },
  past: [],
  future: [],
  userFonts: []
};


/**
 * [NEW] 용지 무게와 페이지 수에 따른 중철 밀림 보정(Creep) 자동 계산
 * - 벌크(Bulk) 지수 1.25 기준 (가장 흔히 쓰이는 오프셋 용지 기준)
 */
function calculateAutoCreep(gsm: number, totalPages: number): number {
  if (gsm <= 0 || totalPages <= 4) return 0;

  // 1. 용지 한 장의 두께(mm) 계산: (무게/1000) * 벌크 지수
  const thickness = (gsm / 1000) * 1.25;

  // 2. 총 시트 수 계산 (4페이지당 1장)
  const numSheets = Math.ceil(totalPages / 4);

  // 3. 밀림 보정값 = (총 시트 수 - 1) * 두께
  // outermost(표지) 대비 innermost(내지 끝)의 물리적 이동 거리
  const result = (numSheets - 1) * thickness;

  // 소수점 2자리까지 반올림
  return Math.round(result * 100) / 100;
}

// 스마트 감지 엔진 (Smart Detect Engine) 헬퍼 함수
function determineSmartSettings(
  currentJob: JobSettings,
  originalFileName: string,
): JobSettings {
  const fileName = originalFileName;
  const { originalSize, sourcePageCount } = currentJob;
  const width = originalSize?.width || 0;
  const height = originalSize?.height || 0;
  const numPages = sourcePageCount;

  const isShortValue = numPages <= 2;
  const lowerName = fileName.toLowerCase();

  // Default settings based on initial state and current job
  let settings: JobSettings = {
    ...initialState.job, // Start with initial state defaults
    ...currentJob, // Overlay current job settings
    // Override specific fields that smart settings should manage
    mode: ImpositionMode.StepAndRepeat, // [FIX] 모든 불러오기 시 기본 모드를 '반복 배열'로 통일하여 의도치 않은 축소 방지
    rotatePage1: false,
    doubleSided: false,
    twoPageLayoutMode: false, // [FIX] 이전 작업의 2P 설정이 남아서 로직이 꼬이는 것 방지
    saddleStitchCopy: false,
    rows: currentJob.rows, // Preserve current rows/cols unless overridden
    cols: currentJob.cols,
    paperWidth: currentJob.paperWidth,
    paperHeight: currentJob.paperHeight,
    trimWidth: currentJob.trimWidth,
    trimHeight: currentJob.trimHeight,
    contentRotation: currentJob.contentRotation,
    autoFlow: currentJob.autoFlow,
    gutterHorizontal: currentJob.gutterHorizontal,
    gutterVertical: currentJob.gutterVertical,
    enableAutoRotate: currentJob.enableAutoRotate,
    nUpStackOrder: currentJob.nUpStackOrder,
    nUpReverseOrder: currentJob.nUpReverseOrder,
    bleed: currentJob.bleed,
    cropMarkOffset: currentJob.cropMarkOffset,
    numbering: currentJob.numbering,
    isContentScaleUserDefined: false, // Reset on new file load
    keepRatio: true, // Reset on new file load
    originalSize: originalSize,
    sourcePageCount: numPages,
    contentScaleX: width,
    contentScaleY: height,
    fileName: fileName,
  };

  // 1순위: [중앙 집중식] 파일명 키워드 감지 (가장 강력한 의도 파악)
  const matchedKeyword = SMART_KEYWORDS.find(sk => {
    const keywords = Array.isArray(sk.keyword) ? sk.keyword : [sk.keyword];
    return keywords.every(k => lowerName.includes(k.toLowerCase()));
  });

  if (matchedKeyword) {
    /* [DISABLED] Adaptive Logic: 사용자 요청으로 개별 키워드 학습 일시 중단
    const overrideKey = `keyword_override_${matchedKeyword.keyword}`;
    let baseSettings: any = matchedKeyword;

    try {
      const overrideJson = localStorage.getItem(overrideKey);
      if (overrideJson) {
        const override = JSON.parse(overrideJson);
        if (override && override.consistencyCount >= 5) {
          baseSettings = { ...matchedKeyword, ...override.settings };
          console.log(`[Adaptive Learning] Applied custom override for keyword "${matchedKeyword.keyword}" (Consistency: ${override.consistencyCount}/5)`);
        }
      }
    } catch (e) {
      console.warn("Error reading adaptive override:", e);
    }
    */
    let baseSettings: any = matchedKeyword;

    if (baseSettings.mode !== undefined) {
      settings.mode = baseSettings.mode;
      settings.rotatePage1 = (baseSettings.mode === ImpositionMode.PerfectBinding || baseSettings.mode === ImpositionMode.CutAndStack);
      settings.doubleSided = (baseSettings.mode === ImpositionMode.PerfectBinding || baseSettings.mode === ImpositionMode.CutAndStack || baseSettings.mode === ImpositionMode.SaddleStitch);
    }
    if (baseSettings.rows !== undefined) settings.rows = baseSettings.rows;
    if (baseSettings.cols !== undefined) settings.cols = baseSettings.cols;

    if (baseSettings.paper) {
      const paperNames = baseSettings.paper.split('|');
      let p: PaperPreset | undefined;
      const allPresets = [...PAPER_PRESETS, ...currentJob.userPresets];
      for (const name of paperNames) {
        p = allPresets.find(pr => pr.name.toLowerCase().includes(name.toLowerCase()));
        if (p) break;
      }

      if (p) {
        settings.paperWidth = p.width;
        settings.paperHeight = p.height;
        settings.paperName = p.name;
      }
    }

    if (baseSettings.autoFlow !== undefined) settings.autoFlow = baseSettings.autoFlow;
    if (baseSettings.gutterHorizontal !== undefined) settings.gutterHorizontal = baseSettings.gutterHorizontal;
    if (baseSettings.gutterVertical !== undefined) settings.gutterVertical = baseSettings.gutterVertical;
    if (baseSettings.enableAutoRotate !== undefined) settings.enableAutoRotate = baseSettings.enableAutoRotate;
    if (baseSettings.twoPageLayoutMode !== undefined) settings.twoPageLayoutMode = baseSettings.twoPageLayoutMode;
    if (baseSettings.nUpStackOrder !== undefined) settings.nUpStackOrder = baseSettings.nUpStackOrder;
    if (baseSettings.nUpReverseOrder !== undefined) settings.nUpReverseOrder = baseSettings.nUpReverseOrder;
    if (baseSettings.trimWidth !== undefined) settings.trimWidth = baseSettings.trimWidth;
    if (baseSettings.trimHeight !== undefined) settings.trimHeight = baseSettings.trimHeight;
    if (baseSettings.contentRotation !== undefined) settings.contentRotation = baseSettings.contentRotation;
    if (baseSettings.paperWidth !== undefined) settings.paperWidth = baseSettings.paperWidth;
    if (baseSettings.paperHeight !== undefined) settings.paperHeight = baseSettings.paperHeight;
    if (baseSettings.paperName !== undefined) settings.paperName = baseSettings.paperName;
    if (baseSettings.stepAndRepeatRotateBackside !== undefined) settings.stepAndRepeatRotateBackside = baseSettings.stepAndRepeatRotateBackside;
    if (baseSettings.doubleSided !== undefined) settings.doubleSided = baseSettings.doubleSided;
    if (baseSettings.rotatePage1 !== undefined) settings.rotatePage1 = baseSettings.rotatePage1;
    if (baseSettings.numbering !== undefined) settings.numbering = ensureNumberingValidity(baseSettings.numbering);
    // settings.isLearned = true; // This flag is not part of JobSettings

    // [New] 사이즈별 세부 설정 (subConfigs) 확인 - 명함 등
    let hasSubConfigMatched = false;
    if ((matchedKeyword as any).subConfigs) {
      const sub = (matchedKeyword as any).subConfigs.find((s: any) =>
        (Math.abs(s.matchWidth - width) <= 5 && Math.abs(s.matchHeight - height) <= 5) ||
        (Math.abs(s.matchWidth - height) <= 5 && Math.abs(s.matchHeight - width) <= 5)
      );
      if (sub) {
        hasSubConfigMatched = true;
        if (sub.gutterHorizontal !== undefined) settings.gutterHorizontal = sub.gutterHorizontal;
        if (sub.gutterVertical !== undefined) settings.gutterVertical = sub.gutterVertical;
        if (sub.rows !== undefined) settings.rows = sub.rows;
        if (sub.cols !== undefined) settings.cols = sub.cols;
        if (sub.trimWidth !== undefined) settings.trimWidth = sub.trimWidth;
        if (sub.trimHeight !== undefined) settings.trimHeight = sub.trimHeight;
        if (sub.contentRotation !== undefined) settings.contentRotation = sub.contentRotation;
        if (sub.bleed !== undefined) settings.bleed = sub.bleed;
        if (sub.cropMarkOffset !== undefined) settings.cropMarkOffset = sub.cropMarkOffset;
        if (sub.stepAndRepeatRotateBackside !== undefined) settings.stepAndRepeatRotateBackside = sub.stepAndRepeatRotateBackside;
      }
    }

    // [New] 명함 키워드이면서 2페이지면 자동 양면 체크
    const isBizCard = Array.isArray(matchedKeyword.keyword) 
      ? matchedKeyword.keyword.includes('명함') 
      : matchedKeyword.keyword === '명함';
      
    if (isBizCard && numPages === 2) {
      settings.doubleSided = true;
    }

    // [New] '티켓'이나 '쿠폰' 키워드가 포함된 경우 페이지 수와 관계없이 반복 배열(StepAndRepeat) 모드 강제
    if (matchedKeyword.description && (matchedKeyword.description.includes('티켓') || matchedKeyword.description.includes('쿠폰'))) {
      settings.mode = ImpositionMode.StepAndRepeat;
    }

    // [FIX] Keyword Defaulting: If keyword group doesn't specify trim, default to ORIGINAL size
    // This prevents 'leaking' settings from a previous job (e.g. A4 -> Ticket)
    const topLevelTrimOverride = (matchedKeyword as any).trimWidth !== undefined;
    const hasTrimOverride = topLevelTrimOverride || hasSubConfigMatched;

    if (!hasTrimOverride) {
      settings.trimWidth = width;
      settings.trimHeight = height;
      settings.contentScaleX = width;
      settings.contentScaleY = height;
    }
  }

  // 문서 사이즈 그룹화 (Fuzzy Matching, 15mm 오차 허용)
  const isA4Like = (w: number, h: number) => (Math.abs(w - 210) <= 15 && Math.abs(h - 297) <= 15) || (Math.abs(w - 297) <= 15 && Math.abs(h - 210) <= 15);
  const isBizCardLike = (w: number, h: number) =>
    (Math.abs(w - 90) <= 15 && Math.abs(h - 50) <= 15) || (Math.abs(w - 50) <= 15 && Math.abs(h - 90) <= 15) ||
    (Math.abs(w - 92) <= 15 && Math.abs(h - 52) <= 15) || (Math.abs(w - 52) <= 15 && Math.abs(h - 92) <= 15);

  let fuzzySizeKey = 'custom';
  if (isA4Like(width, height)) fuzzySizeKey = '210x297';
  else if (isBizCardLike(width, height)) fuzzySizeKey = '90x50';

  const categoryKey = isShortValue ? 'Short' : 'Long';
  const learningKey = `smart_v362_${fuzzySizeKey}_${categoryKey}`; // v3.6.2 전용 키로 확장

  /* [DISABLED] 2순위: 사용자 이전 내보내기 학습 이력 적용 (사용자 요청으로 잠시 중단)
  try {
    const learnedJson = localStorage.getItem(learningKey);
    if (learnedJson) {
      const parsed = JSON.parse(learnedJson);
      if (parsed) {
        if (parsed.mode !== undefined) settings.mode = parsed.mode;
        if (parsed.rows !== undefined) settings.rows = parsed.rows;
        if (parsed.cols !== undefined) settings.cols = parsed.cols;
        if (parsed.width !== undefined && parsed.height !== undefined) {
          settings.paperWidth = parsed.width;
          settings.paperHeight = parsed.height;
          settings.paperName = (currentJob.userPresets.find(p => p.width === parsed.width && p.height === parsed.height)?.name || PAPER_PRESETS.find(p => p.width === parsed.width && p.height === parsed.height)?.name || 'Custom');
        }
        if (parsed.trimWidth !== undefined) settings.trimWidth = parsed.trimWidth;
        if (parsed.trimHeight !== undefined) settings.trimHeight = parsed.trimHeight;
        if (parsed.gutterHorizontal !== undefined) settings.gutterHorizontal = parsed.gutterHorizontal;
        if (parsed.gutterVertical !== undefined) settings.gutterVertical = parsed.gutterVertical;
        if (parsed.contentRotation !== undefined) settings.contentRotation = parsed.contentRotation;
        if (parsed.enableAutoRotate !== undefined) settings.enableAutoRotate = parsed.enableAutoRotate;
        if (parsed.doubleSided !== undefined) settings.doubleSided = parsed.doubleSided;
        if (parsed.rotatePage1 !== undefined) settings.rotatePage1 = parsed.rotatePage1;
        if (parsed.nUpStackOrder !== undefined) settings.nUpStackOrder = parsed.nUpStackOrder;
        if (parsed.nUpReverseOrder !== undefined) settings.nUpReverseOrder = parsed.nUpReverseOrder;
        if (parsed.twoPageLayoutMode !== undefined) settings.twoPageLayoutMode = parsed.twoPageLayoutMode;
        if (parsed.numbering !== undefined) settings.numbering = ensureNumberingValidity(parsed.numbering);
      }
    }
  } catch (e) {
    console.warn("Failed to read learned smart settings:", e);
  }
  */

  // 3순위: 휴리스틱 알고리즘 (학습 데이터가 없을 때의 기본 최적 사이즈 추론)
  if (!settings.paperWidth) {
    const allPresets = [...PAPER_PRESETS, ...currentJob.userPresets];
    if (isA4Like(width, height) && !isShortValue) {
      const indigoA3 = allPresets.find(p => p.width === 430 && p.height === 305);
      if (indigoA3) { settings.paperWidth = indigoA3.width; settings.paperHeight = indigoA3.height; settings.paperName = indigoA3.name; }
    } else if (isA4Like(width, height) && isShortValue) {
      const p464 = allPresets.find(p => p.width === 468 && p.height === 318);
      if (p464) { settings.paperWidth = p464.width; settings.paperHeight = p464.height; settings.paperName = p464.name; }
    } else if (isBizCardLike(width, height)) {
      const p464 = allPresets.find(p => p.width === 468 && p.height === 318);
      if (p464) { settings.paperWidth = p464.width; settings.paperHeight = p464.height; settings.paperName = p464.name; }
    }
  }

  // 4순위: 기본 규격 확정 (키워드에서 정의되지 않은 경우 원본 그대로 사용)
  const isTrimDefinedBySmart = (matchedKeyword && ((matchedKeyword as any).trimWidth !== undefined || (matchedKeyword as any).subConfigs)) || false;

  if (!isTrimDefinedBySmart) {
    settings.trimWidth = width;
    settings.trimHeight = height;
    settings.contentScaleX = width;
    settings.contentScaleY = height;
  }

  // [NEW] 파일 로드 시 용지 무게가 설정되어 있다면 밀림 보정값 자동 업데이트
  if (settings.creepPaperWeight > 0) {
    settings.creepMargin = calculateAutoCreep(settings.creepPaperWeight, numPages);
  }

  return settings;
}

// [Sticky Persistence Helper]
function saveStickySettings(job: JobSettings) {
  const stickyData = {
    bleed: job.bleed,
    cropMarkOffset: job.cropMarkOffset,
    gutterHorizontal: job.gutterHorizontal,
    gutterVertical: job.gutterVertical,
    fixPageGeometry: job.fixPageGeometry,
    numbering: job.numbering,
    pageNumbering: job.pageNumbering,
    blankPageConfig: job.blankPageConfig,
    twoPageSlideWidth: job.twoPageSlideWidth,
    twoPageGap: job.twoPageGap,
    twoPageVerticalOffset: job.twoPageVerticalOffset,
    twoPageHorizontalOffset: job.twoPageHorizontalOffset,
    twoPageBorderEnabled: job.twoPageBorderEnabled,
    twoPageBorderThickness: job.twoPageBorderThickness,
    twoPageBorderColor: job.twoPageBorderColor,
    stepAndRepeatRotateBackside: job.stepAndRepeatRotateBackside,
    isContentScaleUserDefined: job.isContentScaleUserDefined
  };
  localStorage.setItem(STICKY_SETTINGS_KEY, JSON.stringify(stickyData));
}

const MAX_HISTORY = 50;

/**
 * Pushes the current state to the 'past' stack and clears 'future'.
 * Only clones job and relevant ui state to save memory.
 */
const pushHistory = (state: AppState): AppState => {
  const currentSnapshot = JSON.parse(JSON.stringify({ job: state.job, ui: state.ui }));
  const lastSnapshot = state.past[state.past.length - 1];

  // Identical snapshot check
  if (lastSnapshot && JSON.stringify(lastSnapshot) === JSON.stringify(currentSnapshot)) {
    return state;
  }

  return {
    ...state,
    past: [...state.past.slice(-MAX_HISTORY + 1), currentSnapshot],
    future: []
  };
};

export const appReducer = (state: AppState, action: Action): AppState => {
  // 1. Handle History Actions
  if (action.type === 'UNDO') {
    if (state.past.length === 0) return state;
    const prev = state.past[state.past.length - 1];
    const newPast = state.past.slice(0, state.past.length - 1);
    return {
      ...state,
      job: prev.job,
      ui: { ...prev.ui, currentSheet: state.ui.currentSheet }, // Sheet navigation preserved
      past: newPast,
      future: [{ job: JSON.parse(JSON.stringify(state.job)), ui: JSON.parse(JSON.stringify(state.ui)) }, ...state.future]
    };
  }

  if (action.type === 'REDO') {
    if (state.future.length === 0) return state;
    const next = state.future[0];
    const newFuture = state.future.slice(1);
    return {
      ...state,
      job: next.job,
      ui: { ...next.ui, currentSheet: state.ui.currentSheet },
      past: [...state.past, { job: JSON.parse(JSON.stringify(state.job)), ui: JSON.parse(JSON.stringify(state.ui)) }],
      future: newFuture
    };
  }

  // 2. Decide if this action should push history BEFORE changes
  const historyTriggerActions = [
    'SET_JOB_SETTING',
    'SET_NESTED_SETTING',
    'SET_NUMBERING_DOUBLESIDED',
    'SET_PAPER_PRESET',
    'SET_PAPER_DIMENSION',
    'APPLY_TEMPLATE',
    'TOGGLE_TWO_PAGE_LAYOUT',
    'RESET_SETTINGS',
    'RESET_TO_ORIGINAL_SIZE',
    'LOAD_FILE_SUCCESS',
    'REPLACE_FILE_SUCCESS'
  ];

  let activeState = state;
  if (historyTriggerActions.includes(action.type)) {
    activeState = pushHistory(state);
  }

  // 3. Process action in rawReducer
  const nextState = rawReducer(activeState, action);

  // 4. Sticky Settings Handling
  if (historyTriggerActions.includes(action.type)) {
    saveStickySettings(nextState.job);
    if (action.type === 'SET_JOB_SETTING' && (action.payload as any).field === 'fixPageGeometry') {
      localStorage.setItem(FIX_GEOMETRY_KEY, JSON.stringify((action.payload as any).value));
    }
  }

  return nextState;
};

function rawReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_JOB_SETTING': {
      const { field, value } = action.payload;

      if (field === 'fixPageGeometry') {
        localStorage.setItem(FIX_GEOMETRY_KEY, JSON.stringify(value));
      }

      let nextJob = { ...state.job, [field]: value };

      // [NEW] 밀림 보정 자동 계산 로직 연동
      if (field === 'creepPaperWeight') {
        // 용지 무게가 입력되면 현재 페이지 수 기준으로 보정값 자동 계산
        nextJob.creepMargin = calculateAutoCreep(value, state.ui.totalPageCount);
      }

      if (field === 'contentScaleX' || field === 'contentScaleY') {
        nextJob.isContentScaleUserDefined = true;

        // [USER REQUEST] 재단 사이즈도 자동으로 입력받은 스케일에 맞춤 (사용자가 원하면 나중에 수정 가능)
        nextJob.trimWidth = nextJob.contentScaleX || 0;
        nextJob.trimHeight = nextJob.contentScaleY || 0;
      }

      if (field === 'rotatePage1') {
        const isShiftModeEntering = !value && (nextJob.mode === ImpositionMode.PerfectBinding || nextJob.mode === ImpositionMode.CutAndStack);
        if (isShiftModeEntering) {
          nextJob.gutterHorizontal = 0;
          nextJob.gutterVertical = 0;
        }
      }

      if (field === 'enableAutoRotate') {
        // [FIX] No-Swap Toggle: 
        // 이전에는 자동 회전 토글 시 '강제로' 가로/세로를 뒤바꿨으나 (Swap), 
        // 이는 아크로벳 등으로 이미 회전된 문서를 불러왔을 때 
        // 사용자가 의도한 재단 방향과 이미지를 어긋나게 만드는(Vertical image in Horizontal trim) 원인이 되었습니다.
        // 이제는 방향 정보를 그대로 유지하고 '회전 계산' 단계(rotationLogic.ts)에서만 처리하도록 하여 정합성을 보장합니다.
        nextJob.enableAutoRotate = value;
      }

      if (field === 'mode') {
        const newMode = value as ImpositionMode;
        nextJob.creepMargin = 0;
        // 모드 변경 시 풀블리드 초기화 (안전장치)
        nextJob.fullBleedMode = false;

        switch (newMode) {
          case ImpositionMode.SaddleStitch:
            nextJob.rotatePage1 = false;
            nextJob.saddleStitchCopy = false; // 기본값은 꺼짐
            break;
          case ImpositionMode.PerfectBinding:
            // [FIX] Restore rotatePage1 default to true for PerfectBinding
            nextJob.rotatePage1 = true;
            nextJob.doubleSided = true;
            break;
          case ImpositionMode.CutAndStack:
            nextJob.rotatePage1 = true;
            nextJob.doubleSided = true;
            break;
          case ImpositionMode.StepAndRepeat:
            nextJob.rotatePage1 = false;
            nextJob.doubleSided = false;
            break;
          case ImpositionMode.NUp:
            nextJob.rotatePage1 = false;
            nextJob.doubleSided = false;
            nextJob.nUpStackOrder = false;
            nextJob.nUpReverseOrder = false;
            break;
        }

        if (newMode !== ImpositionMode.PerfectBinding) {
          nextJob.blankPageConfig = { ...nextJob.blankPageConfig, enabled: false };
        }
      }

      let nextUI = { ...state.ui };
      if (field === 'mode' && value !== ImpositionMode.PerfectBinding) {
        nextUI.showBlankPageInspector = false;
      }

      return { ...state, job: nextJob, ui: nextUI };
    }
    case 'SET_UI_SETTING':
      return { ...state, ui: { ...state.ui, [action.payload.field]: action.payload.value } };
    case 'SET_NESTED_SETTING': {
      const { parent, field, value } = action.payload;
      const nextJobState = {
        ...state.job,
        [parent]: {
          ...(state.job[parent as keyof Pick<JobSettings, 'numbering' | 'pageNumbering' | 'blankPageConfig'>] as any),
          [field]: value
        }
      };

      if (parent === 'numbering') {
        if (field === 'enabled') {
          if (state.job.mode === ImpositionMode.StepAndRepeat) {
            nextJobState.doubleSided = value ? nextJobState.numbering.doubleSided : false;
          }
        }
      }
      return { ...state, job: nextJobState };
    }
    case 'SET_NUMBERING_DOUBLESIDED': {
      const { checked } = action.payload;
      return {
        ...state,
        job: {
          ...state.job,
          doubleSided: checked,
          numbering: { ...state.job.numbering, doubleSided: checked }
        }
      };
    }
    case 'RESET_TO_ORIGINAL_SIZE': {
      if (!state.job.originalSize) return state;
      const { width, height } = state.job.originalSize;
      return {
        ...state,
        job: {
          ...state.job,
          trimWidth: width,
          trimHeight: height,
          contentScaleX: width,
          contentScaleY: height,
          isContentScaleUserDefined: false
        }
      };
    }
    case 'TOGGLE_TWO_PAGE_LAYOUT': {
      const { enabled } = action.payload;
      if (enabled) {
        return {
          ...state,
          job: {
            ...state.job,
            twoPageLayoutMode: true,
            preTwoPageTrimWidth: state.job.trimWidth,
            preTwoPageTrimHeight: state.job.trimHeight,
            trimWidth: 210,
            trimHeight: 297,
            enableAutoRotate: false,
          },
        };
      } else {
        return {
          ...state,
          job: {
            ...state.job,
            twoPageLayoutMode: false,
            trimWidth: state.job.preTwoPageTrimWidth ?? state.job.trimWidth,
            trimHeight: state.job.preTwoPageTrimHeight ?? state.job.trimHeight,
            preTwoPageTrimWidth: undefined,
            preTwoPageTrimHeight: undefined,
          },
        };
      }
    }
    case 'SET_PAPER_PRESET': {
      const preset = action.payload;
      return {
        ...state,
        job: { ...state.job, paperName: preset.name, paperWidth: preset.width, paperHeight: preset.height },
        ui: { ...state.ui, selectedPaperId: preset.isCustom ? String(preset.id) : preset.name }
      };
    }
    case 'SET_PAPER_DIMENSION': {
      const { dimension, value } = action.payload;
      const newJob = { ...state.job, [dimension]: value };
      const allPresets = [...PAPER_PRESETS, ...state.job.userPresets];
      const matched = allPresets.find(p => p.width === (dimension === 'paperWidth' ? value : newJob.paperWidth) && p.height === (dimension === 'paperHeight' ? value : newJob.paperHeight));
      return {
        ...state,
        job: { ...newJob, paperName: matched ? matched.name : `${newJob.paperWidth}*${newJob.paperHeight}` },
        ui: { ...state.ui, selectedPaperId: matched ? (matched.isCustom ? String(matched.id) : matched.name) : 'custom' }
      };
    }
    case 'ADD_PAPER_PRESET': {
      const updatedPresets = [...state.job.userPresets, action.payload];
      savePaperPresets(updatedPresets);
      return { ...state, job: { ...state.job, userPresets: updatedPresets }, ui: { ...state.ui, selectedPaperId: String(action.payload.id) } };
    }
    case 'DELETE_PAPER_PRESET': {
      const updatedPresets = state.job.userPresets.filter(p => String(p.id) !== action.payload.id);
      savePaperPresets(updatedPresets);
      const defaultPaper = PAPER_PRESETS[0];
      return {
        ...state,
        job: { ...state.job, userPresets: updatedPresets, paperName: defaultPaper.name, paperWidth: defaultPaper.width, paperHeight: defaultPaper.height },
        ui: { ...state.ui, selectedPaperId: defaultPaper.name }
      };
    }
    case 'ADD_JOB_TEMPLATE': {
      const { template } = action.payload;
      const updatedTemplates = [...state.job.jobTemplates, template];
      saveJobTemplates(updatedTemplates);
      return {
        ...state,
        job: { ...state.job, jobTemplates: updatedTemplates },
        ui: { ...state.ui, selectedTemplateId: String(template.createdAt) },
      };
    }
    case 'DELETE_JOB_TEMPLATE': {
      const { createdAt } = action.payload;
      const templateToDelete = state.job.jobTemplates.find(t => t.createdAt === createdAt);
      if (templateToDelete?.isDefault) {
        return state;
      }
      const updatedTemplates = state.job.jobTemplates.filter(t => t.createdAt !== createdAt);
      saveJobTemplates(updatedTemplates);
      return {
        ...state,
        job: { ...state.job, jobTemplates: updatedTemplates },
        ui: { ...state.ui, selectedTemplateId: '' },
      };
    }
    case 'SET_SELECTED_PAPER': return { ...state, ui: { ...state.ui, selectedPaperId: action.payload } };
    case 'SET_SELECTED_TEMPLATE': return { ...state, ui: { ...state.ui, selectedTemplateId: action.payload } };
    case 'SET_USER_FONTS': return { ...state, userFonts: action.payload };
    case 'APPLY_TEMPLATE': {
      const { templateSettings, sourcePageCount, originalSize, fileName, filePath } = action.payload;
      const allPresets = [...PAPER_PRESETS, ...state.job.userPresets];
      const matchedPreset = allPresets.find(p => p.width === templateSettings.paperWidth && p.height === templateSettings.paperHeight);
      const newSelectedPaperId = matchedPreset ? (matchedPreset.isCustom ? String(matchedPreset.id) : matchedPreset.name) : 'custom';

      const fixedNumbering = ensureNumberingValidity(templateSettings.numbering);
      const fixedBlankPage = templateSettings.blankPageConfig || initialState.job.blankPageConfig;
      const fixedPageNumbering = templateSettings.pageNumbering || initialState.job.pageNumbering;

      if (templateSettings.mode !== ImpositionMode.PerfectBinding) {
        fixedBlankPage.enabled = false;
      }

      return {
        ...state,
        job: {
          ...initialState.job,
          userPresets: state.job.userPresets,
          jobTemplates: state.job.jobTemplates,
          ...templateSettings,
          numbering: fixedNumbering,
          blankPageConfig: fixedBlankPage,
          pageNumbering: fixedPageNumbering,
          sourcePageCount,
          originalSize,
          // [FIX] 프리셋 적용 시 파일 정보(fileName, filePath) 유지
          fileName: fileName || state.job.fileName,
          filePath: filePath || state.job.filePath,
          // [FIX] 프리셋 적용 시 원본 스케일 처리: 프리셋에 저장된 값이 없으면 현재 파일의 실제 크기를 사용 (A4 리셋 방지)
          contentScaleX: templateSettings.contentScaleX ?? (originalSize?.width ?? initialState.job.contentScaleX),
          contentScaleY: templateSettings.contentScaleY ?? (originalSize?.height ?? initialState.job.contentScaleY),
          isContentScaleUserDefined: templateSettings.isContentScaleUserDefined ?? false
        },
        ui: { ...state.ui, currentSheet: 1, selectedPaperId: newSelectedPaperId, showBlankPageInspector: false }
      };
    }
    case 'LOAD_FILE_SUCCESS': {
      const { numPages, width, height, filePath, originalFileName, isMixedOrientation } = action.payload as any;
      const userFileName = originalFileName || (filePath ? filePath.split(/[\\/]/).pop() || '' : '');
      const updatedJob = {
        ...state.job,
        sourcePageCount: numPages,
        originalSize: { width, height },
        trimWidth: width,
        trimHeight: height,
        contentScaleX: width,
        contentScaleY: height,
        fileName: userFileName,
        filePath: filePath
      };
      
      const smartSettings = determineSmartSettings(updatedJob, userFileName);
      
      return {
        ...state,
        job: smartSettings,
        ui: { 
          ...state.ui, 
          currentSheet: 1, 
          totalPageCount: numPages,
          isMixedOrientation: isMixedOrientation || false 
        }
      };
    }
    case 'REPLACE_FILE_SUCCESS': {
      const { numPages, width, height, filePath, originalFileName, isMixedOrientation } = action.payload as any;
      const userFileName = originalFileName || (filePath ? filePath.split(/[\\/]/).pop() || '' : '');

      // [MOD] 파일 교체 시 기존 설정을 100% 유지 (스마트 학습 기능을 거치지 않음)
      return {
        ...state,
        job: {
          ...state.job,
          sourcePageCount: numPages,
          originalSize: { width, height },
          // [REFINE] 원본 사이즈 가이드는 새 파일 기준으로 갱신
          contentScaleX: width,
          contentScaleY: height,
          fileName: userFileName,
          // [NEW] 파일이 교체되었으므로 내보내기용 경로(filePath) 갱신
          filePath: filePath 
        },
        ui: {
          ...state.ui,
          currentSheet: 1,
          totalPageCount: numPages,
          isMixedOrientation: isMixedOrientation || false
        },
      };
    }
    case 'RESET_SETTINGS':
      return {
        ...state,
        job: {
          ...FACTORY_INITIAL_JOB,
          userPresets: getPaperPresets(),
          jobTemplates: getJobTemplates(),
          fixPageGeometry: getInitialFixGeometry()
        },
        ui: initialState.ui
      };
    default: return state;
  }
}
