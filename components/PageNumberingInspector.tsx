
import React from 'react';
import {
    Check, Bold, AlignCenter, PanelLeft, PanelRight, Type,
    FileDigit, Library, Binary, ZapOff, X, Wrench
} from 'lucide-react';
import { useSettings } from '../state/AppContext';
import { PageNumberingSettings } from '../types';
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { DebouncedNumberInput } from './ui/DebouncedNumberInput';

interface PageNumberingInspectorProps {
    onOpenManual?: (tab: any) => void;
}

export const PageNumberingInspector: React.FC<PageNumberingInspectorProps> = ({ onOpenManual }) => {
    const { state: { job: settings, userFonts }, dispatch } = useSettings();
    const { pageNumbering } = settings;

    const onClose = () => {
        dispatch({ type: 'SET_UI_SETTING', payload: { field: 'showPageNumberingInspector', value: false } });
    };

    const handleChange = (field: keyof PageNumberingSettings, value: any) => {
        dispatch({ type: 'SET_NESTED_SETTING', payload: { parent: 'pageNumbering', field, value } });
    };

    const insertCommand = (cmd: string, target: 'format' | 'formatEven') => {
        const val = target === 'format' ? pageNumbering.format : (pageNumbering.formatEven ?? '');
        handleChange(target, val + cmd);
    };

    const isCenterPos = pageNumbering.position === 'top-center' || pageNumbering.position === 'bottom-center';

    const positionPresetsTop: PageNumberingSettings['position'][] = ['top-inside', 'top-center', 'top-outside'];
    const positionPresetsBottom: PageNumberingSettings['position'][] = ['bottom-inside', 'bottom-center', 'bottom-outside'];

    const getPosIcon = (p: string) => {
        if (p.includes('inside')) return <PanelLeft size={14} />;
        if (p.includes('outside')) return <PanelRight size={14} />;
        return <AlignCenter size={14} />;
    };
    const getPosLabel = (p: string) => {
        if (p.includes('outside')) return '외각';
        if (p.includes('inside')) return '내각';
        return '중간';
    };

    return (
        <div className="flex flex-col bg-zinc-900 border-b border-zinc-800 last:border-b-0 animate-in slide-in-from-right duration-200">
            {/* 헤더: 에메랄드 색상으로 꽉 채움 */}
            <div className="h-12 flex items-center justify-between px-3 bg-emerald-600 shrink-0 shadow-lg border-b border-emerald-500">
                <div className="flex items-center space-x-2">
                    <Binary size={18} className="text-white" />
                    <span className="text-sm font-black text-white uppercase tracking-tighter">페이지 번호 상세 설정</span>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-white/20 rounded-lg text-white transition-all">
                    <X size={20} />
                </button>
            </div>

            {/* 본문: 여백을 좁히고 밀도를 높임 */}
            <div className="p-1 space-y-1 overflow-y-auto custom-scrollbar">
                {/* 기능 활성화 */}
                <div className="flex items-center justify-between bg-zinc-800/40 p-1 rounded-lg border border-zinc-700/50">
                    <span className="text-[11px] font-black text-zinc-300 uppercase ml-1">기능 사용</span>
                    <label className="relative inline-flex items-center cursor-pointer scale-75 origin-right">
                        <input type="checkbox" className="sr-only peer" checked={pageNumbering.enabled} onChange={(e) => handleChange('enabled', e.target.checked)} />
                        <div className="w-11 h-6 bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                    </label>
                </div>

                <div className={`space-y-1 ${!pageNumbering.enabled ? 'opacity-20 pointer-events-none' : ''}`}>
                    {/* 서체 설정 */}
                    <div className="grid grid-cols-[1fr_auto] gap-1">
                        <select className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] px-1 text-zinc-200 outline-none focus:border-emerald-500" value={pageNumbering.fontFamily} onChange={e => handleChange('fontFamily', e.target.value as any)}>
                            <optgroup label="기본 전문 폰트" className="bg-zinc-900 text-zinc-400 font-bold">
                                {PROFESSIONAL_FONTS.map(font => <option key={font.id} value={font.id} className="text-zinc-100">{font.name}</option>)}
                            </optgroup>
                                {userFonts && userFonts.length > 0 && (
                                    <optgroup label="사용자 추가 폰트" className="bg-zinc-900 text-emerald-400 font-bold">
                                        {userFonts.map(font => <option key={font.fileName} value={font.fileName} className="text-zinc-100">{font.name}</option>)}
                                    </optgroup>
                                )}
                            </select>
                            <button 
                                onClick={() => onOpenManual?.('fonts')}
                                className="w-7 h-7 rounded border border-zinc-700 bg-zinc-950 text-zinc-600 hover:text-emerald-400 hover:border-emerald-500/50 transition-all shrink-0 flex items-center justify-center group"
                                title="사용자 폰트 관리"
                            >
                                <Wrench size={12} className="group-hover:rotate-45 transition-transform" />
                            </button>
                        <div className="flex items-center bg-zinc-950 border border-zinc-700 rounded h-7 px-1">
                            <DebouncedNumberInput isInteger={true} className="w-10 bg-transparent text-center text-white text-[11px] outline-none font-bold" value={pageNumbering.fontSize} onChange={val => handleChange('fontSize', val)} />
                            <span className="text-zinc-600 text-[9px] font-bold mr-1">pt</span>
                            <button onClick={() => handleChange('bold', !pageNumbering.bold)} className={`w-6 h-6 rounded flex items-center justify-center transition-all ${pageNumbering.bold ? 'bg-emerald-600 text-white' : 'text-zinc-600 hover:text-zinc-400'}`}><Bold size={12} /></button>
                        </div>
                    </div>

                    {/* 서식 설정 */}
                    <div className="bg-zinc-950/40 p-1.5 rounded-lg border border-zinc-800 space-y-1">
                        <label className="block text-[10px] text-zinc-400 font-bold uppercase flex items-center"><Type size={10} className="mr-1 text-emerald-500" /> 번호 서식 (홀수/공통)</label>
                        <div className="flex space-x-1">
                            <input type="text" className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 px-2 text-[11px] text-white outline-none focus:border-emerald-500 font-mono" value={pageNumbering.format} onChange={e => handleChange('format', e.target.value)} />
                            <button onClick={() => insertCommand('{page}', 'format')} className="shrink-0 px-2 bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 font-bold rounded border border-zinc-700" title="현재 페이지 삽입">P</button>
                            <button onClick={() => insertCommand('{total}', 'format')} className="shrink-0 px-2 bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 font-bold rounded border border-zinc-700" title="전체 페이지 삽입">T</button>
                        </div>

                        <label className={`block text-[10px] text-zinc-400 font-bold uppercase flex items-center mt-1 ${isCenterPos ? 'opacity-50' : ''}`}>
                            <Type size={10} className="mr-1 text-emerald-500" /> 번호 서식 (짝수 전용)
                        </label>
                        <div className={`flex space-x-1 ${isCenterPos ? 'opacity-50 pointer-events-none' : ''}`}>
                            <input type="text" placeholder={isCenterPos ? "중앙 배치 시 비활성화됨" : "입력 시 짝수 페이지는 이 서식으로 표시"} className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 px-2 text-[11px] text-white outline-none focus:border-emerald-500 font-mono placeholder:text-zinc-700" value={pageNumbering.formatEven || ''} onChange={e => handleChange('formatEven', e.target.value)} disabled={isCenterPos} />
                            <button onClick={() => insertCommand('{page}', 'formatEven')} className="shrink-0 px-2 bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 font-bold rounded border border-zinc-700 disabled:opacity-50" title="현재 페이지 삽입" disabled={isCenterPos}>P</button>
                            <button onClick={() => insertCommand('{total}', 'formatEven')} className="shrink-0 px-2 bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-300 font-bold rounded border border-zinc-700 disabled:opacity-50" title="전체 페이지 삽입" disabled={isCenterPos}>T</button>
                        </div>
                    </div>

                    {/* 옵셋 및 시작점 */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">X 이동 (mm)</label>
                            <DebouncedNumberInput className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-emerald-500 font-bold" value={pageNumbering.offsetX} onChange={(val) => handleChange('offsetX', val)} />
                        </div>
                        <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">Y 이동 (mm)</label>
                            <DebouncedNumberInput className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-emerald-500 font-bold" value={pageNumbering.offsetY} onChange={(val) => handleChange('offsetY', val)} />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">시작 위치(P)</label>
                            <DebouncedNumberInput min="1" isInteger={true} className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-emerald-500 font-bold" value={pageNumbering.startAtPage} onChange={(val) => handleChange('startAtPage', Math.max(1, val))} />
                        </div>
                        <div>
                            <label className="block text-[10px] text-zinc-500 mb-0.5 font-bold uppercase tracking-tighter">시작 번호</label>
                            <DebouncedNumberInput isInteger={true} className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-emerald-500 font-bold" value={pageNumbering.pageStartingNumber} onChange={(val) => handleChange('pageStartingNumber', val)} />
                        </div>
                    </div>

                    {/* 번호 제외: 2줄로 확장 */}
                    <div className="bg-red-500/5 p-1.5 rounded-lg border border-red-500/10 space-y-1">
                        <label className="block text-[10px] text-red-400/80 font-bold uppercase flex items-center"><ZapOff size={10} className="mr-1" /> 제외 페이지 (예: 1, 3-5)</label>
                        <textarea
                            className="w-full bg-zinc-950 border border-zinc-800 rounded p-1 text-[11px] text-red-200 outline-none focus:border-red-500/30 font-mono resize-none"
                            rows={1}
                            value={pageNumbering.excludePages}
                            onChange={e => handleChange('excludePages', e.target.value)}
                            placeholder="제외할 페이지 번호를 입력하세요..."
                        />
                    </div>

                    {/* 위치 선택 */}
                    <div className="space-y-1 pt-0">
                        <span className="block text-[10px] text-zinc-400 font-bold uppercase text-center tracking-widest">번호 배치 앵커</span>
                        <div className="grid grid-cols-2 gap-1">
                            <div className="grid grid-cols-3 gap-0.5 bg-zinc-950 p-1 rounded-md border border-zinc-800">
                                {positionPresetsTop.map(p => (
                                    <button key={p} onClick={() => handleChange('position', p)} className={`flex flex-col items-center justify-center py-0.5 rounded transition-all ${pageNumbering.position === p ? 'bg-emerald-600 text-white' : 'text-zinc-700 hover:text-zinc-500'}`}>
                                        {getPosIcon(p)}
                                        <span className="text-[8px] font-black mt-0.5 uppercase">{getPosLabel(p)}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="grid grid-cols-3 gap-0.5 bg-zinc-950 p-1 rounded-md border border-zinc-800">
                                {positionPresetsBottom.map(p => (
                                    <button key={p} onClick={() => handleChange('position', p)} className={`flex flex-col items-center justify-center py-0.5 rounded transition-all ${pageNumbering.position === p ? 'bg-emerald-600 text-white' : 'text-zinc-700 hover:text-zinc-500'}`}>
                                        {getPosIcon(p)}
                                        <span className="text-[8px] font-black mt-0.5 uppercase">{getPosLabel(p)}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 하단 버튼 */}
            <div className="p-2 bg-zinc-950 border-t border-zinc-800 shrink-0">
                <button onClick={onClose} className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-black transition-all flex items-center justify-center space-x-2 shadow-lg shadow-emerald-900/40">
                    <Check size={14} />
                    <span>설정 저장 및 패널 닫기</span>
                </button>
            </div>
        </div>
    );
};
