import { JobSettings, ImpositionMode, PaperPreset, UIState, JobSettingField, JobTemplate, StorableJobSettings, NumberingPosition, UserKeyword, ExportHistoryItem } from '../types';
import { getPaperPresets, savePaperPresets, getJobTemplates, saveJobTemplates } from '../utils/presetManager';
import { PAPER_PRESETS, SMART_KEYWORDS } from '../constants';

const STICKY_SETTINGS_KEY = 'ezimpo_sticky_settings_v361';
const USER_KEYWORDS_KEY = 'ezimpo_user_keywords';
const EXPORT_HISTORY_KEY = 'ezimpo_export_history';
const FIX_GEOMETRY_KEY = 'ezimpo_pref_fix_geometry';
const PRIVACY_AGREED_KEY = 'ezimpo_privacy_agreed_v365'; // [NEW] v3.6.5 보안 업데이트 키

export interface AppState {
  job: JobSettings;
  ui: UIState;
  past: { job: JobSettings; ui: UIState }[];
  future: { job: JobSettings; ui: UIState }[];
  userFonts: { name: string; fileName: string; path: string; data: Uint8Array }[];
  userKeywords: UserKeyword[];
  exportHistory: ExportHistoryItem[];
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
  | { type: 'LOAD_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string; originalFileName?: string; isMixedOrientation?: boolean; blankPageIndices?: number[] } }
  | { type: 'REPLACE_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string; originalFileName?: string; isMixedOrientation?: boolean; blankPageIndices?: number[] } }
  | { type: 'LOAD_BACK_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string; originalFileName?: string; blankPageIndices?: number[] } }
  | { type: 'TOGGLE_TWO_PAGE_LAYOUT'; payload: { enabled: boolean } }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET_SETTINGS' }
  | { type: 'RESET_TO_ORIGINAL_SIZE' }
  | { type: 'SET_USER_FONTS'; payload: { name: string; fileName: string; path: string; data: Uint8Array }[] }
  | { type: 'ADD_USER_KEYWORD'; payload: UserKeyword }
  | { type: 'DELETE_USER_KEYWORD'; payload: string }
  | { type: 'PUSH_EXPORT_HISTORY'; payload: ExportHistoryItem }
  | { type: 'TOGGLE_KEYWORD_MANAGER'; payload?: boolean }
  | { type: 'OPEN_PDF_MERGE'; payload?: 'combine' | 'split' | 'edit' }
  | { type: 'CLOSE_PDF_MERGE' }
  | { type: 'SET_PRIVACY_AGREE'; payload: boolean }
  | { type: 'SET_ENGINE_PAUSED'; payload: boolean }
  | { type: 'RESET_STATE' }
  | { type: 'UPDATE_USER_KEYWORD'; payload: { oldKeyword: string; newKeyword: UserKeyword } };

/**
 * [NEW] 용지 무게와 페이지 수에 따른 중철 밀림 보정(Creep) 자동 계산
 */
function calculateAutoCreep(gsm: number, totalPages: number): number {
  if (gsm <= 0 || totalPages <= 4) return 0;
  const thickness = (gsm / 1000) * 1.25;
  const numSheets = Math.ceil(totalPages / 4);
  const result = (numSheets - 1) * thickness;
  return Math.round(result * 100) / 100;
}

// [NEW] 공장 출하 초기값 (Factory Default)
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
  trimAspectRatioLocked: false,
  autoShrinkEnabled: false,
  bleed: 3,
  cropMarkOffset: 3,
  gutterHorizontal: 0,
  gutterVertical: 0,
  bindingGutter: 0,
  fullBleedMode: false,
  creepMargin: 0,
  creepPaperWeight: 0,
  rotatePage1: true,
  doubleSided: true,
  showCropMarks: true,
  showBleedMarks: true,
  showJobInfo: false,
  skipBlankMarks: true,
  fixPageGeometry: true,
  enableAutoRotate: false,
  shiftModeGap: 4,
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
      { x: 35, y: 0, enabled: false, rotation: 180, align: 'C', fontSize: 45 },
      { x: 0, y: 15, enabled: false, rotation: 0, align: 'C', fontSize: 45 }
    ]
  },
  mode: ImpositionMode.PerfectBinding,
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
  twoPageBorderColor: { c: 0, m: 0, y: 0, k: 30 },
  pageNumbering: {
    enabled: false,
    startAtPage: 1,
    pageStartingNumber: 1,
    fontSize: 10,
    fontFamily: 'Helvetica',
    position: 'bottom-center',
    color: 'black',
    bold: false,
    offsetX: 0,
    offsetY: 10,
    format: '{page}',
    excludePages: ''
  },
  blankPageConfig: {
    enabled: false,
    frontCount: 0,
    backCount: 0
  },
  repeatBackPage: false,
  backSourcePageCount: 0,
  userPresets: [],
  jobTemplates: []
};

// [NEW] 기본 키워드 변환 헬퍼
const convertBuiltinToUserKeywords = (builtins: any[]): UserKeyword[] => {
  return builtins.map(sk => {
    const paperName = sk.paperName || sk.paper || FACTORY_INITIAL_JOB.paperName;
    const preset = PAPER_PRESETS.find(p => p.name.toLowerCase().includes(paperName.toLowerCase()));
    
    return {
      keyword: Array.isArray(sk.keyword) ? sk.keyword.join(',') : sk.keyword,
      description: sk.description || '',
      settings: {
        ...FACTORY_INITIAL_JOB,
        mode: sk.mode ?? FACTORY_INITIAL_JOB.mode,
        paperName: preset ? preset.name : paperName,
        paperWidth: preset ? preset.width : (sk.paperWidth || FACTORY_INITIAL_JOB.paperWidth),
        paperHeight: preset ? preset.height : (sk.paperHeight || FACTORY_INITIAL_JOB.paperHeight),
        trimWidth: sk.trimWidth || 0,
        trimHeight: sk.trimHeight || 0,
        rows: sk.rows || FACTORY_INITIAL_JOB.rows,
        cols: sk.cols || FACTORY_INITIAL_JOB.cols,
        gutterHorizontal: sk.gutterHorizontal || 0,
        gutterVertical: sk.gutterVertical || 0,
        bleed: sk.bleed || 3,
        cropMarkOffset: sk.cropMarkOffset || 3,
        autoFlow: sk.autoFlow ?? true,
        stepAndRepeatRotateBackside: sk.stepAndRepeatRotateBackside || false,
        doubleSided: sk.doubleSided ?? true,
        rotatePage1: sk.rotatePage1 ?? (sk.mode === ImpositionMode.PerfectBinding || sk.mode === ImpositionMode.CutAndStack),
        twoPageLayoutMode: sk.twoPageLayoutMode || false
      }
    };
  });
};

const getUserKeywords = (): UserKeyword[] => {
  try {
    const saved = localStorage.getItem(USER_KEYWORDS_KEY);
    if (!saved) return convertBuiltinToUserKeywords(SMART_KEYWORDS);
    return JSON.parse(saved);
  } catch { return convertBuiltinToUserKeywords(SMART_KEYWORDS); }
};

const getExportHistory = (): ExportHistoryItem[] => {
  try {
    const saved = localStorage.getItem(EXPORT_HISTORY_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch { return []; }
};

const getStickySettings = () => {
  try {
    const saved = localStorage.getItem(STICKY_SETTINGS_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch { return {}; }
};

const getPrivacyAgreed = (): boolean => {
  try {
    const saved = localStorage.getItem(PRIVACY_AGREED_KEY);
    return saved === 'true';
  } catch { return false; }
};

const sticky = getStickySettings();

const getInitialFixGeometry = (): boolean => {
  try {
    const saved = localStorage.getItem(FIX_GEOMETRY_KEY);
    if (!saved || saved.trim() === '') return true;
    return JSON.parse(saved);
  } catch { return true; }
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
  return validated;
}

export const initialState: AppState = {
  job: {
    ...FACTORY_INITIAL_JOB,
    bleed: sticky.bleed !== undefined ? sticky.bleed : FACTORY_INITIAL_JOB.bleed,
    cropMarkOffset: sticky.cropMarkOffset !== undefined ? sticky.cropMarkOffset : FACTORY_INITIAL_JOB.cropMarkOffset,
    gutterHorizontal: sticky.gutterHorizontal !== undefined ? sticky.gutterHorizontal : FACTORY_INITIAL_JOB.gutterHorizontal,
    gutterVertical: sticky.gutterVertical !== undefined ? sticky.gutterVertical : FACTORY_INITIAL_JOB.gutterVertical,
    fixPageGeometry: sticky.fixPageGeometry !== undefined ? sticky.fixPageGeometry : FACTORY_INITIAL_JOB.fixPageGeometry,
    showCropMarks: sticky.showCropMarks !== undefined ? sticky.showCropMarks : FACTORY_INITIAL_JOB.showCropMarks,
    showBleedMarks: sticky.showBleedMarks !== undefined ? sticky.showBleedMarks : FACTORY_INITIAL_JOB.showBleedMarks,
    showJobInfo: sticky.showJobInfo !== undefined ? sticky.showJobInfo : FACTORY_INITIAL_JOB.showJobInfo,
    skipBlankMarks: sticky.skipBlankMarks !== undefined ? sticky.skipBlankMarks : FACTORY_INITIAL_JOB.skipBlankMarks,
    numbering: sticky.numbering ? ensureNumberingValidity(sticky.numbering) : FACTORY_INITIAL_JOB.numbering,
    userPresets: getPaperPresets(),
    jobTemplates: getJobTemplates()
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
    isMixedOrientation: false,
    showPdfMergeModal: false,
    pdfMergeModalTab: 'combine',
    privacyAgreed: getPrivacyAgreed(),
    isEnginePaused: false
  },
  past: [],
  future: [],
  userFonts: [],
  userKeywords: getUserKeywords(),
  exportHistory: getExportHistory()
};

// 스마트 감지 엔진 (Smart Detect Engine) 헬퍼 함수
function determineSmartSettings(
  currentJob: JobSettings,
  originalFileName: string,
  userKeywords: UserKeyword[] = []
): JobSettings {
  const fileName = originalFileName;
  const { originalSize, sourcePageCount } = currentJob;
  const width = originalSize?.width || 0;
  const height = originalSize?.height || 0;
  const numPages = sourcePageCount;

  const lowers = fileName.toLowerCase();

  let settings: JobSettings = {
    ...initialState.job,
    ...currentJob,
    mode: numPages <= 2 ? ImpositionMode.StepAndRepeat : ImpositionMode.PerfectBinding,
    rotatePage1: numPages > 2,
    doubleSided: true,
    twoPageLayoutMode: false,
    saddleStitchCopy: false,
    isContentScaleUserDefined: false,
    keepRatio: true,
    originalSize: originalSize,
    sourcePageCount: numPages,
    contentScaleX: width,
    contentScaleY: height,
    fileName: fileName,
    blankPageIndices: currentJob.blankPageIndices
  };

  // 1순위: 사용자 정의 키워드 감지
  const matchedUserKeyword = userKeywords.find(uk => {
    const parts = uk.keyword.split(',').map(p => p.trim().toLowerCase());
    return parts.every(p => lowers.includes(p));
  });

  if (matchedUserKeyword) {
    const saved = matchedUserKeyword.settings;
    settings = {
      ...settings,
      ...saved,
      originalSize: { width, height },
      sourcePageCount: numPages,
      fileName: fileName,
      filePath: currentJob.filePath
    };
    if (saved.trimWidth > 0) settings.contentScaleX = saved.trimWidth;
    else settings.contentScaleX = width;

    if (saved.trimHeight > 0) settings.contentScaleY = saved.trimHeight;
    else settings.contentScaleY = height;
  }

  const matchedBuiltin = SMART_KEYWORDS.find(sk => {
    const kws = Array.isArray(sk.keyword) ? sk.keyword : [sk.keyword];
    return kws.every(k => lowers.includes(k.toLowerCase()));
  });

  if (matchedBuiltin) {
    let bs: any = matchedBuiltin;
    if (bs.mode !== undefined) {
      settings.mode = bs.mode;
      settings.rotatePage1 = (bs.mode === ImpositionMode.PerfectBinding || bs.mode === ImpositionMode.CutAndStack);
      settings.doubleSided = (bs.mode === ImpositionMode.PerfectBinding || bs.mode === ImpositionMode.CutAndStack || bs.mode === ImpositionMode.SaddleStitch);
    }
    if (bs.rows !== undefined) settings.rows = bs.rows;
    if (bs.cols !== undefined) settings.cols = bs.cols;
    if (bs.paper) {
      const allPresets = [...PAPER_PRESETS, ...currentJob.userPresets];
      const p = allPresets.find(pr => pr.name.toLowerCase().includes(bs.paper.toLowerCase()));
      if (p) {
        settings.paperWidth = p.width; settings.paperHeight = p.height; settings.paperName = p.name;
      }
    }
    if (bs.gutterHorizontal !== undefined) settings.gutterHorizontal = bs.gutterHorizontal;
    if (bs.gutterVertical !== undefined) settings.gutterVertical = bs.gutterVertical;
    if (bs.twoPageLayoutMode !== undefined) settings.twoPageLayoutMode = bs.twoPageLayoutMode;
    if (bs.autoFlow !== undefined) settings.autoFlow = bs.autoFlow;
  }

  const isNUpOrSR = settings.mode === ImpositionMode.NUp || settings.mode === ImpositionMode.StepAndRepeat;
  const isA4Like = (w: number, h: number) => (Math.abs(w - 210) <= 5 && Math.abs(h - 297) <= 5) || (Math.abs(w - 297) <= 5 && Math.abs(h - 210) <= 5);
  
  const needsSyncX = settings.trimWidth <= 0 || (settings.trimWidth === FACTORY_INITIAL_JOB.trimWidth && !isA4Like(width, height));
  const needsSyncY = settings.trimHeight <= 0 || (settings.trimHeight === FACTORY_INITIAL_JOB.trimHeight && !isA4Like(width, height));

  if (isNUpOrSR) {
      if (needsSyncX) settings.trimWidth = width > 0 ? width : settings.trimWidth;
      if (needsSyncY) settings.trimHeight = height > 0 ? height : settings.trimHeight;
  } else {
      if (isA4Like(width, height)) {
        settings.trimWidth = 210;
        settings.trimHeight = 297;
      } else {
        if (needsSyncX) settings.trimWidth = width > 0 ? width : settings.trimWidth;
        if (needsSyncY) settings.trimHeight = height > 0 ? height : settings.trimHeight;
      }
  }

  if (settings.trimWidth <= 0) settings.trimWidth = width || 210;
  if (settings.trimHeight <= 0) settings.trimHeight = height || 297;

  if (settings.creepPaperWeight > 0) {
    settings.creepMargin = calculateAutoCreep(settings.creepPaperWeight, numPages);
  }

  if (settings.mode === ImpositionMode.StepAndRepeat) {
    if (settings.gutterHorizontal === 0) settings.gutterHorizontal = 5;
    if (settings.gutterVertical === 0) settings.gutterVertical = 5;
  }

  return settings;
}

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
    shiftModeGap: job.shiftModeGap,
    isContentScaleUserDefined: job.isContentScaleUserDefined,
    repeatBackPage: job.repeatBackPage,
    skipBlankMarks: job.skipBlankMarks,
    showCropMarks: job.showCropMarks,
    showBleedMarks: job.showBleedMarks,
    showJobInfo: job.showJobInfo
  };
  localStorage.setItem(STICKY_SETTINGS_KEY, JSON.stringify(stickyData));
}

const MAX_HISTORY = 50;
const pushHistory = (state: AppState): AppState => {
  const currentSnapshot = JSON.parse(JSON.stringify({ job: state.job, ui: state.ui }));
  const lastSnapshot = state.past[state.past.length - 1];
  if (lastSnapshot && JSON.stringify(lastSnapshot) === JSON.stringify(currentSnapshot)) return state;
  return { ...state, past: [...state.past.slice(-MAX_HISTORY + 1), currentSnapshot], future: [] };
};

export const appReducer = (state: AppState, action: Action): AppState => {
  if (action.type === 'UNDO') {
    if (state.past.length === 0) return state;
    const prev = state.past[state.past.length - 1];
    const newPast = state.past.slice(0, state.past.length - 1);
    return { ...state, job: prev.job, ui: { ...prev.ui, currentSheet: state.ui.currentSheet }, past: newPast, future: [{ job: JSON.parse(JSON.stringify(state.job)), ui: JSON.parse(JSON.stringify(state.ui)) }, ...state.future] };
  }
  if (action.type === 'REDO') {
    if (state.future.length === 0) return state;
    const next = state.future[0];
    const newFuture = state.future.slice(1);
    return { ...state, job: next.job, ui: { ...next.ui, currentSheet: state.ui.currentSheet }, past: [...state.past, { job: JSON.parse(JSON.stringify(state.job)), ui: JSON.parse(JSON.stringify(state.ui)) }], future: newFuture };
  }

  const historyTriggerActions = ['SET_JOB_SETTING','SET_NESTED_SETTING','SET_NUMBERING_DOUBLESIDED','SET_PAPER_PRESET','SET_PAPER_DIMENSION','APPLY_TEMPLATE','TOGGLE_TWO_PAGE_LAYOUT','RESET_SETTINGS','RESET_TO_ORIGINAL_SIZE','LOAD_FILE_SUCCESS','REPLACE_FILE_SUCCESS','ADD_USER_KEYWORD','DELETE_USER_KEYWORD','PUSH_EXPORT_HISTORY'];
  let activeState = state;
  if (historyTriggerActions.includes(action.type)) activeState = pushHistory(state);

  const nextState = rawReducer(activeState, action);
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
      if (field === 'fixPageGeometry') localStorage.setItem(FIX_GEOMETRY_KEY, JSON.stringify(value));
      
      let nextJob = { ...state.job, [field]: value };
      const manualIntentFields = ['contentRotation', 'contentScaleX', 'contentScaleY'];
      if (manualIntentFields.includes(field)) {
          nextJob.enableAutoRotate = false;
      }

      if (field === 'creepPaperWeight') nextJob.creepMargin = calculateAutoCreep(value, state.ui.totalPageCount);
      if (field === 'contentScaleX' || field === 'contentScaleY') {
        nextJob.isContentScaleUserDefined = true;
        nextJob.trimWidth = nextJob.contentScaleX || 0;
        nextJob.trimHeight = nextJob.contentScaleY || 0;
      }
      if (field === 'mode') {
        const newMode = value as ImpositionMode;
        nextJob.creepMargin = 0; nextJob.fullBleedMode = false;
        switch (newMode) {
          case ImpositionMode.PerfectBinding: 
            nextJob.rotatePage1 = true; 
            nextJob.doubleSided = true; 
            break;
          case ImpositionMode.CutAndStack: 
            nextJob.rotatePage1 = true; 
            nextJob.doubleSided = true; 
            break;
          case ImpositionMode.StepAndRepeat: 
            nextJob.rotatePage1 = false; 
            nextJob.doubleSided = true; 
            nextJob.gutterHorizontal = 5;
            nextJob.gutterVertical = 5;
            break;
          case ImpositionMode.NUp: 
            nextJob.rotatePage1 = false; 
            if (nextJob.gutterHorizontal === 0) nextJob.gutterHorizontal = 5;
            if (nextJob.gutterVertical === 0) nextJob.gutterVertical = 5;
            break;
        }
        if (newMode !== ImpositionMode.PerfectBinding) nextJob.blankPageConfig = { ...nextJob.blankPageConfig, enabled: false };
      }
      let nextUI = { ...state.ui };
      if (field === 'mode' && value !== ImpositionMode.PerfectBinding) nextUI.showBlankPageInspector = false;
      return { ...state, job: nextJob, ui: nextUI };
    }
    case 'SET_UI_SETTING':
      return {
        ...state,
        ui: {
          ...state.ui,
          [action.payload.field]: action.payload.value,
        },
      };
    case 'SET_NESTED_SETTING': {
      const { parent, field, value } = action.payload;
      const nextJobState = { ...state.job, [parent]: { ...(state.job[parent as keyof Pick<JobSettings, 'numbering' | 'pageNumbering' | 'blankPageConfig'>] as any), [field]: value } };
      return { ...state, job: nextJobState };
    }
    case 'SET_NUMBERING_DOUBLESIDED': {
      const { checked } = action.payload;
      return { ...state, job: { ...state.job, doubleSided: checked, numbering: { ...state.job.numbering, doubleSided: checked } } };
    }
    case 'RESET_TO_ORIGINAL_SIZE': {
      if (!state.job.originalSize) return state;
      const { width, height } = state.job.originalSize;
      return { ...state, job: { ...state.job, trimWidth: width, trimHeight: height, referenceWidth: width, referenceHeight: height, contentScaleX: width, contentScaleY: height, isContentScaleUserDefined: false } };
    }
    case 'TOGGLE_TWO_PAGE_LAYOUT': {
      const { enabled } = action.payload;
      if (enabled) return { ...state, job: { ...state.job, twoPageLayoutMode: true, preTwoPageTrimWidth: state.job.trimWidth, preTwoPageTrimHeight: state.job.trimHeight, trimWidth: 210, trimHeight: 297, enableAutoRotate: false } };
      else return { ...state, job: { ...state.job, twoPageLayoutMode: false, trimWidth: state.job.preTwoPageTrimWidth ?? state.job.trimWidth, trimHeight: state.job.preTwoPageTrimHeight ?? state.job.trimHeight, preTwoPageTrimWidth: undefined, preTwoPageTrimHeight: undefined } };
    }
    case 'SET_PAPER_PRESET': {
      const preset = action.payload;
      return { ...state, job: { ...state.job, paperName: preset.name, paperWidth: preset.width, paperHeight: preset.height }, ui: { ...state.ui, selectedPaperId: preset.isCustom ? String(preset.id) : preset.name } };
    }
    case 'SET_PAPER_DIMENSION': {
      const { dimension, value } = action.payload;
      const newJob = { ...state.job, [dimension]: value };
      const matched = [...PAPER_PRESETS, ...state.job.userPresets].find(p => p.width === (dimension === 'paperWidth' ? value : newJob.paperWidth) && p.height === (dimension === 'paperHeight' ? value : newJob.paperHeight));
      return { ...state, job: { ...newJob, paperName: matched ? matched.name : `${newJob.paperWidth}*${newJob.paperHeight}` }, ui: { ...state.ui, selectedPaperId: matched ? (matched.isCustom ? String(matched.id) : matched.name) : 'custom' } };
    }
    case 'ADD_PAPER_PRESET': {
      const updatedPresets = [...state.job.userPresets, action.payload];
      savePaperPresets(updatedPresets);
      return { ...state, job: { ...state.job, userPresets: updatedPresets }, ui: { ...state.ui, selectedPaperId: String(action.payload.id) } };
    }
    case 'DELETE_PAPER_PRESET': {
      const updatedPresets = state.job.userPresets.filter(p => String(p.id) !== action.payload.id);
      savePaperPresets(updatedPresets);
      const dp = PAPER_PRESETS[0];
      return { ...state, job: { ...state.job, userPresets: updatedPresets, paperName: dp.name, paperWidth: dp.width, paperHeight: dp.height }, ui: { ...state.ui, selectedPaperId: dp.name } };
    }
    case 'ADD_JOB_TEMPLATE': {
      const updatedTemplates = [...state.job.jobTemplates, action.payload.template];
      saveJobTemplates(updatedTemplates);
      return { ...state, job: { ...state.job, jobTemplates: updatedTemplates }, ui: { ...state.ui, selectedTemplateId: String(action.payload.template.createdAt) } };
    }
    case 'DELETE_JOB_TEMPLATE': {
      const ut = state.job.jobTemplates.filter(t => t.createdAt !== action.payload.createdAt);
      saveJobTemplates(ut);
      return { ...state, job: { ...state.job, jobTemplates: ut }, ui: { ...state.ui, selectedTemplateId: '' } };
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
      if (templateSettings.mode !== ImpositionMode.PerfectBinding) fixedBlankPage.enabled = false;
      return { ...state, job: { ...initialState.job, userPresets: state.job.userPresets, jobTemplates: state.job.jobTemplates, ...templateSettings, numbering: fixedNumbering, blankPageConfig: fixedBlankPage, pageNumbering: templateSettings.pageNumbering || initialState.job.pageNumbering, sourcePageCount, originalSize, fileName: fileName || state.job.fileName, filePath: filePath || state.job.filePath, contentScaleX: templateSettings.contentScaleX ?? (originalSize?.width ?? initialState.job.contentScaleX), contentScaleY: templateSettings.contentScaleY ?? (originalSize?.height ?? initialState.job.contentScaleY), isContentScaleUserDefined: templateSettings.isContentScaleUserDefined ?? false }, ui: { ...state.ui, currentSheet: 1, selectedPaperId: newSelectedPaperId, showBlankPageInspector: false } };
    }
    case 'LOAD_FILE_SUCCESS': {
      const { numPages, width, height, filePath, originalFileName, isMixedOrientation, blankPageIndices } = action.payload as any;
      const fn = originalFileName || (filePath ? filePath.split(/[\\/]/).pop() || '' : '');
      const uj = { ...state.job, sourcePageCount: numPages, originalSize: { width, height }, trimWidth: width, trimHeight: height, contentScaleX: width, contentScaleY: height, fileName: fn, filePath: filePath, blankPageIndices: blankPageIndices };
      const ss = determineSmartSettings(uj, fn, state.userKeywords);
      return { ...state, job: ss, ui: { ...state.ui, currentSheet: 1, totalPageCount: numPages, isMixedOrientation: isMixedOrientation || false } };
    }
    case 'REPLACE_FILE_SUCCESS': {
      const { numPages, width, height, filePath, originalFileName, isMixedOrientation, blankPageIndices } = action.payload as any;
      const fn = originalFileName || (filePath ? filePath.split(/[\\/]/).pop() || '' : '');
      // [FIX] 파일 교체 시 스마트 설정(determineSmartSettings)으로 초기화하지 않고 현재 작업 설정(state.job)을 그대로 유지합니다.
      const uj = { ...state.job, sourcePageCount: numPages, originalSize: { width, height }, contentScaleX: width, contentScaleY: height, fileName: fn, filePath: filePath, blankPageIndices: blankPageIndices };
      return { ...state, job: uj, ui: { ...state.ui, currentSheet: 1, totalPageCount: numPages, isMixedOrientation: isMixedOrientation || false } };
    }
    case 'LOAD_BACK_FILE_SUCCESS': {
      const { numPages, width, height, filePath, originalFileName } = action.payload;
      const fn = originalFileName || (filePath ? filePath.split(/[\\/]/).pop() || '' : '');
      return { ...state, job: { ...state.job, backFilePath: filePath, backFileName: fn, backSourcePageCount: numPages, backOriginalSize: { width, height }, doubleSided: true } };
    }
    case 'RESET_SETTINGS': return { ...state, job: { ...FACTORY_INITIAL_JOB, userPresets: getPaperPresets(), jobTemplates: getJobTemplates(), fixPageGeometry: getInitialFixGeometry() }, ui: { ...initialState.ui, privacyAgreed: state.ui.privacyAgreed } };
    case 'ADD_USER_KEYWORD': {
      const nextKeywords = [...state.userKeywords.filter(k => k.keyword !== action.payload.keyword), action.payload];
      localStorage.setItem(USER_KEYWORDS_KEY, JSON.stringify(nextKeywords));
      return { ...state, userKeywords: nextKeywords };
    }
    case 'DELETE_USER_KEYWORD': {
      const nextKeywords = state.userKeywords.filter(k => k.keyword !== action.payload);
      localStorage.setItem(USER_KEYWORDS_KEY, JSON.stringify(nextKeywords));
      return { ...state, userKeywords: nextKeywords };
    }
    case 'PUSH_EXPORT_HISTORY': {
      const filtered = state.exportHistory.filter(h => JSON.stringify(h.settings) !== JSON.stringify(action.payload.settings) || h.originalSize.width !== action.payload.originalSize.width || h.originalSize.height !== action.payload.originalSize.height);
      const nextHistory = [action.payload, ...filtered].slice(0, 5);
      localStorage.setItem(EXPORT_HISTORY_KEY, JSON.stringify(nextHistory));
      return { ...state, exportHistory: nextHistory };
    }
    case 'TOGGLE_KEYWORD_MANAGER': return { ...state, ui: { ...state.ui, showKeywordManager: action.payload ?? !state.ui.showKeywordManager } };
    case 'OPEN_PDF_MERGE': return { ...state, ui: { ...state.ui, showPdfMergeModal: true, pdfMergeModalTab: action.payload || 'combine' } };
    case 'CLOSE_PDF_MERGE': return { ...state, ui: { ...state.ui, showPdfMergeModal: false } };
    case 'UPDATE_USER_KEYWORD': {
      const nk = state.userKeywords.map(k => k.keyword === action.payload.oldKeyword ? action.payload.newKeyword : k);
      localStorage.setItem(USER_KEYWORDS_KEY, JSON.stringify(nk));
      return { ...state, userKeywords: nk };
    }
    case 'SET_PRIVACY_AGREE': {
      localStorage.setItem(PRIVACY_AGREED_KEY, String(action.payload));
      return { ...state, ui: { ...state.ui, privacyAgreed: action.payload } };
    }
    case 'SET_ENGINE_PAUSED': {
      return { ...state, ui: { ...state.ui, isEnginePaused: action.payload } };
    }
    case 'RESET_STATE': return { ...initialState, ui: { ...initialState.ui, privacyAgreed: state.ui.privacyAgreed } };
    default: return state;
  }
}
