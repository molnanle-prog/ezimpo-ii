import React, { useCallback, useState } from 'react';
import { useSettings } from '../../state/AppContext';
import { PaperPreset, JobSettingField } from '../../types';
import { PAPER_PRESETS } from '../../constants';
import { PaperSectionUI } from './ui/PaperSectionUI';
import { calculateRequiredPaperSize } from '../../utils/modules/layout';

export const PaperSection: React.FC = React.memo(() => {
  const { state: { job, ui }, dispatch } = useSettings();
  const { userPresets } = job;
  const { selectedPaperId = '' } = ui;

  // [NEW] 오버플로 감지 (실제 인쇄 내용 + 도련이 용지보다 큰지 확인)
  const { contentWidth, contentHeight } = calculateRequiredPaperSize({ ...job, ...ui });
  const paperW = job.rotatePaper ? job.paperHeight : job.paperWidth;
  const paperH = job.rotatePaper ? job.paperWidth : job.paperHeight;
  const hasFiles = !!job.filePath;
  // [MOD] 재단선(marks)은 무시하되, 도련(Bleed)까지 포함한 인쇄 영역이 용지보다 미세하게라도 크면 경고
  const isOverflow = hasFiles && (contentWidth > paperW + 0.01 || contentHeight > paperH + 0.01);
  
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isAspectRatioLocked, setIsAspectRatioLocked] = useState(true); // [NEW] 비율 고정 상태 추가
  
  // [FIX] Ref 제거: 현재 job state를 기준으로 비율 계산

  const allPresets = [...PAPER_PRESETS, ...userPresets];

  const handlePaperPresetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = String(e.target.value);
    setIsConfirmingDelete(false); 
    if (!val) return;
    
    if (val === 'custom') {
      dispatch({ type: 'SET_SELECTED_PAPER', payload: 'custom' });
      return;
    }

    const preset = allPresets.find(p => (p.isCustom ? String(p.id) : String(p.name)) === val);
    if (preset) {
      dispatch({ type: 'SET_PAPER_PRESET', payload: preset });
    }
  };

  const handleDimensionChange = useCallback((dimension: 'paperWidth' | 'paperHeight', value: number, isLocked: boolean) => {
    if (!isLocked) {
      dispatch({ type: 'SET_PAPER_DIMENSION', payload: { dimension, value } });
      return;
    }

    let newWidth = job.paperWidth;
    let newHeight = job.paperHeight;

    // [FIX] 현재 job state를 기준으로 비율 계산
    if (dimension === 'paperWidth') {
      newWidth = value;
      if (job.paperWidth !== 0) { // Divide by zero check
        newHeight = Math.round((newWidth / job.paperWidth) * job.paperHeight);
      }
    } else { // dimension === 'paperHeight'
      newHeight = value;
      if (job.paperHeight !== 0) { // Divide by zero check
        newWidth = Math.round((newHeight / job.paperHeight) * job.paperWidth);
      }
    }

    dispatch({ type: 'SET_PAPER_DIMENSION', payload: { dimension: 'paperWidth', value: newWidth } });
    dispatch({ type: 'SET_PAPER_DIMENSION', payload: { dimension: 'paperHeight', value: newHeight } });

  }, [dispatch, job.paperWidth, job.paperHeight]);
  
  const handleSettingChange = useCallback((field: JobSettingField, value: any) => {
    dispatch({ type: 'SET_JOB_SETTING', payload: { field, value } });
  }, [dispatch]);

  const handleSaveUserPreset = () => {
    const { paperWidth, paperHeight } = job;
    const newId = `user_${Date.now()}`;
    const newPreset: PaperPreset = {
      id: newId,
      name: `${paperWidth}x${paperHeight}`,
      width: paperWidth,
      height: paperHeight,
      isCustom: true,
    };
    dispatch({ type: 'ADD_PAPER_PRESET', payload: newPreset });
  };

  const handleDeleteUserPreset = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isConfirmingDelete) {
        setIsConfirmingDelete(true);
        return;
    }

    // 1단계: 선택 확인 (문자열 변환으로 안전한 비교)
    const target = userPresets.find(p => String(p.id) === String(selectedPaperId));
    if (target) {
        dispatch({ type: 'DELETE_PAPER_PRESET', payload: { id: String(target.id) }});
    }
    
    // 삭제 후 상태 초기화
    setIsConfirmingDelete(false);
    dispatch({ type: 'SET_SELECTED_PAPER', payload: PAPER_PRESETS[0].name });
  };

  return (
    <PaperSectionUI
        paperWidth={job.paperWidth}
        paperHeight={job.paperHeight}
        rotatePaper={job.rotatePaper || false}
        allPresets={allPresets}
        selectedId={String(selectedPaperId)}
        isConfirmingDelete={isConfirmingDelete}
        onCancelDelete={() => setIsConfirmingDelete(false)}
        onPaperPresetChange={handlePaperPresetChange}
        onDimensionChange={handleDimensionChange}
        onSettingChange={handleSettingChange}
        onSaveUserPreset={handleSaveUserPreset}
        onDeleteUserPreset={handleDeleteUserPreset}
        isAspectRatioLocked={isAspectRatioLocked} // [NEW] 비율 고정 상태 전달
        onToggleAspectRatioLock={() => setIsAspectRatioLocked(prev => !prev)} // [NEW] 비율 고정 토글 함수 전달
        isOverflow={isOverflow} // [NEW] 오버플로 경고 상태 전달
    />
  );
});