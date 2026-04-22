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
    <div className="bg-zinc-900/60 rounded-xl border border-white/5 p-4 space-y-4">
      <div className="flex items-center space-x-2">
        <div className="w-1.5 h-1.5 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]" />
        <span className="text-[12px] font-black text-zinc-300 uppercase tracking-wider">문서 크기 설정 [FIXED] (PAGE SIZE)</span>
      </div>

      <div className="flex items-start space-x-3">
        <div className="flex-1 space-y-1.5">
          <span className="text-[11px] text-zinc-500 font-black uppercase tracking-tighter ml-1">CONTENT WIDTH</span>
          <div className="h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl flex items-center px-4 focus-within:border-blue-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              value={targetWidth || ''} 
              onChange={(e) => setTargetWidth(parseFloat(e.target.value) || 0)} 
              className="w-full bg-transparent text-[14px] font-extrabold text-blue-400 focus:outline-none" 
              placeholder="210" 
            />
            <span className="text-[11px] text-zinc-600 font-bold ml-2">mm</span>
          </div>
        </div>

        <button 
          onClick={() => setIsAutoScale(!isAutoScale)}
          className={`mt-[22px] h-[44px] px-3 rounded-xl border-2 transition-all ${isAutoScale ? 'bg-blue-600/20 border-blue-600/50 text-blue-400 shadow-[0_0_15px_rgba(37,99,235,0.2)]' : 'bg-zinc-950 border-zinc-800 text-zinc-600 hover:border-zinc-700'}`}
          title={isAutoScale ? "비율 유지 활성화" : "비율 유지 비활성화"}
        >
          {isAutoScale ? <Link2 size={18} /> : <Link2Off size={18} />}
        </button>

        <div className="flex-1 space-y-1.5">
          <span className="text-[11px] text-zinc-500 font-black uppercase tracking-tighter ml-1">CONTENT HEIGHT</span>
          <div className="h-[44px] bg-zinc-950 border border-zinc-800 rounded-xl flex items-center px-4 focus-within:border-blue-500/50 transition-all shadow-inner">
            <input 
              type="number" 
              value={targetHeight || ''} 
              onChange={(e) => setTargetHeight(parseFloat(e.target.value) || 0)} 
              className="w-full bg-transparent text-[14px] font-extrabold text-blue-400 focus:outline-none" 
              placeholder="297" 
            />
            <span className="text-[11px] text-zinc-600 font-bold ml-2">mm</span>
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

