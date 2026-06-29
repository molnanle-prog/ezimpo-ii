import React, { useMemo } from 'react';
import {
  buildBaselineInput,
  buildPendingInput,
  computePreviewOverlayLayout,
  computeTransformPreviewGeometry,
  geometriesDiffer,
  type AppliedTransformBaseline,
  type TransformPreviewRect
} from '../utils/transformPreviewGeometry';

interface TransformPreviewOverlayProps {
  slotWidth: number;
  slotHeight: number;
  pageIndex: number;
  baseline: AppliedTransformBaseline;
  pending: {
    targetWidth: number;
    targetHeight: number;
    isAutoScale: boolean;
    isFixedSize: boolean;
    isMirrorMargin: boolean;
    margins: { top: number; bottom: number; left: number; right: number };
  };
  visible: boolean;
}

const BLUE_DASH = '6 4';
const BLUE = '#3b82f6';
const PINK = '#ec4899';

function PaperOutline({
  paper,
  stroke,
  strokeWidth = 2,
  dashed = false
}: {
  paper: TransformPreviewRect;
  stroke: string;
  strokeWidth?: number;
  dashed?: boolean;
}) {
  return (
    <rect
      x={paper.x}
      y={paper.y}
      width={paper.width}
      height={paper.height}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      {...(dashed ? { strokeDasharray: BLUE_DASH } : {})}
      vectorEffect="non-scaling-stroke"
    />
  );
}

export function TransformPreviewOverlay({
  slotWidth,
  slotHeight,
  pageIndex,
  baseline,
  pending,
  visible
}: TransformPreviewOverlayProps) {
  const layers = useMemo(() => {
    const w = slotWidth || 210;
    const h = slotHeight || 297;
    const baselineInput = buildBaselineInput(w, h, pageIndex, baseline);
    const pendingInput = buildPendingInput(w, h, pageIndex, pending);
    const baselineGeom = computeTransformPreviewGeometry(baselineInput);
    const pendingGeom = computeTransformPreviewGeometry(pendingInput);
    if (!baselineGeom || !pendingGeom) return null;

    const showBoth = geometriesDiffer(baselineGeom, pendingGeom);
    const layout = computePreviewOverlayLayout(baselineGeom, pendingGeom, {
      isFixedSize: pending.isFixedSize,
      margins: pending.margins,
      pageIndex,
      isMirrorMargin: pending.isMirrorMargin,
      visualW: w,
      visualH: h
    });

    const fontSize = Math.max(2.8, Math.min(w, h) * 0.032);
    const scalePct =
      pending.isFixedSize && pendingGeom.scale < 0.999
        ? ` · ${Math.round(pendingGeom.scale * 100)}%`
        : '';

    const blueOutline =
      layout.useAdditiveGuide && showBoth && layout.additiveGuideRect
        ? layout.additiveGuideRect
        : layout.pendingPaperRect;

    const labelAnchor = blueOutline;

    return {
      showBoth,
      isFixedSize: pending.isFixedSize,
      viewW: layout.viewW,
      viewH: layout.viewH,
      baselinePaper: layout.baselinePaperRect,
      blueOutline,
      pendingContentArea: layout.pendingContentAreaRect,
      pendingLabel: `${Math.round(pendingGeom.finalWidthMm)}×${Math.round(pendingGeom.finalHeightMm)}${scalePct}`,
      baselineLabel: `${Math.round(baselineGeom.finalWidthMm)}×${Math.round(baselineGeom.finalHeightMm)}`,
      fontSize,
      labelAnchor
    };
  }, [slotWidth, slotHeight, pageIndex, baseline, pending]);

  if (!visible || !layers) return null;

  const {
    showBoth,
    isFixedSize,
    viewW,
    viewH,
    baselinePaper,
    blueOutline,
    pendingContentArea,
    pendingLabel,
    baselineLabel,
    fontSize,
    labelAnchor
  } = layers;

  const labelY = labelAnchor.y + fontSize * 1.25;
  const padX = Math.max(2, labelAnchor.width * 0.02);
  const labelStyle = { fontFamily: 'system-ui, sans-serif' } as const;

  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none z-[2]"
      viewBox={`0 0 ${viewW} ${viewH}`}
      preserveAspectRatio="xMinYMin meet"
      aria-hidden
    >
      {showBoth && (
        <PaperOutline paper={baselinePaper} stroke={PINK} strokeWidth={2} dashed={false} />
      )}

      <PaperOutline paper={blueOutline} stroke={BLUE} strokeWidth={2} dashed={showBoth} />

      {isFixedSize && (
        <rect
          x={pendingContentArea.x}
          y={pendingContentArea.y}
          width={pendingContentArea.width}
          height={pendingContentArea.height}
          fill="none"
          stroke={BLUE}
          strokeWidth={1}
          strokeDasharray="4 3"
          opacity={0.55}
          vectorEffect="non-scaling-stroke"
        />
      )}

      {showBoth ? (
        <>
          <text
            x={labelAnchor.x + padX}
            y={labelY}
            fill={PINK}
            fontSize={fontSize}
            fontWeight="700"
            style={labelStyle}
          >
            현재 {baselineLabel}
          </text>
          <text
            x={labelAnchor.x + labelAnchor.width - padX}
            y={labelY}
            textAnchor="end"
            fill={BLUE}
            fontSize={fontSize}
            fontWeight="700"
            style={labelStyle}
          >
            변경 {pendingLabel}
          </text>
        </>
      ) : (
        <text
          x={labelAnchor.x + padX}
          y={labelY}
          fill={BLUE}
          fontSize={fontSize}
          fontWeight="700"
          style={labelStyle}
        >
          현재 {pendingLabel}
        </text>
      )}
    </svg>
  );
}
