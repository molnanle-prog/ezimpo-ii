
import React, { useState, useEffect, useRef } from 'react';
import { APP_VERSION } from '../constants';
import { Layout, GripHorizontal, ShieldCheck } from 'lucide-react';
import { FileSection } from './sidebar/FileSection';
import { TemplateSection } from './sidebar/TemplateSection';
import { LayoutSection } from './sidebar/LayoutSection';
import { PaperSection } from './sidebar/PaperSection';
import { TrimBleedSection } from './sidebar/TrimBleedSection';
import { GutterSection } from './sidebar/GutterSection';
import { MarksSection } from './sidebar/MarksSection';
import { PdfUtilitySection } from './sidebar/PdfUtilitySection';
import { KeywordManager } from './KeywordManager';

interface SidebarProps {
  onFileLoad: (file: File, isReplacement: boolean) => void;
  onBackFileLoad: (file: File) => void;
  onReset: () => void;
  onRescue: () => void;
  fileName: string | null;
  isRescued: boolean;
  isProblematic: boolean;
}

// 각 섹션의 고유 ID 정의
const SECTION_IDS = {
  FILE: 'file',
  TEMPLATE: 'template',
  PAPER: 'paper',
  TRIM: 'trim',
  LAYOUT: 'layout',
  GUTTER: 'gutter',
  MARKS: 'marks',
  UTILITY: 'utility',
};

// 기본 순서 정의
const DEFAULT_ORDER = [
  SECTION_IDS.FILE,
  SECTION_IDS.UTILITY,
  SECTION_IDS.TEMPLATE,
  SECTION_IDS.PAPER,
  SECTION_IDS.TRIM,
  SECTION_IDS.LAYOUT,
  SECTION_IDS.GUTTER,
  SECTION_IDS.MARKS,
];

const STORAGE_KEY = 'ezimpo_sidebar_order_v1';

