export type ToolboxMergeMode = 'merge' | 'interleave' | 'reverse' | 'shuffle' | 'booklet' | 'standard';

export interface ToolboxFileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
}

export interface ToolboxVisualPageItem {
  id: string;
  type: 'page' | 'blank';
  fileId?: string;
  originalPageIndex?: number; // 0-indexed
  rotation: number;
  isDeleted: boolean;
  split?: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed?: number;
  thumbUrl?: string;
  fileName?: string;
  aspectRatio?: number;
}

export interface PdfToolboxProps {
  onClose: () => void;
  onFileLoad: (file: File, isReplacement: boolean) => void;
  initialTab?: 'combine' | 'split' | 'edit' | 'size';
}
