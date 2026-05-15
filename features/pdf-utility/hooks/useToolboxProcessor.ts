import { useState, useEffect, useCallback } from 'react';
import { useSettings } from '../../../state/AppContext';
import { ToolboxFileItem, ToolboxVisualPageItem, ToolboxMergeMode } from '../types/utility.types';

export function useToolboxProcessor(onClose: () => void, onFileLoad: (file: File, isReplacement: boolean, width?: number, height?: number, blankPageIndices?: number[]) => void) {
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

  // [v1.9.38] Real-time Merge Progress Listener
  useEffect(() => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.onMergeProgress) {
      // IPC 리스너 등록
      electronAPI.onMergeProgress((data: any) => {
        if (data.status) setStatusMessage(data.status);
        if (data.progress !== undefined) setProgress(data.progress);
      });
    }
  }, []);

  const executeMerge = async (
    files: ToolboxFileItem[], 
    visualPages: ToolboxVisualPageItem[],
    shouldLoad: boolean,
    targetWidth: number,
    targetHeight: number,
    isAutoScale: boolean,
    margins: { top: number; bottom: number; left: number; right: number },
    isFixedSize: boolean,
    isMirrorMargin: boolean,
    centerBleed: number,
    nextPagesSource?: ToolboxVisualPageItem[],
    actionName?: string,
    skipImpose?: boolean, // [NEW] 메인 임포즈로 전송하지 않고 저장만 할지 여부
    openFolder?: boolean // [NEW] 파일 생성 후 폴더를 열지 여부
  ) => {
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) return;

    try {
      const activePages = (nextPagesSource || visualPages).filter(p => !p.isDeleted);
      if (activePages.length === 0) throw new Error("처리할 페이지가 없습니다.");

      const processSequence = activePages.map(p => {
        const file = files.find(f => f.id === p.fileId);
        // [MOD] ToolboxFileItem.path를 우선적으로 참조하여 유실 방지
        const filePath = file?.path || (file?.file as any)?.path;
        
        // [FIX] 빈 페이지(blank)는 파일 경로가 없어도 허용
        if (!filePath && p.type !== 'blank') {
          throw new Error(`파일 경로를 찾을 수 없습니다: ${file?.file?.name || 'UNDEFINED'}. 파일을 다시 추가해 주세요.`);
        }
        
        return {
          path: filePath || '',
          pageIndex: p.originalPageIndex || 0,
          rotation: p.rotation || 0,
          type: p.type,
          split: p.split || 'none',
          bleed: p.centerBleed || 0,
          originalWidth: p.width,
          originalHeight: p.height,
          originalRotation: p.baseRotation || 0,
          // [CRITICAL FIX] 현재 width/height는 미리보기 후 변형될 수 있으므로,
          // 원본 로딩 시 한 번만 확정된 isSourceLandscape 값을 우선 신뢰함.
          // 없을 경우에만 현재 크기로 폴백 계산.
          isSourceLandscape: p.isSourceLandscape !== undefined 
            ? p.isSourceLandscape 
            : (p.width || 0) > (p.height || 0)
        };
      });

      const firstFileName = files[0]?.file?.name?.replace(/\.pdf$/i, '') || 'EZ_UTILITY';
      const finalActionName = actionName || '편집';
      const outputName = `${firstFileName}_유틸${finalActionName}.pdf`;
      
      // [MOD] 최종 저장 시 저장 경로 선택 창 복구
      let targetPath = undefined;
      if (!shouldLoad) {
        // [FIX] 메인 프로세스 핸들러 사양에 맞춰 객체가 아닌 문자열(파일명)만 전달
        const saveRes = await electronAPI.showSaveDialog(outputName);
        
        if (saveRes.canceled || !saveRes.filePath) {
          setIsProcessing(false);
          setStatusMessage('');
          return;
        }
        targetPath = saveRes.filePath;
      }

      setIsProcessing(true);
      setStatusMessage('설정 적용 중...');
      setProgress(10);

      const result = await electronAPI.mergePdfsNative({
        sequence: processSequence, 
        targetPath, 
        openFolder: openFolder ?? !shouldLoad, // [MOD] 명시적 플래그가 없으면 기존처럼 shouldLoad 반전값 사용
        centerBleed, targetWidth, targetHeight, isAutoScale, 
        isFixedSize, isMirrorMargin,
        marginTop: margins.top, marginBottom: margins.bottom, 
        marginLeft: margins.left, marginRight: margins.right
      });

      if (!result.success) throw new Error(result.error);

      if (shouldLoad) {
        // [MOD] 파일 생성 직후 바로 읽을 경우 OS에 의해 잠겨있을 수 있으므로 충분한 지연 후 재시도
        let res = { success: false, buffer: null as any, error: '' };
        for (let retry = 0; retry < 10; retry++) {
          res = await electronAPI.readFileBuffer(result.path);
          if (res.success) break;
          // EBUSY 에러가 지속되면 더 길게 대기
          await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (!res.success) {
          const isBusy = res.error?.includes('EBUSY');
          throw new Error(isBusy 
            ? "파일이 다른 프로그램(PDF 뷰어 등)에서 열려 있어 접근할 수 없습니다. 파일을 닫고 다시 시도해 주세요."
            : `결과 파일을 읽는 데 실패했습니다: ${res.error}`
          );
        }

        const finalFile = new File([res.buffer], outputName, { type: 'application/pdf' });
        Object.defineProperty(finalFile, 'path', { value: result.path });

        // [MOD] 미리보기 생성 완료 전까지 진행바를 유지하기 위해 여기서 닫지 않음
        setStatusMessage('미리보기 이미지 생성 중...');
        
        return { path: result.path, file: finalFile, pageCount: activePages.length };
      } else {
        if (skipImpose) {
          // [NEW] 단순 저장인 경우 파일을 다시 읽을 필요 없음
          setProgress(100);
          setStatusMessage('저장 완료!');
          setTimeout(() => {
            setIsProcessing(false);
            setStatusMessage('');
          }, 1500);
          return;
        }

        // [MOD] 파일 생성 직후 바로 읽을 경우 OS에 의해 잠겨있을 수 있으므로 충분한 지연 후 재시도
        let res = { success: false, buffer: null as any, error: '' };
        for (let retry = 0; retry < 10; retry++) {
          res = await electronAPI.readFileBuffer(result.path);
          if (res.success) break;
          await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (res.success) {
          const fileName = result.path.split(/[\\\/]/).pop() || outputName;
          const finalFile = new File([res.buffer], fileName, { type: 'application/pdf' });
          Object.defineProperty(finalFile, 'path', { value: result.path });
          
          setProgress(100);
          setStatusMessage('저장 완료!');
          
          onFileLoad(finalFile, false);
          // 전송 성공 후 약간의 대기 시간을 주어 100% 완료 상태를 사용자에게 보여줌
          setTimeout(() => {
            setIsProcessing(false);
            setStatusMessage('');
            onClose();
          }, 800);
        } else {
          throw new Error(`저장된 파일을 불러오는 데 실패했습니다: ${res.error}`);
        }
      }
    } catch (error: any) {
      console.error("[Utility Error]", error);
      setStatusMessage('오류: ' + (error.message || '알 수 없는 오류'));
      // 에러 메시지를 3초간 표시한 후 진행바를 닫음
      setTimeout(() => {
        setIsProcessing(false);
        setStatusMessage('');
      }, 3000);
    }
  };

  const handleNativeMerge = async (files: ToolboxFileItem[], activePages: ToolboxVisualPageItem[], options: any, actionName: string, openFolder = false) => {
    return await executeMerge(
      files, // [FIX] files 배열 전달 (경로 조회용)
      [], 
      false, // shouldLoad: false for direct saving
      options.targetWidth,
      options.targetHeight,
      options.isAutoScale,
      options.margins,
      options.isFixedSize,
      options.isMirrorMargin,
      0, // centerBleed
      activePages,
      actionName,
      true, // skipImpose: true
      openFolder // [FIX] 전달받은 openFolder 플래그 사용
    );
  };

  return {
    isProcessing,
    statusMessage,
    progress,
    setIsProcessing,
    setStatusMessage,
    setProgress,
    executeMerge,
    handleNativeMerge
  };
};
