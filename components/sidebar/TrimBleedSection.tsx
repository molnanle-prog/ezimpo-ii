
import React from 'react';
import { useSettings } from '../../state/AppContext';
import { JobSettings, JobSettingField, ImpositionMode } from '../../types';
import { TrimBleedSectionUI } from './ui/TrimBleedSectionUI';

export const TrimBleedSection: React.FC = React.memo(() => {
  const { state: { job }, dispatch } = useSettings();

  const isBindingMode = job.mode === ImpositionMode.SaddleStitch || job.mode === ImpositionMode.PerfectBinding || job.mode === ImpositionMode.CutAndStack;
  const isSaddleStitchWithCreepAndGutter = job.mode === ImpositionMode.SaddleStitch && job.creepMargin > 0 && job.bindingGutter !== 0;

  const handleChange = (field: JobSettingField, value: any) => {
    if (field === 'bindingGutter') {
      let val = Number(value);
      // [USER REQUEST] 제본 여백은 (도련 x 2 - 1mm) 범위를 초과할 수 없음 (최소 1mm 안전 여백 확보)
      const maxGutter = Math.max(0, (job.bleed * 2) - 1);
      if (Math.abs(val) > maxGutter) {
          val = val > 0 ? maxGutter : -maxGutter;
      }
      dispatch({ type: 'SET_JOB_SETTING', payload: { field, value: val } });
    } else if (job.trimAspectRatioLocked && (field === 'trimWidth' || field === 'trimHeight')) {
        const val = Number(value);
        if (field === 'trimWidth') {
            const ratio = job.trimHeight / job.trimWidth;
            dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'trimWidth', value: val } });
            dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'trimHeight', value: Math.round(val * ratio * 100) / 100 } });
        } else {
            const ratio = job.trimWidth / job.trimHeight;
            dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'trimHeight', value: val } });
            dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'trimWidth', value: Math.round(val * ratio * 100) / 100 } });
        }
    } else {
      dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
    }
  };

  return (
    <TrimBleedSectionUI
        settings={job}
        onSettingChange={handleChange}
        onResetToOriginal={() => dispatch({ type: 'RESET_TO_ORIGINAL_SIZE' })}
        isBindingMode={isBindingMode}
        isSaddleStitchWithCreepAndGutter={isSaddleStitchWithCreepAndGutter}
    />
  );
});
