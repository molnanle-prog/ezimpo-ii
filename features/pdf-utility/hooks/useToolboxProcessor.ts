import { useState, useEffect, useCallback } from 'react';
import { useSettings } from '../../../state/AppContext';
import { ToolboxFileItem, ToolboxVisualPageItem, ToolboxMergeMode } from '../types/utility.types';

export const useToolboxProcessor = (onClose: () => void, onFileLoad: (file: File, isReplacement: boolean) => void) => {
  const { dispatch } = useSettings();
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [progress, setProgress] = useState(0);

  // [v1.9.36] Engine Pause Lifecycle
  useEffect(() => {
    dispatch({ type: 'SET_ENGINE_PAUSED', payload: true });
    return () => {
      dispatch({ type: 'SET_ENGINE_PAUSED', payload: false });
    };
  }, [dispatch]);

  const executeMerge = async (
    files: ToolboxFileItem[], 
    visualPages: ToolboxVisualPageItem[],
    shouldLoad: boolean,
    targetWidth: number,
    targetHeight: number,
    isAutoScale: boolean,
    margins: { top: number; bottom: number; left: number; right: number },
    centerBleed: number,
    nextPagesSource?: ToolboxVisualPageItem[]
  ) => {
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) return;

    setIsProcessing(true);
    setStatusMessage('파일 병합 처리 중...');
    setProgress(10);

    try {
      const activePages = (nextPagesSource || visualPages).filter(p => !p.isDeleted);
      if (activePages.length === 0) throw new Error("처리할 페이지가 없습니다.");

      const processSequence = activePages.map(p => {
        const file = files.find(f => f.id === p.fileId);
        return {
          path: (file?.file as any)?.path || file?.file?.name,
          pageIndex: p.originalPageIndex || 0,
          rotation: p.rotation || 0,
          type: p.type,
          split: p.split || 'none',
          centerBleed: p.centerBleed || 0
        };
      });

      const outputName = `EZ_UTILITY_${Date.now()}.pdf`;
      const targetPath = (window as any).electronAPI.getTempPath ? await (window as any).electronAPI.getTempPath(outputName) : outputName;

      const result = await electronAPI.mergePdfsNative({
        sequence: processSequence, targetPath, openFolder: false,
        centerBleed, targetWidth, targetHeight, isAutoScale, 
        marginTop: margins.top, marginBottom: margins.bottom, 
        marginLeft: margins.left, marginRight: margins.right
      });

      if (!result.success) throw new Error(result.error);

      if (shouldLoad) {
        // ... (Logic for refreshing utility view)
        setProgress(100);
        setTimeout(() => { setIsProcessing(false); setStatusMessage(''); }, 500);
        return result.path;
      } else {
        const res = await electronAPI.readFileBuffer(result.path);
        if (res.success) {
          const finalFile = new File([res.buffer], outputName, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: result.path });
          onFileLoad(finalFile, false);
        }
        setIsProcessing(false);
        onClose();
      }
    } catch (error: any) {
      console.error(error);
      setStatusMessage('오류: ' + (error.message || '알 수 없는 오류'));
      setIsProcessing(false);
    }
  };

  return {
    isProcessing,
    statusMessage,
    progress,
    setIsProcessing,
    setStatusMessage,
    setProgress,
    executeMerge
  };
};
