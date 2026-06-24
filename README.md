# EzImpo 개발 및 테스트 가이드 (v6 - 자동화)

개발 환경 설정 과정을 더욱 간소화했습니다. 이제 아래 안내만 따라주세요.

---

## 🚀 1단계: 최초 설정 (한 번만)

### 1. 파일 확장자 변경

프로젝트 폴더에 있는 **`.txt` 파일들**의 확장자를 **실제 실행 확장자**로 변경해주세요.

1.  `install_dependencies.txt` → `install_dependencies.bat` (⭐️ **가장 먼저 실행**)
2.  `build_engine.txt` → `build_engine.bat`
3.  `start_dev.txt` → `start_dev.bat`
4.  `build_installer.txt` → `build_installer.bat`
5.  `native-engine/EzImpoEngine.txt` → `native-engine/EzImpoEngine.csproj`
6.  `native-engine/Program.txt` → `native-engine/Program.cs`

> **팁:** 윈도우 파일 탐색기 상단의 **[보기]** → **[표시]** → **[파일 확장명]** 에 체크하면 확장자를 쉽게 변경할 수 있습니다.

### 2. 필수 프로그램 설치

1.  컴퓨터에 **[Node.js](https://nodejs.org/ko)** (LTS 버전)와 **[.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)** 가 설치되어 있는지 확인하세요.
2.  이름을 변경한 `install_dependencies.bat` 파일을 더블클릭하여 실행하세요. "All packages installed successfully!" 메시지가 나오면 성공입니다.

---

## 💻 2단계: 개발 및 테스트

`start_dev.bat` 파일을 실행하여 개발 서버를 시작하고 테스트를 진행합니다.

> **[자동 빌드]** C# 네이티브 엔진(`EzImpoEngine.exe`)이 없으면 `start_dev.bat` 실행 시 **자동으로 빌드**됩니다. `build_engine.bat`을 수동으로 실행할 필요가 없습니다.

---

## 📦 3단계: 최종 설치 파일 만들기

`build_installer.bat` 파일을 실행하여 배포용 설치 파일을 만듭니다.

---

## 알려진 PDF 렌더링 이슈

Acrobat/Illustrator 편집 PDF의 미리보기·출력 불일치에 대한 분석은 [docs/PDF_PIPELINE_KNOWN_ISSUES.md](docs/PDF_PIPELINE_KNOWN_ISSUES.md) 참고.
