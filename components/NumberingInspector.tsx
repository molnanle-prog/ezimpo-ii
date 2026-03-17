
import React, { useState } from 'react';
import { JobSettings, NumberingPosition } from '../types';
import { useSettings } from '../state/AppContext';
import { Hash, Check, Palette, Move, Bold, MoveHorizontal, RotateCw, AlignLeft, AlignCenter, AlignRight, Type, AlertTriangle, X, ArrowRight, Layers, Repeat, Binary, MousePointer2, Wrench } from 'lucide-react';
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { DebouncedNumberInput } from './ui/DebouncedNumberInput';

const getHexFromCmyk = (c: number, m: number, y: number, k: number) => {
    const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
    const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
    const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
};

const COLOR_PALETTE = [
    { name: '검정', c: 0, m: 0, y: 0, k: 100 }, { name: '회색', c: 0, m: 0, y: 0, k: 50 }, { name: '흰색', c: 0, m: 0, y: 0, k: 0 },
    { name: '빨강', c: 0, m: 100, y: 100, k: 0 }, { name: '주황', c: 0, m: 50, y: 100, k: 0 }, { name: '노랑', c: 0, m: 0, y: 100, k: 0 },
    { name: '연두', c: 100, m: 0, y: 100, k: 0 }, { name: '하늘', c: 60, m: 0, y: 10, k: 0 }, { name: '파랑', c: 100, m: 100, y: 0, k: 0 },
    { name: '자주', c: 0, m: 100, y: 0, k: 0 }, { name: '보라', c: 50, m: 100, y: 0, k: 0 }, { name: '갈색', c: 40, m: 70, y: 100, k: 40 },
];

interface NumberingInspectorProps {
    onOpenManual?: (tab: any) => void;
}

