
import React from 'react';
import { useSettings } from '../../state/AppContext';
import { JobSettings, JobSettingField } from '../../types';
import { GutterSectionUI } from './ui/GutterSectionUI';
import { calculateBaseLayout } from '../../utils/modules/layout';

export const GutterSection: React.FC = React.memo(() => {
  const { state: { job }, dispatch } = useSettings();

  const handleChange = (field: JobSettingField, value: any) => {
    dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
  };

  const calculatedLayout = calculateBaseLayout(job);
  const displayRows = job.autoFlow ? calculatedLayout.rows : job.rows;
  const displayCols = job.autoFlow ? calculatedLayout.cols : job.cols;

  return (
    <GutterSectionUI
        settings={job}
        displayRows={displayRows}
        displayCols={displayCols}
        onSettingChange={handleChange}
    />
  );
});