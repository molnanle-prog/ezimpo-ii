import React from 'react';
import { Files, RefreshCw, Shuffle, Layout } from 'lucide-react';
import { ToolboxMergeMode } from '../types/utility.types';

interface CombineSettingsProps {
  mode: ToolboxMergeMode | null;
  setMode: (mode: ToolboxMergeMode | null) => void;
  handleApplyMergeMode: (newMode: ToolboxMergeMode) => void;
}

export const CombineSettings: React.FC<CombineSettingsProps> = ({
  mode, setMode, handleApplyMergeMode
}) => {
  const modes = [
    { id: 'standard', label: '순차 병합', icon: <Files size={14} />, desc: '파일 순서대로 정직하게 합칩니다.' },
    { id: 'interleave', label: '교차 병합', icon: <Layout size={14} />, desc: '앞면과 뒷면 파일을 한 장씩 번갈아 합칩니다.' },
    { id: 'booklet', label: '중철 병합', icon: <RefreshCw size={14} />, desc: '책자 형태에 맞게 페이지를 재배치합니다.' },
    { id: 'shuffle', label: '셔플 병합', icon: <Shuffle size={14} />, desc: '불규칙한 페이지를 특정 규칙으로 섞습니다.' },
  ] as const;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => handleApplyMergeMode(m.id as ToolboxMergeMode)}
            className={`flex flex-col p-3 rounded-xl border-2 transition-all text-left ${
              mode === m.id 
                ? 'bg-blue-600/10 border-blue-500 shadow-[0_0_15px_rgba(37,99,235,0.1)]' 
                : 'bg-zinc-900/50 border-zinc-800/50 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center space-x-2 mb-1">
              <div className={mode === m.id ? 'text-blue-400' : 'text-zinc-500'}>
                {m.icon}
              </div>
              <span className={`text-[12px] font-black ${mode === m.id ? 'text-white' : 'text-zinc-400'}`}>
                {m.label}
              </span>
            </div>
            <p className="text-[10px] text-zinc-600 font-medium leading-relaxed">
              {m.desc}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
};
