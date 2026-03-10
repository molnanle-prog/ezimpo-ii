import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, XCircle, Search, Loader2, ChevronDown, ChevronRight, FileSearch, Info } from 'lucide-react';
import { PreflightResults, PreflightIssue } from '../hooks/usePreflight';

interface PreflightInspectorProps {
    isScanning: boolean;
    results: PreflightResults | null;
    error: string | null;
    onScan: () => void;
    onReset: () => void;
}

export const PreflightInspector: React.FC<PreflightInspectorProps> = ({
    isScanning,
    results,
    error,
    onScan,
    onReset
}) => {
    const [expandedPages, setExpandedPages] = useState<Set<number>>(new Set());

    const togglePage = (page: number) => {
        const next = new Set(expandedPages);
        if (next.has(page)) next.delete(page);
        else next.add(page);
        setExpandedPages(next);
    };

    const getSeverityIcon = (severity: 'warning' | 'danger') => {
        if (severity === 'danger') return <XCircle size={14} className="text-red-500" />;
        return <AlertTriangle size={14} className="text-yellow-500" />;
    };

    if (!results && !isScanning && !error) {
        return (
            <div className="bg-zinc-800/50 border border-zinc-700/50 rounded-xl p-6 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-12 h-12 bg-zinc-700/50 rounded-full flex items-center justify-center text-zinc-400">
                    <FileSearch size={24} />
                </div>
                <div>
                    <h3 className="text-zinc-100 font-bold">프리플라이트 검사</h3>
                    <p className="text-zinc-400 text-xs mt-1">인쇄 전 해상도, 색상, 폰트를 정밀 검사합니다.</p>
                </div>
                <button
                    onClick={onScan}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-sm transition-all flex items-center justify-center space-x-2"
                >
                    <Search size={16} />
                    <span>정밀 검사 시작</span>
                </button>
            </div>
        );
    }

    return (
        <div className="bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden flex flex-col max-h-[500px]">
            {/* Header */}
            <div className="px-4 py-3 bg-zinc-800 border-b border-zinc-700 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                    <ShieldCheck size={18} className="text-blue-400" />
                    <span className="font-bold text-sm">프리플라이트 보고서</span>
                </div>
                <button
                    onClick={onReset}
                    className="text-xs text-zinc-400 hover:text-zinc-200"
                >
                    다시 검사
                </button>
            </div>

            {/* Summary */}
            {results && (
                <div className="px-4 py-3 bg-zinc-800/30 grid grid-cols-3 gap-2 border-b border-zinc-700">
                    <div className="flex flex-col items-center p-2 bg-zinc-900/50 rounded-lg border border-zinc-700/30">
                        <span className="text-[10px] text-zinc-500 uppercase font-bold">저해상도</span>
                        <span className={`text-lg font-bold ${results.summary.lowResCount > 0 ? 'text-red-400' : 'text-zinc-400'}`}>
                            {results.summary.lowResCount}
                        </span>
                    </div>
                    <div className="flex flex-col items-center p-2 bg-zinc-900/50 rounded-lg border border-zinc-700/30">
                        <span className="text-[10px] text-zinc-500 uppercase font-bold">RGB 색상</span>
                        <span className={`text-lg font-bold ${results.summary.rgbCount > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>
                            {results.summary.rgbCount}
                        </span>
                    </div>
                    <div className="flex flex-col items-center p-2 bg-zinc-900/50 rounded-lg border border-zinc-700/30">
                        <span className="text-[10px] text-zinc-500 uppercase font-bold">폰트 유실</span>
                        <span className={`text-lg font-bold ${results.summary.missingFontCount > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>
                            {results.summary.missingFontCount}
                        </span>
                    </div>
                </div>
            )}

            {/* Results List */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
                {isScanning && (
                    <div className="flex flex-col items-center justify-center py-12 space-y-3">
                        <Loader2 size={32} className="text-blue-500 animate-spin" />
                        <p className="text-sm text-zinc-400">문서를 정밀 분석 중입니다...</p>
                    </div>
                )}

                {error && (
                    <div className="p-4 bg-red-900/20 border border-red-900/50 rounded-lg flex items-start space-x-3">
                        <XCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-red-200">{error}</p>
                    </div>
                )}

                {results && results.pages.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 opacity-90">
                        <ShieldCheck size={48} className="text-green-500 mb-2" />
                        <p className="text-sm text-zinc-300 font-medium">검출된 문제가 없습니다.</p>
                        <p className="text-xs text-zinc-500 mt-1">안심하고 인쇄하셔도 좋습니다.</p>

                        <div className="mt-6 flex flex-col space-y-1 items-center bg-zinc-800/50 p-3 rounded-lg border border-zinc-700/50 w-full max-w-[200px]">
                            <div className="flex justify-between w-full text-[10px]">
                                <span className="text-zinc-500">검사 페이지:</span>
                                <span className="text-zinc-300 font-mono">{results.summary.pageCount}P</span>
                            </div>
                            <div className="flex justify-between w-full text-[10px]">
                                <span className="text-zinc-500">검사 이미지:</span>
                                <span className="text-zinc-300 font-mono">{results.summary.imageCount}개</span>
                            </div>
                            <div className="flex justify-between w-full text-[10px]">
                                <span className="text-zinc-500">검사 폰트:</span>
                                <span className="text-zinc-300 font-mono">{results.summary.fontCount}개</span>
                            </div>
                        </div>
                    </div>
                )}

                {results && results.pages.map(pageResult => (
                    pageResult.issues.length > 0 && (
                        <div key={pageResult.page} className="border border-zinc-800 rounded-lg overflow-hidden bg-zinc-800/20">
                            <button
                                onClick={() => togglePage(pageResult.page)}
                                className="w-full px-3 py-2 flex items-center justify-between hover:bg-zinc-800/40 transition-colors"
                            >
                                <div className="flex items-center space-x-2">
                                    <span className="text-xs font-bold text-zinc-500 w-8">P. {pageResult.page}</span>
                                    <div className="flex space-x-1">
                                        {pageResult.issues.slice(0, 3).map((iss, i) => (
                                            <div key={i} className={`w-1.5 h-1.5 rounded-full ${iss.severity === 'danger' ? 'bg-red-500' : 'bg-yellow-500'}`} />
                                        ))}
                                    </div>
                                </div>
                                {expandedPages.has(pageResult.page) ? <ChevronDown size={14} className="text-zinc-500" /> : <ChevronRight size={14} className="text-zinc-500" />}
                            </button>

                            {expandedPages.has(pageResult.page) && (
                                <div className="px-3 pb-3 space-y-2 border-t border-zinc-800/50 pt-2">
                                    {pageResult.issues.map((issue, idx) => (
                                        <div key={idx} className="flex items-start space-x-2 p-2 bg-zinc-950/40 rounded border border-zinc-800/50">
                                            <div className="mt-0.5">{getSeverityIcon(issue.severity)}</div>
                                            <div>
                                                <p className="text-[11px] leading-tight text-zinc-200">{issue.message}</p>
                                                <div className="flex items-center space-x-2 mt-1">
                                                    <span className="px-1 py-0.5 bg-zinc-800 text-[9px] text-zinc-500 rounded font-mono uppercase">
                                                        {issue.type}
                                                    </span>
                                                    {issue.details && issue.details.width && (
                                                        <span className="text-[9px] text-zinc-600 font-mono">
                                                            {issue.details.width}x{issue.details.height}px
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )
                ))}
            </div>

            {/* Footer Info */}
            {results && results.summary.totalIssues > 0 && (
                <div className="px-4 py-2 bg-zinc-950/50 text-center border-t border-zinc-800">
                    <p className="text-[10px] text-zinc-500 select-none">
                        <Info size={10} className="inline mr-1" />
                        발견된 경고 사항을 수정하면 인쇄 품질이 더욱 향상됩니다.
                    </p>
                </div>
            )}
        </div>
    );
};
