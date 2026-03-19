
import { PaperPreset, ImpositionMode } from './types';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

export const MODE_NAME_REPEAT = '단면 / 양면 (반복 배열)';

export const SMART_KEYWORDS = [
  {
    keyword: '명함',
    mode: ImpositionMode.StepAndRepeat,
    autoFlow: true, // 자동 계산 활성화
    paper: '46 4절',
    enableAutoRotate: false, // 명함은 수동 제어 선호
    description: '명함 전용 8x3(추천) 또는 자동 최적 배열 (도련 2mm, 오프셋 2mm)',
    subConfigs: [
      { matchWidth: 92, matchHeight: 52, trimWidth: 50, trimHeight: 90, contentRotation: 270, gutterHorizontal: 5, gutterVertical: 7, bleed: 2, cropMarkOffset: 2, rows: 3, cols: 8, stepAndRepeatRotateBackside: true },
      { matchWidth: 52, matchHeight: 92, trimWidth: 50, trimHeight: 90, contentRotation: 0, gutterHorizontal: 5, gutterVertical: 7, bleed: 2, cropMarkOffset: 2, rows: 3, cols: 8, stepAndRepeatRotateBackside: true },
      { matchWidth: 88, matchHeight: 54, trimWidth: 52, trimHeight: 86, contentRotation: 270, gutterHorizontal: 3, gutterVertical: 7, bleed: 2, cropMarkOffset: 2, rows: 3, cols: 8, stepAndRepeatRotateBackside: true },
      { matchWidth: 54, matchHeight: 88, trimWidth: 52, trimHeight: 86, contentRotation: 0, gutterHorizontal: 3, gutterVertical: 7, bleed: 2, cropMarkOffset: 2, rows: 3, cols: 8, stepAndRepeatRotateBackside: true },
    ]
  },
  { keyword: '전단', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 2, paper: '46 4절', description: 'A4 전단 2합 배열' },
  { keyword: '포스터', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 1, paper: 'SRA3', description: 'SRA3 용지에 포스터 1장 배치' },
  { keyword: '티켓', mode: ImpositionMode.StepAndRepeat, paper: '46 4절', autoFlow: true, description: '티켓용 자동 계산 반복 배열' },
  { keyword: '쿠폰', mode: ImpositionMode.StepAndRepeat, paper: '46 4절', autoFlow: true, description: '쿠폰용 자동 계산 반복 배열' },
  { keyword: '봉투', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 1, paper: 'Indigo A3', description: '봉투 단일 배치' },
  { keyword: '중철', mode: ImpositionMode.SaddleStitch, doubleSided: true, description: '중철 제본 모드 및 자동 Creep 보정 활성화' },
  { keyword: '책', mode: ImpositionMode.PerfectBinding, description: '무선제본 마주보기 모드 자동 전환' },
  { keyword: '책자', mode: ImpositionMode.PerfectBinding, description: '무선제본 마주보기 모드 자동 전환' },
  { keyword: '명찰', mode: ImpositionMode.NUp, nUpStackOrder: true, paper: 'Indigo A3', autoFlow: true, gutterHorizontal: 5, gutterVertical: 5, description: '명찰용 자동 계산 적재순 배열 및 5mm 간격 설정' },
  { keyword: '16절', mode: ImpositionMode.PerfectBinding, paper: '8절|Indigo A3', description: '16절 책자 무선제본 마주보기 자동 설정 (8절 우선)' },
  { keyword: 'b5', mode: ImpositionMode.PerfectBinding, paper: '8절|Indigo A3', description: 'B5 책자 무선제본 마주보기 자동 설정 (8절 우선)' },
  { keyword: '2pup', mode: ImpositionMode.PerfectBinding, twoPageLayoutMode: true, description: '2P 상하배치 및 무선제본 마주보기 자동 설정' },
  { keyword: '소책자', mode: ImpositionMode.SaddleStitch, description: '소책자용 중철 모드 선택' },
];

export const PAPER_PRESETS: PaperPreset[] = [
  { name: 'Indigo A3', width: 430, height: 305 },
  { name: '46 4절', width: 468, height: 318 },
  { name: 'A4', width: 210, height: 297 },
  { name: 'A3', width: 297, height: 420 },
  { name: 'SRA3', width: 320, height: 450 },
  { name: '8절 (390x270)', width: 390, height: 270 },
  { name: 'B4 (JIS)', width: 257, height: 364 },
  { name: 'B3 (JIS)', width: 364, height: 515 },
];

export const IMPOSITION_LABELS: Record<ImpositionMode, string> = {
  [ImpositionMode.StepAndRepeat]: MODE_NAME_REPEAT,
  [ImpositionMode.NUp]: '순차 배열 (N-Up / VDP)',
  [ImpositionMode.SaddleStitch]: '중철 (Saddle Stitch)',
  [ImpositionMode.PerfectBinding]: '무선제본 마주보기 (Perfect Binding)',
  [ImpositionMode.CutAndStack]: '한권 재단 적재 (Cut & Stack)',
};
