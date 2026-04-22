import React from 'react';
import { ToolboxPageItem } from './ToolboxPageItem';
import { ToolboxVisualPageItem } from '../types/utility.types';

interface ToolboxPageGridProps {
  pages: ToolboxVisualPageItem[];
  selectedIndices: Set<number>;
  onToggleSelect: (index: number, multi: boolean) => void;
  onRotate: (index: number) => void;
  onDelete: (index: number) => void;
  aspectRatio: number;
}

export const ToolboxPageGrid: React.FC<ToolboxPageGridProps> = ({
  pages, selectedIndices, onToggleSelect, onRotate, onDelete, aspectRatio
}) => {
  if (pages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center space-y-4 opacity-50">
        <div className="w-20 h-20 rounded-full border-4 border-dashed border-zinc-800 flex items-center justify-center">
          <div className="w-10 h-10 bg-zinc-800 rounded-lg animate-pulse" />
        </div>
        <div className="text-center">
          <p className="text-[14px] font-black text-zinc-500 uppercase tracking-widest">파일을 대기 중입니다</p>
          <p className="text-[11px] text-zinc-700 font-bold">왼쪽 사이드바에서 파일을 추가하거나 불러오세요.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-zinc-950/30">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-6">
        {pages.map((page, index) => (
          <ToolboxPageItem
            key={page.id}
            page={page}
            index={index}
            isSelected={selectedIndices.has(index)}
            onToggleSelect={onToggleSelect}
            onRotate={onRotate}
            onDelete={onDelete}
            aspectRatio={aspectRatio}
          />
        ))}
      </div>
    </div>
  );
};
