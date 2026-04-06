import React from 'react';
import { useSettings } from '../../state/AppContext';
import { JobSettings, ImpositionMode, JobSettingField } from '../../types';
import { LayoutSectionUI } from './ui/LayoutSectionUI';

export const LayoutSection: React.FC<{ onBackFileLoad?: (file: File) => void }> = React.memo(({ onBackFileLoad }) => {
  const { state: { job }, dispatch } = useSettings();

  const handleChange = (field: JobSettingField, value: any) => {
    dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
  };

  const showRotation = job.mode === ImpositionMode.PerfectBinding || job.mode === ImpositionMode.CutAndStack;
  const isSR = job.mode === ImpositionMode.StepAndRepeat;
  const showDoubleSided = isSR || showRotation;
  
  const isNumberingDoubleActive = isSR && job.numbering.enabled && job.numbering.doubleSided;
  const canDoSRDoubleSided = isSR && job.sourcePageCount >= 2;

  return (
    <LayoutSectionUI
        settings={job}
        showRotation={showRotation}
        isSR={isSR}
        showDoubleSided={showDoubleSided}
        isNumberingDoubleActive={isNumberingDoubleActive}
        canDoSRDoubleSided={canDoSRDoubleSided}
        onSettingChange={handleChange}
        onBackFileLoad={onBackFileLoad}
    />
  );
});