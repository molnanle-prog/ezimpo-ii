
import { useEffect, useRef } from 'react';
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { loadFontLocal, saveFontLocal, loadLibraryLocal, saveLibraryLocal } from '../utils/fontDb';
import { injectFontsToCSS } from '../utils/fontLoader';

const REQUIRED_LIBS = [
  { id: 'pdfLib', path: './libs/pdf-lib.min.js', fileName: 'pdf-lib.min.js' },
  { id: 'fontkit', path: './libs/fontkit.umd.js', fileName: 'fontkit.umd.js' },
  { id: 'pdfjs', path: './libs/pdf.min.js', fileName: 'pdf.min.js' }, 
  { id: 'pdfjsWorker', path: './libs/pdf.worker.min.js', fileName: 'pdf.worker.min.js' }
];

const NATIVE_FILES = [
  { id: 'qpdfExe', name: 'qpdf.exe' },
  { id: 'fixQpdfExe', name: 'fix-qdf.exe' },
  { id: 'qpdfDll', name: 'qpdf30.dll' },
  { id: 'zlibFlate', name: 'zlib-flate.exe' },
  { id: 'ezImpoExe', name: 'EzImpoEngine.exe' }
];

export const useResourceLoader = () => {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const syncResources = async () => {
      const electronAPI = (window as any).electronAPI;
      const isElectron = !!electronAPI;

      console.log("[AutoLoader] Syncing assets...");
      
      const fetchResource = async (type: 'font' | 'lib' | 'bin', fileName: string, webPath: string): Promise<ArrayBuffer | null> => {
          if (isElectron) {
              const devRes = await electronAPI.loadDevAsset({ type, fileName });
              if (devRes.success && devRes.buffer) {
                  return devRes.buffer;
              }
          }
          try {
              const resp = await fetch(webPath);
              if (resp.ok) return await resp.arrayBuffer();
          } catch(e) {}
          return null;
      };

      for (const font of PROFESSIONAL_FONTS) {
        try {
          const existingRegular = await loadFontLocal(font.id, 'regular');
          if (!existingRegular || existingRegular.byteLength < 1000) {
            const buffer = await fetchResource('font', font.fileName, `./fonts/${font.fileName}`);
            if (buffer) await saveFontLocal(font.id, buffer, 'regular');
          }
          if (font.boldFileName) {
            const existingBold = await loadFontLocal(font.id, 'bold');
            if (!existingBold || existingBold.byteLength < 1000) {
                const buffer = await fetchResource('font', font.boldFileName, `./fonts/${font.boldFileName}`);
                if (buffer) await saveFontLocal(font.id, buffer, 'bold');
            }
          }
        } catch (e) {}
      }
      await injectFontsToCSS();

      for (const lib of REQUIRED_LIBS) {
        try {
          const existingLib = await loadLibraryLocal(lib.id);
          if (!existingLib || existingLib.byteLength < 1000) {
            const buffer = await fetchResource('lib', lib.fileName, lib.path);
            if (buffer) await saveLibraryLocal(lib.id, buffer);
          }
        } catch (e) {}
      }

      if (isElectron) {
        try {
            // [OPTIMIZATION] 디스크 상태를 먼저 확인하여 불필요한 IPC 전송 방지
            const checkRes = await electronAPI.checkNativeEngine();
            const missingFiles = new Set(checkRes.missing || []);

            if (checkRes.success) {
                console.log("[AutoLoader] Native engine is ready. Skipping deployment.");
            } else {
                console.log("[AutoLoader] Missing files detected:", checkRes.missing);
            }

            for (const nf of NATIVE_FILES) {
                // 이미 존재하고 문제가 없다면 건너뜀
                if (checkRes.success && !missingFiles.has(nf.name)) continue;
                if (!checkRes.success && !missingFiles.has(nf.name)) continue; 

                // 파일이 없거나 전체 상태가 불량일 때만 로드 및 배포
                const existingData = await loadLibraryLocal(nf.id);
                let buffer = existingData;

                if (!buffer || buffer.byteLength < 1000) {
                    const devRes = await electronAPI.loadDevAsset({ type: 'bin', fileName: nf.name });
                    if (devRes.success && devRes.buffer) {
                        buffer = devRes.buffer;
                        await saveLibraryLocal(nf.id, buffer);
                    }
                }

                if (buffer && buffer.byteLength > 1000) {
                    console.log(`[AutoLoader] Deploying missing file: ${nf.name}`);
                    await electronAPI.deployNativeEngine({ 
                        id: nf.id, 
                        fileName: nf.name, 
                        buffer: buffer 
                    });
                }
            }
        } catch (e) {
            console.warn(`[AutoLoader] Native check/deploy failed:`, e);
        }
      }
      
      console.log("[AutoLoader] Done.");
    };

    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(syncResources);
    } else {
      setTimeout(syncResources, 2000);
    }
  }, []);
};
