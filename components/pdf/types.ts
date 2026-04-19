export type MergeMode = 'merge' | 'interleave' | 'reverse' | 'shuffle';
export type MergeTarget = 'reload' | 'send' | 'save';

export interface FileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
  path?: string;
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
  onFileLoad: (file: File, isReplacement: boolean) => void;
  initialTab?: 'combine' | 'split' | 'edit';
}
