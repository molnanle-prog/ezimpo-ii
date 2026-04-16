
import React from 'react';
import { Check, MonitorPlay, X, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { useSettings } from '../state/AppContext';
import { DebouncedNumberInput } from './ui/DebouncedNumberInput';
import { ImpositionMode } from '../types';

const hexToCmyk = (hex: string) => {
    let r = parseInt(hex.substring(0, 2), 16) || 0;
    let g = parseInt(hex.substring(2, 4), 16) || 0;
    let b = parseInt(hex.substring(4, 6), 16) || 0;
    let c = 1 - (r / 255);
    let m = 1 - (g / 255);
    let y = 1 - (b / 255);
    let k = Math.min(c, Math.min(m, y));
    if (k === 1) return { c: 0, m: 0, y: 0, k: 100 };
    return {
        c: Math.round((c - k) / (1 - k) * 100),
        m: Math.round((m - k) / (1 - k) * 100),
        y: Math.round((y - k) / (1 - k) * 100),
        k: Math.round(k * 100)
    };
};

const cmykToHex = (color: { c: number, m: number, y: number, k: number }) => {
    if (!color) return "000000";
    const { c, m, y, k } = color;
    const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
    const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
    const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
    return [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
};

export const TwoPageInspector: React.FC = () => {
    const { state: { job: settings }, dispatch } = useSettings();

    const [localHex, setLocalHex] = React.useState('');

    React.useEffect(() => {
        if (settings.twoPageBorderColor) {
            setLocalHex(cmykToHex(settings.twoPageBorderColor));
        }
    }, [settings.twoPageBorderColor]);

    const onClose = () => {
        dispatch({ type: 'SET_UI_SETTING', payload: { field: 'showTwoPageInspector', value: false } });
    };

    return (
        <div className="flex flex-col bg-zinc-900 border-b border-zinc-800 last:border-b-0 animate-in slide-in-from-right duration-200">
            {/* 헤더: 오렌지 색상으로 꽉 채움 */}
            <div className="h-12 flex items-center justify-between px-3 bg-orange-600 shrink-0 shadow-lg border-b border-orange-500">
                <div className="flex items-center space-x-2">
                    <MonitorPlay size={18} className="text-white" />
                    <span className="text-sm font-black text-white uppercase tracking-tighter">2P 상하배치 상세 설정</span>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-white/20 rounded-lg text-white transition-all">
                    <X size={20} />
                </button>
            </div>

            {/* 본문 */}
            <div className="p-1.5 space-y-1.5 overflow-y-auto custom-scrollbar">
                {/* 기능 활성화 */}
                <div className="flex items-center justify-between bg-zinc-800/40 p-1.5 rounded-lg border border-zinc-700/50">
                    <span className="text-[11px] font-black text-zinc-300 uppercase ml-1">기능 사용</span>
                    <label className="relative inline-flex items-center cursor-pointer scale-75 origin-right">
                        <input type="checkbox" className="sr-only peer" checked={settings.twoPageLayoutMode} onChange={(e) => dispatch({ type: 'TOGGLE_TWO_PAGE_LAYOUT', payload: { enabled: e.target.checked } })} />
                        <div className="w-11 h-6 bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                    </label>
                </div>

                <div className={`space-y-1.5 ${!settings.twoPageLayoutMode ? 'opacity-20 pointer-events-none' : ''}`}>
                    {/* 수치 설정 */}
                    <div className="grid grid-cols-2 gap-1.5">
                        <div>
                            <label className="block text-[10px] text-zinc-400 mb-0.5 font-bold uppercase">슬라이드 너비(mm)</label>
                            <DebouncedNumberInput className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-orange-500 font-bold" value={settings.twoPageSlideWidth} onChange={(val) => dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageSlideWidth', value: val } })} />
                        </div>
                        <div>
                            <label className="block text-[10px] text-zinc-400 mb-0.5 font-bold uppercase">상하 간격(Gap)</label>
                            <DebouncedNumberInput className="w-full bg-zinc-950 border border-zinc-700 rounded h-7 text-[11px] text-white text-center outline-none focus:border-orange-500 font-bold" value={settings.twoPageGap} onChange={(val) => dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageGap', value: val } })} />
                        </div>
                    </div>

                    {/* 테두리 설정 */}
                    <div className="bg-zinc-950/40 p-1.5 rounded-lg border border-zinc-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="flex items-center space-x-2 cursor-pointer group">
                                <input type="checkbox" className="w-3.5 h-3.5 rounded bg-zinc-800 text-orange-500 border-zinc-700" checked={settings.twoPageBorderEnabled} onChange={(e) => dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageBorderEnabled', value: e.target.checked } })} />
                                <span className="text-[11px] font-bold text-zinc-300 group-hover:text-zinc-100">외곽선 표시</span>
                            </label>
                            <div className={`flex items-center space-x-1 bg-zinc-900 rounded-md px-1.5 h-6 border border-zinc-700 ${!settings.twoPageBorderEnabled ? 'opacity-20' : ''}`}>
                                <DebouncedNumberInput step="0.1" className="w-8 bg-transparent text-[11px] text-white text-right outline-none font-bold" value={settings.twoPageBorderThickness} onChange={(val) => dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageBorderThickness', value: val } })} />
                                <span className="text-[10px] text-zinc-500 font-bold ml-1">mm</span>
                            </div>
                        </div>

                        {/* HEX 색상 입력기 */}
                        {settings.twoPageBorderEnabled && (
                            <div className="flex flex-col space-y-1 pt-1 border-t border-zinc-800/50">
                                <div className="flex space-x-1 items-center">
                                    {/* 컬러 HEX 텍스트 박스 */}
                                    <div className="flex items-center w-[60px] bg-zinc-900 border border-zinc-700 rounded h-6 px-1 focus-within:border-orange-500 transition-colors">
                                        <span className="text-zinc-500 font-bold mr-0.5 mt-0.5 text-[10px]">#</span>
                                        <input
                                            type="text"
                                            className="w-full bg-transparent text-[10px] text-white outline-none font-mono"
                                            maxLength={6}
                                            value={localHex}
                                            onChange={(e) => {
                                                const val = e.target.value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
                                                setLocalHex(val);
                                                if (val.length === 6) {
                                                    dispatch({
                                                        type: 'SET_JOB_SETTING',
                                                        payload: {
                                                            field: 'twoPageBorderColor',
                                                            value: hexToCmyk(val)
                                                        }
                                                    });
                                                }
                                            }}
                                        />
                                    </div>

                                    {/* 기본 단일 열 프리셋 버튼 (10개) */}
                                    <div className="flex-1 flex space-x-0.5 border border-zinc-800 p-0.5 rounded bg-zinc-900/50 items-center justify-between">
                                        {[
                                            { c: 'bg-[#000000]', hex: '000000' },
                                            { c: 'bg-[#FFFFFF]', hex: 'FFFFFF' },
                                            { c: 'bg-[#ED1C24]', hex: 'ED1C24' },
                                            { c: 'bg-[#F7931E]', hex: 'F7931E' },
                                            { c: 'bg-[#FFF200]', hex: 'FFF200' },
                                            { c: 'bg-[#00A651]', hex: '00A651' },
                                            { c: 'bg-[#00AEEF]', hex: '00AEEF' },
                                            { c: 'bg-[#2E3192]', hex: '2E3192' },
                                            { c: 'bg-[#92278F]', hex: '92278F' },
                                            { c: 'bg-[#754C24]', hex: '754C24' },
                                        ].map((color, idx) => (
                                            <button
                                                key={idx}
                                                title={`#${color.hex}`}
                                                className={`flex-1 h-4 rounded-[2px] ${color.c} border ${color.hex === 'FFFFFF' ? 'border-zinc-400' : 'border-white/20'} hover:scale-110 active:scale-95 transition-transform`}
                                                onClick={() => {
                                                    setLocalHex(color.hex);
                                                    dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageBorderColor', value: hexToCmyk(color.hex) } })
                                                }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 여백 설정 (Margins) */}
                    <div className="bg-zinc-950/40 p-1.5 rounded-lg border border-zinc-800 space-y-1">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-zinc-300 uppercase">여백 설정 (Margins)</span>
                            <button
                                onClick={() => {
                                    dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageHorizontalOffset', value: 0 } });
                                    dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageVerticalOffset', value: 0 } });
                                }}
                                className="text-[10px] text-zinc-500 hover:text-orange-500 transition-colors"
                            >
                                초기화
                            </button>
                        </div>

                        {(() => {
                            // 여백 계산 로직 (재단선 기준)
                            // 1. 재단선 크기 사용
                            const trimW = settings.trimWidth || settings.paperWidth; // 재단선 설정이 없으면 용지 크기 사용
                            const trimH = settings.trimHeight || settings.paperHeight;
                            const slideW = settings.twoPageSlideWidth;

                            // 원본 비율 계산
                            let ratio = 1.414; // Default A4 ratio
                            if (settings.originalSize && settings.originalSize.width > 0) {
                                const { width, height } = settings.originalSize;
                                const rotation = settings.contentRotation || 0;
                                // 회전 고려한 비율 (90, 270도 회전 시 가로세로 바뀜)
                                if (rotation % 180 !== 0) {
                                    ratio = width / height;
                                } else {
                                    ratio = height / width;
                                }
                            }

                            const slideH = slideW * ratio;
                            
                            // [FIX] 여백 계산 시 실제 적용되는 스케일(Scale)을 고려해야 함 (2pLayout.ts 로직과 동기화)
                            const availH = trimH / 2;
                            const scaleH = availH / slideH;
                            const scaleW = trimW / slideW;
                            const finalScale = Math.min(1.0, scaleH, scaleW); // 1.0보다 크지 않게

                            const contentW = slideW * finalScale;
                            const contentH = (slideH * finalScale * 2) + settings.twoPageGap;

                            // 오프셋 0일 때의 기본 여백 (재단선 중앙 정렬 기준)
                            const defaultTop = (trimH - contentH) / 2;
                            const defaultLeft = (trimW - contentW) / 2;
                            const defaultBottom = trimH - (defaultTop + contentH);
                            const defaultRight = trimW - (defaultLeft + contentW);

                            // 현재 표시용 여백값 계산
                            // Vertical: offset > 0 이면 위로 이동함 (2pLayout.ts 기준 y = centerY - h/2 - offset)
                            // 따라서 Top = defaultTop - offset, Bottom = defaultBottom + offset
                            const currentTop = defaultTop - (settings.twoPageVerticalOffset || 0);
                            const currentBottom = defaultBottom + (settings.twoPageVerticalOffset || 0);

                            // Horizontal: offset > 0 이면 오른쪽으로 이동함 (2pLayout.ts 기준 x = centerX + offset)
                            // 따라서 Left = defaultLeft + offset, Right = defaultRight - offset
                            const currentLeft = defaultLeft + (settings.twoPageHorizontalOffset || 0);
                            const currentRight = defaultRight - (settings.twoPageHorizontalOffset || 0);

                            return (
                                <div className="grid grid-cols-2 gap-2">
                                    {/* 상단 (Top) */}
                                    <div className="flex items-center justify-between px-1 bg-zinc-900/50 rounded border border-zinc-800/50">
                                        <span className="text-[10px] text-zinc-500 font-bold">상단 (Top)</span>
                                        <DebouncedNumberInput
                                            className="w-12 bg-transparent text-[11px] text-white text-right outline-none font-bold focus:text-orange-500 py-1"
                                            value={parseFloat(currentTop.toFixed(1))}
                                            onChange={(val) => {
                                                // Top Gap = defaultTop - offset => offset = defaultTop - val
                                                const newOffset = defaultTop - val;
                                                dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageVerticalOffset', value: newOffset } });
                                            }}
                                        />
                                    </div>

                                    {/* 하단 (Bottom) */}
                                    <div className="flex items-center justify-between px-1 bg-zinc-900/50 rounded border border-zinc-800/50">
                                        <span className="text-[10px] text-zinc-500 font-bold">하단 (Btm)</span>
                                        <DebouncedNumberInput
                                            className="w-12 bg-transparent text-[11px] text-white text-right outline-none font-bold focus:text-orange-500 py-1"
                                            value={parseFloat(currentBottom.toFixed(1))}
                                            onChange={(val) => {
                                                // Bottom Gap = defaultBottom + offset => offset = val - defaultBottom
                                                const newOffset = val - defaultBottom;
                                                dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageVerticalOffset', value: newOffset } });
                                            }}
                                        />
                                    </div>

                                    {/* 좌측 (Left) */}
                                    <div className="flex items-center justify-between px-1 bg-zinc-900/50 rounded border border-zinc-800/50">
                                        <span className="text-[10px] text-zinc-500 font-bold">좌측 (Left)</span>
                                        <DebouncedNumberInput
                                            className="w-12 bg-transparent text-[11px] text-white text-right outline-none font-bold focus:text-orange-500 py-1"
                                            value={parseFloat(currentLeft.toFixed(1))}
                                            onChange={(val) => {
                                                // Left Gap = defaultLeft + offset => offset = val - defaultLeft
                                                const newOffset = val - defaultLeft;
                                                dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageHorizontalOffset', value: newOffset } });
                                            }}
                                        />
                                    </div>

                                    {/* 우측 (Right) */}
                                    <div className="flex items-center justify-between px-1 bg-zinc-900/50 rounded border border-zinc-800/50">
                                        <span className="text-[10px] text-zinc-500 font-bold">우측 (Right)</span>
                                        <DebouncedNumberInput
                                            className="w-12 bg-transparent text-[11px] text-white text-right outline-none font-bold focus:text-orange-500 py-1"
                                            value={parseFloat(currentRight.toFixed(1))}
                                            onChange={(val) => {
                                                // Right Gap = defaultRight - offset => offset = defaultRight - val
                                                const newOffset = defaultRight - val;
                                                dispatch({ type: 'SET_JOB_SETTING', payload: { field: 'twoPageHorizontalOffset', value: newOffset } });
                                            }}
                                        />
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    <div className="bg-orange-500/5 p-2 rounded-lg border border-orange-500/10">
                        <p className="text-[10px] text-orange-200/70 leading-snug font-medium">페이지 번호는 사이드바 상단 혹은 페이지 번호 인스펙터에서 별도로 설정 가능합니다.</p>
                    </div>
                </div>
            </div>

            {/* 하단 버튼 추가 */}
            <div className="p-2 bg-zinc-950 border-t border-zinc-800 shrink-0">
                <button onClick={onClose} className="w-full py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-[11px] font-black transition-all flex items-center justify-center space-x-2 shadow-lg shadow-orange-900/40">
                    <Check size={14} />
                    <span>설정 저장 및 패널 닫기</span>
                </button>
            </div>
        </div>
    );
};
