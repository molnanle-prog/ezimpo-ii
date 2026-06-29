/**
 * EzImpoEngine(processPdfSequence)와 동일한 배치·스케일 수식.
 * 적용 전 파란 점선 + 현재 상태 핑크선 미리보기용.
 */

export interface TransformPreviewInput {
  sourceWidthMm: number;
  sourceHeightMm: number;
  isSourceLandscape?: boolean;
  rotation?: number;
  targetWidthMm: number;
  targetHeightMm: number;
  isAutoScale: boolean;
  isFixedSize: boolean;
  isMirrorMargin: boolean;
  pageIndex: number;
  margins: { top: number; bottom: number; left: number; right: number };
}

export interface TransformPreviewRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TransformPreviewGeometry {
  paper: TransformPreviewRect;
  contentArea: TransformPreviewRect;
  content: TransformPreviewRect;
  source: TransformPreviewRect;
  scale: number;
  finalWidthMm: number;
  finalHeightMm: number;
}

export interface AppliedTransformBaseline {
  targetWidth: number;
  targetHeight: number;
  margins: { top: number; bottom: number; left: number; right: number };
  isFixedSize: boolean;
  isMirrorMargin: boolean;
  isAutoScale: boolean;
}

export const EMPTY_BASELINE: AppliedTransformBaseline = {
  targetWidth: 0,
  targetHeight: 0,
  margins: { top: 0, bottom: 0, left: 0, right: 0 },
  isFixedSize: false,
  isMirrorMargin: false,
  isAutoScale: true
};

export function buildBaselineInput(
  slotWidth: number,
  slotHeight: number,
  pageIndex: number,
  baseline: AppliedTransformBaseline
): TransformPreviewInput {
  const srcW = slotWidth || 210;
  const srcH = slotHeight || 297;
  return {
    sourceWidthMm: srcW,
    sourceHeightMm: srcH,
    isSourceLandscape: srcW > srcH,
    pageIndex,
    targetWidthMm: baseline.targetWidth > 0 ? baseline.targetWidth : srcW,
    targetHeightMm: baseline.targetHeight > 0 ? baseline.targetHeight : srcH,
    isAutoScale: baseline.isAutoScale,
    isFixedSize: baseline.isFixedSize,
    isMirrorMargin: baseline.isMirrorMargin,
    margins: { ...baseline.margins }
  };
}

export function buildPendingInput(
  slotWidth: number,
  slotHeight: number,
  pageIndex: number,
  pending: {
    targetWidth: number;
    targetHeight: number;
    isAutoScale: boolean;
    isFixedSize: boolean;
    isMirrorMargin: boolean;
    margins: { top: number; bottom: number; left: number; right: number };
  }
): TransformPreviewInput {
  const srcW = slotWidth || 210;
  const srcH = slotHeight || 297;
  return {
    sourceWidthMm: srcW,
    sourceHeightMm: srcH,
    isSourceLandscape: srcW > srcH,
    pageIndex,
    targetWidthMm: pending.targetWidth > 0 ? pending.targetWidth : srcW,
    targetHeightMm: pending.targetHeight > 0 ? pending.targetHeight : srcH,
    isAutoScale: pending.isAutoScale,
    isFixedSize: pending.isFixedSize,
    isMirrorMargin: pending.isMirrorMargin,
    margins: { ...pending.margins }
  };
}

export interface DualOverlayLayout {
  viewW: number;
  viewH: number;
  baselineOffset: { x: number; y: number };
  pendingOffset: { x: number; y: number };
}

export interface PreviewOverlayLayout extends DualOverlayLayout {
  viewMinX?: number;
  viewMinY?: number;
  /** 가산 방식: 변별 합산 가이드(파란 점선). TOP+10·BOTTOM-10 상쇄 시에도 위·아래 각각 표시 */
  additiveGuideRect: TransformPreviewRect | null;
  baselinePaperRect: TransformPreviewRect;
  pendingPaperRect: TransformPreviewRect;
  pendingContentAreaRect: TransformPreviewRect;
  pendingContentRect: TransformPreviewRect;
  useAdditiveGuide: boolean;
}

function resolveMarginSides(
  margins: { top: number; bottom: number; left: number; right: number },
  pageIndex: number,
  isMirrorMargin: boolean
) {
  let mLeft = margins.left;
  let mRight = margins.right;
  if (isMirrorMargin && pageIndex % 2 === 1) {
    [mLeft, mRight] = [mRight, mLeft];
  }
  return { mLeft, mRight, mTop: margins.top, mBottom: margins.bottom };
}

