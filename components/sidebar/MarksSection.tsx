
import React from 'react';
import { useSettings } from '../../state/AppContext';
import { JobSettings, JobSettingField } from '../../types';
import { MarksSectionUI } from './ui/MarksSectionUI';

export const MarksSection: React.FC = React.memo(() => {
  const { state: { job }, dispatch } = useSettings();

  const handleChange = (field: JobSettingField, value: any) => {
    dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
  };

  return (
    <MarksSectionUI
        settings={job}
        onSettingChange={handleChange}
    />
  );
});
