
import React from 'react';
import { JobSettings, JobSettingField } from '../../../types';
import { SectionCard } from '../../ui/SectionCard';
import { Eye } from 'lucide-react';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';

interface MarksSectionUIProps {
  settings: JobSettings;
  onSettingChange: (field: JobSettingField, value: any) => void;
}

export const MarksSectionUI: React.FC<MarksSectionUIProps> = ({ settings, onSettingChange }) => {
  return (
    <SectionCard icon={<Eye size={16} />} title="표시 설정">
      <div className="space-y-[clamp(1px,0.4vh,6px)]">
        <div className="flex items-center justify-between">
          <label className="flex items-center space-x-2 cursor-pointer">
            <input
              type="checkbox"
              className="rounded text-blue-600 bg-zinc-700 border-zinc-600"
              checked={settings.showCropMarks}
              onChange={(e) => onSettingChange('showCropMarks', e.target.checked)}
            />
            <span className="text-[clamp(9px,1.1vh,12px)] text-zinc-300">재단선 표시</span>
          </label>

          {/* [NEW] 빈 페이지 재단선 제외 옵션 - 재단선 표시 옆으로 이동 */}
          <label className={`flex items-center space-x-2 cursor-pointer whitespace-nowrap transition-all ${settings.showCropMarks ? 'opacity-100' : 'opacity-30 pointer-events-none'}`}>
            <input
              type="checkbox"
              className="rounded text-blue-600 bg-zinc-700 border-zinc-600"
              checked={settings.skipBlankMarks}
              onChange={(e) => onSettingChange('skipBlankMarks', e.target.checked)}
            />
            <span className="text-[clamp(9px,1.1vh,12px)] text-zinc-300" title="실제 내용이 없는 빈 페이지 영역에는 재단선을 그리지 않습니다">빈 페이지 제외</span>
          </label>

          <div className={`flex items-center space-x-2 ${settings.showCropMarks ? '' : 'invisible pointer-events-none'}`}>
            <span className="text-[clamp(9px,1.1vh,11px)] text-zinc-400">Offset</span>
            <div className="bg-zinc-900 rounded border border-zinc-700 px-1.5 py-0 flex items-center h-[clamp(20px,2.8vh,30px)]">
              <DebouncedNumberInput
                className="w-8 bg-transparent text-right outline-none text-white text-[clamp(11px,1.3vh,15px)] font-bold"
                value={settings.cropMarkOffset}
                onChange={(val) => onSettingChange('cropMarkOffset', val)}
              />
              <span className="text-[9px] ml-0.5 text-zinc-500">mm</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-6">
          <label className="flex items-center space-x-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              className="rounded text-blue-600 bg-zinc-700 border-zinc-600"
              checked={settings.showBleedMarks}
              onChange={(e) => onSettingChange('showBleedMarks', e.target.checked)}
            />
            <span className="text-[clamp(9px,1.1vh,12px)] text-zinc-300">도련선 표시 (Bleed Marks)</span>
          </label>

          <label className="flex items-center space-x-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              className="rounded text-blue-600 bg-zinc-700 border-zinc-600"
              checked={settings.showJobInfo}
              onChange={(e) => onSettingChange('showJobInfo', e.target.checked)}
            />
            <span className="text-[clamp(9px,1.1vh,12px)] text-zinc-300" title="상단 여백이 5mm 이상일 때 파일명을 표시합니다">파일명 표시</span>
          </label>
        </div>
      </div>
    </SectionCard>
  );
};
