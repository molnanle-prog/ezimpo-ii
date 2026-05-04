import React, { useState, useEffect, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import { PreviewCanvas } from './components/PreviewCanvas';
import { UserManual } from './components/UserManual';
import { LicenseModal } from './components/LicenseModal';
import { IdentityModal } from './components/IdentityModal';
import { UpdateModal } from './components/UpdateModal';
import { Header } from './components/Header';
import { ProcessingModal } from './components/ProcessingModal';
import { SuccessToast } from './components/SuccessToast';
import { ExportModal } from './components/ExportModal';
import { PasswordModal } from './components/PasswordModal'; // [NEW]
import { RescueModal } from './components/RescueModal'; // [NEW]
import { DownloadModal } from './components/DownloadModal'; // [NEW]
import { PreflightModal } from './components/PreflightModal'; // [NEW]
import { FlattenProgressModal } from './components/FlattenProgressModal'; // [NEW]
import { KeywordManagerModal } from './components/KeywordManagerModal';
import { MixedOrientationModal } from './components/MixedOrientationModal';
import { ImpositionMode } from './types';
import { SettingsProvider, useSettings } from './state/AppContext';
import { useLicense } from './hooks/useLicense';
import { usePdfManager } from './hooks/usePdfManager';
import { usePdfExport } from './hooks/usePdfExport';
import { usePreflight } from './hooks/usePreflight'; // [NEW]
import { calculateTotalSheets } from './utils/sheetCalc';
import { AlertTriangle } from 'lucide-react';
import { injectFontsToCSS } from './utils/fontLoader';
import { PROFESSIONAL_FONTS, DEFAULT_FONT_ID } from './constants/fonts';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NumberingInspector } from './components/NumberingInspector';
import { PageNumberingInspector } from './components/PageNumberingInspector';
import { TwoPageInspector } from './components/TwoPageInspector';
import { BlankPageInspector } from './components/BlankPageInspector';
import { useResourceLoader } from './hooks/useResourceLoader';
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { loadLibraryLocal } from './utils/fontDb';
import { resetLocalLicense } from './utils/licenseManager';
import { PdfUtilityContainer } from './features/pdf-utility/PdfUtilityContainer';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

let pdfEngineInitialized = false;
let pdfjsPathsCache: { workerSrc: string; cMapUrl: string; cMapPacked: boolean; standardFontDataUrl: string } | null = null;

