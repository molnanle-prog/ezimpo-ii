import React, { useState } from 'react';
import { useSettings } from '../state/AppContext';
import { X, Trash2, Tag, FileText, Layout, Layers, Hash, Plus, Edit2, Check } from 'lucide-react';
import { IMPOSITION_LABELS, SMART_KEYWORDS, PAPER_PRESETS } from '../constants';
import { ImpositionMode, UserKeyword, StorableJobSettings } from '../types';

export const KeywordManagerModal: React.FC = () => {
  const { state, dispatch } = useSettings();
  const [isAdding, setIsAdding] = useState(false);
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'layout' | 'paper' | 'marks' | 'binding' | 'numbering' | 'pageNumbering' | 'twoPage' | 'blankPage'>('layout');
  
  const [formData, setFormData] = useState<UserKeyword>(() => ({
    keyword: '',
    description: '',
    settings: { ...state.job } // 기본값으로 현재 작업 설정 사용
  }));

  if (!state.ui.showKeywordManager) return null;

  const handleClose = () => {
    dispatch({ type: 'TOGGLE_KEYWORD_MANAGER', payload: false });
    setIsAdding(false);
    setIsEditing(null);
  };

  const handleDelete = (keyword: string) => {
    if (confirm(`'${keyword}' 키워드를 삭제하시겠습니까?`)) {
      dispatch({ type: 'DELETE_USER_KEYWORD', payload: keyword });
    }
  };

  const handleStartAdd = () => {
    setFormData({
      keyword: '',
      description: '',
      settings: { ...state.job }
    });
    setIsAdding(true);
    setIsEditing(null);
    setActiveTab('layout');
  };

  const handleStartEdit = (uk: UserKeyword) => {
    setFormData({
      keyword: uk.keyword,
      description: uk.description || '',
      settings: { ...uk.settings }
    });
    setIsEditing(uk.keyword);
    setIsAdding(false);
    setActiveTab('layout');
  };

  const updateSetting = <K extends keyof StorableJobSettings>(key: K, value: StorableJobSettings[K]) => {
    setFormData(prev => ({
      ...prev,
      settings: { ...prev.settings, [key]: value }
    }));
  };

  const handleSave = () => {
    if (!formData.keyword.trim()) {
      alert('키워드를 입력해주세요.');
      return;
    }

    const exists = state.userKeywords.some(k => k.keyword === formData.keyword);

    if (isEditing) {
      if (isEditing !== formData.keyword && exists) {
        if (!confirm(`'${formData.keyword}' 키워드가 이미 존재합니다. 덮어쓰시겠습니까?`)) return;
      }
      dispatch({ 
        type: 'UPDATE_USER_KEYWORD', 
        payload: { oldKeyword: isEditing, newKeyword: formData } 
      });
      setIsEditing(null);
    } else {
      if (exists) {
        if (!confirm(`'${formData.keyword}' 키워드가 이미 존재합니다. 덮어쓰시겠습니까?`)) return;
      }
      dispatch({ type: 'ADD_USER_KEYWORD', payload: formData });
      setIsAdding(false);
    }
  };

  const handleKeywordChange = (v: string) => setFormData(p => ({ ...p, keyword: v }));
  const handleDescriptionChange = (v: string) => setFormData(p => ({ ...p, description: v }));

  const renderSection = () => {
    const s = formData.settings;
    switch (activeTab) {
      case 'layout':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">조판 모드</label>
                <select 
                  value={s.mode}
                  onChange={(e) => updateSetting('mode', e.target.value as ImpositionMode)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                >
                  {Object.entries(IMPOSITION_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">배열 (행 x 열)</label>
                <div className="flex items-center gap-2">
                  <input type="number" value={s.rows} onChange={(e) => updateSetting('rows', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                  <span className="text-zinc-600">x</span>
                  <input type="number" value={s.cols} onChange={(e) => updateSetting('cols', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">재단 사이즈 (mm)</label>
                <div className="flex items-center gap-2">
                  <input type="number" value={s.trimWidth} onChange={(e) => updateSetting('trimWidth', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                  <span className="text-zinc-600">x</span>
                  <input type="number" value={s.trimHeight} onChange={(e) => updateSetting('trimHeight', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                </div>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">간격 (mm)</label>
                <div className="flex items-center gap-2">
                  <input type="number" value={s.gutterHorizontal} onChange={(e) => updateSetting('gutterHorizontal', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                  <span className="text-zinc-600">x</span>
                  <input type="number" value={s.gutterVertical} onChange={(e) => updateSetting('gutterVertical', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                </div>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">원본 회전 및 정렬</label>
                <select 
                  value={s.contentRotation}
                  onChange={(e) => updateSetting('contentRotation', Number(e.target.value) as any)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value={0}>기본 (0°)</option>
                  <option value={90}>90° 회전</option>
                  <option value={180}>180° 회전</option>
                  <option value={270}>270° 회전</option>
                </select>
              </div>
              <div className="form-group pt-4 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.autoFlow} onChange={(e) => updateSetting('autoFlow', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">자동 흐름(Auto Flow)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.keepRatio} onChange={(e) => updateSetting('keepRatio', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">비율 유지 (Keep Ratio)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.fullBleedMode} onChange={(e) => updateSetting('fullBleedMode', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">풀블리드 (양쪽 정렬)</span>
                </label>
              </div>
            </div>
            {s.mode === ImpositionMode.NUp && (
              <div className="p-3 bg-zinc-950/50 rounded-lg border border-zinc-800 grid grid-cols-2 gap-4">
                <div className="flex items-center">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={s.nUpStackOrder || false} onChange={(e) => updateSetting('nUpStackOrder', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                    <span className="text-[11px] text-zinc-400">세로 방향으로 쌓기 (N-Pattern)</span>
                  </label>
                </div>
                <div className="flex items-center">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={s.nUpReverseOrder || false} onChange={(e) => updateSetting('nUpReverseOrder', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                    <span className="text-[11px] text-zinc-400">순서 뒤집기 (역순)</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        );
      case 'paper':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="form-group">
              <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">출력 용지 프리셋</label>
              <input 
                type="text" 
                value={s.paperName}
                onChange={(e) => {
                  const name = e.target.value;
                  const preset = PAPER_PRESETS.find(p => p.name === name);
                  setFormData(p => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      paperName: name,
                      paperWidth: preset?.width || p.settings.paperWidth,
                      paperHeight: preset?.height || p.settings.paperHeight
                    }
                  }));
                }}
                list="paper-presets-modal"
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
              />
              <datalist id="paper-presets-modal">
                {PAPER_PRESETS.map(p => <option key={p.name} value={p.name} />)}
              </datalist>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">직접 입력 (가로 x 세로)</label>
                <div className="flex items-center gap-2">
                  <input type="number" value={s.paperWidth} onChange={(e) => updateSetting('paperWidth', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                  <span className="text-zinc-600">x</span>
                  <input type="number" value={s.paperHeight} onChange={(e) => updateSetting('paperHeight', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm text-center" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.rotatePaper} onChange={(e) => updateSetting('rotatePaper', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-300 font-bold">용지 가로 출력</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.doubleSided} onChange={(e) => updateSetting('doubleSided', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-300 font-bold">양면 인쇄(Duplex)</span>
                </label>
              </div>
            </div>
            <div className="p-3 bg-zinc-950/50 rounded-lg border border-zinc-800 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={s.enableAutoRotate} onChange={(e) => updateSetting('enableAutoRotate', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">가로 문서 자동 정방향 회전</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={s.fixPageGeometry} onChange={(e) => updateSetting('fixPageGeometry', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">지오메트리 보정 (Fix Geometry)</span>
              </label>
            </div>
          </div>
        );
      case 'marks':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">블리드 (도련)</label>
                <input type="number" step="0.1" value={s.bleed} onChange={(e) => updateSetting('bleed', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">크롭마크 오프셋</label>
                <input type="number" step="0.1" value={s.cropMarkOffset} onChange={(e) => updateSetting('cropMarkOffset', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2">
              <label className="flex items-center gap-2 p-2.5 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.showCropMarks} onChange={(e) => updateSetting('showCropMarks', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">크롭마크</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.showBleedMarks} onChange={(e) => updateSetting('showBleedMarks', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">도련마크</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.showJobInfo} onChange={(e) => updateSetting('showJobInfo', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">작업정보</span>
              </label>
            </div>
          </div>
        );
      case 'binding':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">제본 간격 (Binding Gutter)</label>
                <input type="number" value={s.bindingGutter} onChange={(e) => updateSetting('bindingGutter', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">밀림 보정 (무게 GSM / 수동 mm)</label>
                <div className="flex gap-2">
                  <input type="number" placeholder="GSM" value={s.creepPaperWeight} onChange={(e) => updateSetting('creepPaperWeight', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-2 text-white text-sm" />
                  <input type="number" step="0.1" placeholder="mm" value={s.creepMargin} onChange={(e) => updateSetting('creepMargin', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-2 text-white text-sm" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center gap-2 p-3 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.stepAndRepeatRotateBackside} onChange={(e) => updateSetting('stepAndRepeatRotateBackside', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">뒷면 180도 회전</span>
              </label>
              <label className="flex items-center gap-2 p-3 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.saddleStitchCopy} onChange={(e) => updateSetting('saddleStitchCopy', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">중철 복제 기능</span>
              </label>
              <label className="flex items-center gap-2 p-3 bg-zinc-950 rounded-lg border border-zinc-800 cursor-pointer">
                <input type="checkbox" checked={s.rotatePage1} onChange={(e) => updateSetting('rotatePage1', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                <span className="text-[11px] text-zinc-300">첫 페이지 회전 (표지용)</span>
              </label>
            </div>
          </div>
        );
      case 'numbering':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="p-3 bg-zinc-950 rounded-lg border border-zinc-800">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-300 text-xs">
                <input type="checkbox" checked={s.numbering?.enabled || false} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), enabled: e.target.checked })} className="w-4 h-4 rounded bg-zinc-900 border-zinc-700" />
                넘버링(Stamp) 기능 활성화
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">자릿수 / 시작번호</label>
                <div className="flex gap-2">
                  <input type="number" placeholder="자리" value={s.numbering?.digits || 0} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), digits: Number(e.target.value) })} className="w-16 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-2 text-white text-sm" />
                  <input type="number" placeholder="시작" value={s.numbering?.startNumber || 0} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), startNumber: Number(e.target.value) })} className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">증감 간격 (Step)</label>
                <input type="number" value={s.numbering?.step || 0} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), step: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">접두사 / 접미사</label>
                <div className="flex gap-2">
                   <input type="text" placeholder="접두" value={s.numbering?.prefix || ''} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), prefix: e.target.value })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                   <input type="text" placeholder="접미" value={s.numbering?.suffix || ''} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), suffix: e.target.value })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1 pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.numbering?.cutAndStack || false} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), cutAndStack: e.target.checked })} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">컷앤스택(Cut & Stack)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.numbering?.reverseOrder || false} onChange={(e) => updateSetting('numbering', { ...(s.numbering || {}), reverseOrder: e.target.checked })} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">역순 인쇄</span>
                </label>
              </div>
            </div>
          </div>
        );
      case 'pageNumbering':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="p-3 bg-zinc-950 rounded-lg border border-zinc-800">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-300 text-xs">
                <input type="checkbox" checked={s.pageNumbering?.enabled || false} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), enabled: e.target.checked })} className="w-4 h-4 rounded bg-zinc-900 border-zinc-700" />
                페이지 번호 매기기 활성화
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">시작 페이지 / 시작 번호</label>
                <div className="flex gap-2">
                  <input type="number" placeholder="시작P" value={s.pageNumbering?.startAtPage || 1} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), startAtPage: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                  <input type="number" placeholder="번호" value={s.pageNumbering?.pageStartingNumber || 1} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), pageStartingNumber: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">포맷 (예: {'{page}'} / {'{total}'})</label>
                <div className="flex gap-2">
                  <input type="text" value={s.pageNumbering?.format || ''} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), format: e.target.value })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                  <input type="number" placeholder="크기" value={s.pageNumbering?.fontSize || 10} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), fontSize: Number(e.target.value) })} className="w-20 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">위치 지정</label>
                <select 
                  value={s.pageNumbering?.position || 'bottom-center'}
                  onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), position: e.target.value as any })}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                >
                  <option value="bottom-center">하단 중앙</option>
                  <option value="bottom-outside">하단 바깥쪽</option>
                  <option value="bottom-inside">하단 안쪽</option>
                  <option value="top-center">상단 중앙</option>
                  <option value="top-outside">상단 바깥쪽</option>
                  <option value="top-inside">상단 안쪽</option>
                </select>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">오프셋 (X / Y mm)</label>
                <div className="flex gap-2">
                  <input type="number" value={s.pageNumbering?.offsetX || 10} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), offsetX: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                  <input type="number" value={s.pageNumbering?.offsetY || 10} onChange={(e) => updateSetting('pageNumbering', { ...(s.pageNumbering || {}), offsetY: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
            </div>
          </div>
        );
      case 'twoPage':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="p-3 bg-zinc-950 rounded-lg border border-zinc-800">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-300 text-xs">
                <input type="checkbox" checked={s.twoPageLayoutMode || false} onChange={(e) => updateSetting('twoPageLayoutMode', e.target.checked)} className="w-4 h-4 rounded bg-zinc-900 border-zinc-700" />
                2P 상하배치 기능 활성화
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">슬라이드 가로폭 / 간격 (mm)</label>
                <div className="flex gap-2">
                  <input type="number" value={s.twoPageSlideWidth} onChange={(e) => updateSetting('twoPageSlideWidth', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                  <input type="number" value={s.twoPageGap} onChange={(e) => updateSetting('twoPageGap', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
              <div className="form-group">
                 <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">수직 / 수평 오프셋 (mm)</label>
                 <div className="flex gap-2">
                   <input type="number" value={s.twoPageVerticalOffset} onChange={(e) => updateSetting('twoPageVerticalOffset', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                   <input type="number" value={s.twoPageHorizontalOffset} onChange={(e) => updateSetting('twoPageHorizontalOffset', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
                 </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group pt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={s.twoPageBorderEnabled || false} onChange={(e) => updateSetting('twoPageBorderEnabled', e.target.checked)} className="w-3.5 h-3.5 rounded bg-zinc-900 border-zinc-700" />
                  <span className="text-[11px] text-zinc-400">외곽선 표시</span>
                </label>
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">외곽선 두께 (pt)</label>
                <input type="number" step="0.1" value={s.twoPageBorderThickness} onChange={(e) => updateSetting('twoPageBorderThickness', Number(e.target.value))} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>
          </div>
        );
      case 'blankPage':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
            <div className="p-3 bg-zinc-950 rounded-lg border border-zinc-800">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-300 text-xs">
                <input type="checkbox" checked={s.blankPageConfig?.enabled || false} onChange={(e) => updateSetting('blankPageConfig', { ...(s.blankPageConfig || {}), enabled: e.target.checked })} className="w-4 h-4 rounded bg-zinc-900 border-zinc-700" />
                빈 페이지 삽입 활성화
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">앞면지 매수 (Sheet)</label>
                <input type="number" value={s.blankPageConfig?.frontCount || 0} onChange={(e) => updateSetting('blankPageConfig', { ...(s.blankPageConfig || {}), frontCount: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div className="form-group">
                <label className="text-[10px] text-zinc-500 font-bold mb-1 block uppercase">뒷면지 매수 (Sheet)</label>
                <input type="number" value={s.blankPageConfig?.backCount || 0} onChange={(e) => updateSetting('blankPageConfig', { ...(s.blankPageConfig || {}), backCount: Number(e.target.value) })} className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-zinc-900 border border-zinc-700 w-full max-w-2xl max-h-[90vh] rounded-xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/20 rounded-lg">
              <Tag className="text-blue-400" size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">개인 스마트 키워드 관리</h2>
              <p className="text-[10px] text-zinc-400">파일명에서 키워드를 감지하여 자동으로 조판을 설정합니다. (예: "명함", "중철")</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isAdding && !isEditing && (
              <button 
                onClick={handleStartAdd}
                className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all"
              >
                <Plus size={14} />
                직접 추가
              </button>
            )}
            <button 
              onClick={handleClose}
              className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* List Content */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-zinc-900/30">
          {/* Add/Edit Form */}
          {(isAdding || isEditing) && (
            <div className="mb-6 bg-zinc-800/80 border border-zinc-700 rounded-xl overflow-hidden shadow-2xl">
              <div className="p-4 bg-zinc-800/50 border-b border-zinc-700 flex items-center justify-between">
                <input 
                  type="text" 
                  value={formData.keyword}
                  onChange={(e) => handleKeywordChange(e.target.value)}
                  placeholder="감지할 키워드 입력 (예: 명함, 90)"
                  className="bg-transparent text-lg font-bold text-white outline-none w-full border-b border-zinc-700 focus:border-blue-500 pb-1"
                />
              </div>
              
              {/* Tabs */}
              <div className="flex border-b border-zinc-700 overflow-x-auto custom-scrollbar no-scrollbar">
                {(['layout', 'paper', 'marks', 'binding', 'numbering', 'pageNumbering', 'twoPage', 'blankPage'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider transition-all whitespace-nowrap flex-shrink-0 ${
                      activeTab === tab ? 'text-blue-400 border-b-2 border-blue-500 bg-blue-500/5' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {tab === 'layout' ? '조판' : 
                     tab === 'paper' ? '용지' : 
                     tab === 'marks' ? '표식' : 
                     tab === 'binding' ? '제본' : 
                     tab === 'numbering' ? '넘버링' :
                     tab === 'pageNumbering' ? 'P번호' :
                     tab === 'twoPage' ? '2P-UP' : '빈페이지'}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {renderSection()}
                
                <div className="mt-6 flex justify-between items-center pt-4 border-t border-zinc-700/50">
                   <input 
                    type="text" 
                    value={formData.description}
                    onChange={(e) => handleDescriptionChange(e.target.value)}
                    placeholder="설명 추가 (선택사항)"
                    className="bg-transparent text-[11px] text-zinc-500 outline-none w-1/2"
                  />
                  <div className="flex gap-2">
                    <button onClick={() => { setIsAdding(false); setIsEditing(null); }} className="px-4 py-1.5 text-zinc-400 hover:text-white text-xs">취소</button>
                    <button onClick={handleSave} className="px-6 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-2">
                      <Check size={14} /> 저장하기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {state.userKeywords.length === 0 && !isAdding ? (
            <div className="flex flex-col items-center justify-center py-20 text-zinc-500 gap-4">
              <Tag size={48} strokeWidth={1} className="opacity-20" />
              <div className="text-center">
                <p className="font-medium text-zinc-400">등록된 키워드가 없습니다.</p>
                <p className="text-xs mt-1 mb-4">키워드를 추가하여 편리하게 사용하세요.</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {state.userKeywords.map((uk) => {
                const s = uk.settings;
                const modeLabel = IMPOSITION_LABELS[s.mode]?.split('(')[0] || s.mode;
                
                return (
                  <div 
                    key={uk.keyword}
                    className="group bg-zinc-800/40 border border-zinc-700/50 hover:border-blue-500/50 rounded-xl p-4 transition-all hover:bg-zinc-800/60"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex flex-col gap-3 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="bg-blue-600/20 text-blue-400 px-2.5 py-1 rounded-md text-xs font-bold border border-blue-500/30">
                            #{uk.keyword}
                          </span>
                          {uk.description && <span className="text-[10px] text-zinc-500 truncate max-w-[200px]">{uk.description}</span>}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-4">
                          <div className="flex items-center gap-1.5 text-zinc-400 text-xs">
                            <Layout size={12} className="opacity-50" />
                            <span className="truncate">{modeLabel}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-zinc-400 text-xs">
                            <FileText size={12} className="opacity-50" />
                            <span className="truncate">{s.paperName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-zinc-400 text-xs">
                            <Layers size={12} className="opacity-50" />
                            <span>{s.rows}x{s.cols}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-zinc-400 text-xs">
                            <Hash size={12} className="opacity-50" />
                            <span>{Math.round(s.trimWidth || 0)}x{Math.round(s.trimHeight || 0)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => handleStartEdit(uk)}
                          className="p-2 text-zinc-500 hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-all"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button 
                          onClick={() => handleDelete(uk.keyword)}
                          className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-950/50 flex justify-end items-center">
          <button 
            onClick={handleClose}
            className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-bold rounded-lg transition-colors"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