/** 가산 방식 변별 가이드 — 핑크(원본) 기준 위·아래·좌·우 각각 누적 */
export function computeAdditiveMarginGuideRect(
  visualW: number,
  visualH: number,
  margins: { top: number; bottom: number; left: number; right: number },
  pageIndex: number,
  isMirrorMargin: boolean
): TransformPreviewRect {
  const { mLeft, mRight, mTop, mBottom } = resolveMarginSides(margins, pageIndex, isMirrorMargin);
  return {
    x: -mLeft,
    y: -mTop,
    width: visualW + mLeft + mRight,
    height: visualH + mTop + mBottom
  };
}

/**
 * baseline·pending 용지를 같은 좌하단(왼쪽·아래) 기준으로 맞춤.
 * 가산 여백(비대칭)에서 LEFT/BOTTOM=0이면 해당 변은 핑크·파란 선이 맞닿음.
 */
export function computeDualOverlayLayout(
  baseline: TransformPreviewGeometry,
  pending: TransformPreviewGeometry
): DualOverlayLayout {
  const viewW = Math.max(baseline.paper.width, pending.paper.width);
  const viewH = Math.max(baseline.paper.height, pending.paper.height);
  return {
    viewW,
    viewH,
    baselineOffset: {
      x: 0,
      y: viewH - baseline.paper.height
    },
    pendingOffset: {
      x: 0,
      y: viewH - pending.paper.height
    }
  };
}

export function computePreviewOverlayLayout(
  baseline: TransformPreviewGeometry,
  pending: TransformPreviewGeometry,
  options: {
    isFixedSize: boolean;
    margins: { top: number; bottom: number; left: number; right: number };
    pageIndex: number;
    isMirrorMargin: boolean;
    visualW: number;
    visualH: number;
  }
): PreviewOverlayLayout {
  const { visualW, visualH, isFixedSize } = options;

  if (isFixedSize) {
    const dual = computeDualOverlayLayout(baseline, pending);
    return {
      ...dual,
      additiveGuideRect: null,
      baselinePaperRect: offsetRect(baseline.paper, dual.baselineOffset),
      pendingPaperRect: offsetRect(pending.paper, dual.pendingOffset),
      pendingContentAreaRect: offsetRect(pending.contentArea, dual.pendingOffset),
      pendingContentRect: offsetRect(pending.content, dual.pendingOffset),
      useAdditiveGuide: false
    };
  }

  const guide = computeAdditiveMarginGuideRect(
    visualW,
    visualH,
    options.margins,
    options.pageIndex,
    options.isMirrorMargin
  );
  const pinkPaper: TransformPreviewRect = { x: 0, y: 0, width: visualW, height: visualH };

  const viewMinX = Math.min(0, guide.x, pinkPaper.x, pending.paper.x);
  const viewMinY = Math.min(0, guide.y, pinkPaper.y, pending.paper.y);
  const viewMaxX = Math.max(
    pinkPaper.x + pinkPaper.width,
    guide.x + guide.width,
    pending.paper.x + pending.paper.width
  );
  const viewMaxY = Math.max(
    pinkPaper.y + pinkPaper.height,
    guide.y + guide.height,
    pending.paper.y + pending.paper.height
  );

  const viewW = viewMaxX - viewMinX;
  const viewH = viewMaxY - viewMinY;
  const shift = { x: -viewMinX, y: -viewMinY };

  return {
    viewW,
    viewH,
    viewMinX,
    viewMinY,
    baselineOffset: shift,
    pendingOffset: shift,
    additiveGuideRect: offsetRect(guide, shift),
    baselinePaperRect: offsetRect(pinkPaper, shift),
    pendingPaperRect: offsetRect(pending.paper, shift),
    pendingContentAreaRect: offsetRect(pending.contentArea, shift),
    pendingContentRect: offsetRect(pending.content, shift),
    useAdditiveGuide: true
  };
}

export function offsetRect(
  rect: TransformPreviewRect,
  offset: { x: number; y: number }
): TransformPreviewRect {
  return {
    x: rect.x + offset.x,
    y: rect.y + offset.y,
    width: rect.width,
    height: rect.height
  };
}

