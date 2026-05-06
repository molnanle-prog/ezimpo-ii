import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

let pdfEngineInitialized = false;
let pdfjsPathsCache: { workerSrc: string; cMapUrl: string; cMapPacked: boolean; standardFontDataUrl: string } | null = null;

export async function initPdfEngine() {
  if (pdfEngineInitialized && pdfjsPathsCache) return pdfjsPathsCache;

  if (!pdfjs || !pdfjs.GlobalWorkerOptions) {
    throw new Error("pdf.js not loaded");
  }

  const isElectron = !!(window as any).electronAPI;
  let paths: { workerSrc: string; cMapUrl: string; cMapPacked: boolean; standardFontDataUrl: string };

  if (isElectron) {
    try {
      const result = await (window as any).electronAPI.getPdfjsPaths();
      if (result.success && result.workerSrc) {
        // [FIX] 강제로 Vite가 번들링한 worker 사용. file:// 프로토콜에서의 CORS 문제 및 로딩 지연 방지.
        paths = { 
            ...result, 
            cMapPacked: true,
            workerSrc: pdfWorker 
        };
      } else {
        throw new Error(result.error || "Failed to get PDF.js paths from main process.");
      }
    } catch (e) {
      console.error("Critical: Failed to get local PDF.js paths for Electron. Previews will fail.", e);
      paths = {
        workerSrc: 'https://unpkg.com/pdfjs-dist@3.11.174/legacy/build/pdf.worker.min.js',
        cMapUrl: 'https://unpkg.com/pdfjs-dist@3.11.174/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: 'https://unpkg.com/pdfjs-dist@3.11.174/standard_fonts/'
      };
    }
  } else {
    paths = {
      workerSrc: pdfWorker,
      cMapUrl: 'https://unpkg.com/pdfjs-dist@3.11.174/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'https://unpkg.com/pdfjs-dist@3.11.174/standard_fonts/'
    };
  }

  pdfjs.GlobalWorkerOptions.workerSrc = paths.workerSrc;
  pdfjs.GlobalWorkerOptions.cMapUrl = paths.cMapUrl;
  pdfjs.GlobalWorkerOptions.cMapPacked = paths.cMapPacked;
  pdfjs.GlobalWorkerOptions.standardFontDataUrl = paths.standardFontDataUrl;

  pdfEngineInitialized = true;
  pdfjsPathsCache = paths;
  return pdfjsPathsCache;
};
