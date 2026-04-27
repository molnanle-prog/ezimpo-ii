import { useState, useCallback } from 'react';
import { ToolboxVisualPageItem, ToolboxFileItem } from '../types/utility.types';

export const useToolboxEdit = (
  visualPages: ToolboxVisualPageItem[],
  setVisualPages: React.Dispatch<React.SetStateAction<ToolboxVisualPageItem[]>>,
  files: ToolboxFileItem[],
  setFiles: React.Dispatch<React.SetStateAction<ToolboxFileItem[]>>
) => {
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);
  const [undoStack, setUndoStack] = useState<{ visualPages: ToolboxVisualPageItem[], files: ToolboxFileItem[] }[]>([]);

  const pushHistory = useCallback(() => {
    setUndoStack(prev => [...prev.slice(-19), {
      visualPages: [...visualPages],
      files: [...files]
    }]);
  }, [visualPages, files]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setVisualPages(last.visualPages);
    setFiles(last.files);
    setUndoStack(prev => prev.slice(0, -1));
  }, [undoStack, setVisualPages, setFiles]);

  const toggleSelect = useCallback((index: number, multi: { shift: boolean, ctrl: boolean }) => {
    setSelectedIndices(prev => {
      const next = new Set(prev);
      if (multi.shift && lastSelectedIndex !== null) {
        const start = Math.min(lastSelectedIndex, index);
        const end = Math.max(lastSelectedIndex, index);
        for (let i = start; i <= end; i++) next.add(i);
      } else if (multi.ctrl) {
        if (next.has(index)) next.delete(index);
        else next.add(index);
      } else {
        next.clear();
        next.add(index);
      }
      return next;
    });
    setLastSelectedIndex(index);
  }, [lastSelectedIndex]);

  const rotatePage = useCallback((index: number) => {
    pushHistory();
    setVisualPages(prev => prev.map((p, i) => i === index ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
  }, [pushHistory, setVisualPages]);

  const rotateSelectedPages = useCallback(() => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    setVisualPages(prev => prev.map((p, i) => 
      selectedIndices.has(i) ? { ...p, rotation: (p.rotation + 90) % 360 } : p
    ));
  }, [pushHistory, setVisualPages, selectedIndices]);

  const deletePage = useCallback((index: number) => {
    pushHistory();
    setVisualPages(prev => prev.filter((_, i) => i !== index));
    setSelectedIndices(new Set());
  }, [pushHistory, setVisualPages]);

  const deleteSelectedPages = useCallback(() => {
    if (selectedIndices.size === 0) return;
    pushHistory();
    setVisualPages(prev => prev.filter((_, i) => !selectedIndices.has(i)));
    setSelectedIndices(new Set());
  }, [pushHistory, setVisualPages, selectedIndices]);

  return {
    selectedIndices,
    setSelectedIndices,
    handleUndo,
    toggleSelect,
    rotatePage,
    rotateSelectedPages,
    deletePage,
    deleteSelectedPages,
    pushHistory,
    hasUndo: undoStack.length > 0
  };
};
