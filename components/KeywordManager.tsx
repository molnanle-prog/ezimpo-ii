import React, { useState } from 'react';
import { useSettings } from '../state/AppContext';
import { Plus, Trash2, History, Settings2, ExternalLink } from 'lucide-react';
import { IMPOSITION_LABELS } from '../constants';

export const KeywordManager: React.FC = () => {
  const { state, dispatch } = useSettings();
  const [newKeyword, setNewKeyword] = useState('');
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const handleAddKeyword = () => {
    if (!newKeyword.trim() || selectedHistoryIndex === null) return;
    
    const historyItem = state.exportHistory[selectedHistoryIndex];
    dispatch({
      type: 'ADD_USER_KEYWORD',
      payload: {
        keyword: newKeyword.trim(),
        settings: historyItem.settings
      }
    });
    
    setNewKeyword('');
    setSelectedHistoryIndex(null);
  };

  const handleDeleteKeyword = (keyword: string) => {
    dispatch({ type: 'DELETE_USER_KEYWORD', payload: keyword });
  };

  return (
    <div className="flex flex-col gap-1.5 p-2 bg-slate-800/50 rounded-lg border border-slate-700/50">
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        onKeyDown={(e) => e.key === 'Enter' && setIsExpanded(!isExpanded)}
        tabIndex={0}
        role="button"
        className="flex items-center justify-between w-full text-slate-300 hover:text-white transition-colors cursor-pointer outline-none"
      >
        <div className="flex items-center gap-2 font-bold text-sm">
          <Settings2 size={16} className="text-blue-400" />
          개인 스마트 키워드 관리
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              dispatch({ type: 'TOGGLE_KEYWORD_MANAGER', payload: true });
            }}
            className="p-1 hover:bg-slate-700/50 rounded text-blue-400 transition-colors"
            title="상세 관리 창 열기"
          >
            <ExternalLink size={14} />
          </button>
          <div className="text-[10px] bg-slate-700 px-1.5 py-0.5 rounded text-slate-400">
            {state.userKeywords.length}개
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="flex flex-col gap-3 mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
          {/* 최근 내보내기 이력 선택 섹션 */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <History size={12} />
              최근 내보내기 이력 (최대 5건)
            </div>
            
            <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
              {state.exportHistory.length === 0 ? (
                <div className="text-[10px] text-slate-500 italic p-2 text-center bg-slate-900/30 rounded">
                  최근 내보내기 기록이 없습니다.
                </div>
              ) : (
                state.exportHistory.map((item, idx) => {
                  const s = item.settings;
                  const label = IMPOSITION_LABELS[s.mode]?.split('(')[0] || s.mode;
                  return (
                    <button
                      key={item.timestamp}
                      onClick={() => setSelectedHistoryIndex(idx)}
                      className={`text-left p-2 rounded text-[11px] border transition-all ${
                        selectedHistoryIndex === idx 
                          ? 'bg-blue-500/20 border-blue-500 text-blue-100' 
                          : 'bg-slate-900/50 border-slate-700 text-slate-400 hover:bg-slate-700/50'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-bold text-slate-200">{label}</span>
                        <span className="text-[9px] opacity-60">
                          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="opacity-80 leading-relaxed">
                        원본: {item.originalSize.width}x{item.originalSize.height}mm<br/>
                        재단: {s.trimWidth}x{s.trimHeight}mm | {s.paperName}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 키워드 입력 필드 */}
          {selectedHistoryIndex !== null && (
            <div className="flex flex-col gap-2 p-2 bg-blue-500/10 rounded border border-blue-500/20">
              <div className="text-[10px] text-blue-300 font-bold">매칭될 파일명 키워드 입력</div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder="예: 명함, 전단지, 쿠폰"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={handleAddKeyword}
                  disabled={!newKeyword.trim()}
                  className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white p-1 rounded transition-colors"
                >
                  <Plus size={18} />
                </button>
              </div>
            </div>
          )}

          {/* 등록된 키워드 목록 */}
          <div className="flex flex-col gap-1.5 mt-1 pt-2 border-t border-slate-700/50">
            <div className="text-[11px] text-slate-400 font-medium">등록된 사용자 정의 키워드</div>
            <div className="flex flex-wrap gap-1.5">
              {state.userKeywords.length === 0 ? (
                <div className="text-[10px] text-slate-600 italic">등록된 키워드가 없습니다.</div>
              ) : (
                state.userKeywords.map((uk) => (
                  <div 
                    key={uk.keyword}
                    className="flex items-center gap-1.5 bg-slate-700/50 text-slate-200 px-2 py-1 rounded-full text-[10px] group hover:bg-slate-700 hover:text-white transition-all border border-slate-600/50"
                  >
                    <span>{uk.keyword}</span>
                    <button 
                      onClick={() => handleDeleteKeyword(uk.keyword)}
                      className="text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
