import React from 'react';
import { computeSplitPreviewLines } from '../utils/transformPreviewGeometry';

interface SplitPreviewOverlayProps {
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleedMm: number;
  pageWidthMm: number;
  pageHeightMm: number;
  visible: boolean;
}

const BLUE = '#3b82f6';
const PURPLE = '#a855f7';

export function SplitPreviewOverlay({
  splitMode,
  centerBleedMm,
  pageWidthMm,
  pageHeightMm,
  visible
}: SplitPreviewOverlayProps) {
  if (!visible) return null;

  const lines = computeSplitPreviewLines(splitMode, centerBleedMm, pageWidthMm, pageHeightMm);
  if (!lines) return null;

  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      {lines.bleedZone && (
        <>
          {lines.bleedZone.orientation === 'vertical' ? (
            <rect
              x={lines.bleedZone.start * 100}
              y={0}
              width={(lines.bleedZone.end - lines.bleedZone.start) * 100}
              height={100}
              fill="rgba(168, 85, 247, 0.15)"
            />
          ) : (
            <rect
              x={0}
              y={lines.bleedZone.start * 100}
              width={100}
              height={(lines.bleedZone.end - lines.bleedZone.start) * 100}
              fill="rgba(168, 85, 247, 0.15)"
            />
          )}
        </>
      )}

      {lines.cuts.map((cut, i) =>
        cut.orientation === 'vertical' ? (
          <line
            key={i}
            x1={cut.position * 100}
            y1={0}
            x2={cut.position * 100}
            y2={100}
            stroke={BLUE}
            strokeWidth={0.8}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <line
            key={i}
            x1={0}
            y1={cut.position * 100}
            x2={100}
            y2={cut.position * 100}
            stroke={BLUE}
            strokeWidth={0.8}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        )
      )}

      {splitMode === 'saddle' && (
        <text
          x={50}
          y={8}
          textAnchor="middle"
          fill={PURPLE}
          fontSize={5}
          fontWeight="700"
          style={{ fontFamily: 'system-ui, sans-serif' }}
        >
          중철
        </text>
      )}
    </svg>
  );
}
