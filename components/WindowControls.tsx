
import React, { useState, useEffect } from 'react';
import { Minus, Square, X, Copy } from 'lucide-react';

export const WindowControls: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);
  
  // Electron 환경인지 확인
  const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;

  useEffect(() => {
    if (isElectron) {
      // 윈도우 상태 변경 감지 리스너 등록
      (window as any).electronAPI.onWindowStateChange((state: string) => {
        setIsMaximized(state === 'maximized');
      });
    }
  }, [isElectron]);

  const handleMinimize = (e: React.MouseEvent) => {
    e.stopPropagation(); // 이벤트 버블링 방지
    if (isElectron) (window as any).electronAPI.minimize();
    else console.log("Minimize clicked (Web Preview)");
  };

  const handleMaximize = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isElectron) {
        (window as any).electronAPI.maximize();
    } else {
        setIsMaximized(!isMaximized);
        console.log("Maximize clicked (Web Preview)");
    }
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isElectron) (window as any).electronAPI.close();
    else console.log("Close clicked (Web Preview)");
  };

  return (
    <div className="flex items-center gap-0 h-full no-drag relative z-50">
      <button
        onClick={handleMinimize}
        className="w-12 h-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors no-drag cursor-pointer"
        title="최소화"
        type="button"
      >
        <Minus size={18} />
      </button>
      <button
        onClick={handleMaximize}
        className="w-12 h-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors no-drag cursor-pointer"
        title={isMaximized ? "이전 크기로 복원" : "최대화"}
        type="button"
      >
        {isMaximized ? (
          <Copy size={16} className="transform rotate-180" /> 
        ) : (
          <Square size={16} />
        )}
      </button>
      <button
        onClick={handleClose}
        className="w-12 h-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-red-600 transition-colors no-drag cursor-pointer"
        title="닫기"
        type="button"
      >
        <X size={20} />
      </button>
    </div>
  );
};