/** mm viewBox → 오버레이 컨테이너 % (SVG meet 보정 없이 HTML·SVG 공통 좌표) */
export function rectToPercent(
  rect: TransformPreviewRect,
  viewW: number,
  viewH: number
): { left: string; top: string; width: string; height: string } {
  return {
    left: `${(rect.x / viewW) * 100}%`,
    top: `${(rect.y / viewH) * 100}%`,
    width: `${(rect.width / viewW) * 100}%`,
    height: `${(rect.height / viewH) * 100}%`
  };
}

/** 고정(축소) 방식: 용지 − 콘텐츠 영역 = 여백 밴드 */
export function computeMarginBandPercents(
  paper: TransformPreviewRect,
  contentArea: TransformPreviewRect,
  viewW: number,
  viewH: number
): Array<{ left: string; top: string; width: string; height: string }> {
  const bands: TransformPreviewRect[] = [];
  const px = paper.x;
  const py = paper.y;
  const pr = paper.x + paper.width;
  const pb = paper.y + paper.height;
  const cx = contentArea.x;
  const cy = contentArea.y;
  const cr = contentArea.x + contentArea.width;
  const cb = contentArea.y + contentArea.height;

  if (cy > py) {
    bands.push({ x: px, y: py, width: paper.width, height: cy - py });
  }
  if (cx > px) {
    bands.push({ x: px, y: cy, width: cx - px, height: contentArea.height });
  }
  if (pr > cr) {
    bands.push({ x: cr, y: cy, width: pr - cr, height: contentArea.height });
  }
  if (pb > cb) {
    bands.push({ x: px, y: cb, width: paper.width, height: pb - cb });
  }

  return bands.map(b => rectToPercent(b, viewW, viewH));
}

/** 가산 방식: 핑크(원본) vs 파란 가이드 — 늘어남=흰색, 줄어듦=회색 */
export function computeAdditiveMarginVisualBands(
  pink: TransformPreviewRect,
  guide: TransformPreviewRect,
  viewW: number,
  viewH: number
): {
  expand: ReturnType<typeof rectToPercent>[];
  shrink: ReturnType<typeof rectToPercent>[];
} {
  const expand: TransformPreviewRect[] = [];
  const shrink: TransformPreviewRect[] = [];
  const pr = pink.x + pink.width;
  const pb = pink.y + pink.height;
  const gr = guide.x + guide.width;
  const gb = guide.y + guide.height;

  if (guide.y < pink.y) {
    expand.push({
      x: Math.min(guide.x, pink.x),
      y: guide.y,
      width: Math.max(gr, pr) - Math.min(guide.x, pink.x),
      height: pink.y - guide.y
    });
  }
  if (gb > pb) {
    expand.push({
      x: Math.min(guide.x, pink.x),
      y: pb,
      width: Math.max(gr, pr) - Math.min(guide.x, pink.x),
      height: gb - pb
    });
  } else if (gb < pb) {
    shrink.push({ x: pink.x, y: gb, width: pink.width, height: pb - gb });
  }

  if (guide.x < pink.x) {
    expand.push({ x: guide.x, y: pink.y, width: pink.x - guide.x, height: pink.height });
  }
  if (gr > pr) {
    expand.push({ x: pr, y: pink.y, width: gr - pr, height: pink.height });
  } else if (gr < pr) {
    shrink.push({ x: gr, y: pink.y, width: pr - gr, height: pink.height });
  }

  return {
    expand: expand.map(b => rectToPercent(b, viewW, viewH)),
    shrink: shrink.map(b => rectToPercent(b, viewW, viewH))
  };
}

export interface FocusPreviewLayerLayout {
  pendingGeom: TransformPreviewGeometry;
  viewW: number;
  viewH: number;
  showBoth: boolean;
  isFixedSize: boolean;
  pageStyle: ReturnType<typeof rectToPercent>;
  contentStyle: ReturnType<typeof rectToPercent>;
  expandBandStyles: ReturnType<typeof rectToPercent>[];
  shrinkBandStyles: ReturnType<typeof rectToPercent>[];
  imageObjectFit: 'contain' | 'fill';
}

