import React from 'react';
import { X, Zap, Scissors, Trash2, Maximize, Files } from 'lucide-react';

interface ToolboxHeaderProps {
  activeTab: 'combine' | 'split' | 'edit' | 'size' | null;
  setActiveTab: (tab: 'combine' | 'split' | 'edit' | 'size' | null) => void;
  onClose: () => void;
  isProcessing: boolean;
  statusMessage: string;
  progress: number;
}

export const ToolboxHeader: React.FC<ToolboxHeaderProps> = ({
  activeTab, setActiveTab, onClose, isProcessing, statusMessage, progress
}) => {
  const tabs = [
    { id: 'combine', label: '파일 병합', icon: <Files size={14} /> },
    { id: 'split', label: '페이지 분할', icon: <Scissors size={14} /> },
    { id: 'edit', label: '페이지 편집', icon: <Trash2 size={14} /> },
    { id: 'size', label: '사이즈/여백', icon: <Maximize size={14} /> },
  ] as const;

  return (
    <div className="flex flex-col border-b border-white/5 bg-zinc-950/50 backdrop-blur-md">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-600 rounded-xl shadow-[0_0_15px_rgba(37,99,235,0.4)]">
            <Zap size={20} className="text-white" />
          </div>
          <div>
            <h2 className="text-lg font-black text-white tracking-tighter uppercase">PDF Utility Suite</h2>
            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">Standalone Toolbox v1.9.38</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          {isProcessing && (
            <div className="flex flex-col items-end space-y-1 mr-4">
              <span className="text-[10px] font-black text-blue-400 animate-pulse">{statusMessage}</span>
              <div className="w-32 h-1 bg-zinc-900 rounded-full overflow-hidden border border-white/5">
                <div 
                  className="h-full bg-blue-500 transition-all duration-300" 
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <button 
            onClick={onClose}
            className="p-2 hover:bg-white/5 rounded-full transition-colors text-zinc-500 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex px-6 space-x-1 pb-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center space-x-2 px-5 py-3 text-[12px] font-black transition-all border-b-2 ${
              activeTab === tab.id 
                ? 'border-blue-500 text-blue-400 bg-blue-500/5' 
                : 'border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-white/5'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