export const Sidebar: React.FC<SidebarProps> = React.memo(({ onFileLoad, onBackFileLoad, onReset, onRescue, fileName, isRescued, isProblematic }) => {
  const electronAPI = (window as any).electronAPI;
  const isX64 = electronAPI?.arch === 'x64';

  // [State] 섹션 순서 관리 및 업데이트 상태
  const [sectionOrder, setSectionOrder] = useState<string[]>(DEFAULT_ORDER);
  const [draggedItem, setDraggedItem] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  // [FIX] 고속 드래그 시 상태 동기화를 위한 Ref
  const draggedItemRef = useRef<string | null>(null);

  // [FIX] 핸들 클릭 여부를 확실하게 추적하기 위한 Ref
  const isHandleActiveRef = useRef(false);

  // [Load] 컴포넌트 마운트 시 로컬 스토리지에서 순서 불러오기
  useEffect(() => {
    try {
      const savedOrder = localStorage.getItem(STORAGE_KEY);
      if (savedOrder) {
        let parsed = JSON.parse(savedOrder);
        
        // 1. 더 이상 존재하지 않는 섹션 제거
        let filtered = parsed.filter((id: string) => Object.values(SECTION_IDS).includes(id));
        
        // 2. 새로운 섹션이 추가되었는지 확인
        const missing = DEFAULT_ORDER.filter(id => !filtered.includes(id));
        
        if (missing.length > 0 || filtered.length !== parsed.length) {
          // [Logic] 기존 순서를 유지하되, 빠진 항목(missing)들을 DEFAULT_ORDER상의 위치에 맞게 끼워넣음
          let finalOrder = [...filtered];
          
          // DEFAULT_ORDER를 순회하며 missing 항목을 올바른 위치에 삽입
          DEFAULT_ORDER.forEach((id, index) => {
            if (missing.includes(id)) {
              // 해당 ID를 원래 있어야 할 인덱스 근처로 삽입 시도
              finalOrder.splice(index, 0, id);
            }
          });

          // 중복 제거 및 유효성 검증
          const uniqueOrder = Array.from(new Set(finalOrder)).filter(id => Object.values(SECTION_IDS).includes(id));
          
          setSectionOrder(uniqueOrder);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(uniqueOrder));
        } else {
          setSectionOrder(filtered);
        }
      }
    } catch (e) {
      console.warn("Failed to load sidebar order", e);
    }

    // [New] 업데이트 알림 리스너
    if ((window as any).electronAPI && (window as any).electronAPI.onUpdateStatusChanged) {
      (window as any).electronAPI.onUpdateStatusChanged((data: any) => {
        if (data && data.isAvailable) setUpdateAvailable(true);
      });
    }
  }, []);

  // [Save] 순서 변경 시 로컬 스토리지에 저장
  // 질문하신 내용 확인: 드래그가 끝날 때마다 이 함수가 호출되어 순서가 영구 저장됩니다.
  const updateOrder = (newOrder: string[]) => {
    setSectionOrder(newOrder);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newOrder));
  };

  // Drag & Drop 핸들러
  const handleDragStart = (e: React.DragEvent, id: string) => {
    // 핸들을 잡지 않은 상태라면 드래그를 차단합니다.
    if (!isHandleActiveRef.current) {
      e.preventDefault();
      return;
    }

    draggedItemRef.current = id;

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);

    // 스타일 변경 지연 (브라우저 렌더링 이슈 방지)
    setTimeout(() => {
      setDraggedItem(id);
    }, 0);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const currentDrag = draggedItemRef.current;
    if (!currentDrag || currentDrag === targetId) return;

    const currentIndex = sectionOrder.indexOf(currentDrag);
    const targetIndex = sectionOrder.indexOf(targetId);

    if (currentIndex !== -1 && targetIndex !== -1) {
      const newOrder = [...sectionOrder];
      newOrder.splice(currentIndex, 1);
      newOrder.splice(targetIndex, 0, currentDrag);

      setSectionOrder(newOrder);
    }
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    draggedItemRef.current = null;
    isHandleActiveRef.current = false;
    // 최종 순서 저장 (다음 실행 시 유지됨)
    updateOrder(sectionOrder);
  };

  const renderSection = (id: string) => {
    switch (id) {
      case SECTION_IDS.FILE:
        return <FileSection onFileLoad={onFileLoad} onReset={onReset} onRescue={onRescue} fileName={fileName} isRescued={isRescued} isProblematic={isProblematic} />;
      case SECTION_IDS.TEMPLATE:
        return <TemplateSection onReset={onReset} />;
      case SECTION_IDS.PAPER:
        return <PaperSection />;
      case SECTION_IDS.TRIM:
        return <TrimBleedSection />;
      case SECTION_IDS.LAYOUT:
        return <LayoutSection onBackFileLoad={onBackFileLoad} />;
      case SECTION_IDS.GUTTER:
        return <GutterSection />;
      case SECTION_IDS.MARKS:
        return <MarksSection />;
      case SECTION_IDS.UTILITY:
        return <PdfUtilitySection />;
      default:
        return null;
    }
  };

  return (
    <div className="w-[360px] h-full bg-zinc-900 border-r border-zinc-700 flex flex-col shadow-xl z-20 text-zinc-100 overflow-hidden">
      {/* Header */}
      <div className="px-4 border-b border-zinc-700 flex items-center space-x-3 bg-zinc-950 h-14 shrink-0 drag-region select-none transition-all">
        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-blue-900/50">
          <Layout size={18} />
        </div>
        <div>
          <h1 className="font-bold text-zinc-100 text-lg tracking-tight leading-none">EzImpo {APP_VERSION}</h1>
          <div className="flex items-center space-x-1.5 mt-0.5">
            <p className="text-[10px] text-zinc-500">Professional Ultra Edition</p>
            {isX64 && (
              <span className="px-1 py-0.5 bg-zinc-800 text-zinc-400 rounded text-[9px] font-mono leading-none border border-zinc-700 mt-1">x64</span>
            )}
            {updateAvailable && (
              <button
                onClick={() => {
                  if ((window as any).electronAPI && (window as any).electronAPI.checkForUpdates) {
                    (window as any).electronAPI.checkForUpdates(true);
                  }
                }}
                className="px-2.5 py-1.5 bg-yellow-500 hover:bg-yellow-400 text-yellow-950 font-bold rounded shadow-lg shadow-yellow-500/20 text-[11px] leading-none transition-transform active:scale-[0.95] relative"
                style={{ left: '38px', bottom: '11px', WebkitAppRegion: 'no-drag' } as any}
                title="최신 버전 업데이트 설치"
              >
                업데이트 알림
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content Area with Drag & Drop */}
      <div className="flex-1 overflow-y-auto p-[clamp(2px,0.5vh,10px)] custom-scrollbar flex flex-col gap-[clamp(2px,0.5vh,6px)]">
        <KeywordManager />
        {sectionOrder.map((id) => (
          <div
            key={id}
            draggable
            onDragStart={(e) => handleDragStart(e, id)}
            onDragOver={(e) => handleDragOver(e, id)}
            onDragEnd={handleDragEnd}
            // [FIX] 카드 본체(내용물)를 클릭했을 때는 드래그 권한을 false로 초기화
            onMouseDown={() => { isHandleActiveRef.current = false; }}
            className={`transition-all duration-200 ease-out group relative ${draggedItem === id ? 'opacity-50 scale-[0.98] z-50 ring-2 ring-blue-500/50 rounded-lg' : 'opacity-100'
              }`}
          >
            {/* 드래그 핸들 (Top Center) */}
            <div className="absolute -top-1.5 left-0 right-0 flex justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 hover:z-[60]">
              <div
                className="drag-handle bg-zinc-800/90 border border-zinc-600/80 text-zinc-400 hover:text-white hover:border-zinc-400 rounded-full w-24 h-2.5 shadow-sm cursor-grab active:cursor-grabbing hover:scale-105 transition-transform flex items-center justify-center pointer-events-auto"
                // [FIX] 핸들을 클릭했을 때만 드래그 권한 부여 (stopPropagation으로 본체 클릭 이벤트 방지)
                // mouseLeave 제거하여 빠른 이동 시 끊김 방지
                onMouseDown={(e) => {
                  e.stopPropagation();
                  isHandleActiveRef.current = true;
                }}
              >
                <GripHorizontal size={14} className="scale-x-150" strokeWidth={2} />
              </div>
            </div>

            {/* 섹션 컨텐츠 - 드래그 중에는 내용 클릭 방지 */}
            <div className={`transition-all ${draggedItem === id ? 'pointer-events-none' : ''}`}>
              {renderSection(id)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});
