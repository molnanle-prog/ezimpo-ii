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

# --- 보안 설정 ---
# 기존 구글 키(SERVICE_ACCOUNT_INFO)는 완전히 삭제되었습니다!
# 대표님이 생성하신 구글 Apps Script "웹앱 URL"을 아래에 반드시 넣어야 합니다.
APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFWYTfEQN0dh8MelBk00ki2JAYbLXkCax47N4O0YQqhqqaykmKfzIkk9GfKucsAzuANg/exec"

# 파일 경로 상수
CONFIG_FILE = "launcher.json"
LICENSE_FILE = "license.dat"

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

def validate_online(key, pin, user_info):
    if APPS_SCRIPT_URL == "여기에_웹앱_URL을_붙여넣으세요":
        return False, "LicenseGuard.py 소스코드에 '웹앱 URL' 설정이 누락되었습니다."
        
    try:
        # 1. API 서버로 보낼 데이터 구성
        payload = {
            "key": key,
            "pin": pin,
            "machineId": str(uuid.getnode()),
            "userInfo": user_info,
            "version": PRODUCT_VERSION
        }
        
        json_data = json.dumps(payload).encode('utf-8')
        
        # 2. HTTP POST 요청 설정 (SSL 오류 무시)
        req = urllib.request.Request(APPS_SCRIPT_URL, data=json_data, headers={'Content-Type': 'application/json'})
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        
        # 3. 요청 및 응답 대기
        with urllib.request.urlopen(req, context=ctx, timeout=10) as response:
            result_json = response.read().decode('utf-8')
            result = json.loads(result_json)
            
            return result.get("valid", False), result.get("message", "알 수 없는 응답입니다.")
            
    except Exception as e:
        return False, f"서버 통신 오류: 인터넷 연결을 확인해주세요. ({str(e)})"


def check_local_license():
    if not os.path.exists(LICENSE_FILE):
        return False
    try:
        with open(LICENSE_FILE, 'r') as f:
            data = json.load(f)
            return data.get('valid', False)
    except:
        return False

def save_local_license(key):
    data = {"key": key, "last_check": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), "valid": True}
    with open(LICENSE_FILE, 'w') as f:
        json.dump(data, f)


# --- Main Entry Point ---

config = load_config()
PRODUCT_VERSION = config.get('version', '3.6.2') # Loaded from launcher.json
TARGET_EXE = config.get('targetExecutable')
PRODUCT_NAME = config.get('productName', 'EzImpo Studio')

if check_local_license():
    run_target_program(TARGET_EXE)

# --- UI (Only shows if license check fails) ---
root = tk.Tk()
root.title(f"{PRODUCT_NAME} - 정품 인증")
root.geometry("400x480")
root.resizable(False, False)

tk.Label(root, text=f"{PRODUCT_NAME}", font=("Arial", 12)).pack(pady=(20, 5))
tk.Label(root, text="제품 라이선스 인증", font=("Arial", 16, "bold")).pack(pady=(0, 20))

frame = tk.Frame(root, padx=20)
frame.pack(fill="both", expand=True)

tk.Label(frame, text="라이선스 키").pack(anchor="w")
entry_key = tk.Entry(frame)
entry_key.pack(fill="x", pady=(0, 10))

tk.Label(frame, text="PIN 번호").pack(anchor="w")
entry_pin = tk.Entry(frame, show="*")
entry_pin.pack(fill="x", pady=(0, 10))

tk.Label(frame, text="--- 최초 사용자 등록 정보 ---", fg="gray").pack(pady=5)
tk.Label(frame, text="회사명 / 이름 / 직책").pack(anchor="w")
comp_frame = tk.Frame(frame)
comp_frame.pack(fill="x", pady=(0, 10))
entry_comp = tk.Entry(comp_frame, width=12)
entry_comp.pack(side="left", fill="x", expand=True, padx=(0,2))
entry_name = tk.Entry(comp_frame, width=12)
entry_name.pack(side="left", fill="x", expand=True, padx=2)
entry_pos = tk.Entry(comp_frame, width=10)
entry_pos.pack(side="left", fill="x", expand=True, padx=(2,0))

tk.Label(frame, text="연락처 (예: 010-1234-5678)").pack(anchor="w")
entry_contact = tk.Entry(frame)
entry_contact.pack(fill="x", pady=(0, 10))

def on_submit():
    key = entry_key.get().strip()
    pin = entry_pin.get().strip()
    comp = entry_comp.get().strip()
    name = entry_name.get().strip()
    pos = entry_pos.get().strip()
    contact = entry_contact.get().strip()
    
    if not key:
        messagebox.showwarning("경고", "라이선스 키를 입력하세요.")
        return
    if not pin:
        messagebox.showwarning("경고", "PIN 번호를 입력하세요.")
        return
    if not comp or not name or not pos:
        messagebox.showwarning("경고", "기초 사용자 정보(회사/이름/직책)를 모두 입력하세요.")
        return
    if not contact:
        messagebox.showwarning("경고", "연락처를 입력하세요.")
        return
        
    btn_submit.config(state="disabled", text="서버와 통신 중...")
    root.update()
    
    user_info = {
        "company": comp,
        "name": name,
        "position": pos,
        "contact": contact
    }
    
    valid, msg = validate_online(key, pin, user_info)
    
    if valid:
        # 로컬 세이브 데이터에도 연락처 포함
        save_data = {
            "key": key,
            "last_check": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "valid": True,
            "contact": contact
        }
        with open(LICENSE_FILE, 'w') as f:
            json.dump(save_data, f)
            
        messagebox.showinfo("완료", "인증되었습니다.")
        root.destroy()
        run_target_program(TARGET_EXE)
    else:
        btn_submit.config(state="normal", text="인증하기")
        messagebox.showerror("실패", msg)

btn_submit = tk.Button(root, text="인증하기", bg="#4f46e5", fg="white", font=("Arial", 12, "bold"), command=on_submit)
btn_submit.pack(fill="x", padx=20, pady=20)

root.mainloop()
