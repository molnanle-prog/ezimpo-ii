import React from 'react';
import { JobSettings, JobSettingField } from '../../../types';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';
import { Link, Unlink } from 'lucide-react';
import { Job } from '../../../types';

interface ScaleInspectorUIProps {
  job: Job;
  settings: JobSettings;
  onSettingChange: (field: JobSettingField, value: any) => void;
}

export const ScaleInspectorUI: React.FC<ScaleInspectorUIProps> = ({ job, settings, onSettingChange }) => {

  const handleScaleChange = (field: 'contentScaleX' | 'contentScaleY', value: number) => {
    if (settings.keepRatio && job.originalSize) {
      const originalWidth = job.originalSize.width || 1;
      const originalHeight = job.originalSize.height || 1;
      const ratio = originalHeight / originalWidth;

      if (field === 'contentScaleX') {
        const newHeight = parseFloat((value * ratio).toFixed(2));
        onSettingChange('contentScaleX', value);
        onSettingChange('contentScaleY', newHeight);
      } else {
        const newWidth = parseFloat((value / ratio).toFixed(2));
        onSettingChange('contentScaleY', value);
        onSettingChange('contentScaleX', newWidth);
      }
    } else {
      onSettingChange(field, value);
    }
  };

  const onToggleLock = () => {
    onSettingChange('keepRatio', !settings.keepRatio);
  };

  return (
    <div className="flex items-center space-x-2 bg-zinc-800/50 border border-zinc-700/80 rounded-full p-1 pl-3">
      <span className="text-xs font-bold text-zinc-400">원본 스케일</span>
      
      <div className="flex items-center space-x-1 bg-zinc-950/50 rounded-full border border-zinc-700/50 px-2 py-1">
        {/* Width */}
        <div className="flex items-center">
            <span className="text-[10px] font-bold text-zinc-500 mr-1">W</span>
            <DebouncedNumberInput
                className="w-12 bg-transparent text-center outline-none text-white text-xs font-bold"
                value={settings.contentScaleX}
                onChange={(val) => handleScaleChange('contentScaleX', val)}
            />
        </div>

        <div className="w-px h-3 bg-zinc-700/50"></div>

        {/* Height */}
        <div className="flex items-center">
            <span className="text-[10px] font-bold text-zinc-500 mr-1">H</span>
            <DebouncedNumberInput
                className="w-12 bg-transparent text-center outline-none text-white text-xs font-bold"
                value={settings.contentScaleY}
                onChange={(val) => handleScaleChange('contentScaleY', val)}
            />
        </div>
      </div>

      <button 
        onClick={onToggleLock}
        title="비율 고정/해제" 
        className={`p-1.5 rounded-full transition-all ${settings.keepRatio ? 'bg-blue-600/20 border-blue-500/30 text-blue-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-white'}`}
      >
        {settings.keepRatio ? <Link size={12} /> : <Unlink size={12} />}
      </button>
    </div>
  );
};
