
import { PaperPreset, ImpositionMode } from './types';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

export const MODE_NAME_REPEAT = '일반 반복 배열 (Step & Repeat)';

export const SMART_KEYWORDS = [
  {
    keyword: ['명함', '90'],
    mode: ImpositionMode.StepAndRepeat,
    autoFlow: true,
    paperWidth: 318,
    paperHeight: 468,
    paperName: '사용자 정의 수치',
    trimWidth: 90,
    trimHeight: 50,
    contentRotation: 0,
    gutterHorizontal: 7,
    gutterVertical: 5,
    rows: 8,
    cols: 3,
    bleed: 2,
    cropMarkOffset: 2,
    stepAndRepeatRotateBackside: true,
    doubleSided: true,
    description: '90*50 명함 일반 반복 배열 자동 설정 (명함 + 90)'
  },
  {
    keyword: ['명함', '50'],
    mode: ImpositionMode.StepAndRepeat,
    autoFlow: true,
    paperWidth: 318,
    paperHeight: 468,
    paperName: '사용자 정의 수치',
    trimWidth: 90,
    trimHeight: 50,
    contentRotation: 0,
    gutterHorizontal: 7,
    gutterVertical: 5,
    rows: 8,
    cols: 3,
    bleed: 2,
    cropMarkOffset: 2,
    stepAndRepeatRotateBackside: true,
    doubleSided: true,
    description: '90*50 명함 일반 반복 배열 자동 설정 (명함 + 50)'
  },
  {
    keyword: ['명함', '86'],
    mode: ImpositionMode.StepAndRepeat,
    autoFlow: true,
    paperWidth: 318,
    paperHeight: 468,
    paperName: '사용자 정의 수치',
    trimWidth: 86,
    trimHeight: 52,
    contentRotation: 0,
    gutterHorizontal: 7,
    gutterVertical: 3,
    rows: 8,
    cols: 3,
    bleed: 2,
    cropMarkOffset: 2,
    stepAndRepeatRotateBackside: true,
    doubleSided: true,
    description: '86*52 명함 일반 반복 배열 자동 설정 (명함 + 86)'
  },
  {
    keyword: ['명함', '52'],
    mode: ImpositionMode.StepAndRepeat,
    autoFlow: true,
    paperWidth: 318,
    paperHeight: 468,
    paperName: '사용자 정의 수치',
    trimWidth: 86,
    trimHeight: 52,
    contentRotation: 0,
    gutterHorizontal: 7,
    gutterVertical: 3,
    rows: 8,
    cols: 3,
    bleed: 2,
    cropMarkOffset: 2,
    stepAndRepeatRotateBackside: true,
    doubleSided: true,
    description: '86*52 명함 일반 반복 배열 자동 설정 (명함 + 52)'
  },
  { keyword: '전단', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 2, paper: '국 4절', doubleSided: true, description: 'A4 전단 2합 일반 반복 배열' },
  { keyword: '포스터', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 1, paper: 'SRA3', doubleSided: true, description: 'SRA3 용지에 포스터 1장 배치 (반복 배열)' },
  { keyword: '티켓', mode: ImpositionMode.StepAndRepeat, paper: '국 4절', autoFlow: true, doubleSided: true, description: '티켓용 자동 계산 일반 반복 배열' },
  { keyword: '쿠폰', mode: ImpositionMode.StepAndRepeat, paper: '국 4절', autoFlow: true, doubleSided: true, description: '쿠폰용 자동 계산 일반 반복 배열' },
  { keyword: '봉투', mode: ImpositionMode.StepAndRepeat, rows: 1, cols: 1, paper: 'Indigo A3', doubleSided: true, description: '봉투 단일 배치 (반복 배열)' },
  { keyword: '중철', mode: ImpositionMode.SaddleStitch, doubleSided: true, autoFlow: false, description: '중철 제본 모드 및 자동 Creep 보정 활성화' },
  { keyword: '책', mode: ImpositionMode.PerfectBinding, doubleSided: true, rotatePage1: true, description: '무선제본 마주보기 모드 자동 전환 (양면)' },
  { keyword: '책자', mode: ImpositionMode.PerfectBinding, doubleSided: true, rotatePage1: true, description: '무선제본 마주보기 모드 자동 전환 (양면)' },
  { keyword: '명찰', mode: ImpositionMode.NUp, nUpStackOrder: true, paper: 'Indigo A3', autoFlow: true, doubleSided: true, gutterHorizontal: 5, gutterVertical: 5, description: '명찰용 자동 계산 순차 배열 및 5mm 간격 설정' },
  { keyword: '16절', mode: ImpositionMode.PerfectBinding, paper: '8절|Indigo A3', description: '16절 책자 무선제본 마주보기 자동 설정 (8절 우선)' },
  { keyword: 'b5', mode: ImpositionMode.PerfectBinding, paper: '8절|Indigo A3', description: 'B5 책자 무선제본 마주보기 자동 설정 (8절 우선)' },
  { keyword: '2pup', mode: ImpositionMode.PerfectBinding, twoPageLayoutMode: true, description: '2P 상하배치 및 무선제본 마주보기 자동 설정' },
  { keyword: '소책자', mode: ImpositionMode.SaddleStitch, autoFlow: false, description: '소책자용 중철 모드 선택' },
];

export const PAPER_PRESETS: PaperPreset[] = [
  { name: 'Indigo A3', width: 430, height: 305 },
  { name: '국 4절', width: 468, height: 318 },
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
