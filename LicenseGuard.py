# [1단계] 만능 문지기 프로그램 (LicenseGuard.py) - 보안업데이트 (API 연동 버전)
# 빌드 명령어: pyarmor gen --pack --onefile --noconsole --name="LicenseGuard" LicenseGuard.py

import sys
import json
import os
import subprocess
import datetime
import tkinter as tk
from tkinter import messagebox
import uuid
import urllib.request
import urllib.parse
import ssl
import re  # [NEW] 정규표현식 추가
import base64
import hashlib
from cryptography.fernet import Fernet  # [NEW] 암호화 라이브러리 추가

# --- 보안 설정 ---
APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFWYTfEQN0dh8MelBk00ki2JAYbLXkCax47N4O0YQqhqqaykmKfzIkk9GfKucsAzuANg/exec"
# [SECURITY] Obfuscated Secret Salt
def _get_secure_salt():
    parts = ["EzImpo", "Secure", "Handshake", "Token", "v3", "X9Z"]
    return "_".join(parts)

SECRET_SALT = _get_secure_salt() # JS와 공유하는 시크릿 키

# 파일 경로 상수
CONFIG_FILE = "launcher.json"
LICENSE_FILE = "license.dat"

def get_bios_uuid():
    try:
        if sys.platform == "win32":
            cmd = "wmic csproduct get uuid"
            output = subprocess.check_output(cmd, shell=True).decode()
            lines = [l.strip() for l in output.split('\n') if l.strip()]
            if len(lines) > 1: return lines[1]
    except: pass
    return "NO-UUID"

def get_disk_serial():
    try:
        if sys.platform == "win32":
            cmd = "wmic diskdrive get serialnumber"
            output = subprocess.check_output(cmd, shell=True).decode()
            lines = [l.strip() for l in output.split('\n') if l.strip()]
            if len(lines) > 1: return lines[1]
    except: pass
    return "NO-SERIAL"

def get_mac_address():
    return str(uuid.getnode()).upper()

def get_machine_id():
    bios = get_bios_uuid()
    disk = get_disk_serial()
    mac = get_mac_address()
    combined = f"EzV3_{bios}_{disk}_{mac}"
    # [v3.6.8] JS와 동일한 알고리즘 (Hashed Combined ID)
    return hashlib.sha256(combined.encode()).hexdigest()[:32].upper()

def get_cipher():
    """기기 고유 ID와 시크릿 키를 조합하여 암호화 키 생성"""
    raw_key = (SECRET_SALT + get_machine_id()).encode()
    key = base64.urlsafe_b64encode(hashlib.sha256(raw_key).digest())
    return Fernet(key)

def encrypt_data(data_dict):
    cipher = get_cipher()
    json_str = json.dumps(data_dict)
    return cipher.encrypt(json_str.encode()).decode()

def decrypt_data(encrypted_str):
    try:
        cipher = get_cipher()
        decrypted_bytes = cipher.decrypt(encrypted_str.encode())
        return json.loads(decrypted_bytes.decode())
    except:
        return None

def load_config():
    if not os.path.exists(CONFIG_FILE):
        messagebox.showerror("설정 오류", f"{CONFIG_FILE} 파일을 찾을 수 없습니다.")
        sys.exit(1)
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        messagebox.showerror("설정 오류", f"설정 파일을 읽을 수 없습니다: {str(e)}")
        sys.exit(1)

def run_target_program(target_exe):
    if not os.path.exists(target_exe):
        messagebox.showerror("실행 오류", f"실행할 파일({target_exe})을 찾을 수 없습니다.")
        sys.exit(1)
    
    # 원본 프로그램 실행
    subprocess.Popen([target_exe])
    sys.exit(0)

