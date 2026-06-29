import type { CSSProperties } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export type ToolboxPreviewMode = 'grid' | 'focus';

/** 여백/사이즈 점선 미리보기 시 콘텐츠 고정 스케일 (슬롯 대비 2/3) */
export const FOCUS_TRANSFORM_CONTENT_SCALE = 2 / 3;

/**
 * focus 슬롯 안에서 mm viewBox 비율을 유지하며 축소 (object-contain과 동일 원리).
 * width·height 모두 auto면 absolute 자식만 있을 때 0×0으로 붕괴함 → 한 축을 확정.
 */
export function computeFocusOverlayFrameStyle(
  viewW: number,
  viewH: number,
  scale = FOCUS_TRANSFORM_CONTENT_SCALE
): CSSProperties {
  const pct = `${scale * 100}%`;
  const base: CSSProperties = {
    aspectRatio: `${viewW} / ${viewH}`,
    maxWidth: pct,
    maxHeight: pct
  };

  if (viewH >= viewW) {
    return { ...base, height: pct, width: 'auto' };
  }
  return { ...base, width: pct, height: 'auto' };
}

/** @deprecated computeFocusRenderScale 사용 권장 */
export const FOCUS_SCALE = 2;

/** 그리드 미리보기 썸네일 pdf.js viewport scale */
export const THUMB_SCALE = 0.4;

/** focus 슬롯 CSS 크기에 맞춘 선명한 렌더 스케일 (pdf.js viewport scale) */
export function computeFocusRenderScale(widthMm: number, heightMm: number): number {
  if (typeof window === 'undefined') return FOCUS_SCALE;
  const widthPt = (widthMm * 72) / 25.4;
  const heightPt = (heightMm * 72) / 25.4;
  if (widthPt <= 0 || heightPt <= 0) return FOCUS_SCALE;

  const dpr = window.devicePixelRatio || 1;
  // 2-up 레이아웃: 슬롯당 가로 ~32%, 세로 ~헤더·스트립 제외 영역
  const slotW = Math.max(280, window.innerWidth * 0.32);
  const slotH = Math.max(360, window.innerHeight * 0.58);
  const scale = Math.min((slotW * dpr) / widthPt, (slotH * dpr) / heightPt);
  return Math.min(Math.max(scale, 1.25), 4);
}

export function getToolboxPreviewMode(
  activeTab: 'combine' | 'split' | 'edit' | 'size' | 'margin' | null,
  mergeModeActive: boolean
): ToolboxPreviewMode {
  if (mergeModeActive || activeTab === 'combine' || activeTab === 'split') return 'grid';
  if (activeTab === 'edit' || activeTab === 'size' || activeTab === 'margin') return 'focus';
  return 'grid';
}

/** focus 쌍 시작 인덱스 (0-based, 연속 2페이지) */
export function getFocusPairStart(
  pageCount: number,
  options: { explicitStart?: number; selectedIndices?: Set<number> } = {}
): number {
  if (pageCount <= 0) return 0;
  const maxStart = Math.max(0, pageCount - 2);

  if (options.explicitStart !== undefined) {
    return Math.min(Math.max(0, options.explicitStart), maxStart);
  }
  if (options.selectedIndices && options.selectedIndices.size > 0) {
    const first = Math.min(...options.selectedIndices);
    return Math.min(first, maxStart);
  }
  return 0;
}

export function getFocusPairIndices(pageCount: number, pairStart: number): number[] {
  if (pageCount <= 0) return [];
  const indices = [pairStart];
  if (pairStart + 1 < pageCount) indices.push(pairStart + 1);
  return indices;
}

export interface FocusPreviewSlot {
  pageIndex: number;
  label: string;
  url: string;
  width: number;
  height: number;
  aspectRatio: number;
}

export interface RenderedPageThumb {
  thumbUrl: string;
  aspectRatio: number;
  width: number;
  height: number;
}

export async function getPageDimensions(
  pdf: PDFDocumentProxy,
  pageIndex: number
): Promise<RenderedPageThumb> {
  const page = await pdf.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: 1 });
  const physW = (viewport.width * 25.4) / 72;
  const physH = (viewport.height * 25.4) / 72;
  page.cleanup();
  return {
    thumbUrl: '',
    aspectRatio: viewport.width / viewport.height,
    width: physW,
    height: physH
  };
}

export async function renderPageThumb(
  pdf: PDFDocumentProxy,
  pageIndex: number,
  scale: number,
  mime: 'image/webp' | 'image/png' = 'image/webp',
  quality = 0.3
): Promise<RenderedPageThumb> {
  const page = await pdf.getPage(pageIndex + 1);
  const fullVp = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) {
    page.cleanup();
    throw new Error('Canvas context unavailable');
  }
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: context, viewport, intent: 'print' } as any).promise;
  const thumbUrl = mime === 'image/png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/webp', quality);
  page.cleanup();
  const physW = (fullVp.width * 25.4) / 72;
  const physH = (fullVp.height * 25.4) / 72;
  return {
    thumbUrl,
    aspectRatio: fullVp.width / fullVp.height,
    width: physW,
    height: physH
  };
}
