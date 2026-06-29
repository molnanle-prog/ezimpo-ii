import React from 'react';
import { Link2, Link2Off } from 'lucide-react';
import { selectAllNumberInputProps } from './inputFocusUtils';

interface SizeControlProps {
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
  isMixedOrientation: boolean;
}

// 소수점 1자리 반올림 유틸
const r1 = (v: number) => Math.round(v * 10) / 10;

export const SizeControl: React.FC<SizeControlProps> = ({
  targetWidth, setTargetWidth,
  targetHeight, setTargetHeight,
  isAutoScale, setIsAutoScale,
  isMixedOrientation
}) => {

  // 가로 변경 시: 기존 W:H 비율 기준으로 세로 자동 계산
  const handleWidthChange = (raw: number) => {
    const val = r1(raw);
    setTargetWidth(val);
    if (isAutoScale && targetWidth > 0 && targetHeight > 0) {
      const ratio = targetWidth / targetHeight;
      setTargetHeight(r1(val / ratio));
    }
  };

  // 세로 변경 시: 기존 W:H 비율 기준으로 가로 자동 계산
  const handleHeightChange = (raw: number) => {
    const val = r1(raw);
    setTargetHeight(val);
    if (isAutoScale && targetWidth > 0 && targetHeight > 0) {
      const ratio = targetWidth / targetHeight;
      setTargetWidth(r1(val * ratio));
    }
  };

  return (
    <div className="bg-zinc-950/40 rounded-2xl border border-white/5 p-5 space-y-5 backdrop-blur-md shadow-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.8)] animate-pulse" />
          <span className="text-[13px] font-black text-zinc-200 uppercase tracking-widest">문서 크기 설정 (PAGE SIZE)</span>
        </div>
        {isMixedOrientation ? (
          <span className="text-[9px] bg-purple-500/20 text-purple-400 font-black px-2 py-0.5 border border-purple-500/30 rounded-md animate-pulse">
            가로/세로 혼합
          </span>
        ) : (
          <span className="text-[9px] text-zinc-600 font-black px-1.5 py-0.5 border border-zinc-800 rounded uppercase">Precision</span>
        )}
      </div>

      <div className="flex items-end justify-center space-x-2">
        <style>{`
          input::-webkit-outer-spin-button,
          input::-webkit-inner-spin-button {
            -webkit-appearance: inner-spin-button !important;
            opacity: 1 !important;
            display: block !important;
            filter: invert(0.2) brightness(0.5);
          }
        `}</style>

        {/* Width */}
        <div className="w-[110px] space-y-1.5">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Width</span>
          <div className="h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl flex items-center px-3 focus-within:border-blue-500/50 focus-within:shadow-[0_0_15px_rgba(59,130,246,0.1)] transition-all group/input">
            <input
              type="number"
              step={1}
              value={targetWidth ? r1(targetWidth) : ''}
              onChange={(e) => handleWidthChange(parseFloat(e.target.value) || 0)}
              {...selectAllNumberInputProps}
              className="flex-1 min-w-0 bg-transparent font-black text-blue-400 focus:outline-none placeholder:text-zinc-800"
              style={{ fontSize: '14px' }}
              placeholder="210"
            />
            <span className="text-[9px] text-zinc-700 font-black ml-1 flex-shrink-0 uppercase group-focus-within/input:text-blue-500/50 transition-colors">mm</span>
          </div>
        </div>

        {/* 비율 고정 버튼 */}
        <button
          onClick={() => setIsAutoScale(!isAutoScale)}
          className={`h-[44px] px-3 rounded-xl border-2 transition-all duration-300 ${
            isAutoScale
              ? 'bg-blue-600/10 border-blue-600/50 text-blue-400 shadow-[0_8px_20px_rgba(37,99,235,0.2)]'
              : 'bg-zinc-900 border-zinc-800 text-zinc-600 hover:border-zinc-700'
          }`}
          title={isAutoScale ? "비율 유지 활성화" : "비율 유지 비활성화"}
        >
          {isAutoScale ? <Link2 size={18} className="animate-in zoom-in duration-300" /> : <Link2Off size={18} />}
        </button>

        {/* Height */}
        <div className="w-[110px] space-y-1.5">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Height</span>
          <div className="h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl flex items-center px-3 focus-within:border-blue-500/50 focus-within:shadow-[0_0_15px_rgba(59,130,246,0.1)] transition-all group/input">
            <input
              type="number"
              step={1}
              value={targetHeight ? r1(targetHeight) : ''}
              onChange={(e) => handleHeightChange(parseFloat(e.target.value) || 0)}
              {...selectAllNumberInputProps}
              className="flex-1 min-w-0 bg-transparent font-black text-blue-400 focus:outline-none placeholder:text-zinc-800"
              style={{ fontSize: '14px' }}
              placeholder="297"
            />
            <span className="text-[9px] text-zinc-700 font-black ml-1 flex-shrink-0 uppercase group-focus-within/input:text-blue-500/50 transition-colors">mm</span>
          </div>
        </div>
      </div>

      {/* 적용 가이드 */}
      <div className="bg-blue-500/5 rounded-xl p-3 border border-blue-500/10 space-y-2">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-1 h-1 bg-blue-400 rounded-full" />
          <span className="text-[10px] text-blue-400 font-black uppercase tracking-tighter">적용 가이드</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5 pl-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-500 font-bold">↕️ 세로 페이지</span>
            <span className="text-[10px] text-zinc-400 font-black">
              {r1(targetWidth || 0).toFixed(1)} x {r1(targetHeight || 0).toFixed(1)} mm
            </span>
          </div>
          {isMixedOrientation && (
            <div className="flex items-center justify-between border-t border-white/5 pt-1.5">
              <span className="text-[10px] text-purple-400/80 font-bold">↔️ 가로 페이지</span>
              <span className="text-[10px] text-purple-400 font-black">
                {r1(targetHeight || 0).toFixed(1)} x {r1(targetWidth || 0).toFixed(1)} mm
              </span>
            </div>
          )}
        </div>
        <p className="text-[9px] text-zinc-600 leading-relaxed pt-1 border-t border-white/5">
          {isMixedOrientation
            ? "혼합 문서의 경우 각 페이지 방향에 맞춰 크기가 자동 전환됩니다."
            : "모든 페이지가 설정된 크기에 맞춰 조절됩니다."}
        </p>
      </div>
    </div>
  );
};
