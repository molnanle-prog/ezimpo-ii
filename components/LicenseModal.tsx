
import React, { useState, useEffect } from 'react';
import { LicenseInfo, LicenseWithCompany } from '../types';
import { verifyLicenseKey, getMachineId } from '../utils/licenseManager';
import { Check, X, Info, AlertCircle, Building2, KeyRound, Lock, Copy, Phone, Mail, RotateCw, ShieldCheck, Calendar, User, CreditCard, Send, Sparkles } from 'lucide-react';

interface LicenseModalProps {
    isOpen: boolean;
    onClose: () => void;
    onLicenseUpdate: (info: LicenseWithCompany) => void;
    currentInfo: LicenseWithCompany;
}

type TabType = 'verify' | 'request';

export const LicenseModal: React.FC<LicenseModalProps> = ({ isOpen, onClose, onLicenseUpdate, currentInfo }) => {
    const [activeTab, setActiveTab] = useState<TabType>('verify');
    const [inputKey, setInputKey] = useState('');

    // [Modified] 분리된 입력 상태 관리
    const [inputVerifyCompany, setInputVerifyCompany] = useState('');
    const [inputVerifyUser, setInputVerifyUser] = useState('');
    // [NEW] 연락처 입력 상태 추가
    const [inputVerifyContact, setInputVerifyContact] = useState('');

    const [inputPin, setInputPin] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const machineId = getMachineId();

    // [Request Purchase Form States]
    const [reqCompany, setReqCompany] = useState('');
    const [reqDepositor, setReqDepositor] = useState('');
    const [reqContact, setReqContact] = useState('');
    const [reqLoading, setReqLoading] = useState(false);
    const [reqSuccess, setReqSuccess] = useState(false);

    // [FIX] 상태가 변경되면 즉시 반영되도록 확실하게 계산
    const isFullActive = currentInfo.status === 'active' && !!currentInfo.company && currentInfo.company.trim() !== '';

    // [NEW] 테스트 모드인지 확인 (테스트 모드일 경우 입력창 잠금 해제하여 전환 가능하게 함)
    const isTestMode = currentInfo.licenseKey === 'TEST';

    // [NEW] 실제 UI 잠금 상태: 활성 상태이면서 테스트 모드가 아닐 때만 잠금 (정식 라이선스는 수정 불가, 테스트는 수정 가능)
    const isLocked = isFullActive && !isTestMode;

    useEffect(() => {
        if (isOpen) {
            // 모달이 열리거나 상태가 바뀌면 폼 데이터를 최신 상태로 동기화
            setInputKey(currentInfo.licenseKey || '');

            // [Modified] 저장된 정보를 각각의 필드에 할당
            setInputVerifyCompany(currentInfo.company || '');
            setInputVerifyUser(currentInfo.userName || '');
            // [FIX] 연락처도 저장된 값이 있으면 불러오기
            setInputVerifyContact(currentInfo.contact || '');

            // 만약 인증이 풀리면 PIN을 비워서 입력을 유도, 인증 상태면 가리기 (단, 테스트 모드면 PIN 입력 가능하게 초기화)
            setInputPin(isLocked ? '********' : '');
            setError('');

            // Request Form Reset
            setReqCompany(currentInfo.company || '');
            setReqDepositor('');
            setReqContact('');
            setReqSuccess(false);

            setActiveTab('verify');
        }
    }, [isOpen, currentInfo.status, currentInfo.company, currentInfo.userName, currentInfo.contact, currentInfo.licenseKey, isFullActive, isLocked]);

    if (!isOpen) return null;

    const formatPhoneNumber = (val: string) => {
        // 연락처 입력 시 포맷팅은 유지 (숫자만 입력하더라도 하이픈 자동 삽입)
        const nums = val.replace(/[^0-9]/g, '');
        let formatted = nums;
        if (nums.startsWith('02')) {
            if (nums.length <= 2) formatted = nums;
            else if (nums.length <= 5) formatted = `${nums.slice(0, 2)}-${nums.slice(2)}`;
            else if (nums.length <= 9) formatted = `${nums.slice(0, 2)}-${nums.slice(2, 5)}-${nums.slice(5)}`;
            else formatted = `${nums.slice(0, 2)}-${nums.slice(2, 6)}-${nums.slice(6, 10)}`;
        } else {
            if (nums.length <= 3) formatted = nums;
            else if (nums.length <= 6) formatted = `${nums.slice(0, 3)}-${nums.slice(3)}`;
            else if (nums.length <= 10) formatted = `${nums.slice(0, 3)}-${nums.slice(3, 6)}-${nums.slice(6)}`;
            else formatted = `${nums.slice(0, 3)}-${nums.slice(3, 7)}-${nums.slice(7, 11)}`;
        }
        return formatted;
    };

    const handleContactChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setReqContact(formatPhoneNumber(e.target.value));
    };

    const handleVerifyContactChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputVerifyContact(formatPhoneNumber(e.target.value));
    };

    // [UPDATED] 라이선스 키 입력: 4자리마다 하이픈(-) 자동 삽입 및 영문/숫자 필터링
    const handleKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value.toUpperCase();
        // 영문자와 숫자만 남김
        const clean = val.replace(/[^A-Z0-9]/g, '');

        // 4자리마다 하이픈 삽입
        let formatted = '';
        for (let i = 0; i < clean.length; i++) {
            if (i > 0 && i % 4 === 0) formatted += '-';
            formatted += clean[i];
        }
        setInputKey(formatted);
    };

    const handleVerify = async () => {
        // [FIX] Locked(정식인증완료) 상태일 때만 차단, Test모드(isFullActive=true)여도 진행 가능
        if (isLocked) return;

        // 키는 공백만 제거하고 전송
        const cleanKey = inputKey.trim();
        const cleanCompany = inputVerifyCompany.trim();
        const cleanUser = inputVerifyUser.trim();
        const cleanContact = inputVerifyContact.trim();
        const cleanPin = inputPin.trim();

        if (!cleanKey) { setError("라이선스 키를 입력해주세요."); return; }
        if (!cleanCompany) { setError("상호명(업체명)을 입력해주세요."); return; }
        if (!cleanUser) { setError("사용자 또는 직책을 입력해주세요."); return; }
        if (!cleanContact) { setError("연락처를 입력해주세요."); return; }
        if (!cleanPin) { setError("PIN 번호를 입력해주세요."); return; }

        // [Modified] 키 길이 검사 완화 (TEST 키 허용)
        if (cleanKey.length < 4) { setError("올바른 키 형식이 아닙니다."); return; }

        setLoading(true);
        setError('');

        try {
            const result = await verifyLicenseKey(cleanKey, cleanCompany, cleanPin, cleanUser, cleanContact);
            if (result.valid) {
                onLicenseUpdate({
                    status: 'active',
                    licenseKey: result.key || cleanKey,
                    machineId: machineId,
                    expiryDate: result.expiryDate,
                    company: cleanCompany,
                    userName: cleanUser,
                    contact: cleanContact // [FIX] 연락처 정보도 업데이트
                });

                if (cleanKey === "TEST") {
                    alert("테스트 모드 인증이 완료되었습니다.\n(50일간 모든 기능을 제한 없이 사용할 수 있습니다.)");
                } else {
                    alert("정식 라이선스 인증이 완료되었습니다.\n(InstallLog가 서버에 기록되었습니다)");
                }
                onClose();
            } else {
                setError(result.msg || "유효하지 않은 라이선스 정보입니다.");
            }
        } catch (e) {
            setError("시스템 오류가 발생했습니다. 네트워크 상태를 확인해주세요.");
        } finally {
            setLoading(false);
        }
    };

    const handleRequestPurchase = async () => {
        if (!reqCompany.trim()) { alert("업체명(상호)을 입력해주세요."); return; }
        if (!reqDepositor.trim()) { alert("입금자명을 입력해주세요."); return; }
        if (!reqContact.trim()) { alert("휴대폰 번호를 입력해주세요."); return; }

        setReqLoading(true);

        try {
            const electronAPI = (window as any).electronAPI;
            if (!electronAPI || !electronAPI.license || !electronAPI.license.requestPurchase) {
                alert("이 기능은 데스크탑 앱에서만 지원됩니다.");
                setReqLoading(false);
                return;
            }

            const result = await electronAPI.license.requestPurchase({
                company: reqCompany.trim(),
                depositor: reqDepositor.trim(),
                contact: reqContact.trim()
            });

            if (result.success) {
                setReqSuccess(true);
                setTimeout(() => {
                    setActiveTab('verify');
                }, 2000);
            } else {
                alert("요청 실패: " + result.msg);
            }
        } catch (e: any) {
            alert("전송 중 오류 발생: " + e.message);
        } finally {
            setReqLoading(false);
        }
    };

    const formatExpiryDate = (ts?: number | null) => {
        if (ts === null || ts === undefined) return "무제한";
        const date = new Date(ts);
        if (isNaN(date.getTime())) return "무제한";
        if (date.getFullYear() > 2090) return "무제한";
        return date.toISOString().split('T')[0];
    };

    const accountFull = "카카오뱅크 3333-35-8219913 에이에스컴 종합몰";

    const handleCopyAccount = () => {
        navigator.clipboard.writeText(accountFull).then(() => {
            alert(`계좌 정보가 복사되었습니다.`);
        });
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-[#1a1a1a] w-full max-w-[440px] rounded-xl border border-zinc-800 shadow-2xl overflow-hidden flex flex-col no-drag" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="px-6 py-4 flex items-center justify-between border-b border-zinc-800/50 bg-[#141414]">
                    <div className="flex items-center space-x-3">
                        <ShieldCheck size={20} className={isFullActive ? "text-green-500" : "text-blue-500"} />
                        <h3 className="text-lg font-bold text-white tracking-tight">Ez라이선스 관리</h3>
                    </div>
                    <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors p-1">
                        <X size={22} />
                    </button>
                </div>

                {/* Tab Navigation */}
                <div className="flex border-b border-zinc-800">
                    <button
                        onClick={() => setActiveTab('verify')}
                        className={`flex-1 py-3 text-sm font-bold transition-all relative ${activeTab === 'verify' ? 'text-white bg-[#222]' : 'text-zinc-500 hover:text-zinc-300 hover:bg-[#1f1f1f]'}`}
                    >
                        정품 인증
                        {activeTab === 'verify' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500"></div>}
                    </button>
                    <button
                        onClick={() => setActiveTab('request')}
                        className={`flex-1 py-3 text-sm font-bold transition-all relative ${activeTab === 'request' ? 'text-amber-400 bg-[#2a2418]' : 'text-zinc-500 hover:text-zinc-300 hover:bg-[#1f1f1f]'}`}
                    >
                        구매 요청
                        {activeTab === 'request' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-500"></div>}
                    </button>
                </div>

                <div className="p-5">

                    {/* ======================= VERIFY TAB ======================= */}
                    {activeTab === 'verify' && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-left-2 duration-300">
                            {/* Status Box */}
                            <div className={`border rounded-lg py-2.5 px-4 flex items-center justify-between shadow-inner transition-colors ${isFullActive ? 'bg-[#1a2d1a] border-[#264d26]' : 'bg-[#2d1a1a] border-[#4d2626]'
                                }`}>
                                <div className="space-y-0.5">
                                    <p className="text-[10px] text-zinc-500 font-medium">현재 상태 및 만료일</p>
                                    <div className="flex items-center space-x-2">
                                        <p className={`text-base font-bold ${isFullActive ? 'text-[#5ce65c]' : 'text-[#e65c5c]'}`}>
                                            {isFullActive ? '인증완료 (또는 테스트)' : '체험판(인증하기)'}
                                        </p>
                                        {isFullActive && (
                                            <span className="text-[11px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-bold flex items-center">
                                                <Calendar size={10} className="mr-1" /> {formatExpiryDate(currentInfo.expiryDate)}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className={`p-1.5 rounded-full ${isFullActive ? 'bg-[#264d26]/30' : 'bg-[#4d2626]/30'}`}>
                                    {isFullActive ? <Check size={18} className="text-[#5ce65c]" /> : <Info size={18} className="text-[#e65c5c]" />}
                                </div>
                            </div>

                            {/* Form Fields */}
                            <div className="space-y-3.5">
                                {/* 상호명 / 사용자명 */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-medium text-zinc-400 flex items-center">
                                            <Building2 size={13} className="mr-2 text-zinc-500" /> 상호명 (업체명)
                                        </label>
                                        <input
                                            key={isLocked ? 'locked-company' : 'unlocked-company'}
                                            type="text"
                                            readOnly={isLocked}
                                            style={{ WebkitAppRegion: 'no-drag' }}
                                            className={`w-full border rounded-md px-3 py-2.5 text-sm outline-none transition-all placeholder:text-zinc-600 ${isLocked ? 'bg-zinc-800/50 border-zinc-700 text-zinc-300' : 'bg-[#262626] border-zinc-700 text-white focus:border-blue-500/50'
                                                }`}
                                            placeholder="예: 에이에스컴"
                                            value={inputVerifyCompany}
                                            onChange={(e) => setInputVerifyCompany(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-medium text-zinc-400 flex items-center">
                                            <User size={13} className="mr-2 text-zinc-500" /> 사용자/직책
                                        </label>
                                        <input
                                            key={isLocked ? 'locked-user' : 'unlocked-user'}
                                            type="text"
                                            readOnly={isLocked}
                                            style={{ WebkitAppRegion: 'no-drag' }}
                                            className={`w-full border rounded-md px-3 py-2.5 text-sm outline-none transition-all placeholder:text-zinc-600 ${isLocked ? 'bg-zinc-800/50 border-zinc-700 text-zinc-300' : 'bg-[#262626] border-zinc-700 text-white focus:border-blue-500/50'
                                                }`}
                                            placeholder="예: 홍길동 실장"
                                            value={inputVerifyUser}
                                            onChange={(e) => setInputVerifyUser(e.target.value)}
                                        />
                                    </div>
                                </div>

                                {/* 라이선스 키 / 연락처 */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-medium text-zinc-400 flex items-center">
                                            <KeyRound size={13} className="mr-2 text-zinc-500" /> 라이선스 키
                                        </label>
                                        <input
                                            key={isLocked ? 'locked-key' : 'unlocked-key'}
                                            type="text"
                                            readOnly={isLocked}
                                            style={{ WebkitAppRegion: 'no-drag' }}
                                            className={`w-full border rounded-md px-3 py-2.5 text-sm outline-none transition-all placeholder:text-zinc-600 ${isLocked ? 'bg-zinc-800/50 border-zinc-700 text-zinc-300' : 'bg-[#262626] border-zinc-700 text-white focus:border-blue-500/50'
                                                }`}
                                            placeholder="XXXX-XXXX-..."
                                            value={inputKey}
                                            onChange={handleKeyChange}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-[12px] font-medium text-zinc-400 flex items-center">
                                            <Phone size={13} className="mr-2 text-zinc-500" /> 연락처
                                        </label>
                                        <input
                                            key={isLocked ? 'locked-contact' : 'unlocked-contact'}
                                            type="text"
                                            readOnly={isLocked}
                                            style={{ WebkitAppRegion: 'no-drag' }}
                                            className={`w-full border rounded-md px-3 py-2.5 text-sm outline-none transition-all placeholder:text-zinc-600 ${isLocked ? 'bg-zinc-800/50 border-zinc-700 text-zinc-300' : 'bg-[#262626] border-zinc-700 text-white focus:border-blue-500/50'
                                                }`}
                                            placeholder="010-1234-5678"
                                            value={inputVerifyContact}
                                            onChange={handleVerifyContactChange}
                                        />
                                    </div>
                                </div>
                                {!isFullActive && (
                                    <p className="text-[10px] text-amber-500/80 ml-1 font-bold -mt-1">
                                        * Test 모드 사용: 키 입력란에 'test' 입력 (모든 정보 입력 필수)
                                    </p>
                                )}
                                {isTestMode && (
                                    <p className="text-[10px] text-blue-400 ml-1 font-bold -mt-1 animate-pulse">
                                        * 현재 TEST 모드 사용 중입니다. 정식 키를 입력하여 전환하세요.
                                    </p>
                                )}

                                <div className="space-y-1.5">
                                    <label className="text-[12px] font-medium text-zinc-400 flex items-center">
                                        <Lock size={13} className="mr-2 text-zinc-500" /> PIN 번호 (이동 비밀번호)
                                    </label>
                                    <input
                                        key={isLocked ? 'locked-pin' : 'unlocked-pin'}
                                        type="text"
                                        readOnly={isLocked}
                                        style={{ WebkitAppRegion: 'no-drag' }}
                                        className={`w-full border rounded-md px-3 py-2.5 text-sm outline-none transition-all placeholder:text-zinc-600 ${isLocked ? 'bg-zinc-800/50 border-zinc-700 text-zinc-500 tracking-widest' : 'bg-[#262626] border-zinc-700 text-white focus:border-blue-500/50'
                                            }`}
                                        placeholder="4~8자리 숫자 또는 문자"
                                        value={inputPin}
                                        onChange={(e) => setInputPin(e.target.value)}
                                    />
                                    <p className="text-[10px] text-zinc-500 flex items-center mt-1 opacity-70">
                                        <AlertCircle size={10} className="mr-1" />
                                        기기 이동이나 재설치 시 본인 확인용으로 사용됩니다. (숫자 0000 등 사용 가능)
                                    </p>
                                </div>
                            </div>

                            {error && (
                                <div className="p-2.5 bg-red-900/20 border border-red-900/50 rounded-md text-[11px] text-red-400 font-medium animate-in fade-in">
                                    {error}
                                </div>
                            )}

                            <button
                                onClick={handleVerify}
                                disabled={loading || isLocked}
                                className={`w-full py-3.5 text-white rounded-md font-bold text-sm transition-all active:scale-[0.98] shadow-lg ${isLocked
                                        ? 'bg-zinc-800 text-zinc-500 cursor-default opacity-50'
                                        : isTestMode
                                            ? 'bg-purple-600 hover:bg-purple-500 shadow-purple-900/20'
                                            : 'bg-[#2563eb] hover:bg-[#3b82f6] shadow-blue-900/20'
                                    }`}
                            >
                                {loading ? <RotateCw size={18} className="animate-spin mx-auto" /> : (isLocked ? "인증 완료됨" : (isTestMode ? "정식 라이선스로 전환" : "라이선스 정품 인증"))}
                            </button>
                        </div>
                    )}

                    {/* Request Tab & Footer kept same */}
                    {activeTab === 'request' && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-right-2 duration-300">
                            <div className="bg-amber-900/10 border border-amber-600/20 p-4 rounded-xl flex items-start space-x-3">
                                <Sparkles className="text-amber-500 shrink-0 mt-0.5" size={20} />
                                <div className="space-y-1">
                                    <h4 className="text-sm font-bold text-amber-200">라이선스 구매 안내</h4>
                                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                                        아래 정보를 입력하여 구매 요청을 보내주시면, 입금 확인 후 <strong className="text-amber-400">문자</strong>로 라이선스 키를 발송해 드립니다.
                                    </p>
                                </div>
                            </div>

                            {reqSuccess ? (
                                <div className="py-8 text-center space-y-4 bg-zinc-900/50 rounded-xl border border-green-900/30 animate-in fade-in">
                                    <div className="w-16 h-16 bg-green-900/20 rounded-full flex items-center justify-center mx-auto text-green-500 border border-green-500/30">
                                        <Check size={32} />
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-white mb-1">요청 전송 완료!</h3>
                                        <p className="text-zinc-400 text-xs">
                                            확인 후 연락드리겠습니다.
                                            <br />
                                            잠시 후 인증 탭으로 이동합니다...
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="space-y-3.5">
                                        <div className="space-y-1.5">
                                            <label className="text-[12px] font-bold text-zinc-400 flex items-center">
                                                <Building2 size={13} className="mr-2 text-amber-500" /> 업체명 (상호) <span className="text-red-500 ml-0.5">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                style={{ WebkitAppRegion: 'no-drag' }}
                                                className="w-full bg-[#262626] border border-zinc-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500/50 transition-all placeholder:text-zinc-600"
                                                placeholder="예: 에이에스컴 기획"
                                                value={reqCompany}
                                                onChange={(e) => setReqCompany(e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[12px] font-bold text-zinc-400 flex items-center">
                                                <User size={13} className="mr-2 text-amber-500" /> 입금자명 (실제 입금자) <span className="text-red-500 ml-0.5">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                style={{ WebkitAppRegion: 'no-drag' }}
                                                className="w-full bg-[#262626] border border-zinc-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500/50 transition-all placeholder:text-zinc-600"
                                                placeholder="예: 홍길동"
                                                value={reqDepositor}
                                                onChange={(e) => setReqDepositor(e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[12px] font-bold text-zinc-400 flex items-center">
                                                <Phone size={13} className="mr-2 text-amber-500" /> 휴대폰 <span className="text-red-500 ml-0.5">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                style={{ WebkitAppRegion: 'no-drag' }}
                                                className="w-full bg-[#262626] border border-zinc-700 rounded-md px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500/50 transition-all placeholder:text-zinc-600"
                                                placeholder="010-1234-5678"
                                                value={reqContact}
                                                onChange={handleContactChange}
                                            />
                                        </div>
                                    </div>

                                    <button
                                        onClick={handleRequestPurchase}
                                        disabled={reqLoading}
                                        className="w-full py-3.5 bg-amber-600 hover:bg-amber-500 text-white rounded-md font-bold text-sm transition-all active:scale-[0.98] shadow-lg shadow-amber-900/20 flex items-center justify-center space-x-2 mt-4"
                                    >
                                        {reqLoading ? (
                                            <RotateCw size={18} className="animate-spin" />
                                        ) : (
                                            <>
                                                <Send size={16} />
                                                <span>구매 요청 전송하기</span>
                                            </>
                                        )}
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                    <div className="pt-3 flex flex-col items-center">
                        <p className="text-[11px] text-zinc-500 font-medium mb-2.5">입금 계좌 안내</p>
                        <div className="w-full bg-black/40 rounded-xl border border-zinc-800 p-4 text-center">
                            <h4 className="text-[13px] font-bold text-zinc-200 mb-2.5">에이에스컴 종합몰 (개발자)</h4>
                            <button onClick={handleCopyAccount} className="w-full bg-[#1a1a1a] border border-zinc-800 hover:border-zinc-600 rounded-lg p-3 flex flex-col items-center space-y-0.5 transition-all group">
                                <div className="flex flex-col items-center space-y-0.5">
                                    <div className="flex items-center space-x-2">
                                        <Copy size={13} className="text-zinc-500 group-hover:text-white" />
                                        <span className="text-[12px] font-bold text-[#facc15] tracking-wide">카카오뱅크 3333-35-8219913</span>
                                    </div>
                                    <span className="text-[12px] font-bold text-[#facc15] tracking-wide">에이에스컴 종합몰</span>
                                </div>
                                <span className="text-[10px] text-zinc-500 group-hover:text-zinc-400">(클릭하면 복사가 완료됩니다)</span>
                            </button>
                            <div className="flex items-center justify-center space-x-2.5 text-[13px] font-bold text-blue-400 mt-4">
                                <div className="flex items-center"><Phone size={13} className="mr-1.5" /><span>010-6767-4580</span></div>
                                <span className="text-zinc-800">/</span>
                                <div className="flex items-center"><Mail size={13} className="mr-1.5" /><span className="tracking-tight">asmail77@naver.com</span></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};