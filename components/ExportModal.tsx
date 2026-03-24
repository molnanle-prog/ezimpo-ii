
import React, { useState, useMemo } from 'react';
import { X, Zap, Printer, FileText, Info, ShieldCheck, Check, AlertTriangle, HardDrive, RotateCw, Layers } from 'lucide-react';
import { ExportSettings } from '../types';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (settings: ExportSettings) => void;
  rotationStatus: 'none' | 'partial' | 'all'; // [NEW] 회전 상태 구분
  isProblematic?: boolean;      
  isTwoPageMode?: boolean; // [NEW] 2nd-level imposition active
}

export const ExportModal: React.FC<ExportModalProps> = ({ 
    isOpen, 
    onClose, 
    onConfirm,
    rotationStatus = 'none',
    isProblematic = false,
    isTwoPageMode = false
}) => {
  const [selectedDpi, setSelectedDpi] = useState<'original' | 300 | 150>('original');

  // [UI LOGIC] 파일 상태에 따라 프리셋 옵션 및 경고 메시지를 동적으로 변경
  const presets = useMemo(() => {
      // 1. 전체 회전이거나 심각한 오류가 있는 경우 -> 강제 300DPI 모드 (주황색 경고)
      // [FIX] 2nd-level imposition(2P) 모드일 때는 사용자 의사를 존중하여 강제 래스터화를 피함
      if ((rotationStatus === 'all' || isProblematic) && !isTwoPageMode) {
          return [
            {
              id: 'original', // ID는 'original'로 유지하되, 내부 로직에서 300으로 강제 변환됨을 표시
              title: '전체 회전 감지 (300 DPI)',
              sub: 'Auto-Fix (Full Rasterize)',
              desc: '모든 페이지에 회전 속성이 감지되었습니다. 출력 사고를 방지하기 위해 전체를 300 DPI 이미지로 변환하여 내보냅니다.',
              dpi: 'original',
              icon: <RotateCw size={20} className="text-amber-500 animate-spin-slow" />,
              tag: '자동변환',
              styleClass: 'bg-amber-600/10 border-amber-500 ring-2 ring-amber-500/20 shadow-lg',
              iconBgClass: 'bg-amber-500 text-white',
              textClass: 'text-amber-500',
              checkColor: 'bg-amber-500'
            },
            // 표준 300 옵션 (위와 동일한 결과지만 명시적 선택용)
            {
              id: 300,
              title: '표준 인쇄 최적화',
              sub: 'Standard Print (300 DPI)',
              desc: '인쇄 품질을 유지하면서 과도하게 높은 해상도의 이미지를 300 DPI로 다운샘플링합니다.',
              dpi: 300,
              icon: <Printer size={20} className="text-blue-400" />,
              tag: '표준',
              styleClass: 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500/20 shadow-lg',
              iconBgClass: 'bg-blue-500 text-white',
              textClass: 'text-blue-300',
              checkColor: 'bg-blue-500'
            },
            {
              id: 150,
              title: '저용량 검토용 (워터마크)',
              sub: 'Small File (150 DPI)',
              desc: '이미지 품질을 낮추고, 무단 인쇄 방지를 위해 "하트 패턴 워터마크"가 강제 삽입됩니다.',
              dpi: 150,
              icon: <Zap size={20} className="text-amber-400" />,
              tag: '검토전용',
              styleClass: 'bg-amber-600/10 border-amber-500 ring-2 ring-amber-500/20 shadow-lg',
              iconBgClass: 'bg-amber-500 text-white',
              textClass: 'text-amber-300',
              checkColor: 'bg-amber-500'
            }
          ];
      } 
      
      // 2. 일부만 회전된 경우 -> 하이브리드 모드 (청록색/보라색 믹스)
      if (rotationStatus === 'partial') {
          return [
            {
              id: 'original',
              title: '하이브리드 원본 (권장)',
              sub: 'Hybrid (Vector + Image)',
              desc: '회전된 페이지만 이미지로 변환(300dpi)하고, 나머지는 원본(Vector)을 유지합니다. 화질과 안전성을 모두 잡은 방식입니다.',
              dpi: 'original',
              icon: <Layers size={20} className="text-purple-400" />, // 하이브리드 아이콘
              tag: '하이브리드',
              styleClass: 'bg-purple-600/10 border-purple-500 ring-2 ring-purple-500/20 shadow-lg',
              iconBgClass: 'bg-purple-500 text-white',
              textClass: 'text-purple-300',
              checkColor: 'bg-purple-500'
            },
            {
              id: 300,
              title: '표준 인쇄 최적화 (전체 변환)',
              sub: 'Full Rasterize (300 DPI)',
              desc: '모든 페이지를 300 DPI 이미지로 변환합니다. 가장 안전하지만 시간이 걸릴 수 있습니다.',
              dpi: 300,
              icon: <Printer size={20} className="text-blue-400" />,
              tag: '표준',
              styleClass: 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500/20 shadow-lg',
              iconBgClass: 'bg-blue-500 text-white',
              textClass: 'text-blue-300',
              checkColor: 'bg-blue-500'
            },
            {
              id: 150,
              title: '저용량 검토용 (워터마크)',
              sub: 'Small File (150 DPI)',
              desc: '이미지 품질을 낮추고, 무단 인쇄 방지를 위해 "하트 패턴 워터마크"가 강제 삽입됩니다.',
              dpi: 150,
              icon: <Zap size={20} className="text-amber-400" />,
              tag: '검토전용',
              styleClass: 'bg-amber-600/10 border-amber-500 ring-2 ring-amber-500/20 shadow-lg',
              iconBgClass: 'bg-amber-500 text-white',
              textClass: 'text-amber-300',
              checkColor: 'bg-amber-500'
            }
          ];
      }

      // 3. 정상 파일 -> 기존 원본 유지 모드 (초록색)
      return [
        {
          id: 'original',
          title: '원본 유지 (권장)',
          sub: 'Maximum Quality',
          desc: '이미지 최적화를 하지 않고 원본 품질을 그대로 유지합니다. 화질 저하가 없어 가장 권장됩니다.',
          dpi: 'original',
          icon: <ShieldCheck size={20} className="text-emerald-400" />,
          tag: '권장',
          styleClass: 'bg-emerald-600/10 border-emerald-500 ring-2 ring-emerald-500/20 shadow-lg',
          iconBgClass: 'bg-emerald-500 text-white',
          textClass: 'text-emerald-300',
          checkColor: 'bg-emerald-500'
        },
        {
          id: 300,
          title: '표준 인쇄 최적화',
          sub: 'Standard Print (300 DPI)',
          desc: '인쇄 품질을 유지하면서 과도하게 높은 해상도의 이미지를 300 DPI로 다운샘플링합니다.',
          dpi: 300,
          icon: <Printer size={20} className="text-blue-400" />,
          tag: '표준',
          styleClass: 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500/20 shadow-lg',
          iconBgClass: 'bg-blue-500 text-white',
          textClass: 'text-blue-300',
          checkColor: 'bg-blue-500'
        },
        {
          id: 150,
          title: '저용량 검토용 (워터마크)',
          sub: 'Small File (150 DPI)',
          desc: '이미지 품질을 낮추고, 무단 인쇄 방지를 위해 "하트 패턴 워터마크"가 강제 삽입됩니다.',
          dpi: 150,
          icon: <Zap size={20} className="text-amber-400" />,
          tag: '검토전용',
          styleClass: 'bg-amber-600/10 border-amber-500 ring-2 ring-amber-500/20 shadow-lg',
          iconBgClass: 'bg-amber-500 text-white',
          textClass: 'text-amber-300',
          checkColor: 'bg-amber-500'
        }
      ];
  }, [rotationStatus, isProblematic]);

  if (!isOpen) return null;

  const handleStart = () => {
    onConfirm({
      targetDpi: selectedDpi,
      imageQuality: 0.85
    });
  };

  const getStatusMessage = () => {
      // [FIX] 2nd-level imposition(2P) 모드일 때는 경고를 완화함
      if (isProblematic && !isTwoPageMode) {
          return (
             <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl flex items-start space-x-3 animate-pulse">
                <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                    <p className="text-[12px] text-red-200 font-bold">오류: 파일 손상이 감지되었습니다.</p>
                    <p className="text-[11px] text-red-200/70 leading-relaxed font-medium">안전한 출력을 위해 자동으로 300 DPI 이미지 변환 모드로 고정됩니다.</p>
                </div>
             </div>
          );
      }
      if (rotationStatus === 'all' && !isTwoPageMode) {
          return (
             <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex items-start space-x-3 animate-pulse">
                <RotateCw className="text-amber-500 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                    <p className="text-[12px] text-amber-200 font-bold">주의: 전체 페이지 회전이 감지되었습니다.</p>
                    <p className="text-[11px] text-amber-200/70 leading-relaxed font-medium">
                        벡터 원본 유지가 불가능합니다. <strong>[자동 변환]</strong> 선택 시 안전하게 300DPI로 변환하여 출력합니다.
                    </p>
                </div>
             </div>
          );
      }
      if (isTwoPageMode) {
          return (
             <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl flex items-start space-x-3">
                <ShieldCheck className="text-emerald-400 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                    <p className="text-[12px] text-emerald-200 font-bold">알림: 2P 상하배치 모드 활성화됨</p>
                    <p className="text-[11px] text-emerald-200/70 leading-relaxed font-medium">
                       가로 문서를 상하로 배치합니다. <strong>[원본 유지]</strong>를 선택하시면 벡터 품질을 100% 보존하여 선명하게 내보냅니다.
                    </p>
                </div>
             </div>
          );
      }
      if (rotationStatus === 'partial') {
          return (
             <div className="bg-purple-500/10 border border-purple-500/20 p-4 rounded-2xl flex items-start space-x-3">
                <Layers className="text-purple-400 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                    <p className="text-[12px] text-purple-200 font-bold">알림: 일부 페이지 회전 감지됨</p>
                    <p className="text-[11px] text-purple-200/70 leading-relaxed font-medium">
                        <strong>[하이브리드 원본]</strong>을 선택하시면, 회전된 페이지만 이미지로 변환하고 나머지는 선명한 원본을 유지합니다.
                    </p>
                </div>
             </div>
          );
      }
      return (
         <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl flex items-start space-x-3">
            <Info className="text-emerald-400 shrink-0 mt-0.5" size={18} />
            <p className="text-[11px] text-emerald-200/80 leading-relaxed font-medium">
              <strong>[원본 유지]</strong>를 사용하면 원본 PDF의 벡터 속성을 보존하여 가장 선명한 결과물을 얻을 수 있습니다.
            </p>
         </div>
      );
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-300">
      <div className="bg-zinc-950 w-full max-w-xl rounded-[2.5rem] border border-zinc-800 shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="p-8 border-b border-zinc-900 flex justify-between items-center bg-zinc-900/50">
          <div>
            <h2 className="text-2xl font-black text-white tracking-tight">PDF 내보내기 설정</h2>
            <p className="text-zinc-500 text-xs mt-1 uppercase tracking-widest font-bold">Optimization & Compression</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-500 transition-all"><X size={24}/></button>
        </div>

        <div className="p-6 space-y-4">
          {getStatusMessage()}

          <div className="space-y-2">
            {presets.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedDpi(p.dpi as any)}
                className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between group ${
                  selectedDpi === p.dpi 
                    ? p.styleClass
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                <div className="flex items-center space-x-4">
                  <div className={`p-3 rounded-xl transition-colors ${
                      selectedDpi === p.dpi 
                        ? p.iconBgClass
                        : 'bg-zinc-800 text-zinc-500 group-hover:text-zinc-300'
                  }`}>
                    {p.icon}
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <h4 className={`font-black text-sm ${selectedDpi === p.dpi ? 'text-white' : 'text-zinc-400'}`}>{p.title}</h4>
                      <span className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter ${
                        selectedDpi === p.dpi ? 'bg-white/20 text-white' : 'bg-zinc-800 text-zinc-500'
                      }`}>
                        {p.tag}
                      </span>
                      {/* 시간 소요 경고 로직 수정 */}
                      {((p.dpi === 300) || (p.dpi === 'original' && (rotationStatus !== 'none' || isProblematic)) || p.dpi === 150) && (
                        <span className="flex items-center space-x-1 text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter bg-zinc-800 text-zinc-500">
                            <AlertTriangle size={10} strokeWidth={3}/>
                            <span>시간 소요</span>
                        </span>
                      )}
                    </div>
                    <p className={`text-[10px] font-bold ${selectedDpi === p.dpi ? p.textClass : 'text-zinc-600'}`}>{p.sub}</p>
                    <p className="text-[10px] text-zinc-500 mt-1 leading-snug font-medium break-keep">{p.desc}</p>
                  </div>
                </div>
                {selectedDpi === p.dpi && (
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white shadow-lg animate-in zoom-in duration-200 ${p.checkColor}`}>
                    <Check size={14} strokeWidth={4} />
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 bg-zinc-900/80 border-t border-zinc-900 flex flex-col space-y-4">
            <div className="text-[11px] text-zinc-500 font-bold w-full text-center tracking-tight">
               {selectedDpi === 'original' 
                 ? (rotationStatus === 'all' 
                    ? '* 전체 회전 보정을 위해 모든 페이지를 이미지로 변환합니다. (시간 소요)' 
                    : (rotationStatus === 'partial' 
                        ? '* 회전된 부분만 이미지로 변환하고 나머지는 빠르게 처리합니다.' 
                        : '* 원본 파일의 구조를 유지하며 빠르게 병합합니다.'))
                 : selectedDpi === 150 
                 ? '* 검토전용 파일에는 하트 워터마크가 패턴으로 삽입됩니다.'
                 : '* 이미지 리사이징 과정은 파일의 용량에 따라 수 분이 소요될 수 있습니다.'}
            </div>
            <div className="flex items-center space-x-3 w-full">
              <button 
                onClick={onClose} 
                className="flex-[1] py-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded-2xl text-sm font-black transition-all border border-zinc-700"
              >
                취소
              </button>
              <button 
                onClick={handleStart} 
                className={`flex-[2] py-4 text-white rounded-2xl text-sm font-black transition-all shadow-xl active:scale-95 flex items-center justify-center space-x-2 ${
                    selectedDpi === 'original' && (rotationStatus === 'all' || isProblematic)
                        ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-900/20' // 전체 회전/오류 -> 주황색
                        : (selectedDpi === 'original' && rotationStatus === 'partial'
                            ? 'bg-purple-600 hover:bg-purple-500 shadow-purple-900/20' // 부분 회전 -> 보라색
                            : (selectedDpi === 'original' 
                                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/20' // 정상 -> 초록색
                                : 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/20')) // 300dpi 선택 -> 파란색
                }`}
              >
                <FileText size={18} />
                <span>PDF 생성 시작</span>
              </button>
            </div>
        </div>
      </div>
    </div>
  );
};
