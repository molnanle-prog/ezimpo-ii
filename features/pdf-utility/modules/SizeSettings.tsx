import React from 'react';
import { Maximize } from 'lucide-react';
import { SizeControl } from '../../../components/pdf/utility/SizeControl';
import { ConfirmApplyButton } from '../components/ConfirmApplyButton';

interface SizeSettingsProps {
  targetWidth: number;
  setTargetWidth: (val: number) => void;
  targetHeight: number;
  setTargetHeight: (val: number) => void;
  isAutoScale: boolean;
  setIsAutoScale: (val: boolean) => void;
  isMixedOrientation: boolean;
  isSizeModified: boolean;
  isProcessing: boolean;
  onConfirmApply: () => void;
}

export function SizeSettings(props: SizeSettingsProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center space-x-2 mb-1">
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
        isMixedOrientation={props.isMixedOrientation}
      />
      <ConfirmApplyButton
        visible={props.isSizeModified}
        onConfirm={props.onConfirmApply}
        isProcessing={props.isProcessing}
        label="사이즈"
      />
    </div>
  );
}