/** focus 미리보기 레이어 (가산=현재 위치 유지 / 고정=pending 축소+여백 밴드) */
export function resolveFocusPreviewLayers(
  slotWidth: number,
  slotHeight: number,
  pageIndex: number,
  settings: {
    targetWidth: number;
    targetHeight: number;
    isAutoScale: boolean;
    isFixedSize: boolean;
    isMirrorMargin: boolean;
    margins: { top: number; bottom: number; left: number; right: number };
    baseline: AppliedTransformBaseline;
  }
): FocusPreviewLayerLayout | null {
  const w = slotWidth || 210;
  const h = slotHeight || 297;
  const baselineInput = buildBaselineInput(w, h, pageIndex, settings.baseline);
  const pendingInput = buildPendingInput(w, h, pageIndex, settings);
  const baselineGeom = computeTransformPreviewGeometry(baselineInput);
  const pendingGeom = computeTransformPreviewGeometry(pendingInput);
  if (!baselineGeom || !pendingGeom) return null;

  const showBoth = geometriesDiffer(baselineGeom, pendingGeom);
  const isFixedSize = settings.isFixedSize;
  const layout = computePreviewOverlayLayout(baselineGeom, pendingGeom, {
    isFixedSize,
    margins: settings.margins,
    pageIndex,
    isMirrorMargin: settings.isMirrorMargin,
    visualW: w,
    visualH: h
  });
  const { viewW, viewH } = layout;

  let expandBandStyles: ReturnType<typeof rectToPercent>[] = [];
  let shrinkBandStyles: ReturnType<typeof rectToPercent>[] = [];
  const pageRect = layout.useAdditiveGuide
    ? layout.baselinePaperRect
    : layout.pendingPaperRect;

  if (isFixedSize) {
    shrinkBandStyles = computeMarginBandPercents(
      layout.pendingPaperRect,
      layout.pendingContentAreaRect,
      viewW,
      viewH
    );
  } else if (layout.additiveGuideRect) {
    const bands = computeAdditiveMarginVisualBands(
      layout.baselinePaperRect,
      layout.additiveGuideRect,
      viewW,
      viewH
    );
    expandBandStyles = bands.expand;
    shrinkBandStyles = bands.shrink;
  }

  return {
    pendingGeom,
    viewW,
    viewH,
    showBoth,
    isFixedSize,
    pageStyle: rectToPercent(pageRect, viewW, viewH),
    // 가산: pending.content는 새 용지 원점 기준이라 shift 시 여백이 이중 적용됨 → 원본(핑크) 위치에 맞춤
    contentStyle: rectToPercent(
      layout.useAdditiveGuide ? layout.baselinePaperRect : layout.pendingContentRect,
      viewW,
      viewH
    ),
    expandBandStyles,
    shrinkBandStyles,
    imageObjectFit: isFixedSize ? 'fill' : 'contain'
  };
}

export function computeTransformPreviewGeometry(input: TransformPreviewInput): TransformPreviewGeometry | null {
  const {
    sourceWidthMm: sW,
    sourceHeightMm: sH,
    targetWidthMm: tW,
    targetHeightMm: tH,
    isAutoScale,
    isFixedSize,
    isMirrorMargin,
    pageIndex,
    margins
  } = input;

  if (sW <= 0 || sH <= 0) return null;

  const totalRot = (input.rotation ?? 0) % 360;
  const isRotated90 = totalRot === 90 || totalRot === 270;
  const visualSW = isRotated90 ? sH : sW;
  const visualSH = isRotated90 ? sW : sH;

  let curMLeft = margins.left;
  let curMRight = margins.right;
  if (isMirrorMargin && pageIndex % 2 === 1) {
    [curMLeft, curMRight] = [curMRight, curMLeft];
  }

  const mTop = margins.top;
  const mBottom = margins.bottom;

  let finalW: number;
  let finalH: number;
  let contentAreaW: number;
  let contentAreaH: number;

  if (isFixedSize) {
    const isSourceLandscape =
      input.isSourceLandscape !== undefined ? input.isSourceLandscape : visualSW > visualSH;
    const isTargetLandscape = tW > tH;

    let currentTargetW = tW > 0 ? tW : visualSW;
    let currentTargetH = tH > 0 ? tH : visualSH;

    if (tW > 0 && tH > 0 && isSourceLandscape !== isTargetLandscape) {
      currentTargetW = tH;
      currentTargetH = tW;
    }

    finalW = currentTargetW;
    finalH = currentTargetH;
    contentAreaW = Math.max(1, finalW - curMLeft - curMRight);
    contentAreaH = Math.max(1, finalH - mTop - mBottom);
  } else {
    contentAreaW = visualSW;
    contentAreaH = visualSH;
    finalW = visualSW + curMLeft + curMRight;
    finalH = visualSH + mTop + mBottom;
  }

  let scale = 1;
  if (isAutoScale) {
    scale = Math.min(contentAreaW / visualSW, contentAreaH / visualSH);
    if (!isFixedSize && scale > 1) scale = 1;
  }

  const scaledW = visualSW * scale;
  const scaledH = visualSH * scale;
  const dx = curMLeft + (contentAreaW - scaledW) / 2;
  const dy = mTop + (contentAreaH - scaledH) / 2;

  const source: TransformPreviewRect = isFixedSize
    ? { x: 0, y: 0, width: finalW, height: finalH }
    : { x: curMLeft, y: mTop, width: visualSW, height: visualSH };

  return {
    paper: { x: 0, y: 0, width: finalW, height: finalH },
    contentArea: { x: curMLeft, y: mTop, width: contentAreaW, height: contentAreaH },
    content: { x: dx, y: dy, width: scaledW, height: scaledH },
    source,
    scale,
    finalWidthMm: finalW,
    finalHeightMm: finalH
  };
}

