
import React from 'react';
import { Check, X, FilePlus, ArrowRight, ArrowLeft } from 'lucide-react';
import { useSettings } from '../state/AppContext';
import { BlankPageSettings } from '../types';
import { DebouncedNumberInput } from './ui/DebouncedNumberInput';

export const BlankPageInspector: React.FC = () => {
    const { state: { job: settings }, dispatch } = useSettings();
    const { blankPageConfig } = settings;

    const onClose = () => {
        dispatch({ type: 'SET_UI_SETTING', payload: { field: 'showBlankPageInspector', value: false } });
    };

    const handleChange = (field: keyof BlankPageSettings, value: any) => {
        dispatch({ type: 'SET_NESTED_SETTING', payload: { parent: 'blankPageConfig', field, value } });
    };

    return (
        <div className="flex flex-col bg-zinc-900 border-b border-zinc-800 last:border-b-0 animate-in slide-in-from-right duration-200">
            {/* 헤더: 핑크 색상 */}
            <div className="h-12 flex items-center justify-between px-3 bg-pink-600 shrink-0 shadow-lg border-b border-pink-500">
                <div className="flex items-center space-x-2">
                    <FilePlus size={18} className="text-white" />
                    <span className="text-sm font-black text-white uppercase tracking-tighter">앞,뒤 면지 설정</span>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-white/20 rounded-lg text-white transition-all">
                    <X size={20} />
                </button>
            </div>

            {/* 본문 */}
            <div className="p-3 space-y-3 overflow-y-auto custom-scrollbar">
                {/* 기능 활성화 */}
                <div className="flex items-center justify-between bg-zinc-800/40 p-2 rounded-lg border border-zinc-700/50">
                    <span className="text-[11px] font-black text-zinc-300 uppercase">기능 사용</span>
                    <label className="relative inline-flex items-center cursor-pointer scale-75 origin-right">
                        <input type="checkbox" className="sr-only peer" checked={blankPageConfig.enabled} onChange={(e) => handleChange('enabled', e.target.checked)} />
                        <div className="w-11 h-6 bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-pink-500"></div>
                    </label>
                </div>

                <div className={`space-y-3 ${!blankPageConfig.enabled ? 'opacity-20 pointer-events-none' : ''}`}>
                    <div className="bg-pink-500/5 p-3 rounded-lg border border-pink-500/10">
                        <p className="text-[11px] text-pink-200/70 leading-relaxed break-keep font-medium">
                            * <strong>면지(Sheet) 기준</strong>으로 삽입됩니다.<br/>
                            * 양면 작업 시 '1장' 입력 = 2페이지(앞/뒤) 추가<br/>
                            * 원본 조판(페이지 번호, 2P 배치 등)에는 영향을 주지 않고 물리적인 종이만 추가됩니다.
                        </p>
                    </div>

                    {/* 앞면지 설정 */}
                    <div className="bg-zinc-950/40 p-3 rounded-lg border border-zinc-800 space-y-2">
                        <div className="flex items-center text-pink-400 mb-1">
                            <ArrowRight size={14} className="mr-1.5"/>
                            <span className="text-[11px] font-black uppercase">앞면지 (Front)</span>
                        </div>
                        <div className="flex items-center space-x-2">
                            <DebouncedNumberInput 
                                isInteger={true} min="0"
                                className="w-14 h-8 bg-zinc-900 border border-zinc-700 rounded text-center text-white text-[12px] outline-none font-bold focus:border-pink-500" 
                                value={blankPageConfig.frontCount} 
                                onChange={(val) => handleChange('frontCount', val)} 
                            />
                            <span className="text-[11px] text-zinc-500 font-bold">장 (Sheet)</span>
                        </div>
                        <p className="text-[10px] text-zinc-500">문서 맨 앞에 빈 종이를 추가합니다.</p>
                    </div>

                    {/* 뒷면지 설정 */}
                    <div className="bg-zinc-950/40 p-3 rounded-lg border border-zinc-800 space-y-2">
                        <div className="flex items-center text-pink-400 mb-1">
                            <ArrowLeft size={14} className="mr-1.5"/>
                            <span className="text-[11px] font-black uppercase">뒷면지 (Back)</span>
                        </div>
                        <div className="flex items-center space-x-2">
                            <DebouncedNumberInput 
                                isInteger={true} min="0"
                                className="w-14 h-8 bg-zinc-900 border border-zinc-700 rounded text-center text-white text-[12px] outline-none font-bold focus:border-pink-500" 
                                value={blankPageConfig.backCount} 
                                onChange={(val) => handleChange('backCount', val)} 
                            />
                            <span className="text-[11px] text-zinc-500 font-bold">장 (Sheet)</span>
                        </div>
                        <p className="text-[10px] text-zinc-500">문서 맨 뒤에 빈 종이를 추가합니다.</p>
                    </div>
                </div>
            </div>

            {/* 하단 버튼 */}
            <div className="p-3 bg-zinc-950 border-t border-zinc-800 shrink-0">
                <button onClick={onClose} className="w-full py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-xl text-[12px] font-black transition-all flex items-center justify-center space-x-2 shadow-lg shadow-pink-900/40">
                    <Check size={16} />
                    <span>설정 저장 및 패널 닫기</span>
                </button>
            </div>
        </div>
    );
};
