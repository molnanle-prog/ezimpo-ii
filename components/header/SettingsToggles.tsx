
import React, { useState } from 'react';
import { Hash, Binary, MonitorPlay, FilePlus, Layers } from 'lucide-react';
import { useSettings } from '../../state/AppContext';
import { ImpositionMode } from '../../types';
import { PdfMergeModal } from '../PdfMergeModal';

interface SettingsTogglesProps {
  onFileLoad: (file: File, isReplacement: boolean) => void;
}

export const SettingsToggles: React.FC<SettingsTogglesProps> = ({ onFileLoad }) => {
  const { state: { job: settings, ui }, dispatch } = useSettings();
  const [showMergeModal, setShowMergeModal] = useState(false);

  const toggleInspector = (field: 'showNumberingInspector' | 'showPageNumberingInspector' | 'showTwoPageInspector' | 'showBlankPageInspector') => {
    dispatch({ 
      type: 'SET_UI_SETTING', 
      payload: { field, value: !ui[field] } 
    });
  };

  const isStepAndRepeat = settings.mode === ImpositionMode.StepAndRepeat;
  const isPerfectBinding = settings.mode === ImpositionMode.PerfectBinding;
  
  // 패널이 열려 있는지 (UI 상태)
  const isNumPanelOpen = !!ui.showNumberingInspector;
  const isPagePanelOpen = !!ui.showPageNumberingInspector;
  const isTwoPPanelOpen = !!ui.showTwoPageInspector;
  const isBlankPanelOpen = !!ui.showBlankPageInspector;

  // 기능이 실제로 켜져 있는지 (데이터 상태)
  const isNumEnabled = settings.numbering.enabled;
  const isPageEnabled = settings.pageNumbering.enabled;
  const isTwoPEnabled = settings.twoPageLayoutMode;
  const isBlankEnabled = settings.blankPageConfig.enabled;

  /**
   * 상호 배타적 로직 강화:
   * 1. 넘버링은 '페이지 번호'나 '2P'가 켜져 있거나 설정창이 열려 있으면 절대 클릭 불가
   * 2. 페이지 번호/2P는 '넘버링'이 켜져 있거나 설정창이 열려 있으면 절대 클릭 불가
   */
  const isNumberingForbidden = isPageEnabled || isPagePanelOpen || isTwoPEnabled || isTwoPPanelOpen || !isStepAndRepeat;
  const isOthersForbidden = isNumEnabled || isNumPanelOpen;
  
  // [Modified] 빈페이지 삽입은 무선제본 모드에서만 사용 가능
  const isBlankForbidden = isOthersForbidden || !isPerfectBinding;

  return (
    <>
      <div className="flex items-center space-x-4 shrink-0">
        
        {/* PDF 병합 유틸리티 버튼 (블루 테마) */}
        <button
          onClick={() => setShowMergeModal(true)}
          className="flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all text-xs font-black uppercase tracking-tight whitespace-nowrap bg-blue-500/10 border-blue-500/50 text-blue-400 hover:bg-blue-500/20 hover:text-white"
          title="PDF 병합 유틸리티"
        >
          <Layers size={14} />
          <span>PDF 병합</span>
        </button>

        <div className="w-px h-4 bg-zinc-800 mx-2"></div>

        {/* 0. 앞,뒤 면지 버튼 (핑크 테마) - 무선제본 전용 */}
        <button
          onClick={() => toggleInspector('showBlankPageInspector')}
          disabled={isBlankForbidden}
          className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all text-xs font-black uppercase tracking-tight whitespace-nowrap relative ${
            isBlankPanelOpen
              ? 'bg-pink-600 border-pink-500 text-white shadow-lg shadow-pink-900/40 scale-105 z-10'
              : isBlankEnabled
              ? 'bg-pink-500/10 border-pink-500/50 text-pink-400'
              : 'bg-zinc-800/40 border-zinc-700 text-zinc-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed'
          }`}
          title={!isPerfectBinding ? '무선제본 마주보기 모드 전용' : isOthersForbidden ? '넘버링 기능 사용 중에는 선택 불가' : '앞,뒤 면지(빈페이지) 삽입'}
        >
          <div className="relative">
            <FilePlus size={14} className={isBlankEnabled || isBlankPanelOpen ? 'animate-pulse' : ''} />
            {isBlankEnabled && !isBlankPanelOpen && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-pink-400 rounded-full border border-zinc-950 animate-ping" />
            )}
          </div>
          <span>앞,뒤 면지</span>
          {isBlankEnabled && !isBlankPanelOpen && (
            <span className="text-[8px] ml-1 bg-pink-500/30 px-1.5 py-0.5 rounded font-black text-pink-300 ring-1 ring-pink-500/30">ON</span>
          )}
        </button>

        {/* 1. 넘버링 버튼 (인디고 테마) */}
        <button
          onClick={() => toggleInspector('showNumberingInspector')}
          disabled={isNumberingForbidden}
          className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all text-xs font-black uppercase tracking-tight whitespace-nowrap relative ${
            isNumPanelOpen
              ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-900/40 scale-105 z-10'
              : isNumEnabled
              ? 'bg-indigo-500/10 border-indigo-500/50 text-indigo-400'
              : 'bg-zinc-800/40 border-zinc-700 text-zinc-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed'
          }`}
          title={!isStepAndRepeat ? '낱장 복제 모드 전용' : isNumPanelOpen ? '설정 닫기' : '가변 넘버링 설정'}
        >
          <div className="relative">
            <Hash size={14} className={isNumEnabled || isNumPanelOpen ? 'animate-pulse' : ''} />
            {isNumEnabled && !isNumPanelOpen && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-indigo-400 rounded-full border border-zinc-950 animate-ping" />
            )}
          </div>
          <span>넘버링</span>
          {isNumEnabled && !isNumPanelOpen && (
            <span className="text-[8px] ml-1 bg-indigo-500/30 px-1.5 py-0.5 rounded font-black text-indigo-300 ring-1 ring-indigo-500/30">ON</span>
          )}
        </button>

        {/* 2. 페이지 번호 버튼 (에메랄드 테마) */}
        <button
          onClick={() => toggleInspector('showPageNumberingInspector')}
          disabled={isOthersForbidden}
          className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all text-xs font-black uppercase tracking-tight whitespace-nowrap relative ${
            isPagePanelOpen
              ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg shadow-emerald-900/40 scale-105 z-10'
              : isPageEnabled
              ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400'
              : 'bg-zinc-800/40 border-zinc-700 text-zinc-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed'
          }`}
          title={isOthersForbidden ? '넘버링 기능 사용 중에는 선택 불가' : '페이지 번호 설정'}
        >
          <div className="relative">
            <Binary size={14} className={isPageEnabled || isPagePanelOpen ? 'animate-pulse' : ''} />
            {isPageEnabled && !isPagePanelOpen && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-400 rounded-full border border-zinc-950 animate-ping" />
            )}
          </div>
          <span>페이지 번호</span>
          {isPageEnabled && !isPagePanelOpen && (
            <span className="text-[8px] ml-1 bg-emerald-500/30 px-1.5 py-0.5 rounded font-black text-emerald-300 ring-1 ring-emerald-500/30">ON</span>
          )}
        </button>

        {/* 3. 2P 상하배치 버튼 (오렌지 테마) */}
        <button
          onClick={() => toggleInspector('showTwoPageInspector')}
          disabled={isOthersForbidden}
          className={`flex items-center space-x-2 px-3 py-1.5 rounded-full border transition-all text-xs font-black uppercase tracking-tight whitespace-nowrap relative ${
            isTwoPPanelOpen
              ? 'bg-orange-600 border-orange-500 text-white shadow-lg shadow-orange-900/40 scale-105 z-10'
              : isTwoPEnabled
              ? 'bg-orange-500/10 border-orange-500/50 text-orange-400'
              : 'bg-zinc-800/40 border-zinc-700 text-zinc-500 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed'
          }`}
          title={isOthersForbidden ? '넘버링 기능 사용 중에는 선택 불가' : '2P 상하배치 설정'}
        >
          <div className="relative">
            <MonitorPlay size={14} className={isTwoPEnabled || isTwoPPanelOpen ? 'animate-pulse' : ''} />
            {isTwoPEnabled && !isTwoPPanelOpen && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-orange-400 rounded-full border border-zinc-950 animate-ping" />
            )}
          </div>
          <span>2P 상하배치</span>
          {isTwoPEnabled && !isTwoPPanelOpen && (
            <span className="text-[8px] ml-1 bg-orange-500/30 px-1.5 py-0.5 rounded font-black text-orange-300 ring-1 ring-orange-500/30">ON</span>
          )}
        </button>
      </div>

      <div style={{ display: showMergeModal ? 'block' : 'none' }}>
        <PdfMergeModal onClose={() => setShowMergeModal(false)} onFileLoad={onFileLoad} />
      </div>
    </>
  );
};
