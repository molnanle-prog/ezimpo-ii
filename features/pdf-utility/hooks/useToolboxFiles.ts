import { useState, useCallback } from 'react';
import { ToolboxFileItem, ToolboxVisualPageItem } from '../types/utility.types';

export const useToolboxFiles = () => {
  const [files, setFiles] = useState<ToolboxFileItem[]>([]);
  const [visualPages, setVisualPages] = useState<ToolboxVisualPageItem[]>([]);

  const resetFiles = useCallback(() => {
    setFiles([]);
    setVisualPages([]);
  }, []);

  const addFile = useCallback((newFile: ToolboxFileItem, newPages: ToolboxVisualPageItem[]) => {
    setFiles(prev => [...prev, newFile]);
    setVisualPages(prev => [...prev, ...newPages]);
  }, []);

  const removeFile = useCallback((fileId: string) => {
    setFiles(prev => prev.filter(f => f.id !== fileId));
    setVisualPages(prev => prev.filter(p => p.fileId !== fileId));
  }, []);

  return {
    files,
    setFiles,
    visualPages,
    setVisualPages,
    resetFiles,
    addFile,
    removeFile
  };
};