export interface SplitPreviewLines {
  cuts: { orientation: 'vertical' | 'horizontal'; position: number }[];
  bleedZone?: { start: number; end: number; orientation: 'vertical' | 'horizontal' };
}

export function computeSplitPreviewLines(
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none',
  centerBleedMm: number,
  pageWidthMm: number,
  pageHeightMm: number
): SplitPreviewLines | null {
  if (splitMode === 'none') return null;

  const bleedNormV =
    pageWidthMm > 0 ? Math.min(0.45, Math.max(0, centerBleedMm / pageWidthMm) / 2) : 0;
  const bleedNormH =
    pageHeightMm > 0 ? Math.min(0.45, Math.max(0, centerBleedMm / pageHeightMm) / 2) : 0;

  if (splitMode === 'vertical') {
    return {
      cuts: [{ orientation: 'vertical', position: 0.5 }],
      bleedZone:
        centerBleedMm > 0
          ? { orientation: 'vertical', start: 0.5 - bleedNormV, end: 0.5 + bleedNormV }
          : undefined
    };
  }

  if (splitMode === 'horizontal') {
    return {
      cuts: [{ orientation: 'horizontal', position: 0.5 }],
      bleedZone:
        centerBleedMm > 0
          ? { orientation: 'horizontal', start: 0.5 - bleedNormH, end: 0.5 + bleedNormH }
          : undefined
    };
  }

  return {
    cuts: [{ orientation: 'vertical', position: 0.5 }],
    bleedZone:
      centerBleedMm > 0
        ? { orientation: 'vertical', start: 0.5 - bleedNormV, end: 0.5 + bleedNormV }
        : undefined
  };
}

export function mmRectToViewBox(
  rect: TransformPreviewRect,
  paper: TransformPreviewRect
): TransformPreviewRect {
  if (paper.width <= 0 || paper.height <= 0) {
    return { x: 0, y: 0, width: 100, height: 100 };
  }
  return {
    x: (rect.x / paper.width) * 100,
    y: (rect.y / paper.height) * 100,
    width: (rect.width / paper.width) * 100,
    height: (rect.height / paper.height) * 100
  };
}

export function hasTransformPreviewChanges(
  isSizeModified: boolean,
  isMarginModified: boolean,
  margins: { top: number; bottom: number; left: number; right: number },
  options?: {
    isFixedSize?: boolean;
    baseline?: AppliedTransformBaseline;
  }
): boolean {
  if (isSizeModified || isMarginModified) return true;
  if (Object.values(margins).some(v => v !== 0)) return true;
  if (
    options?.baseline &&
    options.isFixedSize !== undefined &&
    options.isFixedSize !== options.baseline.isFixedSize
  ) {
    return true;
  }
  return false;
}

export function geometriesDiffer(a: TransformPreviewGeometry, b: TransformPreviewGeometry): boolean {
  const eq = (r: TransformPreviewRect) =>
    `${Math.round(r.x * 10)}:${Math.round(r.y * 10)}:${Math.round(r.width * 10)}:${Math.round(r.height * 10)}`;
  return (
    eq(a.paper) !== eq(b.paper) ||
    eq(a.contentArea) !== eq(b.contentArea) ||
    eq(a.content) !== eq(b.content) ||
    Math.round(a.finalWidthMm) !== Math.round(b.finalWidthMm) ||
    Math.round(a.finalHeightMm) !== Math.round(b.finalHeightMm) ||
    Math.abs(a.scale - b.scale) > 0.0001
  );
}
