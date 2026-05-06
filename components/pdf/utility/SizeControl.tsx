import React from 'react';
import { Link2, Link2Off } from 'lucide-react';

interface SizeControlProps {
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
}

export const SizeControl: React.FC<SizeControlProps> = ({
  targetWidth, setTargetWidth,
  targetHeight, setTargetHeight,
  isAutoScale, setIsAutoScale
}) => {
  return (
    <div className="bg-zinc-950/40 rounded-2xl border border-white/5 p-5 space-y-5 backdrop-blur-md shadow-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.8)] animate-pulse" />
          <span className="text-[13px] font-black text-zinc-200 uppercase tracking-widest">문서 크기 설정 (PAGE SIZE)</span>
        </div>
        <span className="text-[9px] text-zinc-600 font-black px-1.5 py-0.5 border border-zinc-800 rounded uppercase">Precision</span>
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
        <div className="w-[110px] space-y-1.5">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Width</span>
          <div className="h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl flex items-center px-3 focus-within:border-blue-500/50 focus-within:shadow-[0_0_15px_rgba(59,130,246,0.1)] transition-all group/input">
            <input 
              type="number" 
              value={targetWidth || ''} 
              onChange={(e) => setTargetWidth(parseFloat(e.target.value) || 0)} 
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 bg-transparent font-black text-blue-400 focus:outline-none placeholder:text-zinc-800" 
              style={{ fontSize: '14px' }}
              placeholder="210" 
            />
            <span className="text-[9px] text-zinc-700 font-black ml-1 flex-shrink-0 uppercase group-focus-within/input:text-blue-500/50 transition-colors">mm</span>
          </div>
        </div>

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

        <div className="w-[110px] space-y-1.5">
          <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Height</span>
          <div className="h-[44px] bg-zinc-900 border border-zinc-800 rounded-xl flex items-center px-3 focus-within:border-blue-500/50 focus-within:shadow-[0_0_15px_rgba(59,130,246,0.1)] transition-all group/input">
            <input 
              type="number" 
              value={targetHeight || ''} 
              onChange={(e) => setTargetHeight(parseFloat(e.target.value) || 0)} 
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 bg-transparent font-black text-blue-400 focus:outline-none placeholder:text-zinc-800" 
              style={{ fontSize: '14px' }}
              placeholder="297" 
            />
            <span className="text-[9px] text-zinc-700 font-black ml-1 flex-shrink-0 uppercase group-focus-within/input:text-blue-500/50 transition-colors">mm</span>
          </div>
        </div>
      </div>
      
      <div className="bg-blue-500/5 rounded-lg p-2 border border-blue-500/10">
        <p className="text-[11px] text-zinc-500 leading-relaxed text-center">
          <span className="text-blue-400 font-bold">Tip:</span> 가로세로 크기를 입력하면 이미지가 해당 대지에 맞춰집니다.
        </p>
      </div>
    </div>
  );
};