export const NumberingInspector: React.FC<NumberingInspectorProps> = ({ onOpenManual }) => {
    const { state: { job: settings, userFonts }, dispatch } = useSettings();
    const { numbering } = settings;
    const [activePosIdx, setActivePosIdx] = useState(0);

    const onClose = () => {
        dispatch({ type: 'SET_UI_SETTING', payload: { field: 'showNumberingInspector', value: false } });
    };

    const handleChange = (field: keyof JobSettings['numbering'], value: any) => {
        dispatch({ type: 'SET_NESTED_SETTING', payload: { parent: 'numbering', field, value } });
    };
    
    const handleDoubleSidedChange = (checked: boolean) => {
        dispatch({ type: 'SET_NUMBERING_DOUBLESIDED', payload: { checked } });
    };

    const handleSideSelection = (side: 'frontSide' | 'backSide') => {
        if (side === 'frontSide') {
            handleChange('frontSide', true);
            handleChange('backSide', false);
        } else {
            handleChange('frontSide', false);
            handleChange('backSide', true);
        }
    };
    
    const handlePositionChange = (index: number, field: keyof NumberingPosition, value: any) => {
        const newPositions = [...numbering.positions];
        const target = { ...newPositions[index], [field]: value };
        newPositions[index] = target;
        handleChange('positions', newPositions);
    };

    return (
        <div className="flex flex-col bg-zinc-900 border-b border-zinc-800 last:border-b-0 animate-in slide-in-from-right duration-200">
            {/* 헤더: 인디고 색상으로 꽉 채움 */}
            <div className="h-12 flex items-center justify-between px-3 bg-indigo-600 shrink-0 shadow-lg border-b border-indigo-500">
                <div className="flex items-center space-x-2">
                    <Hash size={18} className="text-white" />
                    <span className="text-sm font-black text-white uppercase tracking-tighter">가변 넘버링 상세 설정</span>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-white/20 rounded-lg text-white transition-all">
                    <X size={20} />
                </button>
            </div>

            {/* 본문 */}
            <div className="p-3 space-y-3 overflow-y-auto custom-scrollbar">
                
                {/* 기능 활성화 및 주의사항 */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between bg-zinc-800/60 p-2.5 rounded-lg border border-zinc-700">
                        <span className="text-[12px] font-black text-white">넘버링 기능 사용</span>
                        <label className="relative inline-flex items-center cursor-pointer scale-90 origin-right">
                          <input type="checkbox" className="sr-only peer" checked={numbering.enabled} onChange={(e) => handleChange('enabled', e.target.checked)} />
                          <div className="w-11 h-6 bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                        </label>
                    </div>

                    <div className="bg-amber-500/10 border border-amber-500/40 rounded-lg p-3 flex items-start space-x-2 shadow-sm">
                        <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-[12px] text-amber-200 leading-tight font-black">
                                [필독] 인쇄 위치 오차 주의
                            </p>
                            <p className="text-[11px] text-amber-500/80 leading-tight font-medium break-keep">
                                화면상의 위치는 가이드용입니다. 실제 출력 시 폰트 특성에 따라 1~2mm 오차가 발생할 수 있으니 테스트 인쇄 후 조정 바랍니다.
                            </p>
                        </div>
                    </div>
                </div>

                <div className={`space-y-3 ${!numbering.enabled ? 'opacity-10 pointer-events-none grayscale' : ''}`}>
                    
                    {/* 마스터 스위치: 3열 배치 */}
                    <div className="grid grid-cols-3 gap-1">
                        <button onClick={() => handleChange('cutAndStack', !numbering.cutAndStack)} className={`flex flex-col items-center justify-center p-2.5 rounded-md border transition-all ${numbering.cutAndStack ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-zinc-800/40 border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
                            <Layers size={14} className="mb-1" />
                            <span className="text-[10px] font-black">적재순</span>
                        </button>
                        <button onClick={() => handleChange('reverseOrder', !numbering.reverseOrder)} className={`flex flex-col items-center justify-center p-2.5 rounded-md border transition-all ${numbering.reverseOrder ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-zinc-800/40 border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
                            <Repeat size={14} className="mb-1" />
                            <span className="text-[10px] font-black">역순</span>
                        </button>
                        <button onClick={() => handleDoubleSidedChange(!numbering.doubleSided)} className={`flex flex-col items-center justify-center p-2.5 rounded-md border transition-all ${numbering.doubleSided ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-zinc-800/40 border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}>
                            <Binary size={14} className="mb-1" />
                            <span className="text-[10px] font-black">양면</span>
                        </button>
                    </div>

                    {numbering.doubleSided && (
                        <div className="flex bg-zinc-950/60 p-1 rounded-lg border border-indigo-500/20 shadow-inner">
                            <button onClick={() => handleSideSelection('frontSide')} className={`flex-1 py-1.5 text-[11px] font-black rounded transition-all ${numbering.frontSide ? 'bg-indigo-600 text-white' : 'text-zinc-600'}`}>앞면에만 인쇄</button>
                            <button onClick={() => handleSideSelection('backSide')} className={`flex-1 py-1.5 text-[11px] font-black rounded transition-all ${numbering.backSide ? 'bg-indigo-600 text-white' : 'text-zinc-600'}`}>뒷면에만 인쇄</button>
                        </div>
                    )}

                    {/* 숫자 범위 설정 */}
                    <div className="bg-zinc-950/40 p-3 rounded-xl border border-zinc-800/80 space-y-2.5 shadow-inner">
                        <div className="flex items-center space-x-2">
                            <div className="flex-1">
                                <label className="text-[11px] text-zinc-500 mb-1 block font-black">시작 번호</label>
                                <DebouncedNumberInput isInteger={true} className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[12px] text-white px-2 outline-none font-bold focus:border-indigo-500" value={numbering.startNumber} onChange={(val) => handleChange('startNumber', val)} />
                            </div>
                            <ArrowRight size={14} className="text-zinc-700 mt-5 shrink-0" />
                            <div className="flex-1">
                                <label className="text-[11px] text-zinc-500 mb-1 block font-black">종료 번호</label>
                                <DebouncedNumberInput isInteger={true} className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[12px] text-white px-2 outline-none font-bold focus:border-indigo-500" value={numbering.endNumber} onChange={(val) => handleChange('endNumber', val)} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[11px] text-amber-500/80 mb-1 block font-black">증감 간격 (Step)</label>
                                <DebouncedNumberInput min="1" isInteger={true} className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[12px] text-amber-500 px-2 outline-none font-black focus:border-indigo-500" value={numbering.step || 1} onChange={(val) => handleChange('step', Math.max(1, val))} />
                            </div>
                            <div>
                                <label className="text-[11px] text-zinc-500 mb-1 block font-black">번호 자릿수</label>
                                <DebouncedNumberInput min="1" isInteger={true} className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[12px] text-white px-2 outline-none font-bold focus:border-indigo-500" value={numbering.digits} onChange={(val) => handleChange('digits', Math.max(1, val))} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <div>
                                <label className="text-[11px] text-blue-500/80 mb-1 block font-black">접두사 (앞)</label>
                                <input type="text" className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[11px] text-blue-400 px-2 outline-none focus:border-blue-500/50" value={numbering.prefix || ''} onChange={(e) => handleChange('prefix', e.target.value)} placeholder="No." />
                            </div>
                            <div>
                                <label className="text-[11px] text-blue-500/80 mb-1 block font-black">접미사 (뒤)</label>
                                <input type="text" className="w-full bg-zinc-900 border border-zinc-700 rounded h-8 text-[11px] text-blue-400 px-2 outline-none focus:border-blue-500/50" value={numbering.suffix || ''} onChange={(e) => handleChange('suffix', e.target.value)} placeholder="(본)" />
                            </div>
                        </div>
                    </div>

                    {/* 서체 및 디자인 */}
                    <div className="space-y-2.5 border-t border-zinc-800 pt-2.5">
                        <div className="flex items-center space-x-2 mb-1.5 px-1">
                            <Palette size={14} className="text-zinc-500" />
                            <span className="text-[11px] font-black text-zinc-400 uppercase tracking-widest">서체 및 디자인 설정</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                            <select className="flex-1 bg-zinc-900 border border-zinc-700 text-[11px] rounded h-8 px-2 text-zinc-100 outline-none focus:border-indigo-500" value={numbering.fontFamily} onChange={(e) => handleChange('fontFamily', e.target.value)}>
                                <optgroup label="기본 전문 폰트" className="bg-zinc-900 text-zinc-400 font-bold">
                                    {PROFESSIONAL_FONTS.map(font => <option key={font.id} value={font.id} className="text-zinc-100">{font.name}</option>)}
                                </optgroup>
                                {userFonts && userFonts.length > 0 && (
                                    <optgroup label="사용자 추가 폰트" className="bg-zinc-900 text-indigo-400 font-bold">
                                        {userFonts.map(font => <option key={font.fileName} value={font.fileName} className="text-zinc-100">{font.name}</option>)}
                                    </optgroup>
                                )}
                            </select>
                            <button 
                                onClick={() => onOpenManual?.('fonts')}
                                className="w-8 h-8 rounded border border-zinc-700 bg-zinc-900 text-zinc-500 hover:text-indigo-400 hover:border-indigo-500/50 transition-all shrink-0 flex items-center justify-center group"
                                title="사용자 폰트 관리"
                            >
                                <Wrench size={14} className="group-hover:rotate-45 transition-transform" />
                            </button>
                            <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded h-8 px-2 w-[76px] shrink-0">
                                <MoveHorizontal size={10} className="text-zinc-600 mr-1.5 shrink-0"/>
                                <DebouncedNumberInput min="10" max="200" isInteger={true} className="w-full bg-transparent text-center text-white text-[11px] outline-none font-bold" value={numbering.fontScale} onChange={(val) => handleChange('fontScale', val)} />
                            </div>
                            <button onClick={() => handleChange('bold', !numbering.bold)} className={`w-8 h-8 rounded border transition-all shrink-0 ${numbering.bold ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg' : 'bg-zinc-900 border-zinc-700 text-zinc-600 hover:text-zinc-400'}`}><Bold size={14}/></button>
                        </div>
                        
                        {/* 색상 팔레트: 초압축 */}
                        <div className="grid grid-cols-12 gap-1 px-0.5">
                            {COLOR_PALETTE.map((color, index) => {
                                const isActive = numbering.color.c === color.c && numbering.color.m === color.m && numbering.color.y === color.y && numbering.color.k === color.k;
                                return (
                                    <button 
                                        key={index} 
                                        type="button" 
                                        title={color.name}
                                        onClick={() => handleChange('color', { c: color.c, m: color.m, y: color.y, k: color.k })} 
                                        className={`w-full aspect-square rounded-sm border transition-all ${isActive ? 'border-white scale-125 z-10 ring-1 ring-black/50' : 'border-zinc-800 hover:scale-110'}`} 
                                        style={{ backgroundColor: getHexFromCmyk(color.c, color.m, color.y, color.k) }} 
                                    />
                                );
                            })}
                        </div>
                    </div>

                    {/* 개별 슬롯 위치 설정 */}
                    <div className="space-y-2.5 pt-2.5 border-t border-zinc-800">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex items-center space-x-2">
                                <Move size={14} className="text-zinc-500" />
                                <span className="text-[11px] font-black text-zinc-400 uppercase tracking-widest">넘버링 위치 (#1~#3)</span>
                            </div>
                            <div className="flex space-x-1 bg-zinc-950 p-1 rounded-lg">
                                {[0, 1, 2].map(i => (
                                    <button key={i} onClick={() => setActivePosIdx(i)} className={`w-8 h-6 rounded text-[10px] font-black transition-all ${activePosIdx === i ? 'bg-indigo-600 text-white shadow-md' : 'text-zinc-700 hover:text-zinc-400'}`}>#{i+1}</button>
                                ))}
                            </div>
                        </div>
                        
                        <div className="p-3 bg-zinc-950/50 rounded-xl border border-indigo-500/10 space-y-3 shadow-inner">
                            <div className="flex items-center justify-between">
                                <label className="flex items-center space-x-2 cursor-pointer group">
                                    <input type="checkbox" className="w-4 h-4 rounded bg-zinc-800 text-indigo-500 border-zinc-700" checked={numbering.positions[activePosIdx].enabled} onChange={(e) => handlePositionChange(activePosIdx, 'enabled', e.target.checked)} />
                                    <span className="text-[11px] font-black text-zinc-400 group-hover:text-zinc-200">슬롯 #{activePosIdx + 1} 활성화</span>
                                </label>
                                <div className="flex items-center space-x-1.5 bg-zinc-900 rounded-md px-2 h-8 border border-zinc-800">
                                    <Type size={14} className="text-zinc-600"/>
                                    <DebouncedNumberInput isInteger={true} className="w-10 bg-transparent text-[12px] text-white text-right outline-none font-bold" value={numbering.positions[activePosIdx].fontSize || numbering.fontSize} onChange={(val) => handlePositionChange(activePosIdx, 'fontSize', val)} />
                                    <span className="text-[10px] text-zinc-700 font-bold">pt</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div className="flex items-center bg-zinc-900 rounded-lg px-2 h-9 border border-zinc-800 focus-within:border-zinc-600 transition-colors">
                                    <span className="text-[11px] text-zinc-600 font-black mr-2">가로(X)</span>
                                    <DebouncedNumberInput step="0.1" className="w-full bg-transparent text-[12px] text-white outline-none font-black text-center" value={Math.round(numbering.positions[activePosIdx].x * 100) / 100} onChange={(val) => handlePositionChange(activePosIdx, 'x', val)} />
                                </div>
                                <div className="flex items-center bg-zinc-900 rounded-lg px-2 h-9 border border-zinc-800 focus-within:border-zinc-600 transition-colors">
                                    <span className="text-[11px] text-zinc-600 font-black mr-2">세로(Y)</span>
                                    <DebouncedNumberInput step="0.1" className="w-full bg-transparent text-[12px] text-white outline-none font-black text-center" value={Math.round(-numbering.positions[activePosIdx].y * 100) / 100} onChange={(val) => handlePositionChange(activePosIdx, 'y', -val)} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2 pt-0.5">
                                <div className="flex items-center space-x-2">
                                    <div className="flex-1 flex items-center bg-zinc-900 border border-zinc-800 rounded-lg h-9 overflow-hidden">
                                        <div className="px-2 bg-zinc-800 h-full flex items-center border-r border-zinc-800"><RotateCw size={14} className="text-zinc-500"/></div>
                                        <select className="flex-1 bg-zinc-900 text-[11px] text-zinc-300 outline-none px-2 h-full cursor-pointer" value={numbering.positions[activePosIdx].rotation || 0} onChange={(e) => handlePositionChange(activePosIdx, 'rotation', parseInt(e.target.value))}>
                                            <option value="0">가로 0°</option>
                                            <option value="90">세로 90°</option>
                                            <option value="180">반전 180°</option>
                                            <option value="270">세로 270°</option>
                                        </select>
                                    </div>
                                    <div className="flex bg-zinc-900 rounded-lg h-9 border border-zinc-800 p-0.5 space-x-0.5">
                                        <button onClick={() => handlePositionChange(activePosIdx, 'align', 'L')} title="왼쪽 정렬" className={`w-8 h-full rounded flex items-center justify-center transition-all ${numbering.positions[activePosIdx].align === 'L' ? 'bg-indigo-600 text-white' : 'text-zinc-600 hover:text-zinc-400'}`}><AlignLeft size={16}/></button>
                                        <button onClick={() => handlePositionChange(activePosIdx, 'align', 'C')} title="중앙 정렬" className={`w-8 h-full rounded flex items-center justify-center transition-all ${numbering.positions[activePosIdx].align === 'C' ? 'bg-indigo-600 text-white' : 'text-zinc-600 hover:text-zinc-400'}`}><AlignCenter size={16}/></button>
                                        <button onClick={() => handlePositionChange(activePosIdx, 'align', 'R')} title="오른쪽 정렬" className={`w-8 h-full rounded flex items-center justify-center transition-all ${numbering.positions[activePosIdx].align === 'R' ? 'bg-indigo-600 text-white' : 'text-zinc-600 hover:text-zinc-400'}`}><AlignRight size={16}/></button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 하단 버튼 */}
            <div className="p-3 bg-zinc-950 border-t border-zinc-800 shrink-0">
                <button onClick={onClose} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[12px] font-black transition-all flex items-center justify-center space-x-2 shadow-lg shadow-indigo-900/40">
                    <Check size={16} />
                    <span>설정 저장 및 패널 닫기</span>
                </button>
            </div>
        </div>
    );
};
