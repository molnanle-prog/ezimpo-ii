import React from 'react';
import { Layout } from 'lucide-react';
import { MarginControl } from '../../../components/pdf/utility/MarginControl';
import { ConfirmApplyButton } from '../components/ConfirmApplyButton';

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
  isMarginModified: boolean;
  isProcessing: boolean;
  onConfirmApply: () => void;
}

export function MarginSettings(props: MarginSettingsProps) {
  const hasMarginValues = Object.values(props.margins).some(v => v !== 0);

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
      <ConfirmApplyButton
        visible={props.isMarginModified || hasMarginValues}
        onConfirm={props.onConfirmApply}
        isProcessing={props.isProcessing}
        label="여백"
      />
    </div>
  );
}
