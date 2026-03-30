
import React, { useState } from 'react';
import { useSettings } from '../../state/AppContext';
import { JobTemplate, JobSettingField, StorableJobSettings } from '../../types';
import { TemplateSectionUI } from './ui/TemplateSectionUI';

const deepClone = <T,>(obj: T): T => JSON.parse(JSON.stringify(obj));

interface TemplateSectionProps {
  onReset: () => void;
}

export const TemplateSection: React.FC<TemplateSectionProps> = React.memo(({ onReset }) => {
  const { state: { job, ui }, dispatch } = useSettings();
  const { jobTemplates } = job;
  const { selectedTemplateId = '' } = ui;

  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const onSettingChange = (field: JobSettingField, value: any) => {
    dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
  };

  const handleScaleChange = (field: 'contentScaleX' | 'contentScaleY', value: number) => {
    const numValue = typeof value === 'number' ? value : parseFloat(String(value));
    if (isNaN(numValue)) return;

    if (job.keepRatio && job.originalSize) {
      const originalWidth = job.originalSize.width || 1;
      const originalHeight = job.originalSize.height || 1;
      const ratio = originalHeight / originalWidth;

      if (field === 'contentScaleX') {
        const newHeight = parseFloat((numValue * ratio).toFixed(2));
        dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'contentScaleX', value: numValue } });
        dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'contentScaleY', value: newHeight } });
      } else {
        const newWidth = parseFloat((numValue / ratio).toFixed(2));
        dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'contentScaleY', value: numValue } });
        dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'contentScaleX', value: newWidth } });
      }
    } else {
      dispatch({ type: 'SET_JOB_SETTING', payload: { field, value: numValue } });
    }
  };

  const confirmSaveTemplate = () => {
    const name = newTemplateName.trim();
    if (!name) return;

    // StorableJobSettings에 정의된 모든 필드를 수동으로 할당하여 누락 방지
    const storableSettings: StorableJobSettings = {
      paperWidth: job.paperWidth,
      paperHeight: job.paperHeight,
      paperName: job.paperName,
      rotatePaper: job.rotatePaper,
      trimWidth: job.trimWidth,
      trimHeight: job.trimHeight,
      keepRatio: job.keepRatio,
      contentRotation: job.contentRotation,
      contentScaleX: job.contentScaleX,
      contentScaleY: job.contentScaleY,
      isContentScaleUserDefined: job.isContentScaleUserDefined,
      mode: job.mode,
      autoFlow: job.autoFlow,
      rows: job.rows,
      cols: job.cols,
      nUpStackOrder: job.nUpStackOrder,
      nUpReverseOrder: job.nUpReverseOrder,
      twoPageLayoutMode: job.twoPageLayoutMode,
      twoPageSlideWidth: job.twoPageSlideWidth,
      twoPageGap: job.twoPageGap,
      twoPageVerticalOffset: job.twoPageVerticalOffset,
      twoPageHorizontalOffset: job.twoPageHorizontalOffset,
      twoPageBorderEnabled: job.twoPageBorderEnabled,
      twoPageBorderThickness: job.twoPageBorderThickness,
      twoPageBorderColor: job.twoPageBorderColor ? { ...job.twoPageBorderColor } : { c: 0, m: 0, y: 0, k: 100 },
      pageNumbering: { ...deepClone(job.pageNumbering), formatEven: job.pageNumbering?.formatEven ?? '' },
      blankPageConfig: deepClone(job.blankPageConfig),
      bleed: job.bleed,
      cropMarkOffset: job.cropMarkOffset,
      gutterHorizontal: job.gutterHorizontal,
      gutterVertical: job.gutterVertical,
      bindingGutter: job.bindingGutter,
      fullBleedMode: job.fullBleedMode, // [NEW] Save Full Bleed Mode
      creepMargin: job.creepMargin,
      creepPaperWeight: job.creepPaperWeight,
      rotatePage1: job.rotatePage1,
      doubleSided: job.doubleSided,
      showCropMarks: job.showCropMarks,
      showBleedMarks: job.showBleedMarks,
      showJobInfo: job.showJobInfo,
      fixPageGeometry: job.fixPageGeometry,
      enableAutoRotate: job.enableAutoRotate,
      numbering: deepClone(job.numbering),
      // [NEW] 3.6.2 & 3.6.3: Missing fields for total persistence
      saddleStitchCopy: job.saddleStitchCopy,
      stepAndRepeatRotateBackside: job.stepAndRepeatRotateBackside,
      shiftModeGap: job.shiftModeGap,
    };

    const newTemplate: JobTemplate = {
      name,
      settings: storableSettings,
      createdAt: Date.now()
    };

    dispatch({ type: 'ADD_JOB_TEMPLATE', payload: { template: newTemplate, uniqueKey: 'name' } });
    setIsSavingTemplate(false);
    setNewTemplateName('');
  };

  const handleLoadTemplate = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = String(e.target.value);
    setIsConfirmingDelete(false);
    if (!val) {
      onReset();
      return;
    }
    dispatch({ type: 'SET_SELECTED_TEMPLATE', payload: val });
    const template = jobTemplates.find(t => String(t.createdAt) === val);
    if (template) {
      dispatch({ type: 'APPLY_TEMPLATE', payload: { 
        templateSettings: deepClone(template.settings), 
        sourcePageCount: job.sourcePageCount, 
        originalSize: job.originalSize,
        fileName: job.fileName,
        filePath: job.filePath
      } });
    }
  };

  const handleDeleteTemplate = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!selectedTemplateId) {
      alert("삭제할 작업 프리셋을 먼저 선택해 주세요.");
      return;
    }

    const target = jobTemplates.find(t => String(t.createdAt) === String(selectedTemplateId));
    if (target?.isDefault) {
      alert("기본 프리셋은 삭제할 수 없습니다.");
      return;
    }

    if (!isConfirmingDelete) {
      setIsConfirmingDelete(true);
      return;
    }

    if (target) {
      dispatch({ type: 'DELETE_JOB_TEMPLATE', payload: { createdAt: target.createdAt } });
    }
    setIsConfirmingDelete(false);
  };

  return (
    <TemplateSectionUI
      jobSettings={job}
      onSettingChange={onSettingChange}
      jobTemplates={jobTemplates}
      isSavingTemplate={isSavingTemplate}
      newTemplateName={newTemplateName}
      selectedValue={String(selectedTemplateId)}
      isConfirmingDelete={isConfirmingDelete}
      onCancelDelete={() => setIsConfirmingDelete(false)}
      onNewTemplateNameChange={(e) => setNewTemplateName(e.target.value)}
      onLoadTemplate={handleLoadTemplate}
      onStartSave={() => setIsSavingTemplate(true)}
      onConfirmSave={confirmSaveTemplate}
      onCancelSave={() => setIsSavingTemplate(false)}
      onDeleteTemplate={handleDeleteTemplate}
      onScaleChange={handleScaleChange}
      aspectRatioLocked={job.keepRatio}
      onToggleLock={() => dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'keepRatio', value: !job.keepRatio } })}
    />
  );
});
