
import { PaperPreset, ImpositionMode } from './types';

declare const __APP_VERSION__: string;
export const APP_VERSION = __APP_VERSION__;

export const PAPER_PRESETS: PaperPreset[] = [
  { name: 'Indigo A3', width: 430, height: 305 },
  { name: '46 4절', width: 468, height: 318 },
  { name: 'A4', width: 210, height: 297 },
  { name: 'A3', width: 297, height: 420 },
  { name: 'SRA3', width: 320, height: 450 },
  { name: 'B4 (JIS)', width: 257, height: 364 },
  { name: 'B3 (JIS)', width: 364, height: 515 },
];

export const IMPOSITION_LABELS: Record<ImpositionMode, string> = {
  [ImpositionMode.StepAndRepeat]: '단면 / 양면 (반복 배열)',
  [ImpositionMode.NUp]: '순차 배열 (N-Up / VDP)',
  [ImpositionMode.SaddleStitch]: '중철 (Saddle Stitch)',
  [ImpositionMode.PerfectBinding]: '무선제본 마주보기 (Perfect Binding)',
  [ImpositionMode.CutAndStack]: '한권 재단 적재 (Cut & Stack)',
};