export const initPdfEngine = async () => {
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

const isNewerVersion = (current: string, latest: string) => {
  if (!current || !latest) return false;
  const cParts = current.split('.').map(Number);
  const lParts = latest.split('.').map(Number);
  for (let i = 0; i < Math.max(cParts.length, lParts.length); i++) {
    const c = cParts[i] || 0;
    const l = lParts[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
};

// EzImpo Studio App Content
const AppContent: React.FC = () => {
  const { state: { job, ui, userFonts }, dispatch } = useSettings();
  
  // [NEW] PDF 유틸리티 독립 창 모드 체크
  const searchParams = new URLSearchParams(window.location.search);
  const isUtilityMode = searchParams.get('mode') === 'utility';
  const initialTab = searchParams.get('tab') as any;

  useEffect(() => {
    initPdfEngine().catch(err => {
      console.warn("PDF 엔진 초기화 경고:", err.message);
    });
    
    if (isUtilityMode) {
      document.body.style.backgroundColor = 'transparent';
    }
  }, [isUtilityMode]);

  const { licenseInfo, updateLicense } = useLicense();
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showSystemModal, setShowSystemModal] = useState(false);
  const [showIdentityModal, setShowIdentityModal] = useState(false);

  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateInfo, setUpdateInfo] = useState({ currentVersion: '', latestVersion: '', downloadUrl: '', notice: '' });
  const [downloadProgress, setDownloadProgress] = useState<any>(null); // [NEW]
  const [manualTab, setManualTab] = useState<any>('basic');
  const [showPreflightModal, setShowPreflightModal] = useState(false); // [NEW]
  const [showMixedOrientationModal, setShowMixedOrientationModal] = useState(false); // [NEW]

  const openManual = (tab: any = 'basic') => {
    setManualTab(tab);
    setShowManual(true);
  };

  useResourceLoader();

  useEffect(() => {

    // injectFontsToCSS(); // [REMOVED] Moved to userFonts effect below

    const validFontIds = PROFESSIONAL_FONTS.map(f => f.id);
    if (!validFontIds.includes(job.numbering.fontFamily)) {
      dispatch({ type: 'SET_NESTED_SETTING', payload: { parent: 'numbering', field: 'fontFamily', value: DEFAULT_FONT_ID } });
    }

    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.onRequestIdentity) {
      electronAPI.onRequestIdentity(() => {
        console.log("First Run Detected: Requesting Identity");
        setShowIdentityModal(true);
      });
    }

    if (electronAPI?.onUpdateDownloadProgress) {
      electronAPI.onUpdateDownloadProgress((progress: any) => {
        setDownloadProgress(progress);
      });
    }
  }, []);

  // [NEW] 사용자 폰트 스캔 및 실시간 로드
  useEffect(() => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.scanUserFonts) {
      console.log("[Fonts] Scanning user fonts folder...");
      electronAPI.scanUserFonts().then((res: any) => {
        if (res.success && res.fonts) {
          console.log(`[Fonts] Found ${res.fonts.length} user fonts`);
          dispatch({ type: 'SET_USER_FONTS', payload: res.fonts });
        } else if (res.error) {
          console.error("[Fonts] Scan failed:", res.error);
        }
      });
    }
  }, [dispatch]);

  // [NEW] 폰트 상태가 변경될 때마다 미리보기 라이브러리 갱신
  useEffect(() => {
    injectFontsToCSS(userFonts);
  }, [userFonts]);

  // [PERFORMANCE] Delayed server check for license status and version update
  useEffect(() => {
    if (!licenseInfo.licenseKey || licenseInfo.status !== 'active') {
      return;
    }

    const timer = setTimeout(() => {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI?.license?.checkStatusAndVersion) {
        console.log("[Optimization] Performing delayed server check for license and version...");
        electronAPI.license.checkStatusAndVersion(licenseInfo.licenseKey)
          .then((res: any) => {
            if (!res || !res.success) return;

            // 1. Handle License Invalidation
            if (!res.licenseValid) {
              console.warn("License invalidated by server. Resetting local state.");
              resetLocalLicense(); // Clear local file

              // [FIX] 상태를 완전히 초기화하여 잔여 데이터가 남지 않도록 함
              updateLicense({
                status: 'trial',
                licenseKey: licenseInfo.licenseKey, // 키는 편의상 유지
                machineId: licenseInfo.machineId,
                company: '',
                userName: ''
              });

              // [FIX] 서버에서 전달받은 메시지가 있으면 그것을 표시
              alert(res.message || "라이선스 상태가 서버에서 변경되어 체험판으로 전환됩니다.");
            }

            // 2. Handle Version Update
            if (res.latestVersion && res.currentVersion) {
              if (isNewerVersion(res.currentVersion, res.latestVersion)) {
                setUpdateInfo({
                  currentVersion: res.currentVersion,
                  latestVersion: res.latestVersion,
                  downloadUrl: res.downloadUrl,
                  notice: res.notice
                });
                // [HINT] Manual Update Modal is disabled to favor GitHub Auto-Updater
                // setShowUpdateModal(true); 
              }
            }
          })
          .catch((err: any) => console.warn("Delayed server check failed:", err));
      }
    }, 2500); // 2.5 second delay

    return () => clearTimeout(timer);
  }, [licenseInfo.licenseKey, licenseInfo.status, updateLicense]);


  const handleIdentitySave = async (company: string, userName: string) => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI) {
      const result = await electronAPI.saveIdentity({ company, userName });
      if (result.success) {
        setShowIdentityModal(false);
        updateLicense({
          ...licenseInfo,
          company,
          userName,
          status: licenseInfo.status || 'trial'
        });
      } else {
        alert("정보 저장에 실패했습니다: " + result.error);
      }
    }
  };

  const {
    originalFile, file, pdfDoc, rasterizedPages, pageImageUrls,
    isProblematic, isDecrypted,
    handleFlatten, // Added
    flattenProgress, // Added
    setFlattenProgress, // Added
    isProcessing: isPdfProcessing, statusMessage: pdfStatus,
    handleFileLoad, handleBackFileLoad, handleReset, handleForceRescue, tempPath, // handleDeepFix removed
    passwordRequest, respondToPasswordRequest,
    rescueRequest, respondToRescueRequest
  } = usePdfManager();

  const totalSheets = useMemo(() => calculateTotalSheets(job, pdfDoc ? job.sourcePageCount : 0), [job, pdfDoc, job.sourcePageCount]);


  const {
    isExporting,
    exportStatus,
    showSuccessToast,
    handleExport,
    actualExport,
    showExportModal,
    setShowExportModal
  } = usePdfExport(
    originalFile,
    file,
    totalSheets,
    licenseInfo,
    tempPath
  );

  // [NEW] Wrapper to intercept export and show warning if mixed orientation
  const handleExportClick = () => {
    if (ui.isMixedOrientation) {
      // 혼합 문서인 경우 경고 모달만 먼저 띄움 (내보내기 모달은 아직 띄우지 않음)
      setShowMixedOrientationModal(true);
    } else {
      // 단일 방향인 경우 바로 내보내기 모달 오픈
      handleExport();
    }
  };

  const handleMixedOrientationConfirm = () => {
    setShowMixedOrientationModal(false);
    // 경고 확인이 완료된 '후'에 내보내기 모달 오픈으로 이어짐
    setTimeout(() => {
      handleExport();
    }, 100);
  };

  // [NEW] Preflight Hook
  const preflight = usePreflight();

  // [NEW] Automation: Preflight Scan on File Load
  useEffect(() => {
    const isElectron = !!(window as any).electronAPI;
    if (isElectron && tempPath && !preflight.isScanning && !preflight.results && !preflight.error) {
      console.log("[Automation] Triggering auto-preflight for:", tempPath);
      preflight.scanPdf(tempPath);
    }
  }, [tempPath, preflight.isScanning, preflight.results, preflight.error, preflight.scanPdf]);

  const handlePreflightScan = () => {
    if (tempPath) {
      preflight.scanPdf(tempPath);
    }
  };

  useEffect(() => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.onOpenExternalFile) {
      electronAPI.onOpenExternalFile((filePath: string) => {
        const fileName = filePath.split(/[\\/]/).pop() || 'external.pdf';
        const dummyFile = new File([""], fileName, { type: "application/pdf" });
        Object.defineProperty(dummyFile, 'path', { value: filePath });
        handleFileLoad(dummyFile as any, false);
      });
    }

    if (electronAPI?.onHotFolderNewFile) {
      electronAPI.onHotFolderNewFile((filePath: string) => {
        const fileName = filePath.split(/[\\/]/).pop() || 'hotfolder.pdf';
        const dummyFile = new File([""], fileName, { type: "application/pdf" });
        Object.defineProperty(dummyFile, 'path', { value: filePath });
        handleFileLoad(dummyFile as any, false);
      });
    }
  }, [handleFileLoad]);

  // [NEW] Global Undo/Redo Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput = ['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName);
      
      if (e.ctrlKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isInput) {
          e.preventDefault();
          dispatch({ type: 'UNDO' });
        }
      } else if (e.ctrlKey && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        if (!isInput) {
          e.preventDefault();
          dispatch({ type: 'REDO' });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dispatch]);

  useEffect(() => {
    if (totalSheets !== ui.totalPageCount) {
      dispatch({ type: 'SET_UI_SETTING', payload: { field: 'totalPageCount', value: totalSheets } });
    }
  }, [totalSheets, ui.totalPageCount, dispatch]);

  const sheetNavMax = useMemo(() => {
    // [FIX] 2P 모드 활성화 시, 탐색 가능한 최대 시트 수(논리적 페이지 수)는 절반으로 줄어듭니다.
    const effectiveSourceMax = job.twoPageLayoutMode
      ? Math.ceil(job.sourcePageCount / 2)
      : job.sourcePageCount;

    return job.mode === ImpositionMode.StepAndRepeat && job.numbering.enabled
      ? totalSheets
      : (job.mode === ImpositionMode.StepAndRepeat && !job.doubleSided && job.sourcePageCount > 1
        ? effectiveSourceMax
        : totalSheets);
  }, [job, totalSheets]);


  const handleSheetNavigation = (direction: 'next' | 'prev') => {
    const increment = direction === 'next' ? 1 : -1;
    const newSheet = Math.max(1, Math.min(sheetNavMax, ui.currentSheet + increment));
    dispatch({ type: 'SET_UI_SETTING', payload: { field: 'currentSheet', value: newSheet } });
  };

  const handleSheetJump = (sheet: number) => {
    const newSheet = Math.max(1, Math.min(sheetNavMax, sheet));
    dispatch({ type: 'SET_UI_SETTING', payload: { field: 'currentSheet', value: newSheet } });
  };

  const handleNumberingDrag = (posIdx: number, dx: number, dy: number) => {
    const newPositions = [...job.numbering.positions];
    // [FIX] 소수점 2자리까지만 반올림하여 저장
    newPositions[posIdx] = { 
      ...newPositions[posIdx], 
      x: Math.round(dx * 100) / 100, 
      y: Math.round(dy * 100) / 100 
    };
    dispatch({ type: 'SET_NESTED_SETTING', payload: { parent: 'numbering', field: 'positions', value: newPositions } });
  };

  if (isUtilityMode) {
    const electronAPI = (window as any).electronAPI;
    return (
      <div className="w-screen h-screen bg-transparent p-0 overflow-hidden">
        <PdfUtilityContainer 
          onClose={() => electronAPI?.closePdfUtility()} 
          onFileLoad={(file, isReplacement) => {
            console.log("Utility window file loaded:", file.name);
            if ((file as any).path) {
              electronAPI?.sendToMainWindow((file as any).path);
            }
          }}
          initialTab={initialTab}
        />
      </div>
    );
  }

  const hasAnyRightInspector = ui.showNumberingInspector || ui.showPageNumberingInspector || ui.showTwoPageInspector || ui.showBlankPageInspector;

  return (
    <div className="flex h-screen w-screen bg-zinc-950 overflow-hidden">
      <Sidebar
        onFileLoad={handleFileLoad}
        onBackFileLoad={handleBackFileLoad}
        onReset={() => {
          handleReset();
          preflight.resetResults();
        }}
        onRescue={handleFlatten}
        fileName={job.fileName || null}
        isRescued={!!(originalFile as any)?.isTrueOriginal}
        isProblematic={isProblematic}
      />

      <FlattenProgressModal 
        isOpen={flattenProgress.isOpen} 
        current={flattenProgress.current} 
        total={flattenProgress.total} 
        stage={flattenProgress.stage}
        error={flattenProgress.error}
        savePath={flattenProgress.savePath}
        onClose={() => setFlattenProgress(prev => ({ ...prev, isOpen: false }))}
      />

      <main className="flex-1 flex flex-col relative overflow-hidden">
        <Header
          currentSheet={ui.currentSheet}
          totalSheets={totalSheets}
          sheetNavMax={sheetNavMax}
          licenseInfo={licenseInfo}
          onExport={handleExportClick}
          isExportDisabled={(!file && !tempPath) || isPdfProcessing || isExporting}
          onShowLicense={() => setShowLicenseModal(true)}
          onShowManual={() => setShowManual(true)}
          onShowSystem={() => setShowSystemModal(true)}
          onFileLoad={handleFileLoad}
          preflight={{
            isScanning: preflight.isScanning,
            results: preflight.results,
            error: preflight.error,
            onShowDetails: () => setShowPreflightModal(true)
          }}
        />

        <div className="flex-1 flex overflow-hidden bg-zinc-900/50">
          <div className="flex-1 relative">
            {rasterizedPages.length > 0 && !isPdfProcessing && !isExporting && (
              <div className="absolute top-2 z-30 pointer-events-none" style={{ left: '20mm' }}>
                <div className="bg-zinc-900/90 border border-amber-500/50 backdrop-blur text-amber-500 px-3 py-1 rounded-full shadow-xl flex items-center space-x-2 pointer-events-auto">
                  <AlertTriangle size={14} />
                  <span className="text-xs font-medium text-zinc-300">
                    PDF 손상 복구됨: 총 <span className="text-amber-400 font-bold">{rasterizedPages.length}</span> 페이지 이미지 변환
                  </span>
                </div>
              </div>
            )}
            {isProblematic && !isPdfProcessing && !isExporting && (
              <div className="absolute top-2 right-4 z-30 pointer-events-none">
                <div className="bg-red-900/80 border border-red-500/50 backdrop-blur text-red-200 px-3 py-1 rounded-full shadow-xl flex items-center space-x-2 pointer-events-auto animate-pulse">
                  <AlertTriangle size={14} />
                  <span className="text-xs font-bold">
                    구조 결함: 300DPI 자동 전환 예정
                  </span>
                </div>
              </div>
            )}
            <PreviewCanvas
              jobSettings={job}
              uiState={ui}
              pageImageUrls={pageImageUrls}
              isTrial={licenseInfo.status !== 'active'}
              rasterizedPages={rasterizedPages}
              onSheetNavigate={handleSheetNavigation}
              onSheetJump={handleSheetJump}
              sheetNavMax={sheetNavMax}
              hasFile={!!file || !!tempPath}
              fileName={originalFile?.name}
              isDecrypted={isDecrypted} // [NEW] Pass Decrypted State
              onNumberingDrag={handleNumberingDrag}
            />
          </div>

          {hasAnyRightInspector && (
            <div className="w-[300px] bg-zinc-900 border-l border-zinc-700 flex flex-col h-full overflow-hidden shadow-2xl z-30">
              <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col">
                {ui.showBlankPageInspector && <BlankPageInspector />}
                {ui.showTwoPageInspector && <TwoPageInspector />}
                {ui.showPageNumberingInspector && <PageNumberingInspector onOpenManual={openManual} />}
                {ui.showNumberingInspector && <NumberingInspector onOpenManual={openManual} />}
              </div>
            </div>
          )}
        </div>

        <SuccessToast show={showSuccessToast} />
        <ProcessingModal isProcessing={isPdfProcessing || isExporting} statusMessage={pdfStatus || exportStatus} />

        {/* [NEW] Password Modal Implementation */}
        <PasswordModal
          isOpen={passwordRequest.isOpen}
          message={passwordRequest.message}
          onSubmit={respondToPasswordRequest}
        />

        {/* [NEW] Rescue Modal Implementation */}
        <KeywordManagerModal />
        <RescueModal
          isOpen={rescueRequest.isOpen}
          message={rescueRequest.message}
          originalFileName={rescueRequest.originalFileName}
          onSubmit={respondToRescueRequest}
        />

        {(showManual || showSystemModal) && (
          <UserManual
            initialTab={showSystemModal ? 'system' : manualTab}
            onClose={() => { setShowManual(false); setShowSystemModal(false); }}
          />
        )}
        <LicenseModal isOpen={showLicenseModal} onClose={() => setShowLicenseModal(false)} onLicenseUpdate={updateLicense} currentInfo={licenseInfo} />
        <IdentityModal isOpen={showIdentityModal} onSave={handleIdentitySave} />
        <UpdateModal
          isOpen={showUpdateModal}
          onClose={() => setShowUpdateModal(false)}
          currentVersion={updateInfo.currentVersion}
          latestVersion={updateInfo.latestVersion}
          downloadUrl={updateInfo.downloadUrl}
          notice={updateInfo.notice}
          onAutoUpdate={() => {
            const electronAPI = (window as any).electronAPI;
            if (electronAPI?.checkForUpdates) {
              electronAPI.checkForUpdates(true);
              setShowUpdateModal(false);
            }
          }}
        />
        <PreflightModal
          isOpen={showPreflightModal}
          onClose={() => setShowPreflightModal(false)}
          isScanning={preflight.isScanning}
          results={preflight.results}
          error={preflight.error}
          onReset={preflight.resetResults}
        />
        {/* [MODIFIED] Pass detailed rotation status */}
        <ExportModal
          isOpen={showExportModal && !showMixedOrientationModal}
          onClose={() => setShowExportModal(false)}
          onConfirm={actualExport}
          isProblematic={isProblematic}
          twoPageLayoutMode={job.twoPageLayoutMode}
          isMixedOrientation={ui.isMixedOrientation}
        />
        <MixedOrientationModal 
          isOpen={showMixedOrientationModal}
          onClose={() => setShowMixedOrientationModal(false)}
          onConfirm={handleMixedOrientationConfirm}
        />
        <DownloadModal
          isOpen={!!downloadProgress}
          progress={downloadProgress || { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 }}
        />
      </main>
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  </ErrorBoundary>
);
