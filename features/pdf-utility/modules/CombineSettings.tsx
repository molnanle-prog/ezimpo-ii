import React from 'react';
import { Files, RefreshCw, Shuffle, Layout, Plus } from 'lucide-react';
import { ToolboxMergeMode } from '../types/utility.types';

interface CombineSettingsProps {
  mode: ToolboxMergeMode | null;
  setMode: (mode: ToolboxMergeMode | null) => void;
  handleApplyMergeMode: (newMode: ToolboxMergeMode) => void;
  originalFilesCount: number; // [NEW] 원본 파일 개수
  showAlert: (msg: string) => void; // [NEW] 알림창 표시 함수
}

export const CombineSettings: React.FC<CombineSettingsProps> = ({
  mode, setMode, handleApplyMergeMode, originalFilesCount, showAlert
}) => {
    const modes = [
      { id: 'standard', label: '순차 병합', icon: <Files size={14} />, desc: '파일 순서대로 정직하게 합칩니다.' },
      { id: 'interleave', label: '교차 병합', icon: <Layout size={14} />, desc: '앞면과 뒷면 파일을 한 장씩 번갈아 합칩니다.' },
      { id: 'insert', label: '삽입 병합', icon: <Plus size={14} />, desc: '선택한 페이지 뒤로 다른 파일들을 끼워 넣습니다.' },
    ] as const;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => {
              // [NEW] 병합은 최소 2개 이상의 파일이 로드되었을 때만 가능
              if (originalFilesCount < 2) {
                showAlert("병합 작업할 다음 파일을 불러와주세요..");
                return;
              }

              if (m.id === 'insert') {
                setMode('insert');
              } else {
                handleApplyMergeMode(m.id as ToolboxMergeMode);
              }
            }}
            className={`group flex flex-col py-2 px-3 rounded-2xl border-2 transition-all duration-300 text-left relative overflow-hidden ${
              mode === m.id 
                ? 'bg-blue-600/10 border-blue-500 shadow-[0_8px_25px_rgba(37,99,235,0.2)] scale-[1.02]' 
                : 'bg-zinc-950/40 border-zinc-800/80 hover:border-zinc-600 hover:bg-zinc-800/40'
            }`}
          >
            {mode === m.id && (
              <div className="absolute top-0 right-0 w-16 h-16 bg-blue-500/10 blur-2xl rounded-full -mr-8 -mt-8 animate-pulse" />
            )}
            <div className="flex items-center space-x-3 mb-0.5 relative z-10">
              <div className={`p-1.5 rounded-lg transition-all duration-300 ${
                mode === m.id ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/40' : 'bg-zinc-800 text-zinc-500 group-hover:text-zinc-300'
              }`}>
                {m.icon}
              </div>
              <span className={`text-[13px] font-black tracking-tight ${mode === m.id ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200'}`}>
                {m.label}
              </span>
            </div>
            <p className="text-[10px] text-zinc-600 font-bold leading-tight relative z-10 group-hover:text-zinc-500 transition-colors">
              {m.desc}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
};
