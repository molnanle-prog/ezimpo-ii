export type ToolboxMergeMode = 'merge' | 'interleave' | 'insert' | 'standard';

export interface ToolboxFileItem {
  file: File;
  id: string;
  pageCount?: number;
  rotation: number;
  path?: string; // [NEW] 실제 파일 시스템 경로 저장용
}

export interface ToolboxVisualPageItem {
  id: string;
  type: 'page' | 'blank';
  fileId?: string;
  sourceFileId?: string; // [NEW] 원본 파일 ID 보존용
  targetFileId?: string; // [NEW] 삽입/병합 시 소속을 변경할 때 사용 (원본 참조는 유지)
  originalPageIndex?: number; // 0-indexed
  displayPageIndex?: number; // [NEW] 화면 표시용 원본 인덱스 (불변)
  rotation: number;
  baseRotation?: number; // [NEW] 원본 PDF 내부의 기본 회전 정보 (0, 90, 180, 270)
  isDeleted: boolean;
  split?: 'horizontal' | 'vertical' | 'saddle' | 'none';
  centerBleed?: number;
  thumbUrl?: string;
  fileName?: string;
  aspectRatio?: number;
  width?: number;  // [NEW] 가로 크기 (mm)
  height?: number; // [NEW] 세로 크기 (mm)
  isSourceLandscape?: boolean; // [NEW] 원본의 시각적 가로 여부 (가로/세로 혼합 문서 대응)
}

export interface PdfToolboxProps {
  onClose: () => void;
  onFileLoad: (file: File, isReplacement: boolean, width?: number, height?: number, blankPageIndices?: number[]) => void;
  initialTab?: 'combine' | 'split' | 'edit' | 'size' | 'margin';
}
