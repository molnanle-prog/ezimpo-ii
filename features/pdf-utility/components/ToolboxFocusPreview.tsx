import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { FocusPreviewSlot } from '../utils/previewHelpers';
import { computeFocusOverlayFrameStyle } from '../utils/previewHelpers';
import { TransformPreviewOverlay } from './TransformPreviewOverlay';
import { resolveFocusPreviewLayers } from '../utils/transformPreviewGeometry';

export interface FocusTransformPreviewSettings {
  targetWidth: number;
  targetHeight: number;
  isAutoScale: boolean;
  isFixedSize: boolean;
  isMirrorMargin: boolean;
  margins: { top: number; bottom: number; left: number; right: number };
  baseline: AppliedTransformBaseline;
  showOverlay: boolean;
}

interface ToolboxFocusPreviewProps {
  front: FocusPreviewSlot | null;
  back: FocusPreviewSlot | null;
  pairStart: number;
  pageCount: number;
  onPrevPair: () => void;
  onNextPair: () => void;
  transformPreview?: FocusTransformPreviewSettings;
}

function FocusPreviewSlotView({
  slot,
  side,
  pageIndex,
  transformPreview
}: {
  slot: FocusPreviewSlot | null;
  side: 'front' | 'back';
  pageIndex: number;
  transformPreview?: FocusTransformPreviewSettings;
}) {
  const label = side === 'front' ? '앞면' : '뒷면';

  const overlayFrame = useMemo(() => {
    if (!slot || !transformPreview?.showOverlay) return null;
    return resolveFocusPreviewLayers(slot.width || 210, slot.height || 297, pageIndex, {
      targetWidth: transformPreview.targetWidth,
      targetHeight: transformPreview.targetHeight,
      isAutoScale: transformPreview.isAutoScale,
      isFixedSize: transformPreview.isFixedSize,
      isMirrorMargin: transformPreview.isMirrorMargin,
      margins: transformPreview.margins,
      baseline: transformPreview.baseline
    });
  }, [
    slot,
    pageIndex,
    transformPreview?.showOverlay,
    transformPreview?.targetWidth,
    transformPreview?.targetHeight,
    transformPreview?.isAutoScale,
    transformPreview?.isFixedSize,
    transformPreview?.isMirrorMargin,
    transformPreview?.margins,
    transformPreview?.baseline
  ]);

  const pendingGeom = overlayFrame?.pendingGeom ?? null;

  const showOverlay = transformPreview?.showOverlay ?? false;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-[11px] font-black text-zinc-400 uppercase tracking-widest">
          {label}
          {slot ? ` · ${slot.label}` : ''}
        </span>
        <span className="text-[10px] font-bold text-zinc-600">
          {pendingGeom
            ? `${Math.round(pendingGeom.finalWidthMm)} × ${Math.round(pendingGeom.finalHeightMm)} mm`
            : slot
              ? `${Math.round(slot.width)} × ${Math.round(slot.height)} mm`
              : ''}
        </span>
      </div>
      <div className="flex-1 min-h-0 relative rounded-xl border border-white/10 bg-zinc-400/60 shadow-inner overflow-hidden isolate z-0">
        {slot?.url ? (
          showOverlay && overlayFrame ? (
            <div className="absolute inset-0 flex items-center justify-center w-full h-full">
              <div
                className="relative shrink-0 min-w-0 min-h-0 overflow-hidden"
                style={computeFocusOverlayFrameStyle(overlayFrame.viewW, overlayFrame.viewH)}
              >
                <div
                  className="absolute bg-white z-0"
                  style={overlayFrame.pageStyle}
                  aria-hidden
                />
                {overlayFrame.expandBandStyles.map((bandStyle, i) => (
                  <div
                    key={`margin-expand-${i}`}
                    className="absolute bg-white z-[1]"
                    style={bandStyle}
                    aria-hidden
                  />
                ))}
                {overlayFrame.shrinkBandStyles.map((bandStyle, i) => (
                  <div
                    key={`margin-shrink-${i}`}
                    className="absolute bg-zinc-400/70 z-[1]"
                    style={bandStyle}
                    aria-hidden
                  />
                ))}
                <div
                  className="absolute z-[2] overflow-hidden"
                  style={overlayFrame.contentStyle}
                >
                  <img
                    src={slot.url}
                    alt={slot.label}
                    className="w-full h-full"
                    style={{ objectFit: overlayFrame.imageObjectFit }}
                    draggable={false}
                  />
                </div>
                <TransformPreviewOverlay
                  slotWidth={slot.width || 210}
                  slotHeight={slot.height || 297}
                  pageIndex={pageIndex}
                  baseline={transformPreview!.baseline}
                  pending={{
                    targetWidth: transformPreview!.targetWidth,
                    targetHeight: transformPreview!.targetHeight,
                    isAutoScale: transformPreview!.isAutoScale,
                    isFixedSize: transformPreview!.isFixedSize,
                    isMirrorMargin: transformPreview!.isMirrorMargin,
                    margins: transformPreview!.margins
                  }}
                  visible
                />
              </div>
            </div>
          ) : (
            <img
              src={slot.url}
              alt={slot.label}
              className="absolute inset-0 w-full h-full object-contain z-0"
              draggable={false}
            />
          )
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[11px] text-zinc-500 font-bold">페이지 없음</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ToolboxFocusPreview({
  front,
  back,
  pairStart,
  pageCount,
  onPrevPair,
  onNextPair,
  transformPreview
}: ToolboxFocusPreviewProps) {
  const maxStart = Math.max(0, pageCount - 2);
  const canPrev = pairStart > 0;
  const canNext = pairStart < maxStart;

  return (
    <div className="flex-1 flex flex-col min-h-0 p-3 gap-2 bg-black/20">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-[12px] font-black text-zinc-300 uppercase tracking-tight">
            앞·뒤 페이지 미리보기
          </span>
          {transformPreview?.showOverlay && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="text-[9px] font-bold text-pink-400/90 uppercase tracking-wider">
                핑크 실선 = 현재 용지
              </span>
              <span className="text-[9px] font-bold text-blue-400/90 uppercase tracking-wider">
                파란 점선 = 변경 용지 · 흰색 = 여백
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canPrev}
            onClick={onPrevPair}
            className="p-2 rounded-lg bg-zinc-800 border border-white/5 text-zinc-300 disabled:opacity-30 hover:bg-zinc-700 transition-colors"
            title="이전 2페이지"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-[10px] font-bold text-zinc-500 min-w-[72px] text-center">
            {pageCount > 0 ? `${pairStart + 1}–${Math.min(pairStart + 2, pageCount)} / ${pageCount}` : '—'}
          </span>
          <button
            type="button"
            disabled={!canNext}
            onClick={onNextPair}
            className="p-2 rounded-lg bg-zinc-800 border border-white/5 text-zinc-300 disabled:opacity-30 hover:bg-zinc-700 transition-colors"
            title="다음 2페이지"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="flex-1 flex gap-2 min-h-0">
        <FocusPreviewSlotView
          slot={front}
          side="front"
          pageIndex={pairStart}
          transformPreview={transformPreview}
        />
        <div className="w-px bg-white/10 self-stretch my-2" />
        <FocusPreviewSlotView
          slot={back}
          side="back"
          pageIndex={pairStart + 1}
          transformPreview={transformPreview}
        />
      </div>
    </div>
  );
}
