import React from 'react';
import { Files, Zap, Upload } from 'lucide-react';
import { ToolboxPageItem } from './ToolboxPageItem';
import { ToolboxVisualPageItem } from '../types/utility.types';

export interface PageGridPreviewSettings {
  splitMode: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed: number;
  showSplitOverlay: boolean;
  editTargetIndices: Set<number>;
  showEditTargetOverlay: boolean;
  activeTab: 'combine' | 'split' | 'edit' | 'size' | 'margin' | null;
  showInsertSourceOverlay?: boolean;
}

interface ToolboxPageGridProps {
  pages: ToolboxVisualPageItem[];
  selectedIndices: Set<number>;
  onToggleSelect: (index: number, multi: { shift: boolean, ctrl: boolean }) => void;
  onRotate: (index: number) => void;
  onDelete: (index: number) => void;
  onReorder: (fromId: string, toId: string, position: 'left' | 'right') => void;
  onContextMenu: (index: number, e: React.MouseEvent) => void;
  aspectRatio: number;
  onUploadClick: () => void;
  gridColumns: number;
  variant?: 'full' | 'strip';
  previewSettings?: PageGridPreviewSettings;
}
export function ToolboxPageGrid({
  pages, selectedIndices, onToggleSelect, onRotate, onDelete, onReorder, onContextMenu, aspectRatio, onUploadClick, gridColumns, variant = 'full', previewSettings
}: ToolboxPageGridProps) {  if (pages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-zinc-900/30 overflow-hidden">
        <div 
          className="relative w-full h-full border-2 border-dashed border-zinc-800 rounded-[1rem] bg-zinc-950/20 flex flex-col items-center justify-center cursor-pointer group/upload transition-all hover:bg-blue-500/5 hover:border-blue-500/40"
          onClick={onUploadClick}
        >
          <div className="mb-6 p-5 bg-zinc-900 rounded-2xl border border-white/5 shadow-2xl group-hover/upload:bg-blue-600 group-hover/upload:border-blue-500 transition-all duration-500 group-hover/upload:scale-110 group-hover/upload:shadow-[0_8px_30px_rgba(37,99,235,0.4)]">
            <Upload size={32} className="text-zinc-500 group-hover/upload:text-white transition-colors" />
          </div>

          <div className="text-center">
            <h3 className="text-xl font-black text-white tracking-tight mb-2 group-hover/upload:text-blue-400 transition-colors">PDF 파일 불러오기</h3>
            <p className="text-[12px] text-zinc-500 font-bold uppercase tracking-widest opacity-60 group-hover/upload:opacity-100 transition-opacity">
              이곳을 클릭하거나 파일을 끌어다 놓으세요
            </p>
          </div>
          
          <div className="mt-8 flex items-center space-x-3 text-[10px] font-black text-zinc-700 uppercase tracking-widest">
            <div className="h-[1px] w-8 bg-zinc-800" />
            <span>Supported: PDF, JPG, PNG</span>
            <div className="h-[1px] w-8 bg-zinc-800" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'strip') {
    return (
      <div className="shrink-0 h-36 border-t border-white/5 bg-zinc-950/40 overflow-x-auto overflow-y-hidden">
        <div className="flex gap-3 p-3 h-full items-stretch min-w-min">
          {pages.map((page, index) => (
            <div key={page.id} className="w-24 shrink-0">
              <ToolboxPageItem
                page={page}
                index={index}
                isSelected={selectedIndices.has(index)}
                onToggleSelect={onToggleSelect}
                onRotate={onRotate}
                onDelete={onDelete}
                onReorder={onReorder}
                onContextMenu={onContextMenu}
                aspectRatio={page.aspectRatio || aspectRatio}
                showSplitOverlay={previewSettings?.showSplitOverlay && previewSettings.splitMode !== 'none'}
                splitMode={previewSettings?.splitMode ?? 'none'}
                centerBleed={previewSettings?.centerBleed ?? 0}
                isEditTarget={previewSettings?.showEditTargetOverlay && (previewSettings.editTargetIndices?.has(index) ?? false)}
                isInsertSource={previewSettings?.showInsertSourceOverlay ?? false}
              />            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-black/20">
      <div 
        className="grid gap-6"
        style={{ 
          gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))` 
        }}
      >
        {pages.map((page, index) => (
          <ToolboxPageItem
            key={page.id}
            page={page}
            index={index}
            isSelected={selectedIndices.has(index)}
            onToggleSelect={onToggleSelect}
            onRotate={onRotate}
            onDelete={onDelete}
            onReorder={onReorder}
            onContextMenu={onContextMenu}
            aspectRatio={page.aspectRatio || aspectRatio}
            showSplitOverlay={previewSettings?.showSplitOverlay && previewSettings.splitMode !== 'none'}
            splitMode={previewSettings?.splitMode ?? 'none'}
            centerBleed={previewSettings?.centerBleed ?? 0}
            isEditTarget={previewSettings?.showEditTargetOverlay && (previewSettings.editTargetIndices?.has(index) ?? false)}
            isInsertSource={previewSettings?.showInsertSourceOverlay ?? false}
          />        ))}

        {/* [NEW] Add File Card at the end of the grid */}
        <div 
          onClick={onUploadClick}
          className="group/add relative flex flex-col items-center justify-center bg-zinc-950/20 border-2 border-dashed border-zinc-800 rounded-2xl hover:border-blue-500/50 hover:bg-blue-500/5 transition-all cursor-pointer animate-in fade-in zoom-in duration-500"
          style={{ 
            width: '100%', 
            aspectRatio: `${aspectRatio}`,
            backgroundColor: '#ffffff'
          }}
        >
          <div className="p-3 bg-zinc-900 rounded-xl border border-white/5 group-hover/add:bg-blue-600 group-hover/add:border-blue-500 transition-all duration-300 group-hover/add:scale-110 shadow-xl group-hover/add:shadow-[0_4px_15px_rgba(37,99,235,0.3)]">
            <Upload size={18} className="text-zinc-500 group-hover/add:text-white transition-colors" />
          </div>
          <span className="mt-3 text-[10px] font-black text-zinc-600 uppercase tracking-widest group-hover/add:text-blue-400 transition-colors">파일 추가</span>
        </div>
      </div>
    </div>
  );
};
