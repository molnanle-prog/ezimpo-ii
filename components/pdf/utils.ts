import { FileItem, VisualPageItem } from './types';

export const formatRangeDisplay = (nums: number[]): string => {
  if (nums.length === 0) return "";
  const sorted = [...nums].sort((a, b) => a - b);
  const result: string[] = [];
  let start = sorted[0];
  let end = start;

  for (let i = 1; i <= sorted.length; i++) {
    if (i < sorted.length && sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      if (start === end) result.push(start.toString());
      else result.push(`${start}-${end}`);
      if (i < sorted.length) {
        start = sorted[i];
        end = start;
      }
    }
  }
  return result.join(", ");
};

export const parseRange = (rangeStr: string, max: number): Set<number> => {
  const result = new Set<number>();
  if (!rangeStr.trim()) return result;
  const parts = rangeStr.split(',');
  for (const part of parts) {
    const p = part.trim();
    if (p.includes('-')) {
      const splitPart = p.split('-');
      const start = parseInt(splitPart[0]?.trim() || "");
      const end = parseInt(splitPart[1]?.trim() || "");
      if (!isNaN(start) && !isNaN(end)) {
        for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
          if (i >= 1 && i <= max) result.add(i - 1);
        }
      }
    } else {
      const n = parseInt(p);
      if (!isNaN(n) && n >= 1 && n <= max) result.add(n - 1);
    }
  }
  return result;
};

export const FILE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4'];
