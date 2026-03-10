
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FolderOpen, Layout, Hash, Check, X, Grid, BookOpen, Files,
  MonitorPlay, Key, Wrench, AlertTriangle, Maximize2, Settings2, FileUp, Info, Bold, Type, CaseUpper, RotateCw,
  ChevronRight, Scissors, Layers, MousePointer2, Printer, Copy, Phone, Mail, HelpCircle, Binary, FileDigit, Library, Zap, ZapOff, HardDrive,
  Scale, Link, Sparkles, PanelLeft, PanelRight, ShieldCheck, Box, Loader2, Download, Package, Trash2, RefreshCw, FilePlus, Heart, Terminal, Search, Globe, FolderInput, Cpu, ListOrdered, FileCog, Play, MoreHorizontal, ArrowLeftRight, Lock, Unlock, GripHorizontal, CreditCard, FolderSync
} from 'lucide-react';
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { APP_VERSION } from '../constants';
import { saveFontLocal, loadFontLocal, deleteFontLocal, saveLibraryLocal, loadLibraryLocal, deleteLibraryLocal, resetFullDB } from '../utils/fontDb';
import { injectFontsToCSS } from '../utils/fontLoader';

type TabType = 'basic' | 'mode' | 'trim-bleed' | 'ppt' | 'pdf-merge' | 'blankpage' | 'numbering' | 'pagenum' | 'misc' | 'export' | 'license' | 'system' | 'history';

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
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [fontStatus, setFontStatus] = useState<Record<string, { regular: boolean; bold: boolean; systemRegular: boolean; systemBold: boolean }>>({});
  const [libStatus, setLibStatus] = useState<Record<string, boolean>>({});
  const [nativeStatus, setNativeStatus] = useState<Record<string, boolean>>({});
  const [ezStatus, setEzStatus] = useState<Record<string, boolean>>({});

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

  const folderInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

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
    if (passwordInput === 'passwd1052') {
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
    { id: 'mode', label: '조판 모드 상세', icon: <Layout size={18} /> },
    { id: 'trim-bleed', label: '사이즈/도련 설정', icon: <Maximize2 size={18} /> },
    { id: 'ppt', label: '2P 상하배치', icon: <MonitorPlay size={18} /> },
    { id: 'pdf-merge', label: 'PDF 병합 유틸', icon: <Layers size={18} /> },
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
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">기본 인터페이스 및 기능</h3>
      <ul className="space-y-6 text-lg font-medium">
        <li className="bg-zinc-50 p-5 rounded-xl border">
          <strong className="text-blue-600 block mb-2 text-xl">1. 좌측 사이드바 (설정 영역)</strong>
          파일 불러오기, 프리셋 관리, 조판 모드 선택, 용지/여백 설정을 수행합니다.
          자주 쓰는 설정은 '프리셋'으로 저장하여 언제든 다시 불러올 수 있습니다.
        </li>
        <li className="bg-zinc-50 p-5 rounded-xl border">
          <strong className="text-blue-600 block mb-2 text-xl">2. 상단 헤더 (도구 영역)</strong>
          시트(Sheet) 이동, 면지/넘버링/페이지 번호 등의 고급 기능 활성화, 최종 PDF 내보내기 버튼이 위치합니다.
        </li>
        <li className="bg-zinc-50 p-5 rounded-xl border">
          <strong className="text-blue-600 block mb-2 text-xl">3. 중앙 프리뷰 (미리보기)</strong>
          설정 변경 사항을 실시간으로 보여줍니다. 드래그하여 화면을 이동할 수 있으며, 휠 스크롤은 페이지 넘김 기능으로 작동합니다.
        </li>
        <li className="bg-zinc-50 p-5 rounded-xl border">
          <strong className="text-blue-600 block mb-2 text-xl flex items-center gap-2">
            4. 사이드바 메뉴 순서 변경 (Drag & Drop)
            <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full border border-blue-200">NEW</span>
          </strong>
          좌측 사이드바의 각 섹션을 마우스로 드래그하여 원하는 순서대로 자유롭게 배치할 수 있습니다.
          각 섹션 상단(틈새)에 마우스를 올리면 나타나는 <GripHorizontal size={16} className="inline mx-1 text-zinc-400" /> 핸들을 잡고 위아래로 끌어보세요.
          변경된 순서는 자동으로 저장되어, 프로그램을 다시 실행해도 그대로 유지됩니다.
        </li>
      </ul>
    </div>
  );

  const renderModeGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">조판 모드 상세 설명</h3>
      <div className="grid grid-cols-2 gap-6">
        <div className="border p-6 rounded-2xl bg-white shadow-sm">
          <h4 className="font-bold text-2xl mb-3 text-indigo-600">낱장 복제 (Step & Repeat)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed">
            동일한 1페이지를 한 장의 종이에 여러 번 반복해서 배치합니다.
            명함, 전단지, 쿠폰, 티켓 인쇄 등에 사용됩니다.
            <br /><span className="text-sm text-zinc-400 mt-3 block font-bold">* '가변 넘버링' 기능은 이 모드에서만 활성화됩니다.</span>
          </p>
        </div>
        <div className="border p-6 rounded-2xl bg-white shadow-sm">
          <h4 className="font-bold text-2xl mb-3 text-indigo-600">중철 (Saddle Stitch)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed">
            책자를 만들 때 종이를 반으로 접어 스테이플러로 철하는 방식입니다.
            페이지 순서가 자동으로 재배열(Imposition)됩니다.
            (예: 1p와 마지막 페이지가 한 면에 배치됨)
            <br />
            <span className="text-sm font-bold text-blue-500 mt-3 block">
              * [복제] 체크 시: 한 시트에 동일한 중철 결과물을 여러 벌 배치하여 종이 낭비를 줄일 수 있습니다.
            </span>
          </p>
        </div>
        <div className="border p-6 rounded-2xl bg-white shadow-sm">
          <h4 className="font-bold text-2xl mb-3 text-indigo-600">무선제본 (Perfect Binding)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed">
            책의 등을 본드로 붙이는 제본 방식입니다.
            페이지를 순서대로 배치하며, 낱장으로 재단하여 겹치는 방식에 적합합니다.
            '앞/뒤 면지' 기능 사용이 가능합니다.
          </p>
        </div>
        <div className="border p-6 rounded-2xl bg-white shadow-sm">
          <h4 className="font-bold text-2xl mb-3 text-indigo-600">한권 재단 적재 (Cut & Stack)</h4>
          <p className="text-lg text-zinc-600 leading-relaxed">
            인쇄 후 재단하여 포개었을 때 페이지 순서가 연결되도록 배치합니다.
            대량 인쇄 후 후가공 효율을 높일 때 사용합니다.
          </p>
        </div>
      </div>
    </div>
  );

  const renderTrimBleedGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">사이즈 및 도련(Bleed) 설정</h3>
      <dl className="space-y-6">
        <div className="bg-zinc-50 p-5 rounded-xl border">
          <dt className="font-bold text-blue-600 mb-2 text-xl">재단 사이즈 (Trim Size)</dt>
          <dd className="text-lg">
            실제로 잘라낼 완성품의 크기입니다. (예: A4 = 210x297mm)
            이 크기를 기준으로 파일이 배치됩니다.
          </dd>
        </div>
        <div className="bg-zinc-50 p-5 rounded-xl border">
          <dt className="font-bold text-blue-600 mb-2 text-xl">도련 (Bleed)</dt>
          <dd className="text-lg">
            재단 오차를 대비해 배경이나 이미지를 더 넓게 인쇄하는 여유분입니다.
            보통 3mm를 주며, 재단선 밖으로 이미지가 확장됩니다.
          </dd>
        </div>
        <div className="bg-zinc-50 p-5 rounded-xl border">
          <dt className="font-bold text-purple-600 mb-2 text-xl italic flex items-center gap-2">
            풀블리드 (Full Bleed)
            <span className="text-[10px] bg-purple-100 text-purple-600 px-2 py-0.5 rounded-full not-italic">무선제본 전용</span>
          </dt>
          <dd className="text-lg leading-relaxed">
            무선제본 시 페이지를 바깥쪽 끝으로 강제 정렬하여, 제본이 되는 안쪽 공간을 최대한 비워내는 특수 모드입니다.
            이 옵션을 사용하면 안쪽 여백을 제본용으로 확보하면서도 바깥쪽 도련은 선명하게 유지됩니다.
          </dd>
        </div>
        <div className="bg-zinc-50 p-5 rounded-xl border">
          <dt className="font-bold text-blue-600 mb-2 text-xl">표시 (Marks)</dt>
          <dd className="text-lg">
            재단선(Crop Marks)과 도련선(Bleed Marks) 표시 여부를 선택합니다.
            Offset 값을 조정하여 선의 시작 위치를 변경할 수 있습니다.
          </dd>
        </div>
      </dl>
    </div>
  );

  const renderPptGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">2P 상하배치 (PPT 모드)</h3>

      {/* 2P Mode PDF Only Warning */}
      <div className="bg-red-50 border-2 border-red-200 p-6 rounded-2xl flex items-start space-x-4 shadow-sm animate-pulse">
        <AlertTriangle size={40} className="text-red-500 shrink-0 mt-1" />
        <div>
          <h4 className="text-2xl font-black text-red-600 mb-2">PDF 파일 전용 기능입니다!</h4>
          <p className="text-lg text-red-500 font-bold leading-relaxed">
            이 기능은 PDF 파일의 페이지 구조를 기반으로 작동합니다.<br />
            이미지 파일이나 기타 포맷에서는 작동하지 않으니, 반드시 PDF 파일을 불러와주세요.
          </p>
        </div>
      </div>

      <p className="text-lg font-medium mb-6 leading-relaxed">
        PPT 슬라이드나 교재 제작 시, 한 페이지(슬롯) 안에 두 개의 원본 페이지를 상하로 배치하는 기능입니다.
      </p>
      <div className="border-2 border-orange-200 bg-orange-50 p-6 rounded-2xl">
        <h4 className="font-bold text-orange-800 mb-4 text-2xl">주요 기능</h4>
        <ul className="list-disc list-inside text-lg space-y-3 text-zinc-800 font-medium">
          <li><strong>슬라이드 너비:</strong> 배치될 개별 슬라이드의 가로 길이를 설정합니다. (비율 자동 유지)</li>
          <li><strong>상하 간격 (Gap):</strong> 두 슬라이드 사이의 여백을 조절합니다.</li>
          <li><strong>테두리 표시:</strong> 각 슬라이드 외곽에 검은색 테두리를 그립니다.</li>
          <li><strong>상단/하단 여백 이동:</strong> 슬라이드 내용을 위/아래로 이동시켜 여백을 조절할 수 있습니다. (제본 여백 확보용)</li>
        </ul>
      </div>

      {/* [NEW] 페이지 번호 호환 안내 */}
      <div className="mt-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-3">
        <div className="bg-emerald-500 text-white p-2 rounded-full"><Check size={20} /></div>
        <span className="text-emerald-800 font-bold text-lg">꿀팁: '페이지 번호' 기능과 함께 사용하여 슬라이드에 번호를 매길 수 있습니다.</span>
      </div>
    </div>
  );

  const renderPdfMergeGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900 flex items-center"><Layers className="mr-3 text-blue-500" size={32} /> PDF 병합 유틸리티</h3>

      <div className="bg-blue-50 border-2 border-blue-100 p-6 rounded-2xl">
        <p className="text-lg text-zinc-700 mb-4 leading-relaxed">
          여러 개의 PDF 파일을 하나로 합치거나, 페이지를 섞어서 새로운 문서를 만드는 강력한 도구입니다.<br />
          상단 메뉴 바의 <strong className="bg-zinc-200 text-zinc-800 px-2 py-0.5 rounded text-sm mx-1"><Layers size={14} className="inline mb-0.5" /> PDF 병합</strong> 버튼을 눌러 실행합니다.
        </p>

        <h4 className="font-bold text-blue-800 mt-6 mb-3 text-xl">제공되는 병합 모드</h4>
        <ul className="space-y-4">
          <li className="bg-white p-4 rounded-xl border border-blue-100 shadow-sm">
            <strong className="text-lg text-blue-600 block mb-1">1. 순차 병합 (Merge)</strong>
            <p className="text-zinc-600">파일 목록에 있는 순서대로 단순히 이어 붙입니다. (A파일 전체 + B파일 전체...)</p>
          </li>
          <li className="bg-white p-4 rounded-xl border border-blue-100 shadow-sm">
            <strong className="text-lg text-blue-600 block mb-1">2. 교차 병합 (Interleave)</strong>
            <p className="text-zinc-600">두 파일의 페이지를 번갈아가며 합칩니다. (A-1p, B-1p, A-2p, B-2p...)<br />앞면 인쇄물과 뒷면 인쇄물을 따로 스캔했을 때 합치는 용도로 유용합니다.</p>
          </li>
          <li className="bg-white p-4 rounded-xl border border-blue-100 shadow-sm">
            <strong className="text-lg text-blue-600 block mb-1">3. 역순 병합 (Reverse)</strong>
            <p className="text-zinc-600">각 파일의 페이지 순서를 거꾸로 뒤집어서 병합합니다. (3p, 2p, 1p 순서)</p>
          </li>
        </ul>

        <h4 className="font-bold text-blue-800 mt-8 mb-3 text-xl">사용 방법</h4>
        <ol className="list-decimal list-inside space-y-3 text-lg font-medium text-zinc-700 bg-white p-5 rounded-xl border border-blue-100">
          <li><span className="text-blue-600 font-bold">[파일 추가]</span> 버튼을 누르거나 파일을 드래그하여 목록에 추가합니다.</li>
          <li>마우스로 드래그하여 파일의 합쳐질 순서를 변경할 수 있습니다.</li>
          <li>원하는 <strong>병합 모드</strong>를 선택합니다.</li>
          <li>
            작업 완료 후 두 가지 버튼 중 하나를 선택합니다:
            <ul className="list-disc list-inside pl-6 mt-2 text-base text-zinc-600 font-normal space-y-1">
              <li><strong className="text-zinc-800">저장하기:</strong> 병합된 PDF 파일을 내 컴퓨터에 다운로드합니다.</li>
              <li><strong className="text-blue-600">바로 불러오기:</strong> 저장하지 않고 즉시 앱 화면으로 불러와 작업을 시작합니다.</li>
            </ul>
          </li>
        </ol>
      </div>
    </div>
  );

  const renderExportGuide = () => (
    <div className="space-y-8 text-zinc-800">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900">PDF 내보내기 옵션</h3>
      <div className="grid grid-cols-1 gap-5">
        <div className="flex items-start p-5 border rounded-2xl hover:bg-emerald-50 transition-colors bg-white">
          <ShieldCheck className="text-emerald-500 mr-5 mt-1" size={32} />
          <div>
            <h4 className="font-bold text-zinc-900 text-xl mb-1">원본 유지 (권장)</h4>
            <p className="text-lg text-zinc-600 leading-relaxed">이미지나 벡터 속성을 건드리지 않고 원본 품질 그대로 병합합니다. 가장 깨끗한 결과물을 얻을 수 있습니다.</p>
          </div>
        </div>
        <div className="flex items-start p-5 border rounded-2xl hover:bg-blue-50 transition-colors bg-white">
          <Printer className="text-blue-500 mr-5 mt-1" size={32} />
          <div>
            <h4 className="font-bold text-zinc-900 text-xl mb-1">표준 인쇄 최적화 (300 DPI)</h4>
            <p className="text-lg text-zinc-600 leading-relaxed">고해상도 이미지를 300 DPI로 줄여 파일 용량을 최적화합니다. 인쇄 품질은 유지됩니다.</p>
          </div>
        </div>
        <div className="flex items-start p-5 border rounded-2xl hover:bg-amber-50 transition-colors bg-white">
          <Zap className="text-amber-500 mr-5 mt-1" size={32} />
          <div>
            <h4 className="font-bold text-zinc-900 text-xl mb-1">저용량 검토용 (150 DPI + 워터마크)</h4>
            <p className="text-lg text-zinc-600 leading-relaxed">화질을 낮추고 워터마크를 삽입하여 용량을 대폭 줄입니다. 시안 확인용으로 적합합니다.</p>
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
      <div className="space-y-4 text-zinc-800 h-full flex flex-col">
        <div>
          <h3 className="text-2xl font-bold border-b pb-2 text-zinc-900">정품 인증 안내</h3>
          <p className="text-sm leading-relaxed font-medium mt-3 text-zinc-600">
            EzImpo는 체험판에서 워터마크가 삽입됩니다. 정식 라이선스를 구매하여 인증하면 모든 기능 제한이 해제됩니다.
          </p>
        </div>

        {/* [MODIFIED] Two-column layout, removed flex-1 to shrink vertically */}
        <div className="grid grid-cols-2 gap-4">
          {/* 1. Request Method */}
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 flex flex-col">
            <strong className="text-lg block mb-2 text-blue-700 font-bold flex items-center gap-2"><CreditCard size={18} /> 구매 요청 방법</strong>
            <ol className="list-decimal list-inside space-y-2 text-zinc-700 font-medium text-base leading-relaxed">
              <li>상단 <strong className="text-red-500">'체험판'</strong> 버튼 클릭</li>
              <li><strong className="text-blue-600">[구매 요청]</strong> 탭 선택</li>
              <li>업체명, 입금자명, 연락처 입력</li>
              <li>'구매 요청 전송하기' 버튼 클릭</li>
              <li className="pt-2 border-t border-blue-200/60 mt-2 font-black text-blue-700">입금 확인 후 키 발송!</li>
            </ol>
          </div>

          {/* 2. Authentication Method */}
          <div className="bg-green-50 p-4 rounded-xl border border-green-200 flex flex-col">
            <strong className="text-lg block mb-2 text-green-700 font-bold flex items-center gap-2"><Key size={18} /> 라이선스 등록 방법</strong>
            <ol className="list-decimal list-inside space-y-2 text-zinc-700 font-medium text-base leading-relaxed">
              <li>발급받은 라이선스 키를 준비</li>
              <li>상단 <strong className="text-red-500">'체험판'</strong> 버튼 클릭</li>
              <li><strong className="text-green-600">[정품 인증]</strong> 탭에 정보 입력
                <ul className="list-disc list-inside pl-4 text-sm text-zinc-500 font-normal mt-1">
                  <li>라이선스 키, 상호명/사용자</li>
                  <li>PIN 번호 (기기 이동용)</li>
                </ul>
              </li>
              <li>'라이선스 정품 인증' 버튼 클릭</li>
            </ol>
          </div>
        </div>

        {/* Footer - MODIFIED with mt-auto and increased padding */}
        <div className="pt-2 mt-auto">
          <div className="bg-zinc-950 p-5 rounded-2xl border border-zinc-800 text-center shadow-lg">
            <h4 className="text-lg font-black text-white mb-3">에이에스컴 종합몰 (개발자)</h4>

            <button onClick={handleCopyAccount} className="w-full bg-black/50 hover:bg-black border border-zinc-800 hover:border-zinc-600 rounded-xl p-3 mb-3 transition-all group">
              <div className="flex flex-col items-center">
                <div className="flex items-center justify-center space-x-2">
                  <Copy size={14} className="text-zinc-500 group-hover:text-yellow-400 transition-colors" />
                  <span className="text-sm font-bold text-yellow-400">카카오뱅크 3333-35-8219913</span>
                </div>
                <div className="text-[10px] text-zinc-500 mt-1">(클릭 시 복사)</div>
              </div>
            </button>

            <div className="flex justify-center items-center space-x-4 text-blue-400 font-bold text-sm">
              <div className="flex items-center"><Phone size={14} className="mr-1.5" />010-6767-4580</div>
              <div className="w-px h-3 bg-zinc-700"></div>
              <div className="flex items-center"><Mail size={14} className="mr-1.5" />asmail77@naver.com</div>
            </div>
          </div>
        </div>
      </div>
    );
  };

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
        <p className="text-lg font-bold text-indigo-700 mb-4 bg-white/50 p-2 rounded inline-block">※ 낱장 복제(Step & Repeat) 모드에서만 사용 가능합니다.</p>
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

      {/* Status Overview */}
      <div className="grid grid-cols-2 gap-4">
        {/* JS Libraries */}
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

        {/* Native Binaries */}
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

      {/* Font Status */}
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

      {/* Actions (Protected) */}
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

        {/* Upload Log */}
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

  const renderHistoryGuide = () => (
    <div className="space-y-6 text-zinc-800 relative pb-12">
      <h3 className="text-3xl font-bold border-b pb-3 text-zinc-900 flex items-center">
        <RefreshCw className="mr-3 text-blue-500" size={32} /> 버전 별 주요 업데이트 내역
      </h3>

      <div className="space-y-4">
        {/* v3.6.0 */}
        <div className="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-blue-600 text-white font-black px-3 py-1 rounded-full text-sm">v3.6.0</span>
            <span className="font-bold text-lg text-blue-900">중철 복제 및 무선제본 최적화 업데이트</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-700 font-medium">
            <li className="flex items-start"><Check size={16} className="text-blue-600 mr-2 mt-0.5 shrink-0" /> <strong>중철 복합(Signature Duplicate) 정식 지원:</strong> 한 시트에 동일한 중철 제품을 여러 벌 배치하여 인쇄 효율을 극대화했습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-blue-600 mr-2 mt-0.5 shrink-0" /> <strong>풀블리드(Full Bleed) 레이아웃 추가:</strong> 무선제본 시 바깥쪽 도련 정렬을 최적화하여 제본 품질을 향상시켰습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-blue-600 mr-2 mt-0.5 shrink-0" /> <strong>파일명 자동 인쇄(Job Info):</strong> 상단 여백 공간을 활용한 원본 파일명 표시 기능을 탑재했습니다.</li>
          </ul>
        </div>

        {/* v3.5.9 */}
        <div className="bg-white border-2 border-green-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-green-500 text-white font-black px-3 py-1 rounded-full text-sm">v3.5.9</span>
            <span className="font-bold text-lg text-green-900">교차 회전 머리 방향 렌더링 동기화</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-700 font-medium">
            <li className="flex items-start"><Check size={16} className="text-green-600 mr-2 mt-0.5 shrink-0" /> <strong>엔진 좌표계 버그 완벽 수정:</strong> 무선제본 마주보기 등에서 짝수/홀수 페이지 교차 회전 적용 시 미리보기와 내보내기 결과물의 머리 방향(안쪽/바깥쪽)이 반대로 나타나던 현상을 해결했습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-green-600 mr-2 mt-0.5 shrink-0" /> <strong>중철 복합(Signature Duplicate) 기능:</strong> 한 판에 동일한 중철 제품을 여러 개 배치하여 인쇄 효율을 높이는 '복제' 옵션을 추가했습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-green-600 mr-2 mt-0.5 shrink-0" /> <strong>풀블리드(Full Bleed) 및 자동 회전 제어:</strong> 무선제본 시 바깥쪽 도련 우선 정렬 옵션과 가로형 파일의 자동 회전 여부를 선택할 수 있는 기능을 탑재했습니다.</li>
          </ul>
        </div>

        {/* v3.5.6 */}
        <div className="bg-white border-2 border-yellow-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-yellow-500 text-yellow-950 font-black px-3 py-1 rounded-full text-sm">v3.5.6</span>
            <span className="font-bold text-lg text-yellow-900">자동 업데이트 및 라이선스 시스템 개편</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-700 font-medium">
            <li className="flex items-start"><Check size={16} className="text-yellow-600 mr-2 mt-0.5 shrink-0" /> <strong>백그라운드 자동 업데이트 적용:</strong> 프로그램 실행 시 최신 버전을 감지하고 다운로드받아 편하게 설치할 수 있는 로직을 구성했습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-yellow-600 mr-2 mt-0.5 shrink-0" /> <strong>테스트 라이선스 데이터 꼬임 방지:</strong> TRIAL과 TEST가 혼동되어 다른 사용자명으로 저장되던 치명적 결함을 해결하고, 로컬 인증 폴백을 탑재했습니다.</li>
          </ul>
        </div>

        {/* v3.5.5 */}
        <div className="bg-zinc-50 border rounded-2xl p-5 shadow-sm">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-zinc-600 text-white font-black px-3 py-1 rounded-full text-sm">v3.5.5</span>
            <span className="font-bold text-lg text-zinc-900">보안 최적화 및 경량화</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-600 font-medium">
            <li className="flex items-start"><Check size={16} className="text-zinc-500 mr-2 mt-0.5 shrink-0" /> <strong>시스템 코어 보안 업데이트:</strong> 클라이언트와 서버 통신 간의 라이선스 인가 연동 체계를 개편하여 보안 등급을 상향 조정했습니다.</li>
            <li className="flex items-start"><Check size={16} className="text-zinc-500 mr-2 mt-0.5 shrink-0" /> <strong>내부 패키지 경량화:</strong> 불필요 더미 파일, 구버전 테스트 코드 일괄 파기로 용량을 획기적으로 감축시켰습니다.</li>
          </ul>
        </div>

        {/* v3.5.3 */}
        <div className="bg-zinc-50 border rounded-2xl p-5">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-zinc-600 text-white font-bold px-3 py-1 rounded-full text-sm">v3.5.3</span>
            <span className="font-bold text-lg text-zinc-800">코어 엔진 패치 (긴급)</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-600">
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>순서도 문자열 병합 오류:</strong> PDF 믹스/병합 시 발생하던 치명적 파싱 크래시 완벽 해결.</li>
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>빈 파일 렌더링 결함 수정:</strong> 무선제본 + 마주보기 조합 시 0kb(빈 파일)로 렌더링되던 엔진 내부 참조(Reference) 맵핑 로직 강화.</li>
          </ul>
        </div>

        {/* v3.5.2 */}
        <div className="bg-zinc-50 border rounded-2xl p-5">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-zinc-500 text-white font-bold px-3 py-1 rounded-full text-sm">v3.5.2</span>
            <span className="font-bold text-lg text-zinc-800">다이내믹 UI 및 마진 컨트롤 강화</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-600">
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>메뉴 드래그 앤 드롭:</strong> 좌측 패널의 섹션 순서를 자유롭게 재배치할 수 있는 커스텀 기능 구현.</li>
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>2P 모드(PPT) 마진 상하 이동:</strong> 화면 중심축 기준 상/하단 여백을 이동(Shift)하여 제본 간섭을 피할 수 있게 고도화.</li>
          </ul>
        </div>

        {/* v3.5.0 */}
        <div className="bg-zinc-50 border rounded-2xl p-5">
          <div className="flex items-center space-x-3 mb-3">
            <span className="bg-zinc-500 text-white font-bold px-3 py-1 rounded-full text-sm">v3.5.0</span>
            <span className="font-bold text-lg text-zinc-800">독립형 PDF 병합 모델 탑재</span>
          </div>
          <ul className="list-none space-y-2 text-zinc-600">
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>인앱 PDF 유틸리티:</strong> 외부 프로그램 없이 [단순 병합], [교차 병합(앞뒷면 스캔용)], [역순 병합] 기능 제공.</li>
            <li className="flex items-start"><Check size={16} className="text-zinc-400 mr-2 mt-0.5 shrink-0" /> <strong>바이너리 무결성 동기화:</strong> 구버전 라이브러리 참조 충돌을 해소하기 위한 엔진 강제 동기화 핫픽스 추가.</li>
          </ul>
        </div>

        {/* V3 NOTE */}
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 flex items-center justify-between shadow-inner">
          <div className="flex items-center space-x-3">
            <Info size={20} className="text-zinc-400" />
            <span className="text-sm font-medium text-zinc-300">이전 업데이트 정보는 바탕화면에 생성된 PDF 버전 기록 문서를 확인해주세요. (v1.0.0 ~ v3.4.0)</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'history': return renderHistoryGuide();
      case 'basic': return renderBasicGuide();
      case 'mode': return renderModeGuide();
      case 'trim-bleed': return renderTrimBleedGuide();
      case 'ppt': return renderPptGuide();
      case 'pdf-merge': return renderPdfMergeGuide();
      case 'blankpage': return renderBlankPageGuide();
      case 'numbering': return renderNumberingGuide();
      case 'pagenum': return renderPageNumGuide();
      case 'misc': return renderMiscGuide();
      case 'export': return renderExportGuide();
      case 'license': return renderLicenseGuide();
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
          <div className="p-6 border-b border-zinc-800 text-blue-500 flex items-center space-x-2"><BookOpen size={20} /><span className="text-base font-black uppercase tracking-tighter">Guide</span></div>
          <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
            {tabs.map((tab) => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`w-full flex items-center space-x-3 px-4 py-2.5 text-[13px] font-bold transition-all rounded-xl ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'}`}>{tab.icon}<span>{tab.label}</span></button>
            ))}
          </nav>
          <div className="p-6"><button onClick={onClose} className="w-full py-3 bg-zinc-800 text-zinc-300 rounded-xl text-xs font-black border border-zinc-700">닫기</button></div>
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
