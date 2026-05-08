export type MergeMode = 'merge' | 'interleave' | 'reverse' | 'shuffle' | 'booklet' | 'standard';

export interface FileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
}

export interface VisualPageItem {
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
}

export interface PdfMergeModalProps {
  onClose: () => void;
  onFileLoad: (file: File, isReplacement: boolean, width?: number, height?: number, blankPageIndices?: number[]) => void;
  initialTab?: 'combine' | 'split' | 'edit' | 'size';
}
