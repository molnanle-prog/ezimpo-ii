
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FolderOpen, Layout, Hash, Check, X, Grid, BookOpen, Files,
  MonitorPlay, Key, Wrench, AlertTriangle, Maximize, Maximize2, Settings2, FileUp, Info, Bold, Type, CaseUpper, RotateCw, RotateCcw,
  ChevronRight, Scissors, Layers, MousePointer2, Printer, Copy, Phone, Mail, HelpCircle, Binary, FileDigit, Library, Zap, ZapOff, HardDrive, PlusSquare, Columns, Rows,
  Scale, Link, Sparkles, PanelLeft, PanelRight, ShieldCheck, Box, Loader2, Download, Package, Trash2, RefreshCw, FilePlus, Heart, Terminal, Search, Globe, FolderInput, Cpu, ListOrdered, FileCog, Play, MoreHorizontal, ArrowLeftRight, Lock, Unlock, GripHorizontal, CreditCard, FolderSync, CheckCircle2, FileCheck, AlertCircle
} from 'lucide-react';
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { APP_VERSION, SMART_KEYWORDS, IMPOSITION_LABELS, MODE_NAME_REPEAT } from '../constants';
import { saveFontLocal, loadFontLocal, deleteFontLocal, saveLibraryLocal, loadLibraryLocal, deleteLibraryLocal, resetFullDB } from '../utils/fontDb';
import { injectFontsToCSS } from '../utils/fontLoader';
import { useSettings } from '../state/AppContext';

type TabType = 'basic' | 'smart-setting' | 'mode' | 'nup-logic' | 'trim-bleed' | 'ppt' | 'pdf-merge' | 'text-editor' | 'blankpage' | 'numbering' | 'pagenum' | 'misc' | 'export' | 'license' | 'system' | 'history' | 'preflight' | 'fonts';

interface UserManualProps {
  onClose: () => void;
  initialTab?: TabType;
}

const RUNTIME_LIBS = [
  { id: 'pdfLib', name: 'pdf-lib.min.js', desc: 'PDF 엔진', path: './libs/pdf-lib.min.js' },
  { id: 'fontkit', name: 'fontkit.umd.js', desc: '폰트 엔진', path: './libs/fontkit.umd.js' },
  { id: 'pdfjs', name: 'pdf.min.js', desc: 'PDF 뷰어', path: './libs/pdf.min.js' },
  { id: 'pdfjsWorker', name: 'pdf.worker.min.js', desc: '워커', path: './libs/pdf.worker.min.js' }
];

const NATIVE_FILES = [
  { id: 'qpdfExe', name: 'qpdf.exe', desc: 'Main Engine' },
  { id: 'fixQpdfExe', name: 'fix-qdf.exe', desc: 'Fix Utility' },
  { id: 'qpdfDll', name: 'qpdf30.dll', desc: 'Core Library' },
  { id: 'zlibFlate', name: 'zlib-flate.exe', desc: 'Compression' }
];

const EZ_FILES = [
  { id: 'ezImpoExe', name: 'EzImpoEngine.exe', desc: 'PDFSharp Core' }
];

