import React, { useState } from 'react';
import { X, GripVertical, ChevronUp, ChevronDown, Trash2, FileText } from 'lucide-react';
import { ToolboxFileItem } from '../types/utility.types';

interface ToolboxFileManagementModalProps {
  files: ToolboxFileItem[];
  onClose: () => void;
  onReorder: (sourceIndex: number, destinationIndex: number) => void;
  onRemoveFile: (fileId: string) => void;
}

export const ToolboxFileManagementModal: React.FC<ToolboxFileManagementModalProps> = ({
  files, onClose, onReorder, onRemoveFile
}) => {
  const FILE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
  
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.currentTarget.parentNode as any);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx === null) return;
    if (draggedIdx !== index) {
      setDragOverIdx(index);
    }
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIdx !== null && draggedIdx !== index) {
      onReorder(draggedIdx, index);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div className="relative w-[500px] max-h-[80vh] flex flex-col bg-zinc-900 border border-zinc-700/50 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/50">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <FileText size={20} className="text-blue-500" />
              파일 목록 및 순서 관리
            </h3>
            <p className="text-xs text-zinc-500 font-bold mt-1">
              드래그 앤 드롭 또는 화살표 버튼을 사용하여 파일 순서를 변경하세요.
            </p>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-xl transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* List Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
          {files.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-zinc-500">
              <FileText size={48} className="mb-4 opacity-20" />
              <span className="text-sm font-bold">로드된 파일이 없습니다.</span>
            </div>
          ) : (
            files.map((file, idx) => {
              const isDragging = draggedIdx === idx;
              const isOver = dragOverIdx === idx;
              
              return (
                <div 
                  key={file.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`
                    group relative flex items-center justify-between p-3 rounded-xl border transition-all
                    ${isDragging ? 'opacity-40 border-dashed border-zinc-500 bg-zinc-800' : 'bg-zinc-950/50 border-zinc-800 hover:border-zinc-600'}
                    ${isOver ? 'border-blue-500 bg-blue-500/10 -translate-y-1 shadow-lg' : ''}
                  `}
                >
                  <div className="flex items-center flex-1 min-w-0 mr-4">
                    {/* Drag Handle */}
                    <div className="cursor-grab active:cursor-grabbing p-1.5 text-zinc-600 hover:text-zinc-300 mr-2">
                      <GripVertical size={16} />
                    </div>
                    
                    {/* Color Badge */}
                    <div 
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black text-white border border-white/20 shrink-0 mr-3 shadow-md"
                      style={{ backgroundColor: FILE_COLORS[idx % FILE_COLORS.length] }}
                    >
                      {idx + 1}
                    </div>

                    {/* File Info */}
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-sm font-bold text-zinc-200 truncate pr-4" title={file.file.name}>
                        {file.file.name}
                      </span>
                      <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mt-0.5">
                        {file.pageCount} Pages
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-1 shrink-0">
                    <div className="flex flex-col space-y-0.5 mr-2">
                      <button 
                        onClick={() => onReorder(idx, idx - 1)}
                        disabled={idx === 0}
                        className={`p-1 rounded bg-zinc-800 transition-colors ${idx === 0 ? 'opacity-30 cursor-not-allowed' : 'hover:bg-zinc-700 hover:text-white text-zinc-400'}`}
                      >
                        <ChevronUp size={12} strokeWidth={3} />
                      </button>
                      <button 
                        onClick={() => onReorder(idx, idx + 1)}
                        disabled={idx === files.length - 1}
                        className={`p-1 rounded bg-zinc-800 transition-colors ${idx === files.length - 1 ? 'opacity-30 cursor-not-allowed' : 'hover:bg-zinc-700 hover:text-white text-zinc-400'}`}
                      >
                        <ChevronDown size={12} strokeWidth={3} />
                      </button>
                    </div>
                    
                    <button 
                      onClick={() => onRemoveFile(file.id)}
                      className="p-2 hover:bg-red-500/10 text-zinc-500 hover:text-red-500 rounded-lg transition-colors"
                      title="파일 삭제"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950/50 flex justify-end">
          <button 
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors shadow-lg shadow-blue-500/20"
          >
            확인 및 닫기
          </button>
        </div>
      </div>
    </div>
  );
};
