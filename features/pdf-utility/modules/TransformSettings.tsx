import React from 'react';
import { Maximize, Layout } from 'lucide-react';
import { SizeControl } from '../../../components/pdf/utility/SizeControl';
import { MarginControl } from '../../../components/pdf/utility/MarginControl';

interface TransformSettingsProps {
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
  margins: { top: number; bottom: number; left: number; right: number };
  setMargins: React.Dispatch<React.SetStateAction<{ top: number; bottom: number; left: number; right: number }>>;
  isMarginSync: boolean;
  setIsMarginSync: (val: boolean) => void;
  isMirrorMargin: boolean;
  setIsMirrorMargin: (val: boolean) => void;
  isFixedSize: boolean;
  setIsFixedSize: (val: boolean) => void;
}

export const TransformSettings: React.FC<TransformSettingsProps> = (props) => {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex items-center space-x-2 mb-2">
          <Maximize size={14} className="text-zinc-500" />
          <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">사이즈 조정 (Resize)</span>
        </div>
        <SizeControl 
          targetWidth={props.targetWidth}
          setTargetWidth={props.setTargetWidth}
          targetHeight={props.targetHeight}
          setTargetHeight={props.setTargetHeight}
          isAutoScale={props.isAutoScale}
          setIsAutoScale={props.setIsAutoScale}
        />
      </div>

      <div className="h-px bg-white/5" />

      <div className="space-y-3">
        <div className="flex items-center space-x-2 mb-2">
          <Layout size={14} className="text-zinc-500" />
          <span className="text-[11px] font-black text-zinc-400 uppercase tracking-wider">여백 설정 (Margins)</span>
        </div>
        <MarginControl 
          margins={props.margins}
          setMargins={props.setMargins}
          isMarginSync={props.isMarginSync}
          setIsMarginSync={props.setIsMarginSync}
          isMirrorMargin={props.isMirrorMargin}
          setIsMirrorMargin={props.setIsMirrorMargin}
          isFixedSize={props.isFixedSize}
          setIsFixedSize={props.setIsFixedSize}
          targetWidth={props.targetWidth}
          targetHeight={props.targetHeight}
          isAutoScale={props.isAutoScale}
        />
      </div>
    </div>
  );
};