def validate_online(key, pin, user_info, force_move=False):
    if APPS_SCRIPT_URL == "여기에_웹앱_URL을_붙여넣으세요":
        return False, "LicenseGuard.py 소스코드에 '웹앱 URL' 설정이 누락되었습니다.", "CONFIG_ERROR"
        
    try:
        payload = {
            "action": "verify",
            "key": key,
            "pin": pin,
            "machineId": get_machine_id(),
            "userInfo": user_info,
            "version": PRODUCT_VERSION,
            "progName": "EzImpo", # "EzImpo"로 명시적 고정
            "token": SECRET_SALT
        }
        # [FIX] 하드웨어 ID 변경 과도기 정책: 자연스러운 덮어쓰기 지원 (항상 forceMove=True)
        # if force_move:
        #    payload["forceMove"] = True
        payload["forceMove"] = "true" 
        
        # [FIX] 서버(GAS)의 JSON 파싱 요구사항에 맞춰 전송 형식 전환
        data_json = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(APPS_SCRIPT_URL, data=data_json, method='POST')
        req.add_header('Content-Type', 'application/json')
        
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        
        with urllib.request.urlopen(req, context=ctx, timeout=15) as response:
            raw_data = response.read().decode('utf-8')
            try:
                result = json.loads(raw_data)
                # GAS might return {result: 'success', data: {...}} or {valid: true}
                is_valid = result.get("valid") or (result.get("result") == "success")
                return is_valid, result.get("message") or result.get("msg") or "인증 결과 알 수 없음", result.get("code")
            except json.JSONDecodeError:
                # [NEW] JSON 파싱 실패 시 원본 데이터 일부 반환 (HTML 에러 등 디버깅용)
                snippet = raw_data[:100].replace('\n', ' ')
                return False, f"서버 응답 오류 (JSON 아님): {snippet}...", "PARSE_ERROR"
            
    except Exception as e:
        return False, f"서버 통신 오류: 인터넷 연결을 확인해주세요. ({str(e)})", "NETWORK_ERROR"

def check_local_license():
    if not os.path.exists(LICENSE_FILE):
        return False
    try:
        with open(LICENSE_FILE, 'r') as f:
            encrypted_str = f.read().strip()
            data = decrypt_data(encrypted_str)
            if not data:
                return False
            
            # [보안] 기기 ID 검증 (v3.6.8 마이그레이션 지원)
            current_id = get_machine_id()
            stored_id = data.get('machineId')
            
            is_match = (stored_id == current_id)
            needs_migration = False
            
            if not is_match:
                # 구형 방식(MAC 주소 단독)과 비교
                legacy_mac = get_mac_address()
                legacy_bios = get_bios_uuid()
                if stored_id == legacy_mac or stored_id == legacy_bios:
                    is_match = True
                    needs_migration = True
            
            if not is_match:
                return False
            
            # [SILENT MIGRATION] 구형 ID인 경우 즉시 신규 ID로 갱신 저장
            if needs_migration:
                data['machineId'] = current_id
                save_local_license(data.get('key'), data.get('contact'), "RETRY" if data.get('pinLen') else "")

            # [NEW] TEST 라이선스인 경우, 런처에서 자동으로 넘어가지 않고
            # 사용자가 정보를 수정할 수 있도록 UI를 강제 표시함 (단, valid인 경우만 체크)
            if data.get('key') == 'TEST':
                return False 
                
            return data.get('valid', False)
    except:
        return False

def save_local_license(key, contact, pin):
    save_data = {
        "key": key,
        "machineId": get_machine_id(),
        "pinLen": len(pin) if pin else 0, # [NEW] PIN 자리수 저장
        "last_check": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "valid": True,
        "contact": contact
    }
    encrypted_str = encrypt_data(save_data)
    with open(LICENSE_FILE, 'w') as f:
        f.write(encrypted_str)

# --- Main Entry Point ---

config = load_config()
PRODUCT_VERSION = config.get('version', '3.7.1')
TARGET_EXE = config.get('targetExecutable')
PRODUCT_NAME = config.get('productName', 'EzImpo Studio')

if check_local_license():
    run_target_program(TARGET_EXE)

# --- UI ---
root = tk.Tk()
root.title(f"{PRODUCT_NAME} - 정품 인증")
root.geometry("400x480")
root.resizable(False, False)

# [NEW] 센터 정렬용 폰트 정의
TITLE_FONT = ("Malgun Gothic", 16, "bold")
LABEL_FONT = ("Malgun Gothic", 9)

tk.Label(root, text=f"{PRODUCT_NAME}", font=("Malgun Gothic", 10)).pack(pady=(20, 5))
tk.Label(root, text="제품 라이선스 인증", font=TITLE_FONT).pack(pady=(0, 20))

frame = tk.Frame(root, padx=25)
frame.pack(fill="both", expand=True)

tk.Label(frame, text="라이선스 키", font=LABEL_FONT).pack(anchor="w")
entry_key = tk.Entry(frame, font=("Arial", 10))
entry_key.pack(fill="x", pady=(0, 2))
tk.Label(frame, text="* 발급받으신 16자리 키를 입력하세요.", fg="gray", font=("Malgun Gothic", 8)).pack(anchor="w", pady=(0, 10))

tk.Label(frame, text="PIN 번호", font=LABEL_FONT).pack(anchor="w")
entry_pin = tk.Entry(frame, show="*", font=("Arial", 10))
entry_pin.pack(fill="x", pady=(0, 2))
tk.Label(frame, text="* 4~8자리 숫자 또는 문자", fg="gray", font=("Malgun Gothic", 8)).pack(anchor="w", pady=(0, 10))

