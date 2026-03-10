---
description: 현재 프로젝트 환경에 맞는 실시간 미리보기 가동 (Live Preview)
---
사용자가 "미리보기 켜줘", "미리보기 띄워줘" 또는 `/live-preview` 명령어를 입력하면 언제든지 이 워크플로우를 실행하세요.

1. 우선 `list_dir` 검색 도구를 사용해 현재 열려있는 작업(루트) 디렉토리를 확인하고 `package.json` 파일이 있는지 검사합니다.
2. 만약 `package.json`이 있다면 `view_file` 로 내용을 열어서 `scripts` 부분에 `dev`, `start` 중 어떤 명령어가 있는지 확인합니다.
3. Node/React/Vue 등의 프로젝트로 판명되면, 해당되는 서버 실행 명령(`npm run dev` 등)을 `run_command` 도구로 실행합니다. (`WaitMsBeforeAsync`를 3000ms 정도로 주고 백그라운드로 넘기세요) 서버가 실행되면 로컬호스트 URL(예: http://localhost:3000)을 사용자에게 알려줍니다.
4. 만약 `package.json`이 없는 기본 HTML/CSS/JS 프로젝트라면 5번 단계를 자동(turbo)으로 실행합니다.
// turbo
5. 터미널 명령 도구(`run_command`)를 사용하여명령어 `npx -y live-server ./ --port=8080` 를 백그라운드로 실행합니다.
6. 프로젝트 서버 실행 후, 사용자에게 "브라우저를 열어 http://localhost:8080 (또는 해당 프로젝트 포트)에 접속해 창을 옆에 띄워두시면, 코드가 저장될 때마다 자동 새로고침(Live Reload)이 작동합니다!" 라고 안내합니다.
