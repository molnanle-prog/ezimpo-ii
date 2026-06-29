import React from 'react';
import { Shuffle, RotateCcw } from 'lucide-react';
import { selectAllNumberInputProps } from './inputFocusUtils';

interface MarginControlProps {
  margins: { top: number; bottom: number; left: number; right: number };
  setMargins: React.Dispatch<React.SetStateAction<{ top: number; bottom: number; left: number; right: number }>>;
  isMarginSync: boolean;
  setIsMarginSync: (val: boolean) => void;
  isMirrorMargin: boolean;
  setIsMirrorMargin: (val: boolean) => void;
  isFixedSize: boolean;
  setIsFixedSize: (val: boolean) => void;
  targetWidth: number;
  targetHeight: number;
  isAutoScale: boolean;
}

export const MarginControl: React.FC<MarginControlProps> = ({
  margins, setMargins, isMarginSync, setIsMarginSync,
  isMirrorMargin, setIsMirrorMargin, isFixedSize, setIsFixedSize,
  targetWidth, targetHeight, isAutoScale
}) => {
  return (
    <div className="bg-zinc-950/40 rounded-2xl border border-white/5 p-4 relative overflow-hidden group backdrop-blur-md shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.8)] animate-pulse" />
          <span className="text-[13px] font-black text-zinc-200 uppercase tracking-widest">여백 설정 (MARGIN)</span>
        </div>
        
        <div className="flex items-center space-x-2">
          <button 
            onClick={() => setIsMirrorMargin(!isMirrorMargin)}
            className={`min-w-[70px] flex items-center justify-center space-x-1 px-1.5 py-1 rounded-lg border transition-all ${isMirrorMargin ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' : 'bg-zinc-900 border-zinc-800 text-zinc-600 hover:border-zinc-700'}`}
            title="양면 대칭 모드"
          >
            <Shuffle size={12} className={isMirrorMargin ? 'animate-pulse' : ''} />
            <span className="text-[10px] font-black uppercase tracking-tighter whitespace-nowrap">양면정합</span>
          </button>

          <button 
            onClick={() => setMargins({ top: 0, bottom: 0, left: 0, right: 0 })}
            className="min-w-[70px] flex items-center justify-center space-x-1 px-1.5 py-1 rounded-lg border bg-zinc-900 border-zinc-800 text-zinc-600 hover:border-zinc-700 hover:text-emerald-400 transition-all"
            title="여백 초기화 (0mm)"
          >
            <RotateCcw size={12} />
            <span className="text-[10px] font-black uppercase tracking-tighter whitespace-nowrap">Reset</span>
          </button>
        </div>
      </div>

      <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800/50 mb-2 shadow-inner relative z-10">
        <button 
          onClick={() => setIsFixedSize(false)}
          className={`flex-1 py-2 text-[11px] font-black rounded-lg transition-all duration-300 ${!isFixedSize ? 'bg-emerald-600 text-white shadow-[0_4px_15px_rgba(16,185,129,0.3)]' : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/5'}`}
        >
          가산 방식 (확장)
        </button>
        <button 
          onClick={() => setIsFixedSize(true)}
          className={`flex-1 py-2 text-[11px] font-black rounded-lg transition-all duration-300 ${isFixedSize ? 'bg-blue-600 text-white shadow-[0_4px_15px_rgba(37,99,235,0.3)]' : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/5'}`}
        >
          고정 방식 (축소)
        </button>
      </div>
      
      <div className="flex flex-col items-center space-y-0.5 mt-0">
        <div className="flex flex-col items-center">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest">TOP</span>
          <div className="w-[78px] h-[32px] bg-zinc-950/80 border border-zinc-700/50 rounded-lg flex items-center px-2 focus-within:border-emerald-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              step={1}
              value={margins.top || ''} 
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                else setMargins(prev => ({ ...prev, top: val }));
              }} 
              {...selectAllNumberInputProps}
              className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-right pr-0.5" 
              placeholder="0" 
            />
            <span className="text-[9px] text-zinc-600 font-bold shrink-0">mm</span>
          </div>
        </div>

        <div className="flex items-center justify-center space-x-2 w-full">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest w-9 text-right flex-shrink-0">LEFT</span>
          <div className="w-[78px] h-[32px] bg-zinc-950/80 border border-zinc-700/50 rounded-lg flex items-center px-2 focus-within:border-emerald-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              step={1}
              value={margins.left || ''} 
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                else setMargins(prev => ({ ...prev, left: val }));
              }} 
              {...selectAllNumberInputProps}
              className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-right pr-0.5" 
              placeholder="0" 
            />
            <span className="text-[9px] text-zinc-600 font-bold shrink-0">mm</span>
          </div>

          <button 
            onClick={() => setIsMarginSync(!isMarginSync)}
            className={`min-w-[40px] w-[40px] h-[32px] flex items-center justify-center rounded-lg border-2 text-[11px] font-black transition-all ${isMarginSync ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]' : 'bg-zinc-950 border-zinc-800 text-zinc-600 hover:border-zinc-700'}`}
            title="상하좌우 여백 동기화"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          </button>

          <div className="w-[78px] h-[32px] bg-zinc-950/80 border border-zinc-700/50 rounded-lg flex items-center px-2 focus-within:border-emerald-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              step={1}
              value={margins.right || ''} 
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                else setMargins(prev => ({ ...prev, right: val }));
              }} 
              {...selectAllNumberInputProps}
              className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-right pr-0.5" 
              placeholder="0" 
            />
            <span className="text-[9px] text-zinc-600 font-bold shrink-0">mm</span>
          </div>
          <span className="text-[11px] text-zinc-500 font-black uppercase tracking-widest w-10 text-left flex-shrink-0">RIGHT</span>
        </div>

        <div className="flex flex-col items-center">
          <div className="w-[78px] h-[32px] bg-zinc-950/80 border border-zinc-700/50 rounded-lg flex items-center px-2 focus-within:border-emerald-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              step={1}
              value={margins.bottom || ''} 
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                if (isMarginSync) setMargins({ top: val, bottom: val, left: val, right: val });
                else setMargins(prev => ({ ...prev, bottom: val }));
              }} 
              {...selectAllNumberInputProps}
              className="w-full bg-transparent text-[13px] font-extrabold text-emerald-400 focus:outline-none text-right pr-0.5" 
              placeholder="0" 
            />
            <span className="text-[9px] text-zinc-600 font-bold shrink-0">mm</span>
          </div>
          <span className="text-[11px] text-zinc-500 font-black uppercase tracking-widest">BOTTOM</span>
        </div>
      </div>

      {(targetWidth > 0 || targetHeight > 0 || margins.top > 0 || margins.bottom > 0 || margins.left > 0 || margins.right > 0) && (
        <div className="mt-2 pt-2 border-t border-zinc-800/50 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500 font-black uppercase tracking-widest block">최종 결과 크기 산출식:</span>
            <span className={`text-[11px] font-black px-1.5 py-0.5 rounded ${isFixedSize ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
              {isFixedSize ? '고정 방식 (축소)' : '가산 방식 (확장)'}
            </span>
          </div>
          
          {(() => {
            const baseW = Number(targetWidth || 0);
            const baseH = Number(targetHeight || 0);
            const availW = baseW - margins.left - margins.right;
            const availH = baseH - margins.top - margins.bottom;
            
            let displayScaleX = baseW > 0 ? availW / baseW : 1;
            let displayScaleY = baseH > 0 ? availH / baseH : 1;
            
            const effectiveScale = isAutoScale ? Math.min(displayScaleX, displayScaleY) : 1;
            
            const derivedVMargin = isAutoScale ? (baseH - (baseH * effectiveScale)) / 2 : 0;
            const derivedHMargin = isAutoScale ? (baseW - (baseW * effectiveScale)) / 2 : 0;
 
            return !isMirrorMargin ? (
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[12px] font-black">
                  <span className="text-zinc-400 font-medium">가로: {isFixedSize ? `${baseW.toFixed(1)}(고정)` : `${baseW.toFixed(1)} + ${margins.left} + ${margins.right}`}</span>
                  <span className="text-blue-400">= {isFixedSize ? baseW.toFixed(1) : (baseW + margins.left + margins.right).toFixed(1)} mm</span>
                </div>
                {isFixedSize && isAutoScale && derivedHMargin > 0.1 && (
                   <div className="text-[10px] text-emerald-500 italic text-right">비율 유지로 좌우 각 {derivedHMargin.toFixed(1)}mm 자동 추가됨</div>
                )}
                <div className="flex justify-between items-center text-[12px] font-black">
                  <span className="text-zinc-400 font-medium">세로: {isFixedSize ? `${baseH.toFixed(1)}(고정)` : `${baseH.toFixed(1)} + ${margins.top} + ${margins.bottom}`}</span>
                  <span className="text-blue-400">= {isFixedSize ? baseH.toFixed(1) : (baseH + margins.top + margins.bottom).toFixed(1)} mm</span>
                </div>
                {isFixedSize && isAutoScale && derivedVMargin > 0.1 && (
                   <div className="text-[10px] text-emerald-500 italic text-right">비율 유지로 상하 각 {derivedVMargin.toFixed(1)}mm 자동 추가됨</div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className={`p-2 rounded-lg border ${isFixedSize ? 'bg-blue-500/5 border-blue-500/10' : 'bg-emerald-500/5 border-emerald-500/10'}`}>
                  <span className={`text-[11px] font-black uppercase block mb-1 ${isFixedSize ? 'text-blue-500' : 'text-emerald-500'}`}>홀수 페이지 (ODD)</span>
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-zinc-400">가로: {isFixedSize ? `${baseW.toFixed(1)}(고정)` : `${baseW.toFixed(1)} + ${margins.left}L + ${margins.right}R`}</span>
                    <span className={`${isFixedSize ? 'text-blue-400' : 'text-emerald-400'} font-black`}>= {(isFixedSize ? baseW : baseW + margins.left + margins.right).toFixed(1)} mm</span>
                  </div>
                  {isFixedSize && isAutoScale && derivedVMargin > 0.1 && (
                     <div className="text-[10px] text-emerald-500 italic text-right mt-1">상하 각 {derivedVMargin.toFixed(1)}mm 여백 자동 발생</div>
                  )}
                </div>
                <div className="p-2 rounded-lg border bg-blue-500/5 border-blue-500/10">
                  <span className="text-[11px] font-black text-blue-400 uppercase block mb-1">짝수 페이지 (EVEN)</span>
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-zinc-400">가로: {isFixedSize ? `${baseW.toFixed(1)}(고정)` : `${baseW.toFixed(1)} + ${margins.right}L + ${margins.left}R`}</span>
                    <span className="text-blue-400 font-black">= {(isFixedSize ? baseW : baseW + margins.left + margins.right).toFixed(1)} mm</span>
                  </div>
                  {isFixedSize && isAutoScale && derivedVMargin > 0.1 && (
                     <div className="text-[10px] text-blue-400 italic text-right mt-1">상하 각 {derivedVMargin.toFixed(1)}mm 여백 자동 발생</div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