tk.Label(frame, text="--- 최초 사용자 등록 정보 ---", fg="#6366f1", font=("Malgun Gothic", 9, "bold")).pack(pady=8)
tk.Label(frame, text="상호명 / 성명 / 직책", font=LABEL_FONT).pack(anchor="w")
comp_frame = tk.Frame(frame)
comp_frame.pack(fill="x", pady=(0, 2))
entry_comp = tk.Entry(comp_frame, width=12)
entry_comp.pack(side="left", fill="x", expand=True, padx=(0,2))
entry_name = tk.Entry(comp_frame, width=12)
entry_name.pack(side="left", fill="x", expand=True, padx=2)
entry_pos = tk.Entry(comp_frame, width=10)
entry_pos.pack(side="left", fill="x", expand=True, padx=(2,0))
tk.Label(frame, text="* 각 항목 2자 이상 입력 (공백 불가)", fg="gray", font=("Malgun Gothic", 8)).pack(anchor="w", pady=(0, 10))

tk.Label(frame, text="연락처 (예: 010-1234-5678)", font=LABEL_FONT).pack(anchor="w")
entry_contact = tk.Entry(frame, font=("Arial", 10))
entry_contact.insert(0, "010-") # 기본 서식 제공
entry_contact.pack(fill="x", pady=(0, 2))
tk.Label(frame, text="* 하이픈(-)을 포함하여 입력하세요.", fg="gray", font=("Malgun Gothic", 8)).pack(anchor="w", pady=(0, 10))

def validate_inputs(key, pin, comp, name, pos, contact):
    """입력 서식 및 유효성 검사"""
    if not key or len(key) < 4:
        return "라이선스 키를 정확히 입력하세요."
    if not pin or len(pin) < 4:
        return "PIN 번호는 4자리 이상이어야 합니다."
    if len(comp) < 2:
        return "상호명을 정확히 입력하세요(2자 이상)."
    if len(name) < 2:
        return "성명을 정확히 입력하세요(2자 이상)."
    if not re.match(r'^01[0-9]-\d{3,4}-\d{4}$', contact):
        return "올바른 연락처 형식이 아닙니다 (예: 010-1234-5678)"
    return None

def on_submit():
    key = entry_key.get().strip().upper()
    pin = entry_pin.get().strip()
    comp = entry_comp.get().strip()
    name = entry_name.get().strip()
    pos = entry_pos.get().strip()
    contact = entry_contact.get().strip()
    
    # 1. 입력 검증
    err_msg = validate_inputs(key, pin, comp, name, pos, contact)
    if err_msg:
        messagebox.showwarning("입력 오류", err_msg)
        return
        
    btn_submit.config(state="disabled", text="서버와 통신 중...")
    root.update()
    
    user_info = {
        "company": comp,
        "name": name,
        "position": pos,
        "contact": contact
    }
    
    valid, msg, code = validate_online(key, pin, user_info)
    
    # [NEW] 기기 대수 초과 또는 쿨다운 발생 시 강제 이전 제안
    if not valid and (code == "DEVICE_LIMIT" or code == "MOVE_COOLDOWN" or "대수" in msg or "7일" in msg):
        if messagebox.askyesno("기기 이전", f"{msg}\n\n기존 등록된 기기 정보를 현재 PC로 이전하시겠습니까?\n(동일한 라이선스 키와 PIN 번호가 필요합니다.)"):
            valid, msg, code = validate_online(key, pin, user_info, force_move=True)
    
    if valid:
        save_local_license(key, contact, pin)
        messagebox.showinfo("완료", "정품 인증이 완료되었습니다.")
        root.destroy()
        run_target_program(TARGET_EXE)
    else:
        btn_submit.config(state="normal", text="인증하기")
        
        # [NEW] 상세 디버그 정보 구성
        debug_info = f"\n\n--- [상세 디버그 정보] ---\n"
        debug_info += f"HWID: {get_machine_id()}\n"
        debug_info += f"코드: {code}\n"
        debug_info += f"버전: {PRODUCT_VERSION}\n"
        debug_info += f"키: {key[:4]}-****"
        
        messagebox.showerror("인증 실패", f"{msg}{debug_info}")

btn_submit = tk.Button(root, text="인증하기", bg="#4f46e5", fg="white", font=("Malgun Gothic", 12, "bold"), 
                       relief="flat", cursor="hand2", command=on_submit)
btn_submit.pack(fill="x", padx=25, pady=25)

# [NEW] 푸터 안내
tk.Label(root, text="EzImpo Security Hardened v3.7.1", fg="gray", font=("Arial", 8)).pack(side="bottom", pady=5)

root.mainloop()
