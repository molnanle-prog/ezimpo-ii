import React from 'react';
import { JobTemplate, JobSettings, JobSettingField } from '../../../types';
import { FileText, Save, Wrench, Trash2, X, Check, AlertTriangle, Scale, Link, Unlink, RotateCw } from 'lucide-react';
import { DebouncedNumberInput } from '../../ui/DebouncedNumberInput';

interface TemplateSectionUIProps {
  jobSettings: Pick<JobSettings, 'fixPageGeometry' | 'contentScaleX' | 'contentScaleY' | 'contentRotation' | 'enableAutoRotate'>;
  onSettingChange: (field: JobSettingField, value: any) => void;
  jobTemplates: JobTemplate[];
  isSavingTemplate: boolean;
  newTemplateName: string;
  selectedValue: string;
  isConfirmingDelete: boolean;
  onCancelDelete: () => void;
  onNewTemplateNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onLoadTemplate: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onStartSave: () => void;
  onConfirmSave: () => void;
  onCancelSave: () => void;
  onDeleteTemplate: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onScaleChange: (field: 'contentScaleX' | 'contentScaleY', value: number) => void;
  aspectRatioLocked: boolean;
  onToggleLock: () => void;
}

export const TemplateSectionUI: React.FC<TemplateSectionUIProps> = ({
  jobSettings,
  onSettingChange,
  jobTemplates,
  isSavingTemplate,
  newTemplateName,
  selectedValue,
  isConfirmingDelete,
  onCancelDelete,
  onNewTemplateNameChange,
  onLoadTemplate,
  onStartSave,
  onConfirmSave,
  onCancelSave,
  onDeleteTemplate,
  onScaleChange,
  aspectRatioLocked,
  onToggleLock,
}) => {
  const selectedTemplate = jobTemplates.find(t => String(t.createdAt) === selectedValue);
  const isDefaultPresetSelected = !!selectedTemplate?.isDefault;

  return (
    <div className="flex flex-col gap-[clamp(1px,0.3vh,6px)]">
      <div className="bg-zinc-800/30 rounded-lg p-[clamp(3px,0.5vh,8px)] border border-zinc-700/50">
        <div className="flex items-center justify-between mb-[clamp(1px,0.3vh,4px)]">
          <div className="flex items-center space-x-2 text-sky-400">
            <FileText size={14} className="scale-[clamp(0.8,1vh,1)]" />
            <h3 className="text-[clamp(10px,1.1vh,13px)] font-bold uppercase tracking-tight">작업 프리셋</h3>
          </div>
          <button
            onClick={onStartSave}
            className="flex items-center justify-center space-x-1 px-2 h-[clamp(16px,2vh,20px)] bg-zinc-700 hover:bg-blue-600 text-white rounded text-[9px] font-black transition-all shadow-md active:scale-95 border border-zinc-600 leading-none"
          >
            <Save size={9} />
            <span>SAVE</span>
          </button>
        </div>

        {isSavingTemplate ? (
          <div className="flex items-center space-x-1 animate-in slide-in-from-top-1">
            <input
              type="text"
              className="flex-1 px-2 py-0 h-[clamp(20px,2.8vh,28px)] text-xs bg-zinc-950 border border-blue-500/50 rounded-md text-white outline-none"
              value={newTemplateName}
              onChange={onNewTemplateNameChange}
              placeholder="프리셋 이름"
              autoFocus
            />
            <button onClick={onConfirmSave} className="h-[clamp(20px,2.8vh,28px)] w-[clamp(20px,2.8vh,28px)] bg-green-600 rounded-md text-white hover:bg-green-500 transition-colors flex items-center justify-center">
              <Check size={12} />
            </button>
            <button onClick={onCancelSave} className="h-[clamp(20px,2.8vh,28px)] w-[clamp(20px,2.8vh,28px)] bg-zinc-600 rounded-md text-white hover:bg-zinc-500 transition-colors flex items-center justify-center">
              <X size={12} />
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-1">
            {!isConfirmingDelete ? (
              <>
                <select
                  className={`flex-1 h-[clamp(20px,2.8vh,28px)] px-2 py-0 text-[clamp(10px,1.1vh,12px)] border rounded-md outline-none transition-all cursor-pointer ${
                    selectedValue 
                      ? 'bg-blue-600 border-blue-500 text-white font-bold' 
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                  }`}
                  value={selectedValue}
                  onChange={onLoadTemplate}
                >
                  <option value="" className="bg-zinc-900">불러오기...</option>
                  <optgroup label="기본 프리셋" className="font-bold text-zinc-400">
                    {jobTemplates.filter(t => t.isDefault).map((t) => (
                      <option key={String(t.createdAt)} value={String(t.createdAt)} className="bg-zinc-800 py-1 font-normal text-white">
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                  {jobTemplates.some(t => !t.isDefault) && (
                    <optgroup label="사용자 프리셋" className="font-bold text-zinc-400">
                      {jobTemplates.filter(t => !t.isDefault).map((t) => (
                        <option key={String(t.createdAt)} value={String(t.createdAt)} className="bg-zinc-800 py-1 font-normal text-white">
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <button
                  onClick={onDeleteTemplate}
                  disabled={!selectedValue || isDefaultPresetSelected}
                  className={`h-[clamp(20px,2.8vh,28px)] w-[clamp(20px,2.8vh,28px)] flex-shrink-0 flex items-center justify-center rounded-md border transition-all ${
                    !selectedValue || isDefaultPresetSelected
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-700 opacity-30 cursor-not-allowed'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-red-400'
                  }`}
                >
                  <Trash2 size={12} className="scale-[clamp(0.8,1vh,1)]" />
                </button>
              </>
            ) : (
              <div className="flex-1 flex items-center bg-red-900/40 border border-red-500 rounded-md h-[clamp(20px,2.8vh,28px)] overflow-hidden animate-in fade-in slide-in-from-right-1">
                <div className="px-2 flex items-center text-red-100 text-[9px] font-black flex-1">
                   <AlertTriangle size={10} className="mr-1" /> 삭제?
                </div>
                <button 
                  onClick={onDeleteTemplate} 
                  className="h-full px-2 bg-red-600 text-white text-[9px] font-black hover:bg-red-500"
                >
                  삭제
                </button>
                <button 
                  onClick={onCancelDelete} 
                  className="h-full px-2 bg-zinc-700 text-zinc-300 hover:bg-zinc-600"
                >
                  <X size={10} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-[clamp(1px,0.3vh,6px)]">
        <div className="bg-zinc-800/30 rounded-lg p-[clamp(3px,0.5vh,8px)] border border-zinc-700/50">
          <label className="flex items-center space-x-2 cursor-pointer group">
            <input
              type="checkbox"
              className="rounded text-green-500 bg-zinc-700 border-zinc-600 focus:ring-green-500 h-4 w-4 transition-colors"
              checked={jobSettings.fixPageGeometry}
              onChange={(e) => onSettingChange('fixPageGeometry', e.target.checked)}
            />
            <div className="flex items-center text-[clamp(9px,1.1vh,12px)] text-zinc-300 font-bold group-hover:text-green-400 transition-colors">
              <Wrench size={10} className={`mr-1.5 ${jobSettings.fixPageGeometry ? 'text-green-500' : 'text-zinc-500'}`} />
              PDF 오류 체크 보정
            </div>
          </label>
        </div>

        <div className="bg-zinc-800/30 rounded-lg p-[clamp(3px,0.5vh,8px)] border border-zinc-700/50">
          <label className="flex items-center space-x-2 cursor-pointer group">
            <input
              type="checkbox"
              className="rounded text-green-500 bg-zinc-700 border-zinc-600 focus:ring-green-500 h-4 w-4 transition-colors"
              checked={jobSettings.enableAutoRotate} 
              onChange={(e) => {
                  const newVal = e.target.checked;
                  console.log(`[UI] Auto Rotate Toggled: ${newVal}`);
                  onSettingChange('enableAutoRotate', newVal);
              }}
            />
            <div className="flex items-center text-[clamp(9px,1.1vh,12px)] text-zinc-300 font-bold group-hover:text-green-400 transition-colors">
              <RotateCw size={10} className={`mr-1.5 ${jobSettings.enableAutoRotate ? 'text-green-500' : 'text-zinc-500'}`} />
              가로 문서 자동 회전
            </div>
          </label>
        </div>
      </div>
      
      <div className="bg-zinc-800/30 rounded-lg p-[clamp(3px,0.5vh,8px)] border border-zinc-700/50">
        <div className="flex items-center space-x-1.5 mb-[clamp(1px,0.3vh,4px)] px-1">
           <Scale size={10} className="text-zinc-500" />
           <h3 className="text-[clamp(9px,1vh,10px)] font-black uppercase tracking-tight text-zinc-400 leading-none">원본 스케일 & 회전</h3>
        </div>
        
        <div className="flex items-center space-x-1">
            {/* Width Input */}
            <div className={`flex-[3] flex items-center bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-colors ${
              jobSettings.contentScaleX !== 0 ? 'border-blue-500/50' : 'border-zinc-700'
            }`}>
                <span className="text-[clamp(8px,1vh,10px)] text-zinc-500 font-black px-1.5 border-r border-zinc-700/50 h-full flex items-center bg-black/20">W</span>
                <DebouncedNumberInput
                    step="0.5"
                    className="flex-1 min-w-0 px-1 py-0 text-[clamp(10px,1.2vh,13px)] bg-transparent text-white outline-none font-bold text-right"
                    value={jobSettings.contentScaleX}
                    onChange={(val) => onScaleChange('contentScaleX', val)}
                />
                <div className="px-1 flex items-center border-l border-zinc-700/50 bg-black/10">
                    <span className="text-[8px] text-zinc-500 font-bold">mm</span>
                </div>
            </div>

            {/* Link Button */}
            <button 
                onClick={onToggleLock} 
                title="비율 고정/해제" 
                className={`p-0.5 rounded-md transition-colors h-[clamp(20px,2.8vh,30px)] w-4 flex items-center justify-center shrink-0 border ${
                  aspectRatioLocked 
                    ? 'bg-blue-600/20 border-blue-500/30 text-blue-400' 
                    : 'bg-zinc-800 border-zinc-700 text-zinc-500 hover:text-white'
                }`}
            >
                {aspectRatioLocked ? <Link size={10} className="scale-[clamp(0.7,1vh,1)]" /> : <Unlink size={10} className="scale-[clamp(0.7,1vh,1)]" />}
            </button>

            {/* Height Input */}
            <div className={`flex-[3] flex items-center bg-zinc-900 border rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden transition-colors ${
              jobSettings.contentScaleY !== 0 ? 'border-blue-500/50' : 'border-zinc-700'
            }`}>
                <span className="text-[clamp(8px,1vh,10px)] text-zinc-500 font-black px-1.5 border-r border-zinc-700/50 h-full flex items-center bg-black/20">H</span>
                <DebouncedNumberInput
                    step="0.5"
                    className="flex-1 min-w-0 px-1 py-0 text-[clamp(10px,1.2vh,13px)] bg-transparent text-white outline-none font-bold text-right"
                    value={jobSettings.contentScaleY}
                    onChange={(val) => onScaleChange('contentScaleY', val)}
                />
                <div className="px-1 flex items-center border-l border-zinc-700/50 bg-black/10">
                    <span className="text-[8px] text-zinc-500 font-bold">mm</span>
                </div>
            </div>

            {/* Divider */}
            <div className="w-px h-3 bg-zinc-700 mx-0.5"></div>

            {/* Rotation Input */}
            <div className="flex-[2] flex items-center bg-zinc-900 border border-zinc-700 rounded-md h-[clamp(20px,2.8vh,30px)] overflow-hidden relative">
                <RotateCw size={10} className="absolute left-1 text-zinc-500 pointer-events-none scale-[clamp(0.7,1vh,1)]" />
                <select 
                    className="w-full h-full bg-transparent text-[clamp(10px,1.2vh,12px)] text-white font-bold outline-none pl-3 pr-0 appearance-none cursor-pointer text-center"
                    value={jobSettings.contentRotation || 0}
                    onChange={(e) => onSettingChange('contentRotation', parseInt(e.target.value) as any)}
                >
                    <option value="0" className="bg-zinc-900 text-white">0°</option>
                    <option value="90" className="bg-zinc-900 text-white">90°</option>
                    <option value="180" className="bg-zinc-900 text-white">180°</option>
                    <option value="270" className="bg-zinc-900 text-white">270°</option>
                </select>
            </div>
        </div>
      </div>
    </div>
  );
};
