import React from 'react';
import { Layout } from 'lucide-react';
import { MarginControl } from '../../../components/pdf/utility/MarginControl';

interface MarginSettingsProps {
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

export const MarginSettings: React.FC<MarginSettingsProps> = (props) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center space-x-2 mb-1">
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
  );
};
