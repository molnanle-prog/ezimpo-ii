
import { JobSettings, ImpositionMode, PaperPreset, UIState, JobSettingField, JobTemplate, StorableJobSettings, NumberingPosition } from '../types';
import { getPaperPresets, savePaperPresets, getJobTemplates, saveJobTemplates } from '../utils/presetManager';
import { PAPER_PRESETS } from '../constants';

export interface AppState {
  job: JobSettings;
  ui: UIState;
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
  | { type: 'APPLY_TEMPLATE'; payload: { templateSettings: StorableJobSettings; sourcePageCount: number; originalSize?: { width: number; height: number } } }
  | { type: 'LOAD_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string } }
  | { type: 'REPLACE_FILE_SUCCESS'; payload: { numPages: number; width: number; height: number; filePath?: string } }
  | { type: 'TOGGLE_TWO_PAGE_LAYOUT'; payload: { enabled: boolean } }
  | { type: 'RESET_SETTINGS' };

const FIX_GEOMETRY_KEY = 'ezimpo_pref_fix_geometry';

const getInitialFixGeometry = (): boolean => {
  try {
    const saved = localStorage.getItem(FIX_GEOMETRY_KEY);
    if (!saved || saved.trim() === '') return true;
    return JSON.parse(saved);
  } catch {
    return true;
  }
};

export const initialState: AppState = {
  job: {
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
    fullBleedMode: false, // [NEW] 풀블리드 초기값
    creepMargin: 0,
    creepPaperWeight: 0, // [NEW] 밀림보정 자동 계산용 용지 무게 초기값
    rotatePage1: false,
    doubleSided: false,
    showCropMarks: true,
    showBleedMarks: true,
    showJobInfo: false,
    fixPageGeometry: getInitialFixGeometry(),
    enableAutoRotate: true,
    saddleStitchCopy: false,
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
      formatEven: '', // [NEW] 짝수 페이지용 빈 문자열 기본값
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
  },
  ui: {
    totalPageCount: 1,
    currentSheet: 1,
    selectedPaperId: 'Indigo A3',
    selectedTemplateId: '',
    showNumberingInspector: false,
    showBlankPageInspector: false,
  }
};

function ensureNumberingValidity(numbering: any): any {
  const base = initialState.job.numbering;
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
  fileName: string,
  width: number,
  height: number,
  numPages: number,
  currentPresets: PaperPreset[]
): { mode: ImpositionMode; rotatePage1: boolean; doubleSided: boolean; saddleStitchCopy: boolean; rows?: number; cols?: number; paperWidth?: number; paperHeight?: number } {
  const isShort = numPages <= 2;
  const lowerName = fileName.toLowerCase();

  // 기본 반환 객체 구조
  let settings = {
    mode: isShort ? ImpositionMode.StepAndRepeat : ImpositionMode.PerfectBinding,
    rotatePage1: !isShort,
    doubleSided: !isShort,
    saddleStitchCopy: false,
    rows: undefined as number | undefined,
    cols: undefined as number | undefined,
    paperWidth: undefined as number | undefined,
    paperHeight: undefined as number | undefined,
  };

  // 1순위: 파일명 키워드 감지 (가장 강력한 의도 파악)
  if (lowerName.includes('명함')) {
    settings.mode = ImpositionMode.StepAndRepeat;
    settings.rotatePage1 = false;
    settings.doubleSided = false;
    // 명함 전용 3x8 배열 기본값 (학습 데이터가 없을 때의 대비책)
    settings.rows = 3;
    settings.cols = 8;
  } else if (lowerName.includes('중철')) {
    settings.mode = ImpositionMode.SaddleStitch;
    settings.rotatePage1 = false; // 중철은 기본적으로 헤드 로테이션 적용안함 설계
    settings.doubleSided = false;
  } else if (lowerName.includes('책') || lowerName.includes('책자')) {
    settings.mode = ImpositionMode.PerfectBinding;
    settings.rotatePage1 = true;
    settings.doubleSided = true;
  }

  // 문서 사이즈 그룹화 (Fuzzy Matching, 15mm 오차 허용)
  const isA4Like = (w: number, h: number) => (Math.abs(w - 210) <= 15 && Math.abs(h - 297) <= 15) || (Math.abs(w - 297) <= 15 && Math.abs(h - 210) <= 15);
  const isBizCardLike = (w: number, h: number) => (Math.abs(w - 90) <= 15 && Math.abs(h - 50) <= 15) || (Math.abs(w - 50) <= 15 && Math.abs(h - 90) <= 15);

  let fuzzySizeKey = 'custom';
  if (isA4Like(width, height)) fuzzySizeKey = '210x297';
  else if (isBizCardLike(width, height)) fuzzySizeKey = '90x50';

  const categoryKey = isShort ? 'Short' : 'Long';
  const learningKey = `smart_paper_${fuzzySizeKey}_${categoryKey}`;

  // 2순위: 사용자 이전 내보내기 학습 이력 적용
  try {
    const learnedPaper = localStorage.getItem(learningKey);
    if (learnedPaper) {
      const parsed = JSON.parse(learnedPaper);
      if (parsed && typeof parsed.width === 'number' && typeof parsed.height === 'number') {
        settings.paperWidth = parsed.width;
        settings.paperHeight = parsed.height;
        // Early return removed to ensure final object consistency
      }
    }
  } catch (e) {
    console.warn("Failed to read learned paper sizes:", e);
  }

  // 3순위: 휴리스틱 알고리즘 (기본 최적 사이즈 추론)
  // A4 + 책자류 -> Indigo A3 (430x305 기본값)
  if (isA4Like(width, height) && !isShort) {
    const indigoA3 = currentPresets.find(p => p.width === 430 && p.height === 305);
    if (indigoA3) {
      settings.paperWidth = indigoA3.width;
      settings.paperHeight = indigoA3.height;
    }
  }
  // A4 + 전단/명함류 -> 46 4절 (468x318 기본값)
  else if (isA4Like(width, height) && isShort) {
    const p464 = currentPresets.find(p => p.width === 468 && p.height === 318);
    if (p464) {
      settings.paperWidth = p464.width;
      settings.paperHeight = p464.height;
    }
  }
  // 명함 사이즈 -> 46 4절 (468x318 기본값)
  else if (isBizCardLike(width, height)) {
    const p464 = currentPresets.find(p => p.width === 468 && p.height === 318);
    if (p464) {
      settings.paperWidth = p464.width;
      settings.paperHeight = p464.height;
    }
  }

  settings.saddleStitchCopy = false;
  return settings;
}

export function appReducer(state: AppState, action: Action): AppState {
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
        nextJob.trimWidth = nextJob.contentScaleX;
        nextJob.trimHeight = nextJob.contentScaleY;
      }

      if (field === 'enableAutoRotate' && state.job.originalSize) {
        // [RESTORE conditionally] 낱장복제(StepAndRepeat) 또는 순차배열(NUp) 모드일 때만
        // Auto Rotate 토글 시 전역 재단 사이즈(trimWidth/Height)를 스왑하여 판 방향(가로/세로)을 제어할 수 있게 함.
        // 무선제본 등 책자 모드일 때는 판형이 휘둘리지 않도록 스왑을 방지하고 내부에서 Auto-Shrink 처리함.
        if (state.job.mode === ImpositionMode.StepAndRepeat || state.job.mode === ImpositionMode.NUp) {
          const { width, height } = state.job.originalSize;
          if (width > height) { // 가로 문서일 때만 의미 있음
            if (value === true) {
              nextJob.trimWidth = height;
              nextJob.trimHeight = width;
              nextJob.contentScaleX = height;
              nextJob.contentScaleY = width;
            } else {
              nextJob.trimWidth = width;
              nextJob.trimHeight = height;
              nextJob.contentScaleX = width;
              nextJob.contentScaleY = height;
            }
          }
        }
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
    case 'APPLY_TEMPLATE': {
      const { templateSettings, sourcePageCount, originalSize } = action.payload;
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
          originalSize
        },
        ui: { ...state.ui, currentSheet: 1, selectedPaperId: newSelectedPaperId, showBlankPageInspector: false }
      };
    }
    case 'LOAD_FILE_SUCCESS': {
      const { numPages, width, height, filePath } = action.payload; // need filePath for filename
      const fileName = filePath ? filePath.split('\\').pop()?.split('/').pop() || '' : '';
      const shouldUpdateTrim = !state.job.twoPageLayoutMode;

      const isScaleUntouched = state.job.originalSize && state.job.contentScaleX === state.job.originalSize.width && state.job.contentScaleY === state.job.originalSize.height;
      const shouldUpdateScale = !state.job.originalSize || isScaleUntouched;

      const enableAutoRotate = state.job.enableAutoRotate; // Preserve current setting

      let initTrimWidth = width;
      let initTrimHeight = height;

      if (enableAutoRotate && width > height) {
        initTrimWidth = height;
        initTrimHeight = width;
      }

      const contentScaleXRaw = shouldUpdateScale ? width : state.job.contentScaleX;

      // ✨ EzImpo 스마트 감지 엔진 로직 적용 (파일 로드 시에만 적용)
      const allPresets = [...PAPER_PRESETS, ...state.job.userPresets];
      const smartSettings = determineSmartSettings(fileName, width, height, numPages, allPresets);

      const updatedJob = {
        ...initialState.job,
        fixPageGeometry: state.job.fixPageGeometry,
        enableAutoRotate: enableAutoRotate,
        creepPaperWeight: state.job.creepPaperWeight, // [NEW] 무게 정보 유지

        userPresets: state.job.userPresets,
        jobTemplates: state.job.jobTemplates,
        originalSize: { width, height },
        sourcePageCount: numPages,
        contentScaleX: shouldUpdateScale ? width : state.job.contentScaleX,
        contentScaleY: shouldUpdateScale ? height : state.job.contentScaleY,
        isContentScaleUserDefined: false,
        keepRatio: true,
        mode: smartSettings.mode,
        rotatePage1: smartSettings.rotatePage1,
        doubleSided: smartSettings.doubleSided,
        cols: smartSettings.cols !== undefined ? smartSettings.cols : initialState.job.cols,
      };

      // [NEW] 파일 로드 시 용지 무게가 설정되어 있다면 밀림 보정값 자동 업데이트
      if (updatedJob.creepPaperWeight > 0) {
        updatedJob.creepMargin = calculateAutoCreep(updatedJob.creepPaperWeight, numPages);
      }

      // 스마트 감지 엔진이 찾아낸 추천 용지가 있다면 덮어쓰기
      if (smartSettings.paperWidth !== undefined && smartSettings.paperHeight !== undefined) {
        updatedJob.paperWidth = smartSettings.paperWidth;
        updatedJob.paperHeight = smartSettings.paperHeight;
      }

      if (shouldUpdateTrim) {
        updatedJob.trimWidth = initTrimWidth;
        updatedJob.trimHeight = initTrimHeight;
      } else {
        updatedJob.trimWidth = state.job.trimWidth;
        updatedJob.trimHeight = state.job.trimHeight;
      }

      return {
        ...state,
        job: updatedJob,
        ui: { ...state.ui, currentSheet: 1, selectedTemplateId: '' }
      };
    }
    case 'REPLACE_FILE_SUCCESS': {
      const { numPages, width, height } = action.payload;

      const isScaleUntouched = state.job.originalSize && state.job.contentScaleX === state.job.originalSize.width && state.job.contentScaleY === state.job.originalSize.height;
      const shouldUpdateScale = !state.job.originalSize || isScaleUntouched;

      const contentScaleXRaw = shouldUpdateScale ? width : state.job.contentScaleX;
      const contentScaleYRaw = shouldUpdateScale ? height : state.job.contentScaleY;
      const enableAutoRotate = state.job.enableAutoRotate;

      const updatedJobWithFile = {
        ...state.job,
        originalSize: { width, height },
        sourcePageCount: numPages,
        contentScaleY: shouldUpdateScale ? height : state.job.contentScaleY,
        isContentScaleUserDefined: false,
      };

      // [NEW] 파일 교체 시에도 용지 무게가 있다면 밀림 보정값 자동 업데이트
      if (updatedJobWithFile.creepPaperWeight > 0) {
        updatedJobWithFile.creepMargin = calculateAutoCreep(updatedJobWithFile.creepPaperWeight, numPages);
      }

      if (state.ui.selectedTemplateId) {
        const template = state.job.jobTemplates.find(t => String(t.createdAt) === state.ui.selectedTemplateId);
        if (template) {
          const templateSettings = template.settings;
          const allPresets = [...PAPER_PRESETS, ...state.job.userPresets];
          const matchedPreset = allPresets.find(p => p.width === templateSettings.paperWidth && p.height === templateSettings.paperHeight);
          const newSelectedPaperId = matchedPreset ? (matchedPreset.isCustom ? String(matchedPreset.id) : matchedPreset.name) : 'custom';

          const fixedNumbering = ensureNumberingValidity(templateSettings.numbering);
          const fixedBlankPage = templateSettings.blankPageConfig || initialState.job.blankPageConfig;
          const fixedPageNumbering = templateSettings.pageNumbering || initialState.job.pageNumbering;

          if (templateSettings.mode !== ImpositionMode.PerfectBinding) {
            fixedBlankPage.enabled = false;
          }

          const finalJobState = {
            ...initialState.job,
            userPresets: state.job.userPresets,
            jobTemplates: state.job.jobTemplates,
            ...templateSettings,
            numbering: fixedNumbering,
            blankPageConfig: fixedBlankPage,
            pageNumbering: fixedPageNumbering,
            sourcePageCount: numPages,
            originalSize: { width, height },
          };

          // [NEW] 템플릿 적용 시에도 용지 무게가 있다면 밀림 보정값 자동 업데이트
          if (finalJobState.creepPaperWeight > 0) {
            finalJobState.creepMargin = calculateAutoCreep(finalJobState.creepPaperWeight, numPages);
          }

          return {
            ...state,
            job: finalJobState,
            ui: {
              ...state.ui,
              currentSheet: 1,
              selectedPaperId: newSelectedPaperId,
              showBlankPageInspector: false,
            }
          };
        }
      }

      return {
        ...state,
        job: updatedJobWithFile,
        ui: {
          ...state.ui,
          currentSheet: 1,
        },
      };
    }
    case 'RESET_SETTINGS':
      return {
        job: {
          ...initialState.job,
          userPresets: getPaperPresets(),
          jobTemplates: getJobTemplates(),
          fixPageGeometry: getInitialFixGeometry()
        },
        ui: initialState.ui
      };
    default: return state;
  }
}