export const UserManual: React.FC<UserManualProps> = ({ onClose, initialTab = 'basic' }) => {
  const { state: { userFonts }, dispatch } = useSettings();
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [fontStatus, setFontStatus] = useState<Record<string, { regular: boolean; bold: boolean; systemRegular: boolean; systemBold: boolean }>>({});
  const [libStatus, setLibStatus] = useState<Record<string, boolean>>({});
  const [nativeStatus, setNativeStatus] = useState<Record<string, boolean>>({});
  const [ezStatus, setEzStatus] = useState<Record<string, boolean>>({});

  const [selectedFonts, setSelectedFonts] = useState<Set<string>>(new Set());

  const [isUploading, setIsUploading] = useState<string | null>(null);
  const [uploadLog, setUploadLog] = useState<string>('');
  const [isFinished, setIsFinished] = useState(false);

  // [Hot Folder State]
  const [hotFolderPath, setHotFolderPath] = useState<string | null>(null);

  // [System Lock State]
  const [isSystemUnlocked, setIsSystemUnlocked] = useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const handleOpenFontsFolder = async () => {
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.openFontsFolder) return;
    await electronAPI.openFontsFolder();
  };

  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    const filePaths = files.map((f: any) => f.path).filter(p => !!p);
    if (filePaths.length === 0) return;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.addUserFontsByPaths) return;

    const res = await electronAPI.addUserFontsByPaths(filePaths);
    if (res.success && res.addedCount > 0) {
      const scanRes = await electronAPI.scanUserFonts();
      if (scanRes.success) {
        dispatch({ type: 'SET_USER_FONTS', payload: scanRes.fonts });
      }
      alert(`${res.addedCount}개의 폰트가 추가되었습니다.`);
    } else if (res.error) {
      alert(`폰트 추가 실패: ${res.error}`);
    }
  };

  const handleDeleteFonts = async () => {
    if (selectedFonts.size === 0) return;
    if (!confirm(`선택한 ${selectedFonts.size}개의 폰트를 삭제하시겠습니까?\n이 작업은 프로그램 내부의 user_fonts 폴더에서도 파일을 영구히 삭제합니다.`)) return;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.deleteUserFonts) return;

    const res = await electronAPI.deleteUserFonts(Array.from(selectedFonts));
    if (res.success) {
      setSelectedFonts(new Set());
      const scanRes = await electronAPI.scanUserFonts();
      if (scanRes.success) {
        dispatch({ type: 'SET_USER_FONTS', payload: scanRes.fonts });
      }
      alert(`${res.deletedCount}개의 폰트가 삭제되었습니다.`);
    } else {
      alert(`폰트 삭제 실패: ${res.error}`);
    }
  };

  const toggleFontSelection = (fileName: string) => {
    const next = new Set(selectedFonts);
    if (next.has(fileName)) next.delete(fileName);
    else next.add(fileName);
    setSelectedFonts(next);
  };

  const checkStatus = useCallback(async () => {
    try {
      const fStatus: Record<string, { regular: boolean; bold: boolean; systemRegular: boolean; systemBold: boolean }> = {};
      for (const font of PROFESSIONAL_FONTS) {
        const reg = await loadFontLocal(font.id, 'regular');
        const bld = await loadFontLocal(font.id, 'bold');
        fStatus[font.id] = { regular: !!reg, bold: !!bld, systemRegular: false, systemBold: false };
      }
      setFontStatus(fStatus);

      const lStatus: Record<string, boolean> = {};
      for (const lib of RUNTIME_LIBS) {
        const data = await loadLibraryLocal(lib.id);
        lStatus[lib.id] = !!data;
      }
      setLibStatus(lStatus);

      const electronAPI = (window as any).electronAPI;
      const nStatus: Record<string, boolean> = {};
      const eStatus: Record<string, boolean> = {};

      if (electronAPI) {
        // [ELECTRON MODE] Check actual disk existence via Main Process
        const checkRes = await electronAPI.checkNativeEngine();
        const missingSet = new Set(checkRes.missing || []);

        [...NATIVE_FILES].forEach(nf => {
          nStatus[nf.id] = !missingSet.has(nf.name);
        });
        [...EZ_FILES].forEach(ef => {
          eStatus[ef.id] = !missingSet.has(ef.name);
        });
      } else {
        // [WEB MODE] Check IndexedDB
        for (const nf of NATIVE_FILES) {
          const data = await loadLibraryLocal(nf.id);
          nStatus[nf.id] = !!data;
        }
        for (const ef of EZ_FILES) {
          const data = await loadLibraryLocal(ef.id);
          eStatus[ef.id] = !!data;
        }
      }

      setNativeStatus(nStatus);
      setEzStatus(eStatus);

    } catch (err) {
      console.warn("[UserManual] Status check failed:", err);
    }
  }, []);

  const identifyLib = (fileName: string): string | null => {
    const low = fileName.toLowerCase();
    if (low.includes('pdf-lib')) return 'pdfLib';
    if (low.includes('fontkit')) return 'fontkit';
    if (low.includes('pdf.worker.')) return 'pdfjsWorker';
    if (low.includes('pdf.')) return 'pdfjs';
    return null;
  };

  const identifyNative = (fileName: string): string | null => {
    const low = fileName.toLowerCase();
    if (low === 'qpdf.exe' || low === 'qpdf') return 'qpdfExe';
    if (low === 'fix-qdf.exe' || low === 'fix-qdf') return 'fixQpdfExe';
    if (low.includes('qpdf') && low.endsWith('.dll')) return 'qpdfDll';
    if (low === 'zlib-flate.exe' || low === 'zlib-flate') return 'zlibFlate';
    return null;
  };

  const identifyEz = (fileName: string): string | null => {
    const low = fileName.toLowerCase();
    if (low === 'ezimpoengine.exe') return 'ezImpoExe';
    return null;
  };

  const checkPermission = (e?: React.MouseEvent) => {
    if (isSystemUnlocked) return true;

    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    setShowPasswordPrompt(true);
    // Wait for modal to render then focus
    setTimeout(() => {
      if (passwordInputRef.current) {
        passwordInputRef.current.focus();
      }
    }, 50);
    return false;
  };

  const handleUnlockAttempt = () => {
    // [PASSWORD CHECK]
    // SECURITY: Hardcoded password 'passwd1052' removed for production.
    // If you need manual unlock, use a secure method or environment flag.
    const isAuthorized = false;

    if (isAuthorized) {
      setIsSystemUnlocked(true);
      setShowPasswordPrompt(false);
      setPasswordInput('');
      setPasswordError(false);
    } else {
      setPasswordError(true);
      setPasswordInput(''); // Clear input for retry
      // Ensure focus remains on input
      setTimeout(() => {
        if (passwordInputRef.current) {
          passwordInputRef.current.focus();
        }
      }, 10);
    }
  };

  // --- [NEW] AI 데이터 백업 및 불러오기 핸들러 ---
  const handleExportAiData = () => {
    const aiData: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('smart_v361_') || key.startsWith('keyword_override_') || key === 'ezimpo_sticky_settings_v361')) {
        aiData[key] = localStorage.getItem(key) || '';
      }
    }
    const blob = new Blob([JSON.stringify(aiData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ezimpo_ai_learning_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    alert('학습 데이터 백업 파일이 생성되었습니다.');
  };

  const handleImportAiData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        Object.keys(data).forEach(key => {
          localStorage.setItem(key, data[key]);
        });
        alert('학습 데이터가 성공적으로 복구되었습니다. 앱을 재실행하거나 새로고침하여 적용하세요.');
        window.location.reload();
      } catch (err) {
        alert('유효하지 않은 백업 파일입니다.');
      }
    };
    reader.readAsText(file);
  };
  
  const handleResetAiData = () => {
    if (!confirm('모든 지능형 학습 데이터(키워드 및 규격별 설정)를 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) return;
    
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('smart_v361_') || key.startsWith('keyword_override_'))) {
        keysToRemove.push(key);
      }
    }
    
    keysToRemove.forEach(key => localStorage.removeItem(key));
    alert('학습 데이터가 초기화되었습니다.');
    window.location.reload();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleUnlockAttempt();
    }
  };

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    const files = Array.from(e.target.files) as File[];
    setIsFinished(false);
    setIsUploading("FOLDER_SCAN");
    setUploadLog(`폴더 분석 중 (${files.length}개 파일)...`);

    let loadedCount = 0;
    const electronAPI = (window as any).electronAPI;

    try {
      for (const lib of RUNTIME_LIBS) {
        const match = files.find(f => f.name.toLowerCase() === lib.name.toLowerCase());
        if (match) {
          await saveLibraryLocal(lib.id, await match.arrayBuffer());
          loadedCount++;
        }
      }

      for (const font of PROFESSIONAL_FONTS) {
        const regMatch = files.find(f => f.name.toLowerCase() === font.fileName.toLowerCase());
        if (regMatch) {
          const buffer = await regMatch.arrayBuffer();
          await saveFontLocal(font.id, buffer, 'regular');
          if (electronAPI) {
            await electronAPI.deployNativeEngine({ id: font.id, fileName: font.fileName, buffer });
          }
          loadedCount++;
        }

        if (font.boldFileName) {
          const boldMatch = files.find(f => f.name.toLowerCase() === font.boldFileName!.toLowerCase());
          if (boldMatch) {
            const buffer = await boldMatch.arrayBuffer();
            await saveFontLocal(font.id, buffer, 'bold');
            if (electronAPI) {
              await electronAPI.deployNativeEngine({ id: font.id + '_bold', fileName: font.boldFileName, buffer });
            }
            loadedCount++;
          }
        }
      }

      for (const nf of NATIVE_FILES) {
        const match = files.find(f => {
          const n = f.name.toLowerCase();
          if (nf.id === 'qpdfDll') return n.includes('qpdf') && n.endsWith('.dll');
          return n === nf.name.toLowerCase();
        });

        if (match) {
          const buffer = await match.arrayBuffer();
          await saveLibraryLocal(nf.id, buffer);
          if (electronAPI) {
            await electronAPI.deployNativeEngine({ id: nf.id, fileName: match.name, buffer });
          }
          loadedCount++;
        }
      }

      for (const ef of EZ_FILES) {
        const match = files.find(f => f.name.toLowerCase() === ef.name.toLowerCase());
        if (match) {
          const buffer = await match.arrayBuffer();
          await saveLibraryLocal(ef.id, buffer);
          if (electronAPI) {
            await electronAPI.deployNativeEngine({ id: ef.id, fileName: match.name, buffer });
          }
          loadedCount++;
        }
      }

      setUploadLog(`완료! (${loadedCount}개 리소스 등록됨)`);
      setIsFinished(true);
      setTimeout(() => {
        checkStatus();
        injectFontsToCSS();
        setIsUploading(null);
      }, 1000);

    } catch (err: any) {
      console.error(err);
      setUploadLog(`오류: ${err.message}`);
      setIsUploading(null);
    }

    e.target.value = '';
  };

  const handleAutoScan = async () => {
    if (!checkPermission()) return;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) {
      alert("브라우저 환경에서는 보안상 자동 스캔이 제한됩니다.\n바로 옆의 [폴더 직접 선택] 버튼을 사용해주세요.");
      return;
    }

    setIsFinished(false);
    setIsUploading("AUTO_SCAN");
    setUploadLog("C:\\...\\public 자동 탐색 중...");

    try {
      const scanResult = await electronAPI.scanTargetDirectory();
      if (!scanResult.success) {
        setUploadLog("경로 없음. 폴더 선택 권장");
        alert("데스크탑에서 public 폴더를 찾지 못했습니다.\n[폴더 직접 선택] 버튼을 눌러 위치를 지정해주세요.");
        setIsUploading(null);
        return;
      }

      for (const lib of RUNTIME_LIBS) {
        try {
          const res = await electronAPI.loadDevAsset({ type: 'lib', fileName: lib.name });
          if (res.success && res.buffer) await saveLibraryLocal(lib.id, res.buffer);
        } catch (e) { }
      }

      for (const font of PROFESSIONAL_FONTS) {
        try {
          const resReg = await electronAPI.loadDevAsset({ type: 'font', fileName: font.fileName });
          if (resReg.success && resReg.buffer) {
            await saveFontLocal(font.id, resReg.buffer, 'regular');
            await electronAPI.deployNativeEngine({ id: font.id, fileName: font.fileName, buffer: resReg.buffer });
          }

          if (font.boldFileName) {
            const resBold = await electronAPI.loadDevAsset({ type: 'font', fileName: font.boldFileName });
            if (resBold.success && resBold.buffer) {
              await saveFontLocal(font.id, resBold.buffer, 'bold');
              await electronAPI.deployNativeEngine({ id: font.id + '_bold', fileName: font.boldFileName, buffer: resBold.buffer });
            }
          }
        } catch (e) { }
      }

      const allNativeFiles = [...NATIVE_FILES, ...EZ_FILES];
      for (const nf of allNativeFiles) {
        try {
          let tryNames = [nf.name];
          if (nf.id === 'qpdfDll') tryNames = ['qpdf30.dll', 'qpdf29.dll'];
          for (const name of tryNames) {
            const res = await electronAPI.loadDevAsset({ type: 'bin', fileName: name });
            if (res.success && res.buffer) {
              await saveLibraryLocal(nf.id, res.buffer);
              await electronAPI.deployNativeEngine({ id: nf.id, fileName: name, buffer: res.buffer });
              break;
            }
          }
        } catch (e) { }
      }

      setUploadLog("자동 스캔 완료");
      setIsFinished(true);
      setTimeout(() => { checkStatus(); injectFontsToCSS(); setIsUploading(null); }, 500);

    } catch (e) {
      setUploadLog("스캔 실패");
      setIsUploading(null);
    }
  };

  const handleTestEngine = async (exeName: string) => {
    if (!checkPermission()) return;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) {
      alert("Electron 환경에서만 테스트 가능합니다.");
      return;
    }
    const res = await electronAPI.testNativeEngine(exeName);
    if (res.success) {
      alert(`[테스트 성공] 엔진 실행됨\n\n출력:\n${res.output}\n\n경로:\n${res.path}`);
    } else {
      alert(`[테스트 실패] 오류 발생\n\n${res.error}`);
    }
  };

  const handleDBReset = () => {
    if (!checkPermission()) return;
    resetFullDB();
  };

  const toggleHotFolder = async () => {
    if (!checkPermission()) return;

    const electronAPI = (window as any).electronAPI;
    if (!electronAPI) {
      alert("데스크톱 앱 환경에서만 지원됩니다.");
      return;
    }

    if (hotFolderPath) {
      await electronAPI.stopHotFolder();
      setHotFolderPath(null);
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      (input as any).webkitdirectory = true;
      input.onchange = async (e: any) => {
        if (e.target.files && e.target.files.length > 0) {
          const path = (e.target.files[0] as any).path;
          if (path) {
            const folderPath = path.substring(0, Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')));
            const res = await electronAPI.startHotFolder(folderPath);
            if (res.success) {
              setHotFolderPath(folderPath);
            } else {
              alert("핫폴더 설정 실패: " + res.error);
            }
          }
        }
      };
      input.click();
    }
  };

  useEffect(() => {
    if (activeTab === 'system') {
      checkStatus();
    }
  }, [activeTab, checkStatus]);

  const tabs: { id: TabType | 'history'; label: string; icon: React.ReactNode }[] = [
    { id: 'history', label: `업데이트 내역 (v${APP_VERSION})`, icon: <RefreshCw size={18} /> },
    { id: 'basic', label: '메뉴별 기능 안내', icon: <FolderOpen size={18} /> },
    { id: 'preflight', label: '프리플라이트(사전검사)', icon: <CheckCircle2 size={18} className="text-blue-500" /> },
    { id: 'mode', label: '조판 모드 상세', icon: <Layout size={18} /> },
    { id: 'nup-logic', label: '순차 배열 가이드', icon: <ListOrdered size={18} className="text-blue-600" /> },
    { id: 'trim-bleed', label: '사이즈/도련 설정', icon: <Maximize2 size={18} /> },
    { id: 'ppt', label: '2P 상하배치', icon: <MonitorPlay size={18} /> },
    { id: 'pdf-merge', label: 'PDF 유틸리티', icon: <Layers size={18} /> },
    { id: 'text-editor', label: '텍스트 추가/편집', icon: <Type size={18} className="text-emerald-500" /> },
    { id: 'blankpage', label: '앞,뒤 면지', icon: <FilePlus size={18} /> },
    { id: 'numbering', label: '가변 넘버링', icon: <Hash size={18} /> },
    { id: 'pagenum', label: '페이지 번호', icon: <FileDigit size={18} /> },
    { id: 'misc', label: '기타 설정', icon: <MoreHorizontal size={18} /> },
    { id: 'export', label: '내보내기', icon: <Printer size={18} /> },
    { id: 'license', label: '정품 인증', icon: <Key size={18} /> },
    { id: 'system', label: '시스템 리소스', icon: <Settings2 size={18} /> },
  ];

  // ... (Previous Render Functions kept same) ...
  const renderBasicGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">기본 인터페이스 및 기능</h3>
        <p className="mt-3 text-lg text-zinc-600 font-medium leading-relaxed">
          EzImpo의 전체적인 화면 구성과 각 영역의 역할을 안내합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Item 1 */}
        <div className="flex bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden group hover:border-indigo-200 transition-colors">
          <div className="bg-indigo-50 w-16 flex items-center justify-center shrink-0 border-r border-zinc-100 group-hover:bg-indigo-100 transition-colors">
            <span className="text-2xl font-black text-indigo-400">1</span>
          </div>
          <div className="p-6 flex-1">
            <strong className="text-xl font-bold text-zinc-900 block mb-2 tracking-tight">좌측 사이드바 (설정 영역)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              파일(**PDF 및 이미지**) 불러오기, 프리셋 관리, 조판 모드 선택, 용지 및 여백 설정을 수행합니다.<br />
              자주 쓰는 설정은 <strong className="text-indigo-600">프리셋</strong>으로 저장하여 언제든 다시 불러올 수 있습니다.
            </p>
          </div>
        </div>

        {/* Item 2 */}
        <div className="flex bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden group hover:border-emerald-200 transition-colors">
          <div className="bg-emerald-50 w-16 flex items-center justify-center shrink-0 border-r border-zinc-100 group-hover:bg-emerald-100 transition-colors">
            <span className="text-2xl font-black text-emerald-400">2</span>
          </div>
          <div className="p-6 flex-1">
            <strong className="text-xl font-bold text-zinc-900 block mb-2 tracking-tight">상단 헤더 (도구 영역)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              시트(Sheet) 이동, 프리플라이트 상태 확인, 면지/넘버링 등의 고급 기능 스위치, 그리고 최종 <strong>PDF 내보내기</strong> 버튼이 위치합니다.
            </p>
          </div>
        </div>

        {/* Item 3 */}
        <div className="flex bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden group hover:border-blue-200 transition-colors">
          <div className="bg-blue-50 w-16 flex items-center justify-center shrink-0 border-r border-zinc-100 group-hover:bg-blue-100 transition-colors">
            <span className="text-2xl font-black text-blue-400">3</span>
          </div>
          <div className="p-6 flex-1">
            <strong className="text-xl font-bold text-zinc-900 block mb-2 tracking-tight">중앙 프리뷰 (미리보기)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              좌측에서 설정한 조판 변경 사항을 실시간으로 보여줍니다.<br />
              드래그하여 화면을 자유롭게 이동할 수 있으며, 휠 스크롤은 페이지 넘김 기능으로 작동합니다.
            </p>
          </div>
        </div>

        {/* Item 4 */}
        <div className="flex bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden group hover:border-amber-200 transition-colors">
          <div className="bg-amber-50 w-16 flex items-center justify-center shrink-0 border-r border-zinc-100 group-hover:bg-amber-100 transition-colors">
            <span className="text-2xl font-black text-amber-400">4</span>
          </div>
          <div className="p-6 flex-1">
            <div className="flex items-center gap-3 mb-2">
              <strong className="text-xl font-bold text-zinc-900 tracking-tight flex items-center">
                사이드바 메뉴 순서 변경 (Drag & Drop)
              </strong>
              <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200 font-bold uppercase tracking-wide">NEW</span>
            </div>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              사이드바의 각 섹션을 마우스로 드래그하여 원하는 순서대로 자유롭게 배치할 수 있습니다. 각 섹션 틈새 부분에 마우스를 올리면 나타나는 <GripHorizontal size={18} className="inline mx-1 text-zinc-400 p-0.5 bg-zinc-100 rounded" /> 아이콘을 잡고 끌어보세요. (변경 사항은 자동 저장됩니다)
            </p>
          </div>
        </div>

        {/* Item 5 - Smart Setting */}
        <div className="flex bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden group hover:border-purple-200 transition-colors">
          <div className="bg-purple-50 w-16 flex items-center justify-center shrink-0 border-r border-zinc-100 group-hover:bg-purple-100 transition-colors">
            <Sparkles className="text-purple-500" size={28} />
          </div>
          <div className="p-6 flex-1">
            <div className="flex items-center gap-3 mb-2">
              <strong className="text-xl font-bold text-zinc-900 tracking-tight flex items-center">
                ✨ 스마트 세팅(학습형) 지능형 엔진
              </strong>
              <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200 font-bold uppercase tracking-wide">HOT</span>
            </div>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              파일을 불러오는 즉시 **파일명 키워드**와 **페이지 수**를 분석하여 최적의 조판 모드와 판형(3x8 등)을 자동으로 세팅합니다.<br />
              또한, 사용자가 '내보내기' 할 때 선택한 용지 사이즈를 AI가 학습하여, 다음에 동일한 크기의 문서를 불러올 때 **완벽하게 기억**해냅니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderPreflightGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 flex items-center tracking-tight">
          <ShieldCheck className="mr-3 text-blue-500" size={32} /> 자동 프리플라이트 (사전 검사)
        </h3>
        <p className="text-lg font-medium leading-relaxed text-zinc-600 mt-3">
          PDF 파일을 불러올 때 인쇄에 적합한지 <strong>자동으로 검사</strong>하여 잠재적인 문제를 미리 알려주는 기능입니다.<br />
          이 기능은 상단 헤더(Header)의 버튼을 통해 상태가 표시되며, 백그라운드에서 조용히 실행됩니다.
        </p>
      </div>

      <div>
        <h4 className="font-bold text-xl mb-4 text-zinc-900 tracking-tight flex items-center gap-2">
          실제 상단 헤더 표시 상태 <span className="text-sm font-medium text-zinc-400">(상단 우측에 나타나는 실제 버튼 모양입니다)</span>
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          <div className="bg-[#18181b] p-6 rounded-2xl flex items-center justify-between shadow-sm border border-zinc-800">
            <div>
              <strong className="text-zinc-200 block text-lg mb-1 font-bold tracking-tight">1. 검사 진행 중</strong>
              <span className="text-zinc-500 text-sm">문서를 분석 중인 상태입니다.</span>
            </div>
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-blue-800 bg-blue-900/20 text-blue-400 animate-pulse whitespace-nowrap">
              <Loader2 size={14} className="animate-spin" />
              <span className="text-[11px] font-bold uppercase tracking-wider">Scanning...</span>
            </div>
          </div>

          <div className="bg-[#18181b] p-6 rounded-2xl flex items-center justify-between shadow-sm border border-zinc-800">
            <div>
              <strong className="text-zinc-200 block text-lg mb-1 font-bold tracking-tight">2. 정상 (Clear)</strong>
              <span className="text-zinc-500 text-sm">발견된 위험 요소가 없습니다.</span>
            </div>
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-green-800 bg-green-900/20 text-green-500 whitespace-nowrap">
              <ShieldCheck size={14} />
              <span className="text-xs font-bold uppercase tracking-wide">Clear</span>
            </div>
          </div>

          <div className="bg-[#18181b] p-6 rounded-2xl flex items-center justify-between shadow-sm border border-zinc-800">
            <div>
              <strong className="text-zinc-200 block text-lg mb-1 font-bold tracking-tight">3. 주의 발견 (Issues)</strong>
              <span className="text-zinc-500 text-sm">저해상도, 비매립 폰트 등이 감지됨.</span>
            </div>
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-yellow-700 bg-yellow-900/20 text-yellow-500 whitespace-nowrap">
              <AlertTriangle size={14} />
              <span className="text-xs font-bold uppercase tracking-wide">Issues (3)</span>
            </div>
          </div>

          <div className="bg-[#18181b] p-6 rounded-2xl flex items-center justify-between shadow-sm border border-zinc-800">
            <div>
              <strong className="text-zinc-200 block text-lg mb-1 font-bold tracking-tight">4. 검사 오류 (Error)</strong>
              <span className="text-zinc-500 text-sm">파일 손상 등으로 검사 실패.</span>
            </div>
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full border border-red-800 bg-red-900/30 text-red-500 whitespace-nowrap">
              <AlertTriangle size={14} />
              <span className="text-xs font-bold uppercase tracking-wide">Error</span>
            </div>
          </div>

        </div>
      </div>

      <div className="bg-indigo-50 border border-indigo-100 p-8 rounded-3xl shadow-sm mt-4">
        <div className="flex items-center gap-4 mb-6">
          <div className="bg-white p-3 rounded-xl shadow-sm border border-indigo-100">
            <Search className="text-indigo-600" size={28} />
          </div>
          <div>
            <h4 className="font-bold text-2xl text-indigo-900 tracking-tight">상세 보고서 확인은 어떻게 하나요?</h4>
            <div className="mt-3 text-indigo-900 font-medium bg-white/80 p-4 rounded-2xl border border-indigo-200 text-lg shadow-sm">
              현재 창을 닫고, 프로그램 화면 <strong>우측 상단 ('사용설명서' 버튼 바로 오른쪽)</strong>에 위치한
              <span className="inline-flex items-center mx-2 px-3 py-1.5 rounded-full border border-yellow-700 bg-[#18181b] shadow-inner text-yellow-500 text-xs font-bold uppercase tracking-wide">
                <AlertTriangle size={14} className="mr-1.5" /> Issues (3)
              </span>
              모양의 <strong className="text-indigo-900 bg-indigo-200/50 px-2 py-0.5 rounded-lg border border-indigo-200">상태 아이콘을 직접 클릭</strong>하시면 상세 분석 창이 즉시 열립니다!
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-50 hover:border-indigo-200 transition-colors">
            <div className="flex items-center gap-2 mb-3">
              <Maximize2 size={20} className="text-indigo-500" />
              <strong className="text-zinc-900 text-lg tracking-tight">저해상도 이미지</strong>
            </div>
            <p className="text-zinc-600 text-sm leading-relaxed font-medium">150 DPI 미만의 이미지를 찾아줍니다. 인쇄 시 깨져보일 위험이 있습니다.</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-50 hover:border-indigo-200 transition-colors">
            <div className="flex items-center gap-2 mb-3">
              <Type size={20} className="text-indigo-500" />
              <strong className="text-zinc-900 text-lg tracking-tight">비매립 폰트</strong>
            </div>
            <p className="text-zinc-600 text-sm leading-relaxed font-medium">폰트가 포함되지 않은 텍스트 객체를 찾아냅니다. 폰트 대체 등 의도치 않은 결과가 생길 수 있습니다.</p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-50 hover:border-indigo-200 transition-colors">
            <div className="flex items-center gap-2 mb-3">
              <Layers size={20} className="text-indigo-500" />
              <strong className="text-zinc-900 text-lg tracking-tight">RGB 컬러 사용</strong>
            </div>
            <p className="text-zinc-600 text-sm leading-relaxed font-medium">화면용 색상(RGB)이 포함된 경우 경고를 띄웁니다. 실제 출력 시 색감이 예상과 달라질 수 있습니다.</p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderNUpLogic = () => (
    <div className="space-y-10 text-zinc-800 pb-12">
      <div className="border-b pb-6">
        <h3 className="text-3xl font-bold text-zinc-900 flex items-center tracking-tight">
          <ListOrdered className="mr-3 text-blue-600" size={32} /> 순차 배열(N-Up) 작동 원리 및 패턴
        </h3>
        <p className="text-lg font-medium leading-relaxed text-zinc-600 mt-4">
          순차 배열은 **"각 슬롯마다 서로 다른 페이지"**가 들어가는 것이 핵심.<br />
          수백 장의 상장, 명찰, 가변 데이터 출력 시 재단 후 순서가 섞이지 않도록 돕습니다.
        </p>
      </div>

      {/* Condition & Result Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-blue-50 p-7 rounded-3xl border border-blue-100 shadow-sm">
          <h4 className="font-bold text-xl text-blue-900 mb-4 flex items-center gap-2">
            <CheckCircle2 size={20} /> 사용 조건
          </h4>
          <ul className="space-y-3 text-blue-800/80 font-medium">
            <li className="flex gap-2">
              <span className="text-blue-400">•</span>
              파일의 전체 페이지를 **하나도 빠짐없이** 순서대로 찍어야 할 때
            </li>
            <li className="flex gap-2">
              <span className="text-blue-400">•</span>
              수료증, 고지서, 명찰 등 **가변 데이터(VDP)** 문서 작업 시
            </li>
            <li className="flex gap-2">
              <span className="text-blue-400">•</span>
              **넘버링** 기능을 사용하여 연속된 번호를 부여할 때
            </li>
          </ul>
        </div>
        <div className="bg-emerald-50 p-7 rounded-3xl border border-emerald-100 shadow-sm">
          <h4 className="font-bold text-xl text-emerald-900 mb-4 flex items-center gap-2">
            <Sparkles size={20} /> 기대 결과
          </h4>
          <ul className="space-y-3 text-emerald-800/80 font-medium">
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              재단기에서 한 번에 잘랐을 때 페이지가 **순서대로 적재**됨
            </li>
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              페이지 누락 없이 **전체 수량**이 정확히 출력됨
            </li>
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              필요에 따라 **앞/뒤/뒤** 등 특수 반복 패턴 구현 가능
            </li>
          </ul>
        </div>
      </div>

      {/* Visual Diagrams Section */}
      {/* Visual Diagrams Section */}
      <div className="space-y-16 bg-white p-10 rounded-[2.5rem] border border-zinc-200 shadow-sm transition-all duration-300">
        
        {/* Pattern 1: Basic Flow (Z-Pattern) */}
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black shadow-md shadow-indigo-100">1</div>
            <h4 className="font-bold text-2xl text-zinc-900 tracking-tight">기본 순차 흐름 (Z-Pattern)</h4>
          </div>
          <p className="text-zinc-600 font-medium leading-relaxed">
            가장 단순한 배치 방식으로, 좌측 상단부터 우측 하단으로 물 흐르듯 순차적으로 배치됩니다. <br />
            1번 슬롯에 P1, 2번 슬롯에 P2가 들어가는 방식이며 단면 작업이나 1:1 양면 작업의 기본입니다.
          </p>
          <div className="pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {[1, 2, 3, 4].map(n => (
                <React.Fragment key={n}>
                  <div className="w-14 h-18 bg-indigo-600 text-white rounded-lg flex flex-col items-center justify-center shadow-lg border-2 border-indigo-700 hover:scale-105 transition-transform">
                    <span className="text-[10px] opacity-70 font-black">P{n}</span>
                    <span className="text-lg font-black">{n}</span>
                  </div>
                  {n < 4 && <ChevronRight className="text-zinc-300" size={16} />}
                </React.Fragment>
              ))}
              <span className="text-zinc-400 text-sm font-bold ml-2">... (연속 배치)</span>
            </div>
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* Pattern 2: Fixed Back Repeat (Static Back) */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="bg-rose-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black shadow-md shadow-rose-100">2</div>
            <h4 className="font-bold text-2xl text-zinc-900 tracking-tight">뒷면 고정 반복 (Static Back)</h4>
          </div>
          <p className="text-zinc-600 font-medium leading-relaxed">
            앞면은 수천 장의 가변 데이터지만, 뒷면은 단 한 종류의 공통 디자인일 때 사용합니다.<br />
            설정에서 <strong>[뒷면 한 장 반복]</strong> 옵션을 활성화하면 원본 PDF의 2페이지(뒷면)가 모든 시트의 뒷면에 고정 반복됩니다.
          </p>
          
          <div className="bg-zinc-50 p-6 rounded-[2rem] border border-zinc-100 flex flex-col md:flex-row gap-8 items-center">
            <div className="flex flex-wrap items-center gap-4 justify-center md:justify-start">
              {[1, 2].map(n => (
                <React.Fragment key={n}>
                  <div className="flex items-center gap-1.5 border-2 border-white p-2 rounded-2xl bg-white shadow-sm ring-1 ring-zinc-200">
                    <div className="w-12 h-16 bg-blue-600 text-white rounded-lg flex flex-col items-center justify-center">
                      <span className="text-[7px] font-black opacity-60 uppercase text-center leading-tight">Front</span>
                      <span className="text-lg font-black">{n}</span>
                    </div>
                    <div className="w-px h-8 bg-zinc-100" />
                    <div className="w-12 h-16 bg-rose-500 text-white rounded-lg flex flex-col items-center justify-center border-2 border-rose-300 border-dashed">
                      <span className="text-[7px] font-black opacity-60 uppercase text-center leading-tight">Back</span>
                      <span className="text-xs font-bold italic underline">FIX</span>
                    </div>
                  </div>
                  {n === 1 && <ChevronRight className="text-zinc-300" size={20} />}
                </React.Fragment>
              ))}
              <span className="text-zinc-400 font-bold ml-2">... (P3, P4 등 무한 반복)</span>
            </div>
            <div className="w-full md:w-auto bg-white/50 p-5 rounded-2xl border border-zinc-100 text-sm text-zinc-500 italic border-l-4 border-l-rose-400 pl-6 leading-relaxed">
              * 인쇄 공정 효율화를 위해 실제 파일 데이터는 1회만 로딩하여 <br className="hidden md:block" />
              반복 처리되므로 메모리 사용량이 적고 내보내기 속도가 매우 빠릅니다.
            </div>
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* Pattern 3: Separate Back File (Dual File Mapping) */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black shadow-md shadow-emerald-100">3</div>
            <h4 className="font-bold text-2xl text-zinc-900 tracking-tight">뒷면 별도 파일 구성 (Dual File)</h4>
          </div>
          <p className="text-zinc-600 font-medium leading-relaxed">
            앞면용 PDF와 뒷면용 PDF가 별도로 분리되어 있을 때 사용하는 가장 강력한 방식입니다.<br />
            설저의 <strong>[뒷면 파일...]</strong> 버튼을 눌러 파일을 지정하면, 앞면 P1 뒤에 뒷면 P1, 앞면 P2 뒤에 뒷면 P2가 정밀하게 매칭됩니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-blue-50/50 rounded-3xl border border-blue-200/50 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-blue-700 font-black flex items-center gap-2"><FilePlus size={18} /> 앞면 파일 (Data)</span>
                <span className="text-[10px] bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter">Main Data</span>
              </div>
              <div className="flex gap-2.5">
                {[1, 2, 3].map(n => (
                  <div key={n} className="w-10 h-14 bg-white border-2 border-blue-200 rounded-xl flex items-center justify-center text-[11px] font-black text-blue-800 shadow-sm border-b-4">A-{n}</div>
                ))}
                <div className="w-10 h-14 bg-white border-2 border-blue-200 rounded-xl flex items-center justify-center text-[10px] font-black text-blue-800 shadow-sm scale-90 opacity-50">...</div>
              </div>
            </div>
            <div className="p-6 bg-rose-50/50 rounded-3xl border border-rose-200/50 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-rose-700 font-black flex items-center gap-2"><FilePlus size={18} /> 뒷면 파일 (Matching)</span>
                <span className="text-[10px] bg-rose-100 text-rose-600 px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter">Sub Data</span>
              </div>
              <div className="flex gap-2.5">
                {[1, 2, 3].map(n => (
                  <div key={n} className="w-10 h-14 bg-white border-2 border-rose-200 rounded-xl flex items-center justify-center text-[11px] font-black text-rose-800 shadow-sm border-b-4">B-{n}</div>
                ))}
                <div className="w-10 h-14 bg-white border-2 border-rose-200 rounded-xl flex items-center justify-center text-[11px] font-black text-rose-800 shadow-sm scale-95 border-dashed bg-zinc-50 text-zinc-300 italic ring-1 ring-rose-100 font-mono">B-1..</div>
              </div>
            </div>
          </div>
          <div className="p-5 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-emerald-900 text-sm font-medium leading-relaxed border-l-8 border-l-emerald-500 pl-6">
            💡 <strong>자동 루프(Looping) 기능:</strong> 앞면은 100페이지인데 뒷면 파일은 5페이지뿐이라면? <br />
            EzImpo는 뒷면 1~5페이지를 사용한 후 다시 1페이지부터 **자동으로 순환**하여 앞면과 짝을 맞춥니다. 뒷면에 공통 로고나 안내 문구가 있는 시트 작업에 탁월합니다.
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* Pattern 4: Stack-wise Sorting (Perfect Cut & Stack) */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black shadow-md shadow-blue-100">4</div>
            <h4 className="font-bold text-2xl text-zinc-900 tracking-tight">세로 우선 적재 (Cut & Stack)</h4>
          </div>
          <p className="text-zinc-600 font-medium leading-relaxed">
            재단 후 문서들을 그대로 쌓기만 하면 번호가 이어지는 전문적인 조판 방식입니다.<br />
            인쇄 후 수동으로 번호를 맞추는 고된 작업(Collation)이 아예 사라집니다. 전체 매수를 슬롯 수만큼 등분하여 세로 방향으로 먼저 배치합니다.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-4">
            <div className="bg-zinc-100 p-8 pt-10 rounded-[2.5rem] border-2 border-dashed border-zinc-200 relative group overflow-visible">
               <div className="absolute -top-3 left-8 bg-zinc-400 text-white px-4 py-1.5 rounded-full text-[10px] font-black shadow-sm uppercase tracking-widest z-10">General (Z-FLOW)</div>
               <div className="grid grid-cols-2 gap-4 max-w-[160px] mx-auto">
                  {[1, 2, 3, 4].map(n => (
                    <div key={n} className="aspect-[3/4] bg-white rounded-xl flex flex-col items-center justify-center font-black text-zinc-400 shadow-sm border border-zinc-200">
                      <span className="text-[10px] mb-1 opacity-50 tracking-tighter uppercase font-mono">Slot {n}</span>
                      <span className="text-2xl">{n}</span>
                    </div>
                  ))}
               </div>
               <p className="text-center text-[11px] text-zinc-400 font-bold mt-6 italic bg-white/50 py-2 rounded-full">재단 후 낱장을 일일이 하나씩 섞어야 함 ❌</p>
            </div>

            <div className="bg-blue-600 p-8 pt-12 rounded-[2.5rem] border-4 border-blue-100 relative group shadow-2xl shadow-blue-300 transform hover:-translate-y-1 transition-all duration-300 overflow-visible">
               <div className="absolute -top-4 left-8 bg-blue-700 text-white px-5 py-2 rounded-full text-[10px] font-black shadow-lg ring-4 ring-blue-50 tracking-widest uppercase z-10">Stack (VERTICAL)</div>
               <div className="grid grid-cols-2 gap-4 max-w-[160px] mx-auto">
                  <div className="aspect-[3/4] bg-white rounded-xl flex flex-col items-center justify-center font-black text-blue-600 shadow-md transform hover:scale-110 transition-transform">
                    <span className="text-[10px] mb-1 opacity-60 tracking-tighter uppercase font-mono">Slot 1</span>
                    <span className="text-2xl">1</span>
                    <span className="text-[8px] text-zinc-400 mt-1 font-normal italic">Bottom: 2</span>
                  </div>
                  <div className="aspect-[3/4] bg-blue-500 rounded-xl flex flex-col items-center justify-center font-black text-white shadow-md transform hover:scale-110 transition-transform">
                    <span className="text-[10px] mb-1 opacity-70 tracking-tighter uppercase font-mono">Slot 2</span>
                    <span className="text-2xl">51</span>
                    <span className="text-[8px] text-blue-200 mt-1 font-normal italic">Bottom: 52</span>
                  </div>
                  <div className="aspect-[3/4] bg-white rounded-xl flex flex-col items-center justify-center font-black text-blue-600 shadow-md border-t-4 border-blue-200 transform hover:scale-110 transition-transform">
                    <span className="text-[10px] mb-1 opacity-60 tracking-tighter uppercase font-mono">Slot 1-2</span>
                    <span className="text-2xl">2</span>
                  </div>
                  <div className="aspect-[3/4] bg-blue-500 rounded-xl flex flex-col items-center justify-center font-black text-white shadow-md border-t-4 border-blue-400 transform hover:scale-110 transition-transform">
                    <span className="text-[10px] mb-1 opacity-70 tracking-tighter uppercase font-mono">Slot 2-2</span>
                    <span className="text-2xl">52</span>
                  </div>
               </div>
               <p className="text-center text-[11px] text-blue-100 font-bold mt-6 tracking-wide underline underline-offset-4 decoration-blue-400 bg-blue-800/30 py-2 rounded-full">재단 후 왼쪽 뭉치를 오른쪽 위에 올리면 순서 끝 ✅</p>
            </div>
          </div>
        </div>

        <hr className="border-zinc-100" />

        {/* Pattern 5: Reverse Order (Reverse Output Flow) */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="bg-amber-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black shadow-md shadow-amber-100">5</div>
            <h4 className="font-bold text-2xl text-zinc-900 tracking-tight">역순 배열 (Reverse Order)</h4>
          </div>
          <p className="text-zinc-600 font-medium leading-relaxed">
            마지막 페이지부터 거꾸로 인쇄해야 하는 특수 상황의 해결사입니다. <br />
            넘버링 마킹기(Inkjet) 작업이나, 후가공 장비의 급지 방식에 맞춰 100번부터 거꾸로 조판하여 작업 효율을 극대화합니다.
          </p>
          <div className="pt-2 bg-amber-50/50 p-8 rounded-[2.5rem] border border-amber-200/50 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
              <RefreshCw size={200} className="rotate-180" />
            </div>
            <div className="flex flex-wrap items-center gap-4 justify-center md:justify-start relative z-10">
              <div className="w-14 h-20 bg-amber-600 text-white rounded-2xl flex flex-col items-center justify-center shadow-xl border-2 border-amber-400 transition-all hover:scale-110 hover:-rotate-3">
                <span className="text-[8px] opacity-70 font-black uppercase">Last</span>
                <span className="text-2xl font-black">100</span>
              </div>
              <ChevronRight className="text-amber-300 animate-pulse" size={16} />
              <div className="w-14 h-20 bg-amber-500 text-white rounded-2xl flex flex-col items-center justify-center shadow-xl border-2 border-amber-400 transition-all hover:scale-110">
                <span className="text-[8px] opacity-70 font-black">P99</span>
                <span className="text-2xl font-black">99</span>
              </div>
              <ChevronRight className="text-amber-300" size={16} />
              <div className="w-14 h-20 bg-amber-400 text-white rounded-2xl flex flex-col items-center justify-center shadow-xl border-2 border-amber-300 transition-all hover:scale-110">
                <span className="text-[8px] opacity-70 font-black">P98</span>
                <span className="text-2xl font-black">98</span>
              </div>
              <ChevronRight className="text-amber-300" size={16} />
              <div className="w-14 h-20 bg-amber-300 text-white rounded-2xl flex flex-col items-center justify-center shadow-xl border-2 border-amber-200 transition-all hover:scale-110 hover:rotate-3">
                <span className="text-[8px] opacity-70 font-black">P97</span>
                <span className="text-2xl font-black">97</span>
              </div>
              <div className="h-10 w-px bg-amber-300 mx-2" />
              <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center font-black text-amber-600 text-xl shadow-lg border border-amber-100">1</div>
              <span className="text-amber-800 text-xs font-black tracking-widest uppercase bg-amber-200/50 px-4 py-1.5 rounded-full shadow-inner ring-1 ring-amber-300">REVERSE MODE</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );

  const renderModeGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">조판 모드 상세 설명</h3>
        <p className="mt-3 text-lg text-zinc-600 font-medium leading-relaxed">작업 목적에 맞는 터잡기 방식을 선택하세요.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-indigo-100 p-7 rounded-3xl bg-white shadow-sm hover:shadow-md transition-shadow group">
          <div className="bg-indigo-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-indigo-100 transition-colors">
            <Layout className="text-indigo-600" size={24} />
          </div>
          <h4 className="font-bold text-2xl mb-3 text-zinc-900 tracking-tight">일반 반복 배열 (Step & Repeat)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed font-medium">
            동일한 1개 페이지를 한 장의 종이에 여러 번 반복해서 배치하는 가장 기본적인 모드입니다.
            **명함, 전단지, 쿠폰, 티켓** 등 대량 인쇄물 조판에 필수적입니다.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <div className="bg-zinc-50 border border-zinc-200 px-3 py-2 rounded-xl inline-block">
              <span className="text-sm text-zinc-500 font-bold">* <strong className="text-indigo-600">v3.6.4:</strong> 선택 시 상하/좌우 간격 <strong className="text-indigo-900">5mm 자동 설정</strong></span>
            </div>
            <div className="bg-indigo-50 border border-indigo-100 px-4 py-3 rounded-xl inline-block">
              <span className="text-base text-indigo-700 font-bold leading-relaxed">
                🚀 <strong className="text-indigo-900">전체 페이지 자동 조판:</strong> 이제 1~2 페이지만 조판되는 한계를 넘어, **수백 페이지의 원본 PDF**도 무선제본처럼 끝까지 자동으로 조판하여 한 번에 내보낼 수 있습니다.
              </span>
            </div>
            <div className="bg-zinc-50 border border-zinc-200 px-3 py-1.5 rounded-xl inline-block">
              <span className="text-sm text-zinc-500 font-bold">* <strong className="text-indigo-600">가변 넘버링</strong> 기능 완벽 지원 모드</span>
            </div>
          </div>
        </div>

        <div className="border border-emerald-100 p-7 rounded-3xl bg-white shadow-sm hover:shadow-md transition-shadow group">
          <div className="bg-emerald-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-emerald-100 transition-colors">
            <BookOpen className="text-emerald-600" size={24} />
          </div>
          <h4 className="font-bold text-2xl mb-3 text-zinc-900 tracking-tight">중철 (Saddle Stitch)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed font-medium">
            책자를 만들 때 종이를 반으로 접어 스테이플러로 철하는 방식입니다. 페이지 순서가 자동으로 배열됩니다.
          </p>
          <div className="mt-4 bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-xl inline-block">
            <span className="text-sm text-emerald-700 font-bold">* [복제] 체크 시 한 장에 여러 벌 배치 가능</span>
          </div>
        </div>

        <div className="border border-purple-100 p-7 rounded-3xl bg-white shadow-sm hover:shadow-md transition-shadow group">
          <div className="bg-purple-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-purple-100 transition-colors">
            <Files className="text-purple-600" size={24} />
          </div>
          <h4 className="font-bold text-2xl mb-3 text-zinc-900 tracking-tight">무선제본 (Perfect Binding)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed font-medium">
            책의 등을 본드로 붙이는 제본 방식입니다.
            페이지를 차례대로 배치하며 낱장으로 겹치는 제본에 적합합니다.
          </p>
          <div className="mt-4 bg-zinc-50 border border-zinc-200 px-3 py-2 rounded-xl inline-block">
            <span className="text-sm text-zinc-500 font-bold">* 앞/뒤 면지 추가 가능</span>
          </div>
        </div>

        <div className="border border-blue-100 p-7 rounded-3xl bg-white shadow-sm hover:shadow-md transition-shadow group">
          <div className="bg-blue-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-blue-100 transition-colors">
            <ListOrdered className="text-blue-600" size={24} />
          </div>
          <h4 className="font-bold text-2xl mb-3 text-zinc-900 tracking-tight">순차 배열 (N-Up / VDP)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed font-medium">
            여러 페이지의 문서(수료증, 티켓 등)를 정해진 순서대로 나란히 배치하는 모드입니다.
            원본의 1, 2, 3, 4페이지가 시트 위에서 물 흐르듯 순서대로 조판됩니다.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <div className="bg-blue-50 border border-blue-100 px-4 py-2 rounded-xl inline-block">
              <span className="text-sm text-blue-700 font-bold leading-relaxed">
                🚀 <strong className="text-blue-900">VDP 및 넘버링 최적화:</strong> 적재 순서(Stack) 및 역순 조판을 지원하여 재단 후 정렬 피로도를 최소화합니다.
              </span>
            </div>
            <button 
              onClick={() => setActiveTab('nup-logic')}
              className="text-left text-sm text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 transition-colors"
            >
              상세 배열 시각화 가이드 보기 <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="border border-amber-100 p-7 rounded-3xl bg-white shadow-sm hover:shadow-md transition-shadow group">
          <div className="bg-amber-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-5 group-hover:bg-amber-100 transition-colors">
            <Layers className="text-amber-600" size={24} />
          </div>
          <h4 className="font-bold text-2xl mb-3 text-zinc-900 tracking-tight">한권 재단 적재 (Cut & Stack)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed font-medium">
            인쇄물을 잘라서 포개었을 때 책의 순서가 자연스럽게 이어지도록 배치합니다. 대량 인쇄에 필수적입니다.
          </p>
        </div>
      </div>

      {/* Auto-Rotation Note */}
      <div className="mt-8 bg-zinc-50 border-2 border-zinc-200 rounded-3xl p-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-5">
          <RotateCw size={120} />
        </div>
        <h4 className="text-2xl font-black text-zinc-900 mb-4 flex items-center gap-2">
          <RotateCw className="text-blue-500" size={28} /> 자동 회전(Auto-Rotation) 작동 조건 안내
        </h4>
        <div className="space-y-4 text-lg text-zinc-700 font-medium leading-relaxed">
          <p>
            EzImpo는 기본적으로 <strong>원본의 방향과 재단 크기(가로/세로)가 다를 때</strong> 자동으로 90도를 회전시켜 최적의 배치를 유도합니다. 
            v3.6.2부터는 다음과 같은 규칙이 적용되어 더욱 직관적인 제어가 가능합니다.
          </p>
          <ul className="list-disc pl-6 space-y-2 text-[16px]">
            <li className="text-rose-600 font-black">
              <strong>반복 배열 모드 예외:</strong> '단면/양면 (반복 배열)' 모드에서는 사용자의 수동 레이아웃 설정을 100% 존중하기 위해 <strong>자동 회전이 차단</strong>됩니다. 
              명함 등 정밀한 배치가 필요한 경우 '원본 회전' 기능을 사용하여 직접 방향을 결정하세요.
            </li>
            <li className="text-blue-600 font-bold">
              <strong>지능형 중복 회전 방지:</strong> (반복 배열 외 모드에서) 사용자가 이미 수동으로 방향을 맞춘 경우, 시스템은 추가적인 자동 회전을 수행하지 않습니다.
            </li>
            <li>
              <strong>실시간 방향 감지:</strong> [원본 정보 + 수동 회전] 결과값이 슬롯의 방향과 일치하면 자동 회전 기능은 대기 상태가 됩니다.
            </li>
            <li>
              <strong>기능 해제:</strong> 여전히 자동 기능이 불편하시다면 좌측 설정에서 '자동 회전 사용'을 직접 끄실 수 있습니다.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );

  const renderTrimBleedGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">사이즈 및 도련(Bleed) 설정</h3>
        <p className="mt-3 text-lg text-zinc-600 font-medium leading-relaxed">안전한 인쇄 및 재단을 필수적인 수치 설정입니다.</p>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Trim */}
        <div className="flex bg-white rounded-3xl shadow-sm border border-zinc-200 overflow-hidden hover:border-blue-200 transition-colors">
          <div className="bg-zinc-50 w-24 flex items-center justify-center border-r border-zinc-100">
            <Scissors className="text-blue-500" size={32} />
          </div>
          <div className="p-6 flex-1">
            <strong className="text-2xl font-bold text-zinc-900 block mb-2 tracking-tight">재단 사이즈 (Trim Size)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              실제로 잘라낼 완성품의 크기입니다. (예: A4 = 210x297mm)<br />
              이 크기를 기준으로 모든 파일이 시트 위에 계산되고 배치됩니다.
            </p>
          </div>
        </div>

        {/* Bleed */}
        <div className="flex bg-white rounded-3xl shadow-sm border border-zinc-200 overflow-hidden hover:border-red-200 transition-colors">
          <div className="bg-zinc-50 w-24 flex items-center justify-center border-r border-zinc-100">
            <Maximize2 className="text-red-500" size={32} />
          </div>
          <div className="p-6 flex-1">
            <strong className="text-2xl font-bold text-zinc-900 block mb-2 tracking-tight">도련 (Bleed)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              종이를 자를 때 흰 테두리가 남지 않도록 이미지를 바깥쪽으로 더 넓게 빼는 여유분 영역입니다. 통상적으로 3mm를 설정합니다.
            </p>
          </div>
        </div>

        {/* Full Bleed */}
        <div className="flex bg-purple-50 rounded-3xl shadow-sm border border-purple-200 overflow-hidden relative">
          <div className="absolute top-0 right-0 bg-purple-600 text-white text-xs font-bold px-3 py-1 rounded-bl-xl uppercase tracking-wider">무선제본 전용</div>
          <div className="w-24 flex items-center justify-center border-r border-purple-200/50">
            <Box className="text-purple-600" size={32} />
          </div>
          <div className="p-6 flex-1">
            <strong className="text-2xl font-bold text-purple-900 block mb-2 tracking-tight">풀블리드 (Full Bleed)</strong>
            <p className="text-lg text-purple-800/80 leading-relaxed font-medium">
              제본 시 풀이 묻는 안쪽 영역(등)을 비워내기 위해, 바깥 방향으로만 페이지를 강제로 밀착시키는 특수 기능입니다.
              안쪽이 하얗게 남아 제본이 튼튼해집니다.
            </p>
          </div>
        </div>

        {/* Marks */}
        <div className="flex bg-white rounded-3xl shadow-sm border border-zinc-200 overflow-hidden hover:border-zinc-300 transition-colors">
          <div className="bg-zinc-50 w-24 flex items-center justify-center border-r border-zinc-100">
            <Grid className="text-zinc-600" size={32} />
          </div>
          <div className="p-6 flex-1">
            <strong className="text-2xl font-bold text-zinc-900 block mb-2 tracking-tight">재단선 및 표시 (Marks)</strong>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">
              인쇄 후 작업자가 칼선(Crop Marks)의 위치를 알 수 있도록 안내선을 출력합니다. Offset 값으로 시작 위치를 정할 수 있습니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderPptGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">2P 상하배치 (PPT 모드)</h3>
        <p className="mt-3 text-lg text-zinc-600 font-medium leading-relaxed">PPT 슬라이드나 교재 제작 시, 한 페이지 안에 두 개의 원본을 상하로 배치합니다.</p>
      </div>

      {/* 2P Mode PDF Only Warning */}
      <div className="bg-red-50 border-2 border-red-200 p-6 rounded-3xl flex items-start space-x-4 shadow-sm animate-pulse">
        <div className="bg-red-100 p-3 rounded-2xl shrink-0 mt-1">
          <AlertTriangle size={36} className="text-red-600" />
        </div>
        <div>
          <h4 className="text-2xl font-black text-red-700 mb-2 tracking-tight">PDF 파일 전용 기능입니다!</h4>
          <p className="text-lg text-red-600/90 font-bold leading-relaxed">
            이 기능은 PDF 파일의 자체 페이지 구조를 기반으로 작동합니다.<br />
            이미지 파일이나 기타 포맷에서는 작동하지 않으니, 반드시 PDF 파일을 불러와주세요.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
        <div className="bg-white border border-zinc-200 p-6 rounded-3xl shadow-sm hover:border-orange-200 transition-colors">
          <h4 className="font-bold text-orange-600 tracking-tight text-xl mb-4 border-b border-orange-100 pb-3 flex items-center gap-2">
            <Settings2 size={20} /> 주요 설정 항목
          </h4>
          <ul className="space-y-4 text-zinc-700 font-medium">
            <li className="flex gap-3">
              <span className="bg-orange-100 text-orange-600 shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">1</span>
              <div><strong className="text-zinc-900 block">슬라이드 너비</strong>배치될 개별 슬라이드의 가로 길이를 설정합니다. (비율 자동 유지)</div>
            </li>
            <li className="flex gap-3">
              <span className="bg-orange-100 text-orange-600 shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">2</span>
              <div><strong className="text-zinc-900 block">상하 간격 (Gap)</strong>두 슬라이드 사이의 여백을 정밀하게 조절합니다.</div>
            </li>
            <li className="flex gap-3">
              <span className="bg-orange-100 text-orange-600 shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">3</span>
              <div><strong className="text-zinc-900 block">여백 이동</strong>슬라이드 내용 전체를 위/아래로 밀어서 제본 여백을 확보합니다.</div>
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          {/* [NEW] 페이지 번호 호환 안내 */}
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-3xl flex items-start space-x-4 shadow-sm flex-1">
            <div className="bg-emerald-500 text-white p-3 rounded-2xl shadow-sm shrink-0"><Check size={28} /></div>
            <div>
              <h4 className="text-emerald-900 font-bold text-xl mb-1 tracking-tight">꿀팁: 가변 페이지 번호</h4>
              <p className="text-emerald-800/80 font-medium leading-relaxed mt-2 text-lg">
                상단의 <strong>'페이지 번호'</strong> 기능과 함께 사용하여 각 2P 슬라이드 하단에 번호를 자동으로 매길 수 있습니다.
              </p>
            </div>
          </div>

          <div className="p-6 bg-zinc-50 border border-zinc-200 rounded-3xl flex items-start space-x-4 shadow-sm">
            <div className="bg-zinc-200 text-zinc-600 p-3 rounded-2xl shadow-sm shrink-0"><Box size={24} /></div>
            <div>
              <h4 className="text-zinc-900 font-bold text-lg mb-1 tracking-tight">테두리 표시</h4>
              <p className="text-zinc-600 font-medium text-sm leading-relaxed">
                구분이 모호한 슬라이드 외곽에 얇은 검은색 테두리를 그립니다.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderExportGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">PDF 내보내기 옵션</h3>
        <p className="mt-3 text-lg text-zinc-600 font-medium leading-relaxed">최종 결과물을 저장할 때 원하는 품질과 용량을 선택할 수 있습니다.</p>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {/* Export Option 1 */}
        <div className="flex items-start p-6 border border-emerald-100 rounded-3xl group hover:bg-emerald-50 hover:border-emerald-200 transition-all bg-white shadow-sm hover:shadow-md cursor-pointer">
          <div className="bg-emerald-50 p-4 rounded-2xl mr-6 group-hover:bg-emerald-100 transition-colors">
            <ShieldCheck className="text-emerald-600" size={36} />
          </div>
          <div className="pt-1">
            <h4 className="font-bold text-zinc-900 text-2xl mb-2 tracking-tight">원본 유지 <span className="text-sm bg-emerald-100 text-emerald-800 px-2 py-1 rounded-lg ml-2 align-middle">권장 옵션</span></h4>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">이미지 해상도나 벡터 속성을 전혀 건드리지 않고 원본 품질 그대로 내보냅니다.<br />가장 선명하고 안전한 최고 품질의 결과물을 보장합니다.</p>
          </div>
        </div>

        {/* Export Option 2 */}
        <div className="flex items-start p-6 border border-blue-100 rounded-3xl group hover:bg-blue-50 hover:border-blue-200 transition-all bg-white shadow-sm hover:shadow-md cursor-pointer">
          <div className="bg-blue-50 p-4 rounded-2xl mr-6 group-hover:bg-blue-100 transition-colors">
            <Printer className="text-blue-600" size={36} />
          </div>
          <div className="pt-1">
            <h4 className="font-bold text-zinc-900 text-2xl mb-2 tracking-tight">표준 인쇄 상태 최적화 (300 DPI)</h4>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">불필요하게 용량이 큰 고해상도 이미지를 인쇄 표준인 <strong>300 DPI</strong>로 압축하여 파일 용량을 최적화합니다.<br />육안상 인쇄 품질은 거의 동일하게 유지됩니다.</p>
          </div>
        </div>

        {/* Export Option 3 */}
        <div className="flex items-start p-6 border border-amber-100 rounded-3xl group hover:bg-amber-50 hover:border-amber-200 transition-all bg-white shadow-sm hover:shadow-md cursor-pointer">
          <div className="bg-amber-50 p-4 rounded-2xl mr-6 group-hover:bg-amber-100 transition-colors">
            <Zap className="text-amber-600" size={36} />
          </div>
          <div className="pt-1">
            <h4 className="font-bold text-zinc-900 text-2xl mb-2 tracking-tight">저용량 웹/검토용 (150 DPI + 워터마크)</h4>
            <p className="text-lg text-zinc-600 leading-relaxed font-medium">이미지 화질을 대폭 낮추고 보안용 워터마크를 자동으로 삽입하여 용량을 최소화합니다.<br />고객 전송용 시안 확인 목적으로만 적합합니다.</p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderLicenseGuide = () => {
    const handleCopyAccount = () => {
      navigator.clipboard.writeText("3333-35-8219913");
      alert("계좌번호가 클립보드에 복사되었습니다.");
    };

    return (
      <div className="space-y-6 text-zinc-800 h-full flex flex-col pb-8">
        <div className="border-b pb-5">
          <h3 className="text-3xl font-bold text-zinc-900 tracking-tight">정품 인증 안내</h3>
          <p className="mt-3 text-lg leading-relaxed font-medium text-zinc-600">
            EzImpo 체험판에서는 PDF 추출 시 워터마크가 삽입됩니다. 정식 라이선스를 구매하여 기기 인증 시 모든 제한이 해제됩니다.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 1. Request Method */}
          <div className="bg-white p-6 rounded-3xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow group flex flex-col">
            <div className="flex items-center gap-3 mb-5 border-b border-blue-50 pb-4">
              <div className="bg-blue-50 p-3 rounded-2xl group-hover:bg-blue-100 transition-colors"><CreditCard size={24} className="text-blue-600" /></div>
              <strong className="text-2xl text-zinc-900 font-bold tracking-tight">구매 요청 방법</strong>
            </div>
            <ol className="list-decimal list-inside space-y-3 text-zinc-600 font-medium text-lg leading-relaxed mb-4">
              <li>상단 <strong className="text-red-500 bg-red-50 px-2 py-0.5 rounded-md border border-red-100">'체험판'</strong> 버튼 클릭</li>
              <li><strong className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100">[구매 요청]</strong> 탭 선택</li>
              <li>업체명, 입금자명, 연락처 입력</li>
              <li>'구매 요청 전송하기' 버튼 클릭</li>
            </ol>
            <div className="mt-auto bg-blue-50 border border-blue-100 p-4 rounded-xl flex items-center justify-center gap-2 text-blue-800 font-bold">
              <CheckCircle2 size={20} /> 입금 확인 후 즉시 키 발송!
            </div>
          </div>

          {/* 2. Authentication Method */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-100 shadow-sm hover:shadow-md transition-shadow group flex flex-col">
            <div className="flex items-center gap-3 mb-5 border-b border-emerald-50 pb-4">
              <div className="bg-emerald-50 p-3 rounded-2xl group-hover:bg-emerald-100 transition-colors"><Key size={24} className="text-emerald-600" /></div>
              <strong className="text-2xl text-zinc-900 font-bold tracking-tight">라이선스 등록 방법</strong>
            </div>
            <ol className="list-decimal list-inside space-y-3 text-zinc-600 font-medium text-lg leading-relaxed">
              <li>발급받은 <strong>라이선스 키</strong> 준비</li>
              <li>상단 <strong className="text-red-500 bg-red-50 px-2 py-0.5 rounded-md border border-red-100">'체험판'</strong> 버튼 클릭</li>
              <li><strong className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">[정품 인증]</strong> 탭에 정보 입력
                <ul className="list-none pl-7 text-sm text-zinc-500 font-normal mt-2 space-y-1">
                  <li>• 발급받은 영문/숫자 혼합 키</li>
                  <li>• 기기 이동용 PIN 번호(숫자 4자리)</li>
                </ul>
              </li>
              <li>'라이선스 정품 인증' 버튼 클릭</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-auto pt-6">
          <div className="bg-zinc-950 p-8 rounded-3xl border border-zinc-800 text-center shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl -mr-10 -mt-10"></div>
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-500/10 rounded-full blur-3xl -ml-10 -mb-10"></div>

            <h4 className="text-xl font-black text-white mb-6 tracking-tight flex items-center justify-center gap-2 relative z-10">
              <span className="text-blue-400">에이에스컴 종합몰</span> 공식 개발팀
            </h4>

            <button onClick={handleCopyAccount} className="relative z-10 w-full max-w-md mx-auto bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 rounded-2xl p-4 mb-6 transition-all group flex flex-col items-center shadow-inner cursor-pointer">
              <div className="flex items-center justify-center space-x-3 mb-2">
                <span className="text-lg font-black text-yellow-400 tracking-wider">카카오뱅크 3333-35-8219913</span>
                <Copy size={18} className="text-zinc-500 group-hover:text-yellow-400 transition-colors" />
              </div>
              <div className="text-xs text-zinc-400 bg-zinc-800/50 px-3 py-1 rounded-full border border-zinc-700/50">
                개발 환경 제한스캔: 개발 중일 때만 백도어 자동 스캔합니다.
              </div>
            </button>

            <div className="relative z-10 flex justify-center items-center space-x-6 text-zinc-300 font-medium text-base">
              <div className="flex items-center hover:text-white transition-colors"><Phone size={18} className="mr-2 text-blue-400" />010-6767-4580</div>
              <div className="w-px h-4 bg-zinc-700"></div>
              <div className="flex items-center hover:text-white transition-colors"><Mail size={18} className="mr-2 text-purple-400" />asmail77@naver.com</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTextEditorGuide = () => (
    <div className="space-y-10 text-zinc-800 pb-12">
      <div className="border-b-2 border-emerald-100 pb-6">
        <h3 className="text-4xl font-black text-zinc-900 flex items-center tracking-tighter">
          <Type className="mr-4 text-emerald-500" size={40} /> 텍스트 편집 완벽 가이드
        </h3>
        <p className="mt-4 text-xl text-zinc-600 font-bold leading-relaxed">
          원본 파일의 수정 없이 그 위에 자유롭게 글자를 배치하고 디자인할 수 있습니다.
        </p>
      </div>

      <div className="space-y-10">
        {/* Step 1: Sidebar Activation */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <span className="bg-emerald-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black text-lg shadow-lg">1</span>
            <h4 className="text-2xl font-black text-zinc-900">도구 활성화 및 박스 생성</h4>
          </div>
          <div className="bg-white border-2 border-zinc-100 rounded-3xl p-8 shadow-sm">
            <p className="text-lg leading-relaxed text-zinc-700 font-medium">
              좌측 메뉴 바에서 <strong>[텍스트 관리]</strong> 아이콘을 누르면 상세 설정이 열립니다.<br/>
              여기서 <span className="text-emerald-600 font-black">[+ 텍스트 추가]</span> 버튼을 클릭하면 화면 정중앙에 기본 문구가 담긴 박스가 생성됩니다.
            </p>
          </div>
        </section>

        {/* Step 2: Editor Interaction */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <span className="bg-emerald-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black text-lg shadow-lg">2</span>
            <h4 className="text-2xl font-black text-zinc-900">플로팅 속성 편집기 활용</h4>
          </div>
          <div className="bg-indigo-50 border-2 border-indigo-100 rounded-3xl p-8 shadow-sm">
            <p className="text-lg leading-relaxed text-indigo-900 font-medium mb-4">
              생성된 텍스트 박스를 <strong>클릭(선택)</strong>하세요. 화면 상단에 독립적인 편집 도구가 나타납니다.
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[15px] font-bold">
              <li className="flex items-center gap-2 text-indigo-700 bg-white p-3 rounded-xl border border-indigo-100 italic">
                <Check size={16} /> 폰트: 시스템 및 사용자 추가 폰트 실시간 적용
              </li>
              <li className="flex items-center gap-2 text-indigo-700 bg-white p-3 rounded-xl border border-indigo-100 italic">
                <Check size={16} /> 크기: 0.1pt 단위로 정밀한 크기 조절
              </li>
              <li className="flex items-center gap-2 text-indigo-700 bg-white p-3 rounded-xl border border-indigo-100 italic">
                <Check size={16} /> 색상: 스포이드 도구 및 HEX 코드로 색상 지정
              </li>
              <li className="flex items-center gap-2 text-indigo-700 bg-white p-3 rounded-xl border border-indigo-100 italic">
                <Check size={16} /> 장평: 글자 가로폭을 압축/확장 (% 단위)
              </li>
            </ul>
          </div>
        </section>

        {/* Step 3: Snapping */}
        <section>
          <div className="flex items-center gap-3 mb-4">
            <span className="bg-emerald-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-black text-lg shadow-lg">3</span>
            <h4 className="text-2xl font-black text-zinc-900">지능형 자석 스냅 정렬</h4>
          </div>
          <div className="bg-zinc-50 border-2 border-zinc-100 rounded-3xl p-8 shadow-sm">
            <p className="text-lg leading-relaxed text-zinc-700 font-medium">
              텍스트를 드래그하여 이동할 때, <strong>210mm 표지(앞면/뒷면)의 정중앙</strong>에 정렬되도록 자동으로 가이드 라인이 나타납니다. 
              정가운데 맞추기가 훨씬 수월해졌습니다.
            </p>
          </div>
        </section>

        {/* Pro Tip */}
        <div className="bg-amber-50 border-4 border-dashed border-amber-200 rounded-3xl p-8 flex items-start gap-6">
          <Sparkles className="text-amber-500 shrink-0" size={48} />
          <div>
            <h4 className="text-2xl font-black text-amber-900 mb-2">실무 꿀팁: 장평(Horizontal Scale) 활용</h4>
            <p className="text-lg text-amber-800 leading-relaxed font-bold">
              글자가 지정된 영역 밖으로 튀어 나갈 때, 폰트 크기를 줄이는 대신 <strong>장평을 80%~95%</strong>로 조정해 보세요. 
              가시성을 유지하면서 정해진 공간 안에 깔끔하게 문구를 담을 수 있습니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderBlankPageGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900 flex items-center"><FilePlus className="mr-3 text-pink-500" size={32} /> 앞, 뒤 면지 설정 방법</h3>
      <div className="bg-pink-50 border-2 border-pink-100 p-6 rounded-2xl">
        <p className="text-lg font-bold text-pink-700 mb-4 bg-white/50 p-2 rounded inline-block">※ 무선제본(Perfect Binding) 모드에서만 사용 가능합니다.</p>
        <ol className="list-decimal list-inside space-y-5 text-lg font-medium text-zinc-700">
          <li>
            상단 메뉴 바 우측의 <strong className="bg-pink-100 text-pink-700 px-2 py-1 rounded text-xl">앞,뒤 면지</strong> 버튼을 클릭하여 설정 패널을 엽니다.
          </li>
          <li>
            패널 상단의 스위치를 켜서 기능을 <strong className="text-xl">활성화(ON)</strong> 합니다.
          </li>
          <li>
            <strong>앞면지(Front)</strong> 항목에 추가할 장수(Sheet)를 입력합니다.
            <div className="pl-6 text-sm text-zinc-500 mt-2 font-bold bg-white/60 p-2 rounded">예: 양면 인쇄 시 '1장'을 입력하면 앞/뒤 총 2페이지 분량의 빈 종이가 맨 앞에 추가됩니다.</div>
          </li>
          <li>
            <strong>뒷면지(Back)</strong> 항목에 문서 맨 뒤에 추가할 장수를 입력합니다.
          </li>
          <li>
            설정 완료 후 미리보기 화면의 첫 페이지와 끝 페이지에 회색 빈 페이지(면지)가 추가되었는지 확인합니다.
          </li>
        </ol>
      </div>
    </div>
  );

  const renderNumberingGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900 flex items-center"><Hash className="mr-3 text-indigo-500" size={32} /> 가변 넘버링 설정 방법</h3>
      <div className="bg-indigo-50 border-2 border-indigo-100 p-6 rounded-2xl">
        <p className="text-lg font-bold text-indigo-700 mb-4 bg-white/50 p-2 rounded inline-block">※ {MODE_NAME_REPEAT} 모드에서만 사용 가능합니다.</p>
        <ol className="list-decimal list-inside space-y-5 text-lg font-medium text-zinc-700">
          <li>
            상단 메뉴 바의 <strong className="bg-indigo-100 text-indigo-700 px-2 py-1 rounded text-xl">넘버링</strong> 버튼을 클릭합니다.
          </li>
          <li>
            기능 스위치를 켜서 <strong className="text-xl">활성화(ON)</strong> 합니다.
          </li>
          <li>
            <strong>시작 번호</strong>와 <strong>종료 번호</strong>를 입력하여 인쇄할 번호의 범위를 지정합니다.
          </li>
          <li>
            필요에 따라 <strong>적재순(Cut & Stack)</strong>, <strong>역순</strong>, <strong>양면</strong> 옵션을 선택합니다.
          </li>
          <li>
            하단의 <strong>위치 탭 (#1, #2...)</strong>을 눌러 각 슬롯별 번호 위치를 조정합니다.
            <ul className="list-disc list-inside pl-6 mt-2 space-y-2 text-sm text-zinc-500 bg-white/60 p-3 rounded font-bold">
              <li>X, Y 좌표를 입력하여 위치 이동</li>
              <li>폰트 크기, 정렬(좌/중/우), 회전 설정</li>
            </ul>
          </li>
          <li>
            폰트 종류, 굵기(Bold), 색상(CMYK)을 선택하여 디자인을 완성합니다.
          </li>
          <li>
            미리보기 화면에 번호가 올바르게 표시되는지 확인합니다. (실제 인쇄 시 1~2mm 오차가 있을 수 있으니 테스트 권장)
          </li>
        </ol>
      </div>
    </div>
  );

  const renderPdfMergeGuide = () => (
    <div className="space-y-10 text-zinc-800 pb-12">
      <div className="border-b-2 border-blue-100 pb-6">
        <h3 className="text-4xl font-black text-zinc-900 flex items-center tracking-tighter">
          <Layers className="mr-4 text-blue-500" size={40} /> PDF 전문 유틸리티 가이드
        </h3>
        <p className="mt-4 text-xl text-zinc-600 font-bold leading-relaxed">
          별도의 외부 프로그램 없이도 PDF를 합치고, 나누고, 페이지를 자유롭게 편집할 수 있습니다.
        </p>
      </div>

      <div className="space-y-12">
        {/* 1. Combine */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-blue-600 text-white p-2 rounded-xl shadow-lg">
              <PlusSquare size={24} />
            </div>
            <h4 className="text-2xl font-black text-zinc-900">1. 합치기 (Combine)</h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border-2 border-zinc-100 rounded-3xl p-6 shadow-sm">
              <strong className="text-blue-600 text-lg block mb-2">단순 병합 / 역순 병합</strong>
              <p className="text-sm text-zinc-600 leading-relaxed font-medium">
                여러 개의 파일을 드래그한 순서대로 하나로 합치거나, 페이지 순서를 반대로 뒤집어 합칩니다.
              </p>
            </div>
            <div className="bg-purple-50 border-2 border-purple-100 rounded-3xl p-6 shadow-sm">
              <strong className="text-purple-700 text-lg block mb-2">교차 병합 (Interleave)</strong>
              <p className="text-sm text-purple-900 leading-relaxed font-medium">
                두 파일을 1-1, 2-2 순으로 교차하여 합칩니다. 단면 스캐너로 앞/뒷면을 따로 스캔했을 때 유용합니다.
              </p>
            </div>
            <div className="bg-indigo-50 border-2 border-indigo-100 rounded-3xl p-6 shadow-sm md:col-span-2">
              <strong className="text-indigo-700 text-lg block mb-2">2in1 레이아웃 (좌우/상하 합치기)</strong>
              <p className="text-sm text-indigo-900 leading-relaxed font-medium">
                합쳐지는 두 페이지를 한 장의 큰 페이지에 좌우 혹은 상하로 나란히 배치하여 저장합니다.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Split */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-orange-600 text-white p-2 rounded-xl shadow-lg">
              <Columns size={24} />
            </div>
            <h4 className="text-2xl font-black text-zinc-900">2. 나누기 (Split)</h4>
          </div>
          <div className="bg-orange-50 border-2 border-orange-100 rounded-3xl p-8 space-y-6">
            <div className="flex flex-col md:flex-row gap-6">
              <div className="flex-1">
                <strong className="text-orange-700 text-lg block mb-2">중앙 분할 (나누기)</strong>
                <p className="text-sm text-orange-900 leading-relaxed font-medium">
                  2in1으로 조판된 페이지를 정확히 절반으로 잘라 낱장 PDF로 만듭니다. 
                  <strong>중앙 중첩 도련</strong> 설정을 통해 잘린 경계면이 자연스럽게 이어지도록 보정할 수 있습니다.
                </p>
              </div>
              <div className="flex-1">
                <strong className="text-orange-700 text-lg block mb-2">중철 해체 (Saddle Stitch Split)</strong>
                <p className="text-sm text-orange-900 leading-relaxed font-medium">
                  중철 조판된 PDF(예: 8-1, 2-7 페이지)를 분석하여 원본의 1, 2, 3.. 순서대로 재구성하여 추출합니다.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Extract & Insert */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-lg">
              <Rows size={24} />
            </div>
            <h4 className="text-2xl font-black text-zinc-900">3. 추출 / 삭제 / 삽입</h4>
          </div>
          <div className="bg-zinc-50 border-2 border-zinc-100 rounded-3xl p-8">
            <ul className="space-y-6">
              <li className="flex items-start gap-4">
                <div className="bg-emerald-100 text-emerald-600 p-1.5 rounded-xl shrink-0 mt-1 shadow-sm"><Check size={18} /></div>
                <div>
                  <strong className="text-xl text-zinc-900 block mb-1">페이지 추출 (Keep) 및 삭제 (Delete) 분리</strong>
                  <p className="text-base text-zinc-600 font-medium leading-relaxed">
                    남길 페이지와 지울 페이지를 각각의 전용 창에서 관리할 수 있습니다. 
                    <span className="text-emerald-600 font-bold ml-1">쉼표(,)와 하이픈(-)</span>을 사용하여 범위를 지정하세요 (예: 1-5, 10).
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-4">
                <div className="bg-blue-100 text-blue-600 p-1.5 rounded-xl shrink-0 mt-1 shadow-sm"><PlusSquare size={18} /></div>
                <div>
                  <strong className="text-xl text-zinc-900 block mb-1">빈 페이지 삽입 위치 선택 (앞/뒤)</strong>
                  <p className="text-base text-zinc-600 font-medium leading-relaxed">
                    지정한 페이지의 <strong>'앞(Before)'</strong> 또는 <strong>'뒤(After)'</strong>에 빈 페이지를 즉시 삽입할 수 있는 스위치가 추가되었습니다.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-4">
                <div className="bg-amber-100 text-amber-600 p-1.5 rounded-xl shrink-0 mt-1 shadow-sm"><Zap size={18} /></div>
                <div>
                  <strong className="text-xl text-zinc-900 block mb-1">지능형 원본 페이지 인덱싱</strong>
                  <p className="text-base text-zinc-600 font-medium leading-relaxed italic">
                    "앞에서 삽입된 빈 페이지 때문에 페이지 번호가 밀려 계산이 힘드셨나요?" <br/>
                    이제 <strong>항상 원본 문서의 페이지 번호</strong>를 기준으로 동작합니다. 3, 4, 5라고 쓰면 순차적인 밀림 걱정 없이 원본의 3, 4, 5 위치에 각각 정확히 삽입됩니다.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </section>

        {/* 4. Transform */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-purple-600 text-white p-2 rounded-xl shadow-lg">
              <Maximize size={24} />
            </div>
            <h4 className="text-2xl font-black text-zinc-900">4. 문서 사이즈 및 여백 (Transform)</h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border-2 border-zinc-100 rounded-3xl p-6 shadow-sm">
              <strong className="text-purple-600 text-lg block mb-2">사이즈 재지정 및 비율 고정</strong>
              <p className="text-sm text-zinc-600 leading-relaxed font-medium">
                문서의 가로/세로 크기를 원하는 mm 단위로 강제 조정할 수 있습니다. 
                <span className="text-purple-600 font-bold ml-1">비율 고정</span> 스위치를 켜면 한쪽 수치만 바꿔도 비율에 맞춰 자동 계산됩니다.
              </p>
            </div>
            <div className="bg-amber-50 border-2 border-amber-100 rounded-3xl p-6 shadow-sm">
              <strong className="text-amber-700 text-lg block mb-2">정밀 여백 및 대칭 여백</strong>
              <p className="text-sm text-amber-900 leading-relaxed font-medium">
                상하좌우 여백을 개별적으로 설정하거나, 
                <strong>'안쪽/바깥쪽 대칭'</strong> 옵션을 통해 양면 인쇄 시 제본 영역을 고려한 여백을 자동으로 구성할 수 있습니다.
              </p>
            </div>
          </div>
        </section>

        {/* 5. Advanced Editing */}
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-red-600 text-white p-2 rounded-xl shadow-lg">
              <Zap size={24} />
            </div>
            <h4 className="text-2xl font-black text-zinc-900">5. 고급 편집 및 편의 기능</h4>
          </div>
          <div className="bg-zinc-50 border-2 border-zinc-100 rounded-3xl p-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="space-y-4">
                <h5 className="font-black text-zinc-900 flex items-center gap-2 italic">
                  <MousePointer2 size={18} className="text-blue-500" /> 강력한 우클릭 메뉴
                </h5>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  페이지 위에서 <strong>마우스 오른쪽 버튼</strong>을 누르세요. 
                  해당 페이지의 <span className="text-zinc-900 font-bold">상세 속성(사이즈, 회전값)</span>을 확인하거나 개별 회전/삭제가 가능합니다.
                </p>
              </div>
              <div className="space-y-4">
                <h5 className="font-black text-zinc-900 flex items-center gap-2 italic">
                  <Files size={18} className="text-emerald-500" /> 다중 파일 및 순서 관리
                </h5>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  상단의 <strong>'파일 매니저'</strong> 버튼을 통해 로드된 여러 파일의 목록을 확인하고, 
                  드래그하여 전체적인 병합 순서를 손쉽게 바꿀 수 있습니다.
                </p>
              </div>
              <div className="space-y-4">
                <h5 className="font-black text-zinc-900 flex items-center gap-2 italic">
                  <RotateCcw size={18} className="text-amber-500" /> 무한 되돌리기 (Undo)
                </h5>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  실수로 페이지를 지우거나 순서를 바꿨나요? 
                  <span className="bg-zinc-200 px-1.5 py-0.5 rounded text-zinc-800 font-bold mx-1">Ctrl + Z</span> 또는 상단 <strong>되돌리기</strong> 버튼으로 모든 작업을 복구할 수 있습니다.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Tips */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-blue-50 border-4 border-dashed border-blue-200 rounded-3xl p-8 flex items-start gap-6">
            <RefreshCw className="text-blue-500 shrink-0 mt-1" size={32} />
            <div>
              <h4 className="text-xl font-black text-blue-900 mb-2">미리보기 적용의 중요성</h4>
              <p className="text-base text-blue-800 leading-relaxed font-bold">
                사이즈나 여백, 분할 설정을 변경한 후에는 반드시 <strong>[수정사항 미리보기 적용]</strong> 버튼을 눌러야 
                실제 엔진 연산이 수행되어 화면에 반영됩니다.
              </p>
            </div>
          </div>
          <div className="bg-emerald-50 border-4 border-dashed border-emerald-200 rounded-3xl p-8 flex items-start gap-6">
            <Download className="text-emerald-500 shrink-0 mt-1" size={32} />
            <div>
              <h4 className="text-xl font-black text-emerald-900 mb-2">저장 후 앱으로 즉시 불러오기</h4>
              <p className="text-base text-emerald-800 leading-relaxed font-bold">
                편집 완료 후 <strong>[저장 후 결과 불러오기]</strong> 버튼을 누르면, 
                파일명 뒤에 수식어가 붙은 새 파일이 메인 화면에 즉시 로드됩니다.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderPageNumGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900 flex items-center"><FileDigit className="mr-3 text-emerald-500" size={32} /> 페이지 번호 설정 방법</h3>
      <div className="bg-emerald-50 border-2 border-emerald-100 p-6 rounded-2xl">
        <ol className="list-decimal list-inside space-y-5 text-lg font-medium text-zinc-700">
          <li>
            상단 메뉴 바의 <strong className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded text-xl">페이지 번호</strong> 버튼을 클릭합니다.
          </li>
          <li>
            기능 스위치를 켜서 <strong className="text-xl">활성화(ON)</strong> 합니다.
          </li>
          <li>
            <strong>번호 배치 앵커</strong>에서 원하는 위치(상단/하단, 좌측/중앙/우측/안쪽/바깥쪽)를 선택합니다.
          </li>
          <li>
            필요하다면 <strong>X 이동</strong>, <strong>Y 이동</strong> 값을 조절하여 미세한 위치를 잡습니다.
          </li>
          <li>
            <strong>서식(Format)</strong> 입력란에 <code className="text-emerald-700 bg-emerald-100 px-1 rounded mx-1">{'{page}'}</code> (현재페이지), <code className="text-emerald-700 bg-emerald-100 px-1 rounded mx-1">{'{total}'}</code> (전체페이지) 코드를 사용하여 형식을 지정합니다.
            <div className="pl-6 text-sm text-zinc-500 mt-2 font-bold bg-white/60 p-2 rounded">예: <code className="text-zinc-800">{'{page}'} / {'{total}'}</code> -&gt; "1 / 100"</div>
          </li>
          <li>
            특정 페이지에 번호를 인쇄하지 않으려면 <strong>제외 페이지</strong> 칸에 번호를 입력합니다. (예: 1, 3-5)
          </li>
          <li>
            미리보기에서 페이지 번호가 잘리지 않고 적절한 위치에 있는지 확인합니다.
          </li>
        </ol>
      </div>
    </div>
  );

  const renderMiscGuide = () => (
    <div className="space-y-6 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">기타 유용한 기능</h3>

      {/* Scale & Rotation */}
      <div className="bg-zinc-50 p-6 rounded-2xl border">
        <h4 className="font-bold text-xl mb-4 text-zinc-900 flex items-center">
          <Scale className="mr-3 text-purple-500" size={28} /> 원본 스케일 & 회전
        </h4>
        <p className="text-base mb-4">
          불러온 PDF 파일의 크기가 종이와 맞지 않거나, 방향을 돌려야 할 때 사용합니다.
        </p>
        <ul className="list-disc list-inside text-base space-y-2 text-zinc-700">
          <li><strong>W / H 입력:</strong> 원본의 크기를 강제로 조정합니다.</li>
          <li><strong>비율 고정 (체인 아이콘):</strong> 너비를 바꾸면 높이도 비율에 맞춰 자동 변경됩니다.</li>
          <li><strong>회전 (Rotate):</strong> 90도 단위로 원본 컨텐츠를 회전시킵니다.</li>
        </ul>
      </div>

      {/* Creep */}
      <div className="bg-zinc-50 p-6 rounded-2xl border">
        <h4 className="font-bold text-xl mb-4 text-zinc-900 flex items-center">
          <ArrowLeftRight className="mr-3 text-amber-500" size={28} /> 중철 밀림보정 (Creep)
        </h4>
        <p className="text-base mb-4">
          중철 제본 시, 종이 두께로 인해 안쪽 페이지가 바깥쪽으로 밀려나오는 현상을 보정합니다.
        </p>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-800 font-bold text-sm mb-4">
          ※ '중철 (Saddle Stitch)' 모드에서만 활성화됩니다.
        </div>
        <p className="text-base text-zinc-700 leading-relaxed">
          값을 입력하면 안쪽 페이지로 갈수록 컨텐츠를 안쪽(제본선 방향)으로 미세하게 이동시켜,
          재단 시 컨텐츠가 잘려나가는 것을 방지합니다.
        </p>
      </div>

      {/* Job Info (NEW) */}
      <div className="bg-zinc-50 p-6 rounded-2xl border">
        <h4 className="font-bold text-xl mb-4 text-zinc-900 flex items-center">
          <Info className="mr-3 text-emerald-500" size={28} /> 작업 정보 표시 (파일명 인쇄)
        </h4>
        <p className="text-base text-zinc-700 leading-relaxed">
          <strong>[표시 설정] &gt; [파일명 표시]</strong>를 체크하면, 인쇄물의 상단 여백 공간에 원본 파일명을 함께 인쇄합니다.
          <br /><span className="text-sm text-zinc-400 mt-2 block font-bold">* 상단 여백(도련 포함)이 최소 5mm 이상 확보되어야 정보가 정상적으로 표시됩니다.</span>
        </p>
      </div>

      {/* Gutter (NEW) */}
      <div className="bg-zinc-50 p-6 rounded-2xl border">
        <h4 className="font-bold text-xl mb-4 text-zinc-900 flex items-center">
          <ArrowLeftRight className="mr-3 text-cyan-500" size={28} /> 제본 및 판형 여백 (Gutter)
        </h4>
        <p className="text-base mb-4">
          제본 방식과 인쇄물 배치에 따라 필요한 여백을 설정합니다. 크게 두 가지 종류가 있습니다.
        </p>
        <ul className="list-disc list-inside text-base space-y-3 text-zinc-700">
          <li>
            <strong>제본 여백 (Binding Gutter):</strong> '재단 및 도련' 섹션에서 설정합니다.
            무선 제본이나 중철 시, 책의 안쪽(제본되는 부분)에 추가 공간을 확보하여 내용이 잘려 보이지 않게 합니다.
          </li>
          <li>
            <strong>판형 사이 여백 (Gutter H/V):</strong> '판형 구성 및 여백' 섹션에서 설정합니다.
            한 장의 큰 종이에 여러 페이지를 배열할 때, 각 페이지(재단 영역) 사이의 간격을 조절합니다.
          </li>
        </ul>
      </div>
    </div>
  );

  const renderSystemStatus = () => (
    <div className="space-y-6 text-zinc-800 relative">
      <h3 className="text-xl font-bold border-b pb-2 text-zinc-900">시스템 리소스 상태</h3>

      <div className="grid grid-cols-2 gap-4">
        <div className="border rounded-xl p-4 bg-zinc-50">
          <h4 className="font-bold mb-3 flex items-center"><Binary className="mr-2" size={16} />웹 엔진 (WASM)</h4>
          <ul className="space-y-2 text-xs">
            {RUNTIME_LIBS.map(lib => (
              <li key={lib.id} className="flex justify-between items-center">
                <span>{lib.name}</span>
                {libStatus[lib.id]
                  ? <span className="text-green-600 font-bold flex items-center"><Check size={12} className="mr-1" />설치됨</span>
                  : <span className="text-red-500 font-bold">미설치</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="border rounded-xl p-4 bg-zinc-50">
          <h4 className="font-bold mb-3 flex items-center"><Cpu className="mr-2" size={16} />네이티브 엔진 (Electron)</h4>
          <ul className="space-y-2 text-xs">
            {[...NATIVE_FILES, ...EZ_FILES].map(nf => (
              <li key={nf.id} className="flex justify-between items-center">
                <span>{nf.name}</span>
                {nativeStatus[nf.id] || ezStatus[nf.id]
                  ? <span className="text-green-600 font-bold flex items-center"><Check size={12} className="mr-1" />준비됨</span>
                  : <span className="text-red-500 font-bold">없음</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border rounded-xl p-4 bg-zinc-50">
        <h4 className="font-bold mb-3 flex items-center"><Type className="mr-2" size={16} />폰트 시스템</h4>
        <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs">
          {PROFESSIONAL_FONTS.map(font => (
            <div key={font.id} className="flex justify-between items-center py-1 border-b border-zinc-200 last:border-0">
              <span className="font-medium text-zinc-700">{font.name}</span>
              <div className="flex space-x-3">
                <span className={fontStatus[font.id]?.regular ? "text-green-600 font-bold" : "text-zinc-400"}>R</span>
                <span className={fontStatus[font.id]?.bold ? "text-green-600 font-bold" : "text-zinc-400"}>B</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 pt-2 relative">
        <div className="flex items-center space-x-2">
          <h4 className="font-bold text-sm">리소스 관리 도구</h4>
          {isSystemUnlocked ? (
            <span className="flex items-center text-[10px] text-green-600 font-bold bg-green-100 px-2 py-0.5 rounded-full">
              <Unlock size={10} className="mr-1" />잠금 해제됨
            </span>
          ) : (
            <span className="flex items-center text-[10px] text-zinc-500 font-bold bg-zinc-200 px-2 py-0.5 rounded-full">
              <Lock size={10} className="mr-1" />관리자 권한 필요
            </span>
          )}
        </div>

        {isUploading && (
          <div className="bg-blue-50 text-blue-700 p-3 rounded-lg text-xs font-mono mb-2 border border-blue-100 flex items-center">
            <Loader2 size={14} className="animate-spin mr-2" />
            {uploadLog}
          </div>
        )}
        {!isUploading && isFinished && (
          <div className="bg-green-50 text-green-700 p-3 rounded-lg text-xs font-mono mb-2 border border-green-100 flex items-center">
            <Check size={14} className="mr-2" />
            {uploadLog}
          </div>
        )}

        <div className="flex space-x-2">
          <button
            onClick={(e) => { if (!checkPermission(e)) return; handleAutoScan(); }}
            disabled={!!isUploading}
            className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <Search size={14} />
            <span>자동 스캔 (Public 폴더)</span>
          </button>

          <label
            className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-lg shadow-blue-900/20 active:scale-95"
            onClick={(e) => { if (!checkPermission(e)) e.preventDefault(); }}
          >
            <FolderInput size={14} />
            <span>폴더 직접 선택...</span>
            <input
              type="file"
              // @ts-ignore
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={handleFolderSelect}
              ref={folderInputRef}
            />
          </label>
        </div>

        <div className="flex space-x-2">
          <button
            onClick={toggleHotFolder}
            className={`flex-1 py-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-2 border shadow-lg ${hotFolderPath
              ? 'bg-amber-900/50 hover:bg-amber-800 text-amber-300 border-amber-600/50 shadow-amber-900/20'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700 hover:border-amber-500/50 hover:text-amber-200'
              }`}
          >
            <FolderSync size={14} className={hotFolderPath ? 'animate-spin-slow' : ''} />
            <div className="flex flex-col items-center">
              <span>{hotFolderPath ? '핫폴더 작동 중 (중지)' : '핫폴더 감시 켜기...'}</span>
              {hotFolderPath && <span className="text-[9px] text-amber-500 max-w-[120px] truncate">{hotFolderPath}</span>}
            </div>
          </button>
        </div>

        <div className="flex space-x-2">
          <button
            onClick={() => handleTestEngine('EzImpoEngine.exe')}
            className="flex-1 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-bold border border-zinc-300 transition-all"
          >
            엔진 테스트 (EzImpo)
          </button>
          <button
            onClick={handleDBReset}
            className="flex-1 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-bold border border-red-200 transition-all"
          >
            DB 초기화 (긴급 복구)
          </button>
        </div>
      </div>
    </div>
  );

  const renderHistoryGuide = () => {
    const historyData = [
      {
        version: 'v3.7.2',
        date: '2026-05-17',
        title: '전체 시스템 버전 표기 통합 및 3.7.2 릴리즈',
        highlights: [
          { title: '시스템 버전 일괄 업데이트', content: 'UI, 메인 프로세스, 라이선스 매니저, 그리고 코어 모듈을 포함한 전체 에코시스템 버전을 3.7.2로 상향하여 연동 안정성을 극대화했습니다.' },
          { title: 'PDF 엔진 회전 정합성 보장', content: '300DPI 래스터화 및 고해상도 PDF 내보내기 시 미리보기 방향과 최종 출력물 간의 1:1 회전 일치를 견고하게 다듬었습니다.' },
          { title: '라이선스 팩토리 무결성 개선', content: '보안 기기 이전 및 기기 이전 비콘 전송 시의 신규/구형 기기 식별 데이터 무결성을 보강했습니다.' }
        ],
        isLatest: true
      },
      {
        version: 'v3.7.1',
        date: '2026-05-15',
        title: '대용량 PDF 로직 안정화 및 UI 임계값 최적화',
        highlights: [
          { title: '대용량 PDF 복구 체인 구축', content: '구조적으로 손상되거나 700페이지 이상의 대규모 문서를 안전하게 로드하기 위해 3단계 자동 복구 파이프라인을 도입했습니다.' },
          { title: '재단 사이즈 경고 수치 완화', content: '사용자의 의도적인 조절을 존중하기 위해 재단 사이즈 경고 기준을 6mm(양쪽 3mm)로 상향하여 불필요한 알림을 줄였습니다.' },
          { title: 'JSON 데이터 처리 오류 해결', content: '대용량 파일 분석 보고서 생성 시 발생하던 파싱 에러를 수정하여 프리플라이트 보고서의 무결성을 확보했습니다.' },
          { title: '시스템 청소 및 최적화', content: '프로그램 내부에 누적된 임시 파일 및 테스트 데이터를 정리하여 실행 환경을 쾌적하게 개선했습니다.' }
        ],
        isLatest: false
      },
      {
        version: 'v3.7.0',
        date: '2026-05-11',
        title: '최종 안정화 및 PDF 암호화 문서 대응 강화',
        highlights: [
          { title: 'PDF 암호화 문서 완벽 지원', content: '암호가 걸린 PDF를 불러올 때 즉시 비밀번호 입력을 요청하며, 올바른 암호 입력 시 자동으로 잠금을 해제하여 조판 작업을 계속할 수 있도록 개선했습니다.' },
          { title: '네이티브 엔진 구동 무결성 강화', content: '백신 오탐지로 인해 엔진 파일이 손상되거나 삭제된 경우를 정밀하게 감지하고 자가 치유(Self-Healing)하는 로직을 고도화했습니다.' },
          { title: '대용량 파일 렌더링 성능 최적화', content: '300dpi 고해상도 및 대용량 문서 내보내기 시 타임아웃 문제를 해결하고 메모리 사용량을 최적화했습니다.' },
          { title: 'UI/UX 구문 오류 전수 수정', content: '프로그램 전반의 구문 에러를 해결하고 프리플라이트 보고서의 시인성을 개선하여 안정성을 확보했습니다.' }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.9',
        date: '2026-05-06',
        title: '유틸리티 창 해상도 최적화 및 미리보기 정합성 개선',
        highlights: [
          { title: '실행 파일 누락 방어 로직 (Received null 에러 해결)', content: "백신 등에 의해 필수 엔진(qpdf, EzImpoEngine)이 차단/삭제된 경우를 감지하여 사용자에게 명확한 조치 방법을 안내합니다." },
          { title: '해상도 대응형 유틸리티 창 중앙 정렬', content: "다양한 모니터 환경에서 유틸리티 창이 항상 정중앙에 위치하며, 화면 크기에 맞춰 창 크기가 자동 조절되도록 개선했습니다." },
          { title: 'PDF 유틸리티 첫 미리보기 방향 오류 수정', content: "첫 번째 '미리보기 적용' 시 용지 방향이 세로로 틀어지던 버그를 해결하고 원본 규격을 완벽히 유지합니다." },
          { title: 'UI 설정 값 영속성 및 위치 고정', content: "미리보기 적용 후에도 사용자 설정값이 초기화되지 않으며, 창이 헤드를 가리지 않도록 위치 계산 로직을 최적화했습니다." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.8',
        date: '2026-05-04',
        title: 'PDF 진단 로직 최적화 및 시스템 안정화 (Final Stable)',
        highlights: [
          { title: 'PDF 구조 결함 오지방(False-Positive) 완화', content: "단순 구조 경고와 실제 물리적 결함(회전/오프셋)을 분리하여 메인 엔진에서의 불필요한 변환 유도를 최소화했습니다." },
          { title: '메인 엔진 로딩 안정성 강화', content: "PDF 분석 단계에서 발생하던 파일 참조 오류(ENOENT)를 해결하여 대용량 파일 불러오기 안정성을 확보했습니다." },
          { title: '업데이트 시스템 최적화 및 중복 방지', content: "GitHub 자동 업데이트와 구버전용 안내 시스템을 이원화하여 사용자 혼선을 방지했습니다." },
          { title: '유틸리티 정규화(Normalization) 정밀도 유지', content: "PDF 유틸리티 모드에서는 편집의 완벽성을 위해 사소한 경고도 놓치지 않는 엄격한 진단 기준을 유지합니다." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.5',
        date: '2026-04-14',
        title: 'PDF 유틸리티 안정화 및 라이선스 보안 고도화 통합 업데이트',
        highlights: [
          // 기존 04-07 작업 내역
          { title: '파일 로딩 방식 개선 (저장 후 로딩)', content: "대용량 파일 핸들링 안정성을 위해 '직접 로드' 방식을 '저장 후 로드' 방식으로 개선했습니다." },
          { title: '중철 해체(Saddle Stitch Split) 정밀 로직', content: "중중 도련(Center Bleed) 보정 기능 추가 및 출력 정합성을 정밀하게 교정했습니다." },
          { title: '파일 로딩 UI/UX 자동화', content: "로딩 성공 시 모달 자동 닫기 및 엔진 경로 동기화 로직을 최적화했습니다." },
          { title: '내보내기 엔진 및 병합 로직 안정화', content: "PDF 병합 시 구문 오류 수정 및 프론트엔드-엔진 간 데이터 정합성을 강화했습니다." },
          // 오늘(04-14) 추가 작업 내역
          { title: '✨ 라이선스 기기 이전(Migration) 시스템 도입', content: "7일 쿨다운 정책 및 PIN 번호 본인 인증을 통한 PC 이동 보안 시스템을 구축했습니다." },
          { title: '🛡️ 보안 아키텍처 전면 개편 (Security Hardening)', content: "webSecurity 활성화 및 ezimpo-file:// 전용 프로토콜 적용으로 데이터 보안성을 극대화했습니다." },
          { title: '🔄 기존 사용자 라이선스 자동 마이그레이션', content: "업데이트 시 기존 인증 정보가 소실되지 않도록 지능형 경로 추적 및 구형 HWID 호환 로직을 탑재했습니다." },
          { title: '💬 에러 안내 정교화 및 UI 개선', content: "기기 이동 제한 시 남은 쿨다운 일수를 실시간으로 안내하며, 라이선스 수동 해제 능을 추가했습니다." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.4',
        date: '2026-04-01',
        title: 'C# 엔진 최적화 및 작업 모드(반복 배열) 대기능 개선',
        highlights: [
          { title: 'C# 엔진 이중 회전(Double-Rotation) 버그 완벽 해결', content: "일부 PDF 파일 내부에 숨겨진 회전 메타데이터를 엔진이 중복으로 해석하여 이미지가 돌아가거나 작게 출력되던 현상을 완전히 해결했습니다. 이제 원본 PDF의 시각적 형태 그대로 100% 정합성을 보장하는 고품질 결과물을 생성합니다." },
          { title: '[작업 모드] 일반 반복 배열 페이지 출력 제한 해제', content: "기본값이었던 '현재 보이는 시트만 내보내기' 제한을 삭제했습니다. 이제 일반 반복 배열(Step & Repeat) 모드에서도 무선제본이나 중철처럼 원본 PDF의 모든 페이지(수백 페이지 대량 작업 포함)를 자동으로 끝까지 조판하여 한 번에 PDF로 추출할 수 있습니다." },
          { title: '[작업 모드] 지능형 기본 간격(5mm) 자동 설정', content: "사용자 편의를 위해 '일반 반복 배열' 모드를 선택하는 즉시 판형 사이의 상하 및 좌우 간격(Gutter)이 자동으로 5mm로 세팅됩니다. 명함이나 전단지 작업 시 일일이 수치를 입력할 필요 없이 곧바로 최적화된 배열을 시작할 수 있습니다." },
          { title: '내보내기 엔진 통신 로직 동기화 및 안정화', content: "프론트엔드의 레이아웃 계산 데이터와 백엔드 엔진의 렌더링 파라미터를 정밀하게 일치시켜, 복잡한 회전이나 스케일이 적용된 작업물에서도 오차 없는 결과물을 보장합니다." },
          { title: '전체 시스템 버전 및 정보 일괄 업그레이드 (v3.6.4)', content: "프로그램 전반의 라이선스 체크, 버전 검증 로직 및 사용자 인터페이스의 모든 표기 정보를 최신 규격인 v3.6.4로 업그레이드 완료하였습니다." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.3',
        date: '2026-03-23',
        title: '키워드 시스템 고도화 및 내보내기 안정화',
        highlights: [
          { title: '이미지 파일(JPG, PNG) 지원', content: "PDF뿐만 아니라 JPG, PNG 등 일반 이미지 파일도 조판 작업에 직접 불러올 수 있도록 지원 범위를 확대했습니다." },
          { title: '스마트 세팅 키워드 관리 기능 강화', content: "키워드 저장 시 중복 확인 팝업 추가 및 다중 키워드 조합(예: A4_명함)을 통한 자동 설정 최적화." },
          { title: '사용설명서 구조 개편', content: "스마트 세팅 가이드를 [사용자 설정] 섹션으로 이동하고, AI 학습 상태(준비 중)를 명확히 표기했습니다." },
          { title: 'UI 용어 직관화', content: "프로그램 전반의 '공페이지' 명칭을 '빈페이지'로 일괄 변경하여 사용자 혼선을 방지했습니다." },
          { title: 'PDF 무음 자동 정규화', content: "로드 시 회전 메타데이터를 즉시 0도로 교정하여 이중 회전 문제를 원천적으로 해결했습니다." },
          { title: '2P 테두리 계산 로직 수정', content: "PPT 상하배치 모드에서 가이드 테두리가 어긋나게 출력되던 버그를 수정했습니다." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.2',
        date: '2026-03-19',
        title: '자석 스냅 & 텍스트 편집 고도화 업데이트',
        highlights: [
          { title: '자석 스냅 (Magnetic Snapping) 기능 도입', content: "표지(210mm 기준 앞/뒷면) 중심축에 맞춰 객체를 정렬할 수 있는 지능형 스냅 가이드 추가." },
          { title: '임의 텍스트 추가 및 편집 기능 신설', content: "조판 화면에 사용자가 직접 텍스트 박스를 생성하고 문구를 배치하는 기능 추가." },
          { title: '전용 플로팅 속성 편집 도구 제공', content: "선택된 텍스트의 폰트, 크기, 색상, 정렬, 장평(가로 비율)을 즉시 수정 가능." },
          { title: '폰트 관리 UI 및 UX 전면 개편', content: "시스템 폰트 폴더 직접 연결 및 드래그 앤 드롭 안내 강화로 편의성 향상." },
          { title: '조판 엔진 회전 정밀 로직 완성', content: "무선제본/낱장적재 등 각 모드별 180도 미러링 머리방향 오차 완벽 해결." },
          { title: '지능형 자동 회전(Auto-Rotation) 고도화', content: "수동 회전 설정을 감지하여 방향이 일치할 경우 자동 회전을 생략함으로써 '중복 회전' 문제를 근본적으로 해결." }
        ],
        isLatest: false
      },
      {
        version: 'v3.6.1',
        date: '2026-03-11',
        title: '지능형 스마트 세팅 & 자동 Creep 보정 업데이트',
        highlights: [
          { title: '✨ 스마트 세팅(학습형) 지능형 엔진 고도화', content: "파일명 키워드('전단', '티켓', '봉투' 등) 분석 강화 및 조판 패턴(모드, 배열) 전면 학습 기능 추가." },
          { title: '프리플라이트 (Preflight) 사전 검사 기능 추가', content: "조판 전 원본 PDF의 색상 모드(CMYK/RGB), 폰트 포함 여부, 이미지 해상도 등 인쇄 적합성을 자동으로 검사." },
          { title: '자동 밀림 보정 (Auto Creep Compensation) 강화', content: "용지 무게 기반 자동 계산 알고리즘 정교화 및 엔진 연동성 향상." },
          { title: '용어 표준화 및 인터페이스 개선', content: "'낱장 복제' -> '단면 / 양면 (반복 배열)' 명칭 변경 및 스마트 세팅 가이드 탭 신설." }
        ]
      },
      {
        version: 'v3.6.0',
        title: '스마트 세팅 엔진 초기 탑재',
        highlights: [
          { title: '중철 복합 (Signature Duplicate) 정식 지원', content: "한 시트에 동일한 중철 제품을 여러 벌 배치하여 인쇄 효율 극대화." },
          { title: '풀블리드 (Full Bleed) 레이아웃 추가', content: "무선제본 시 바깥쪽 도련 정렬을 최적화하여 제본 품질 향상." },
          { title: '파일명 자동 인쇄 (Job Info)', content: "상단 여백 공간을 활용하여 원본 파일명을 자동으로 출력하는 기능 탑재." }
        ]
      },
      {
        version: 'v3.5.5',
        title: '보안 및 최적화 패치',
        highlights: [
          { title: '시스템 코어 보안 업데이트', content: "라이선스 인가 연동 체계 전면 개편 및 보안 등급 상향." },
          { title: '패키지 경량화', content: "불필요 더미 파일 제거 및 빌드 용량 획기적 감축." }
        ]
      },
      {
        version: 'v3.5.3',
        title: '긴급 엔진 패치',
        highlights: [
          { title: '문자열 파싱 오류 수정', content: "페이지 병합 시 발생하던 특정 상황의 연산 크래시 해결." },
          { title: '내보내기 결함 수정', content: "무선제본 마주보기 적용 시 출력 파일이 0kb로 저장되던 문제 해결." }
        ]
      },
      {
        version: 'v3.5.0',
        title: 'PDF 병합 유틸리티 탑재',
        highlights: [
          { title: '인앱 PDF 병합 기능', content: "단순 병합, 교차 병합, 역순 병합 등 자체 병합 엔진 탑재." },
          { title: '바이너리 무결성 동기화', content: "엔진 패치 시 라이브러리 충돌 방지를 위한 오토싱크 스크립트 적용." }
        ]
      },
      {
        version: 'v3.4.0',
        title: '렌더링 최적화 엔진 분할',
        highlights: [
          { title: '다운샘플링 옵션 추가', content: "표준 인쇄(300DPI) 및 저용량 검토용(150DPI) 출력 모드 신설." },
          { title: '프리뷰 성능 향상', content: "캔버스 드래그 및 휠 스크롤 반응 속도 최적화." }
        ]
      },
      {
        version: 'v3.3.7',
        title: '면지 구성 기능 신설',
        highlights: [
          { title: '면지(Blank Page) 패널 이식', content: "문서 끝단에 원하는 매수만큼 빈 페이지를 추가하는 기능 추가." },
          { title: '스케일 제어 보강', content: "크기 재지정 시 비율 고정 옵션 및 90도 회전 블록 개선." }
        ]
      },
      {
        version: 'v3.2.0',
        title: 'Ultra Edition 런칭',
        highlights: [
          { title: '2P 모드(PPT 상하배치) 도입', content: "1개 슬롯에 상/하 2개의 원본 페이지를 압축 배치하는 기능." },
          { title: '로스리스 래스터화 적용', content: "디자인 툴 호환성 개선 및 출력물 흰 줄 현상 영구 제거." }
        ]
      },
      {
        version: 'v3.0.0',
        title: '네이티브 하이브리드 엔진 혁명',
        highlights: [
          { title: 'C# .NET 8 아키텍처 도입', content: "백엔드 코어 분리로 연산 속도 20배 이상 향상." },
          { title: '가변 데이터 넘버링 구현', content: "쿠폰/티켓을 위한 좌표 기반 넘버링 엔진 탑재." }
        ]
      },
      {
        version: 'v2.0.0',
        title: '설치형 Studio Edition 전환',
        highlights: [
          { title: 'Electron 프레임워크 기반 전환', content: "브라우저 웹앱에서 윈도우 네이티브 소프트웨어로 탈바꿈." },
          { title: '시각적 프리뷰 진화', content: "pdf.js 연동으로 실제 문서 그래픽 표시 구현." }
        ]
      },
      {
        version: 'v1.0.0',
        title: 'EzImpo 첫 웹 배포 (Beta)',
        highlights: [
          { title: '초기 모델 수립', content: "자바스크립트 기반 터잡기 웹 엔진 및 중철 좌표 연산 기초 수립." }
        ]
      }
    ];

    return (
      <div className="space-y-6 text-zinc-800 relative pb-12">
        <div className="flex items-center justify-between border-b pb-4">
          <h3 className="text-2xl font-black text-zinc-900 flex items-center">
            <RefreshCw className="mr-3 text-blue-500" size={28} /> 전체 업데이트 내역
          </h3>
          <span className="text-[10px] bg-zinc-100 text-zinc-500 px-3 py-1 rounded-full font-bold">Total History (v1.0.0 ~ v3.7.2)</span>
        </div>

        <div className="space-y-3">
          {historyData.map((h, i) => (
            <div key={i} className={`bg-white border ${h.isLatest ? 'border-blue-200 shadow-sm' : 'border-zinc-200'} rounded-2xl p-4 transition-all hover:border-zinc-300`}>
              <div className="flex items-center gap-3 mb-3 border-b border-zinc-50 pb-2">
                <span className={`${h.isLatest ? 'bg-blue-600' : 'bg-zinc-600'} text-white font-black px-2.5 py-0.5 rounded-lg text-[10px] tracking-wide`}>
                  {h.version}
                </span>
                <span className={`font-bold ${h.isLatest ? 'text-blue-900 text-sm' : 'text-zinc-800 text-xs'} tracking-tight`}>
                  {h.title}
                </span>
                {h.date && <span className="ml-auto text-[9px] text-zinc-400 font-medium">{h.date}</span>}
              </div>
              
              <ul className="space-y-2">
                {h.highlights.map((hl, j) => (
                  <li key={j} className="flex gap-3">
                    <div className={`${h.isLatest ? 'bg-blue-50 text-blue-500' : 'bg-zinc-50 text-zinc-400'} p-0.5 rounded-full shrink-0 h-4 w-4 mt-0.5 flex items-center justify-center`}>
                      <Check size={10} strokeWidth={3} />
                    </div>
                    <div className="flex-1">
                      <strong className={`block ${h.isLatest ? 'text-zinc-900 text-xs' : 'text-zinc-700 text-[11px]'} mb-0.5`}>{hl.title}</strong>
                      <p className={`text-zinc-500 leading-tight ${h.isLatest ? 'text-[11px]' : 'text-[10px]'}`}>{hl.content}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="text-center pt-8 border-t border-zinc-100">
          <p className="text-[10px] text-zinc-400 font-medium italic">
            "EzImpo는 사용자의 목소리를 경청하며 매일 더 완벽한 툴로 성장하고 있습니다."
          </p>
        </div>
      </div>
    );
  };

  const renderSmartSettingGuide = () => (
    <div className="space-y-8 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 flex items-center tracking-tight">
          <Sparkles className="mr-3 text-purple-500" size={32} /> ✨ 스마트 세팅 (지능형 자동 설정)
        </h3>
        <p className="text-lg font-medium leading-relaxed text-zinc-600 mt-3">
          EzImpo는 파일명과 조판 이력을 인공지능이 분석하여, 사용자가 아무런 설정을 하지 않아도
          <strong>가장 적합한 작업 환경을 자동으로 구성</strong>합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-purple-50 p-6 rounded-2xl border border-purple-100">
          <h4 className="font-bold text-xl mb-3 text-purple-900 flex items-center gap-2">
            <Search size={24} /> 1. 파일명 키워드 감지
          </h4>
          <p className="text-zinc-700 leading-relaxed text-sm">
            불러온 파일명에 '명함', '전단' 같은 단어가 있으면 미리 정의된 <strong>최적의 조판 모드와 판형</strong>을 즉시 적용합니다.<br/>
            <span className="text-purple-600 font-bold">* 팁: "A4_명함" 처럼 2개 이상의 키워드를 조합하면 용지 규격과 조판을 한방에 끝낼 수 있습니다.</span>
          </p>
        </div>
        <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 relative overflow-hidden group">
          <div className="absolute top-0 right-0 bg-blue-100 text-blue-600 px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-bl-xl">Coming Soon</div>
          <h4 className="font-bold text-xl mb-3 text-blue-900 flex items-center gap-2 opacity-50">
            <Cpu size={24} /> 2. 지능형 조판 학습 (AI)
          </h4>
          <p className="text-zinc-700 leading-relaxed text-sm opacity-60">
            키워드가 없는 새 파일이라도, 사용자가 설정한 조판 패턴을 인공지능이 학습합니다.
            (현재 엔진 최적화 및 학습 정밀도 향상을 위해 <strong>업그레이드 준비 중</strong>입니다)
          </p>
        </div>
      </div>

      {/* [NEW] Keyword Management Detail */}
      <div className="bg-zinc-50 border-2 border-zinc-200 rounded-3xl p-8 shadow-sm">
        <h4 className="text-2xl font-black text-zinc-900 mb-6 flex items-center gap-3">
          <Wrench className="text-indigo-600" size={28} /> 키워드 마스터 가이드 (상세 관리)
        </h4>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-3">
            <div className="bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm flex flex-col h-full">
              <strong className="text-indigo-600 text-lg mb-2 block">수동 추가 및 편집</strong>
              <p className="text-zinc-600 text-sm leading-relaxed flex-1">
                사이드바의 '개인 키워드 관리' 메뉴에서 직접 키워드를 추가하거나, 기존 설정을 불러와 꼼꼼하게 수정할 수 있습니다. 
                중복된 이름으로 저장 시 <strong>덮어쓰기 확인</strong> 창이 뜨므로 안전합니다.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm flex flex-col h-full">
              <strong className="text-emerald-600 text-lg mb-2 block">키워드 조합의 마법</strong>
              <p className="text-zinc-600 text-sm leading-relaxed flex-1">
                키워드는 하나만 쓰는 것이 아닙니다. 파일명에 <strong>여러 키워드가 포함</strong>되면 각각의 설정이 합쳐집니다. 
                예를 들어 'A4' 키워드에 용지 설정을, '명함' 키워드에 2P 설정을 넣으면 파일명이 'A4_명함.pdf'일 때 두 설정이 완벽하게 조합됩니다.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm flex flex-col h-full">
              <strong className="text-rose-600 text-lg mb-2 block">필요 없는 키워드 삭제</strong>
              <p className="text-zinc-600 text-sm leading-relaxed flex-1">
                잘못 학습되었거나 더 이상 쓰지 않는 개인 키워드는 관리 화면에서 즉시 삭제할 수 있습니다. 
                깔끔한 목록 관리로 자동 설정의 정확도를 높여보세요.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 p-5 bg-indigo-900 text-indigo-100 rounded-2xl flex items-start gap-4">
          <Info size={24} className="shrink-0 mt-1" />
          <div className="text-sm leading-relaxed">
            <p className="font-bold text-base mb-1 text-white">똑똑한 작업 패턴 구성하기</p>
            사용자가 자주 쓰는 판형과 용지 조합을 키워드로 미리 등록해두세요. 
            이지임포의 핵심 기능인 <strong>'개인 키워드'</strong> 활용만으로도 수십 개의 설정이 0.1초 만에 완성됩니다.
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-6 relative opacity-70">
          <div className="absolute top-0 right-0 bg-zinc-200 text-zinc-500 px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-bl-xl">Coming Soon</div>
          <div className="flex items-center space-x-3 mb-4">
            <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
              <Sparkles size={20} />
            </div>
            <h3 className="text-lg font-bold text-zinc-900">지능형 적응 학습 (Adaptive Learning)</h3>
          </div>
          <p className="text-zinc-600 text-sm leading-relaxed mb-4">
            EzImpo는 사용자의 습관을 실시간으로 분석하여 기본 설정을 자동으로 업데이트할 예정입니다.
            (지능형 적응 학습 엔진은 현재 내부 <strong>베타 테스트 중</strong>이며 곧 정식 업데이트됩니다)
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-4">
              <span className="text-blue-600 font-bold text-xs uppercase block mb-1">개발 목표</span>
              <p className="text-zinc-500 text-[11px]">반복되는 작업 패턴 자동 인지 및 설정 승격</p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-4">
              <span className="text-blue-600 font-bold text-xs uppercase block mb-1">대기 중</span>
              <p className="text-zinc-500 text-[11px]">대용량 데이터 기반 학습 모듈 연동 대기</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderFontManager = () => (
    <div className="space-y-6 text-zinc-800 pb-8">
      <div className="border-b pb-5">
        <h3 className="text-3xl font-bold text-zinc-900 flex items-center tracking-tight">
          <Type className="mr-3 text-emerald-500" size={32} /> 사용자 폰트 관리 (Drag & Drop)
        </h3>
        <p className="text-lg font-medium leading-relaxed text-zinc-600 mt-3">
          사용자가 별도로 추가한 폰트 목록입니다. <br/>
          <strong>별도의 '추가' 버튼은 없습니다.</strong> 폰트 파일을 <strong>이 화면으로 직접 끌어다 놓으세요.</strong>
        </p>
        <div className="mt-4 flex flex-col space-y-3">
          <div className="p-6 bg-rose-50 border-2 border-rose-100 rounded-2xl text-rose-900 shadow-sm">
            <h4 className="text-xl font-black flex items-center gap-2 mb-2">
              <AlertCircle size={24} className="text-rose-500" /> 폰트 추가 전 반드시 필독!
            </h4>
            <p className="text-base font-bold leading-relaxed">
              1. 왼쪽 하단의 <span className="text-zinc-900">[시스템 폰트 폴더 열기]</span> 버튼을 눌러 탐색기를 엽니다.<br/>
              2. 설치하고 싶은 폰트(.ttf, .otf)를 선택합니다.<br/>
              3. 선택한 파일을 <strong>이 화면(설명서 창이 아닌 메인 프로그램 폰트 목록 화면)</strong>으로 드래그 앤 드롭 하세요!
            </p>
          </div>
          <div className="p-5 bg-emerald-50 border-2 border-emerald-100 rounded-2xl text-emerald-900 shadow-sm relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:scale-110 transition-transform">
              <Download size={80} />
            </div>
            <div className="relative z-10 flex items-start space-x-4">
              <div className="bg-emerald-500 text-white p-3 rounded-xl shadow-lg animate-pulse">
                <MousePointer2 size={24} />
              </div>
              <div className="flex-1">
                <h4 className="text-xl font-black mb-1">드래그 앤 드롭 전용 (마우스로 끌기)</h4>
                <p className="text-sm font-bold opacity-75 leading-snug">
                  파일을 창 위로 끌어오면 중앙에 '여기에 놓으세요'라는 안내가 뜹니다.<br/>
                  그때 마우스 버튼을 놓으면 자동 설치됩니다.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center mb-4">
        <div className="text-sm font-bold text-zinc-500">
          총 <span className="text-emerald-600">{userFonts.length}</span>개의 사용자 폰트
        </div>
        <div className="flex space-x-2">
          <button
            onClick={handleOpenFontsFolder}
            className="flex items-center space-x-3 px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-2xl text-base font-black transition-all shadow-xl active:scale-95 ring-4 ring-zinc-900/10"
          >
            <FolderOpen size={20} className="text-emerald-400" />
            <span>시스템 폰트 폴더 열기 (추천!)</span>
          </button>
          <button
            onClick={handleDeleteFonts}
            disabled={selectedFonts.size === 0}
            className={`flex items-center space-x-2 px-6 py-3 rounded-2xl text-sm font-bold transition-all ${
              selectedFonts.size > 0 
              ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg active:scale-95' 
              : 'bg-zinc-100 text-zinc-400 cursor-not-allowed border border-zinc-200'
            }`}
          >
            <Trash2 size={18} />
            <span>선택 삭제 ({selectedFonts.size})</span>
          </button>
        </div>
      </div>

      <div 
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleFileDrop}
        className={`bg-zinc-50 rounded-2xl border-2 border-dashed transition-all overflow-hidden ${
          isDragging ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-500/10 scale-[1.01]' : 'border-zinc-200'
        }`}
      >
        {userFonts.length === 0 ? (
          <div className="p-12 text-center">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 transition-colors ${isDragging ? 'bg-emerald-200' : 'bg-zinc-200'}`}>
              <Type size={32} className={isDragging ? 'text-emerald-600' : 'text-zinc-400'} />
            </div>
            <p className="text-zinc-500 font-bold text-lg">
              {isDragging ? '여기에 놓아서 폰트 추가' : '아직 추가된 사용자 폰트가 없습니다.'}
            </p>
            <p className="text-zinc-400 text-sm mt-1">
              {isDragging ? '마우스 버튼을 놓으면 즉시 추가됩니다.' : '파일을 여기로 끌어다 놓거나 [폰트 추가] 버튼을 눌러보세요.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-4 max-h-[400px] overflow-y-auto custom-scrollbar">
            {userFonts.map(font => (
              <div 
                key={font.fileName}
                onClick={() => toggleFontSelection(font.fileName)}
                className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer group ${
                  selectedFonts.has(font.fileName)
                  ? 'bg-red-50 border-red-200 ring-1 ring-red-200'
                  : 'bg-white border-zinc-200 hover:border-emerald-300 hover:bg-emerald-50/30'
                }`}
              >
                <div className="flex items-center space-x-3 overflow-hidden">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    selectedFonts.has(font.fileName) ? 'bg-red-100 text-red-500' : 'bg-zinc-100 text-zinc-400 group-hover:bg-emerald-100 group-hover:text-emerald-500'
                  }`}>
                    {selectedFonts.has(font.fileName) ? <Check size={20} /> : <Type size={20} />}
                  </div>
                  <div className="overflow-hidden">
                    <div className="text-zinc-900 font-bold text-[13px] truncate" style={{ fontFamily: font.fileName }}>{font.name}</div>
                    <div className="text-zinc-400 text-[10px] truncate">{font.fileName}</div>
                  </div>
                </div>
                {selectedFonts.has(font.fileName) && (
                  <div className="text-red-500 font-bold text-[10px] uppercase tracking-wider">선택됨</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6">
        <div className="flex items-start space-x-3">
          <Info size={20} className="text-amber-500 mt-0.5 flex-shrink-0" />
          <div className="text-amber-900 text-sm leading-relaxed">
            <p className="font-bold mb-1">참고 사항:</p>
            <ul className="list-disc list-inside space-y-1 font-medium opacity-80">
              <li>추가된 폰트는 <strong>가변 넘버링</strong> 및 <strong>페이지 번호</strong> 설정에서 즉시 사용할 수 있습니다.</li>
              <li>화면에서 지워진 폰트는 실제 프로그램 하위의 <code>user_fonts</code> 폴더에서도 삭제됩니다.</li>
              <li>시스템 폰트(C:\Windows\Fonts)에서 가져온 경우, 여기서 삭제해도 시스템 원본은 유지됩니다.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'history': return renderHistoryGuide();
      case 'basic': return renderBasicGuide();
      case 'preflight': return renderPreflightGuide();
      case 'smart-setting': return renderSmartSettingGuide();
      case 'mode': return renderModeGuide();
      case 'nup-logic': return renderNUpLogic();
      case 'trim-bleed': return renderTrimBleedGuide();
      case 'ppt': return renderPptGuide();
      case 'pdf-merge': return renderPdfMergeGuide();
      case 'text-editor': return renderTextEditorGuide();
      case 'blankpage': return renderBlankPageGuide();
      case 'numbering': return renderNumberingGuide();
      case 'pagenum': return renderPageNumGuide();
      case 'misc': return renderMiscGuide();
      case 'export': return renderExportGuide();
      case 'license': return renderLicenseGuide();
      case 'fonts': return renderFontManager();
      case 'system': return renderSystemStatus();
      default: return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 backdrop-blur-md p-6" onClick={onClose}>
      <div className="bg-zinc-950 text-white w-full max-w-5xl h-[85vh] flex rounded-[2rem] overflow-hidden shadow-2xl relative" onClick={(e) => e.stopPropagation()}>

        {/* [NEW] Password Modal Overlay (Internal) */}
        {showPasswordPrompt && (
          <div
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm rounded-[2rem]"
            onClick={() => { if (passwordInputRef.current) passwordInputRef.current.focus(); }}
          >
            <div
              className="bg-zinc-900 border border-zinc-700 p-6 rounded-2xl shadow-2xl w-80 text-center animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto bg-zinc-800 w-12 h-12 rounded-full flex items-center justify-center mb-4">
                <Lock size={24} className="text-zinc-400" />
              </div>
              <h3 className="text-white font-bold text-lg mb-2">관리자 권한 잠금</h3>
              <p className="text-zinc-400 text-xs mb-4">시스템 리소스를 변경하려면 비밀번호를 입력하세요.</p>

              <input
                ref={passwordInputRef}
                type="password"
                className={`w-full bg-zinc-950 border ${passwordError ? 'border-red-500' : 'border-zinc-700'} rounded-lg px-3 py-2 text-white text-sm outline-none focus:border-blue-500 transition-colors mb-2`}
                placeholder="비밀번호 입력"
                value={passwordInput}
                onChange={(e) => { setPasswordInput(e.target.value); setPasswordError(false); }}
                onKeyDown={handleKeyDown}
                autoFocus
              />
              {passwordError && <p className="text-red-500 text-[10px] font-bold mb-3 text-left pl-1">비밀번호가 일치하지 않습니다.</p>}

              <div className="flex space-x-2 mt-2">
                <button onClick={() => { setShowPasswordPrompt(false); setPasswordInput(''); setPasswordError(false); }} className="flex-1 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs font-bold transition-colors">취소</button>
                <button onClick={handleUnlockAttempt} className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-colors">확인</button>
              </div>
            </div>
          </div>
        )}

        <div className="w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0">
          <div className="p-6 border-b border-zinc-800 text-blue-500 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <BookOpen size={20} />
              <span className="text-base font-black uppercase tracking-tighter">Guide</span>
            </div>
            <span 
              onClick={async () => {
                try {
                  const status = await (window as any).electronAPI.getRemoteSupportStatus();
                  if (status.enabled) {
                    if (confirm("원격 기술 지원을 시작하시겠습니까?")) {
                      await (window as any).electronAPI.launchRemoteSupport();
                    }
                  } else {
                    alert(status.message || "원격 지원이 비활성화되어 있습니다.");
                  }
                } catch (e) { console.error(e); }
              }}
              className="inline-flex items-center justify-center w-4 h-4 border border-zinc-800 text-[9px] text-zinc-800 rounded-full hover:border-zinc-700 hover:text-zinc-600 cursor-default transition-colors select-none font-black"
            >
              H
            </span>
          </div>

          <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
            {tabs.map((tab) => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`w-full flex items-center space-x-3 px-4 py-2.5 text-[13px] font-bold transition-all rounded-xl ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'}`}>{tab.icon}<span>{tab.label}</span></button>
            ))}
            <div className="pt-4 pb-2 px-4 text-[10px] font-black text-zinc-600 uppercase tracking-widest border-t border-zinc-800/50 mt-4">사용자 설정</div>
            <button
              onClick={() => setActiveTab('fonts')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 text-[13px] font-bold transition-all rounded-xl ${activeTab === 'fonts' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40' : 'text-zinc-500 hover:text-emerald-400/80 hover:bg-emerald-950/20'}`}
            >
              <Type size={18} />
              <span>사용자 폰트 관리</span>
            </button>
            <button
              onClick={() => setActiveTab('smart-setting')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 text-[13px] font-bold transition-all rounded-xl ${activeTab === 'smart-setting' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'text-zinc-500 hover:text-purple-400/80 hover:bg-purple-950/20'}`}
            >
              <Sparkles size={18} />
              <span>스마트 세팅 (키워드)</span>
            </button>
          </nav>
          <div className="p-6">
            <button onClick={onClose} className="w-full py-3 bg-zinc-800 text-zinc-300 rounded-xl text-xs font-black border border-zinc-700">닫기</button>
          </div>
        </div>
        <div className="flex-1 flex flex-col bg-white overflow-hidden">
          <div className="px-8 py-5 border-b flex justify-between items-center bg-zinc-50/50">
            <h2 className="text-lg font-black text-zinc-900 uppercase tracking-tight">{tabs.find(t => t.id === activeTab)?.label}</h2>
            <button onClick={onClose} className="text-zinc-300 hover:text-zinc-900 transition-colors"><X size={24} /></button>
          </div>
          <div className="flex-1 overflow-hidden p-8">
            <div className="max-w-4xl mx-auto h-full overflow-y-auto custom-scrollbar pr-2">
              {renderContent()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
