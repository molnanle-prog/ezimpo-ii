# PDF 파이프라인 알려진 이슈

| 항목 | 내용 |
|------|------|
| **상태** | Canonical Gate + PDFium 미리보기 구현됨 (v3.7.3+) |
| **최종 검증** | 2026-06-24, EzImpo-II `main` @ `5a19427` |
| **관련 이슈** | 회색 반투명 박스, 편집 메타 미반영, flatten 후 인쇄 품질 악화 |

---

## 배경 — 증상

Acrobat·Illustrator에서 편집한 PDF를 EzImpo에 불러올 때 다음 증상이 보고됩니다.

1. **회색 반투명 사각형** — 그림자·반투명 영역이 부드럽게 섞이지 않고, 이미지 바운딩 박스 전체가 회색 박스처럼 보임
2. **편집 정보(자르기·여백·크기) 미반영** — 원본 툴에서 본 화면과 EzImpo 미리보기·출력이 다름
3. **「PDF/X로 변환」(flatten) 사용 시 오히려 인쇄 품질 저하** — 미리보기는 나아져도 최종 출력이 더 나빠짐

핵심 원인은 **미리보기 엔진 ≠ 조판·출력 입력**이라는 파이프라인 불일치입니다.

---

## 현재 파이프라인

```mermaid
flowchart LR
  subgraph current [현재_불일치_구조]
    A[Acrobat_Illustrator_편집_PDF]
    B["pdf.js canvas → JPEG 미리보기"]
    C["선택: handleFlatten 300dpi JPEG PDF"]
    D["C# EzImpoEngine 조판/출력"]
    A --> B
    B --> C
    C --> D
    A --> D
  end
```

### 코드 경로 요약

| 단계 | 파일 | 동작 |
|------|------|------|
| 미리보기 렌더 | `hooks/usePdfManager.ts` → `renderSinglePage` | pdf.js `intent: 'print'` → canvas → JPEG 0.88 |
| 미리보기 표시 | `components/PreviewCanvas.tsx` | SVG `<image href={dataUrl}>` |
| UI flatten | `hooks/usePdfManager.ts` → `handleFlatten` | pdf.js → 300dpi JPEG → `image-to-pdf` IPC |
| 레거시 flatten | `electron/main.js` → `flatten-pdf` IPC | Chromium `printToPDF` (preload 미노출, UI 미사용) |
| 회전 정규화 | `pdfNormalizer_standalone.js` | 회전 메타 물리 bake, 벡터 무손실 |
| 로드 시 복구 | `hooks/usePdfManager.ts` + `electron/main.js` | `checkPdf` → `fixPdf` / `sanitizePdf` |
| 조판·출력 | `native-engine/` (C# EzImpoEngine) | 벡터 PDF 재해석·배치 |

---

## 원인 분석

### 1. 미리보기 = pdf.js 캔버스 렌더

EzImpo는 PDF를 불러올 때 pdf.js로 페이지를 그린 뒤 JPEG 이미지로 미리보기합니다.

```typescript
await page.render({ canvasContext: ctx, viewport, intent: 'print' } as any).promise;
const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
```

pdf.js는 **인쇄용 뷰어**이지, Illustrator·Acrobat 수준의 렌더러가 아닙니다. 다음을 약하게 처리합니다.

- 그림자 (Soft Mask / Drop Shadow)
- 투명도 그룹
- Multiply 등 블렌드 모드
- 겹친 Form XObject

그래서 그림자·반투명 영역이 부드럽게 섞이지 않고, 이미지 바운딩 박스 전체가 회색 반투명 사각형처럼 보이는 전형적인 증상이 나타납니다.

> **참고:** 커밋 `5a19427`에서 pdf.js v4.2.67 업그레이드가 있었으나, 이는 일부 케이스의 **부분 완화**에 가깝고 구조적 한계는 잔존합니다.

### 2. 「편집 정보」와 「이미지 원본」이 갈라지는 이유

Acrobat·Illustrator 편집은 보통 이렇게 저장됩니다.

| 편집 종류 | PDF 안에 실제로 남는 것 |
|-----------|------------------------|
| 자르기(크롭) | CropBox/TrimBox만 바뀌고 콘텐츠 스트림은 그대로인 경우 많음 |
| 크기·위치 조정 | 변환 행렬(CTM) / Form XObject |
| 그림자·겹침 | 투명도 그룹, SMask, 블렌드 모드 |
| PDF/X 저장 | 버전 이름일 뿐, 편집이 벡터로 「박제」되지는 않음 (X-4는 투명도 허용) |

EzImpo의 정규화(`pdfNormalizer_standalone.js`)는 주로 **회전 메타데이터를 물리 좌표로 굽는 것**이고, 주석에는 「벡터 무손실 보존」이라고 되어 있습니다.

```
기능: PDF의 물리적 회전 적용, 메타데이터 제거, 벡터 데이터 무손실 보존
```

→ Acrobat에서 본 「편집된 최종 화면」을 **재구성하지 않습니다**.

CropBox만 바뀐 PDF는 pdf.js가 박스 밖 콘텐츠까지 그리거나, 투명 레이어를 잘못 합성할 수 있습니다.

### 3. v3.7.1 이후 자동 정규화도 꺼져 있음

로드 시 자동 `normalizePdfStandalone` 호출은 **이중 회전 방지** 때문에 주석 처리된 상태입니다 (`usePdfManager.ts` 471–500행).

```
[RELAXED GATE] v3.7.1 안정 버젼 복구: 자동 물리 정규화(Pre-baking)를 비활성화하여 이중 회전 방지
```

그래서 「불러올 때 메타를 박제한다」 파이프라인이 **메인 앱 기본 로드에서는 거의 동작하지 않습니다**.

**예외 경로 (여전히 정규화 동작):**

| 경로 | 조건 |
|------|------|
| Preview Guard | pdf.js가 회전을 감지하고 아직 정규화 안 됐을 때 2차 강제 정규화 |
| 뒷면 파일 로드 | `hasRotation`이면 자동 정규화 |
| PDF Utility 모드 | `checkPdf` 결과에 따라 자동 정규화 |

### 4. 투명도 병합(Flatten)을 썼을 때 보내기가 더 나빠진 이유

EzImpo에 flatten 관련 경로가 **두 가지** 있습니다.

| 방식 | 동작 | 문제 |
|------|------|------|
| `flatten-pdf` IPC (레거시) | Chromium `printToPDF`로 페이지별 래스터 후 병합 | 페이지당 대기, 색·해상도·벡터 손실. **preload 미노출 → UI 미사용** |
| UI 「PDF/X로 변환」(`handleFlatten`) | pdf.js → 300dpi JPEG → 다시 PDF | 벡터·CMYK·미세선 전부 손실, 인쇄 품질 저하 |

미리보기용 래스터를 조판·보내기 원본으로 쓰면, C# 엔진이 그 JPEG를 다시 배치하면서 **이중 저하**가 납니다. 「100% 완벽하지 않다」는 체감이 여기서 나옵니다.

UI의 「PDF/X」는 **실제 PDF/X-1a/X-4 표준 출력이 아닙니다** — JPEG가 임베드된 래스터 PDF입니다.

### 5. PDF/X로 저장해도 안 되는 이유

- **PDF/X-4:** 투명도·레이어 허용 → EzImpo 문제 그대로
- **PDF/X-1a / PDF/X-3:** 투명도 평탄화 요구하지만, 저장 옵션·앱마다 「이름만 X」인 경우 많음
- Acrobat 편집 히스토리(자르기·변형)가 콘텐츠 스트림에 박제되지 않으면, X로 저장해도 내부는 편집 전 구조일 수 있음

즉 **PDF/X = 편집이 반영된 파일이 아닙니다**.

### 6. fixPageGeometry / check-pdf 한계

- **`fixPageGeometry`** (사이드바 「PDF 오류 체크 보정」): QPDF repair, decrypt, sanitize — **회전·손상 복구용**이지, Illustrator 그림자·크롭 반영용이 아님
- **`check-pdf`**: `needsRepair`, `hasRotation` 위주 감지
- **`isLargePage`**: `electron/main.js`에서는 **항상 `false`** (`main_patched.js`에만 구현) → 스프레드 flatten 프롬프트 사실상 비활성
- **투명도·블렌드·SMask 감지**: 현재 `check-pdf`에서 **미구현**

---

## 코드 근거 표

| 주장 | 코드베이스 일치 |
|------|----------------|
| 프리뷰 = pdf.js canvas → JPEG data URL | ✅ |
| `handleFlatten` = pdf.js → JPEG → pdf-lib PDF | ✅ |
| UI 「PDF/X」= 실제 PDF/X 표준 | ❌ UI 표현만, 래스터 JPEG PDF |
| 로드 시 항상 `normalizePdfStandalone` 자동 실행 | ❌ 메인 앱에서는 **주석 처리** |
| `flatten-pdf` IPC = UI 복구 버튼 | ❌ preload 미노출, **미사용** |
| `fixPageGeometry` = 로드 시 check/fix/sanitize 파이프라인 | ✅ |
| `check-pdf`가 대형 페이지(스프레드) 감지 | ⚠️ `main.js`에서 **미구현** |
| Preview Guard로 회전 재정규화 | ✅ |

---

## 당장 쓸 수 있는 워크플로 (코드 수정 없음)

### 1) 원본 툴에서 「박제(Flatten)」 후 EzImpo로

| 툴 | 권장 |
|----|------|
| **Illustrator** | 저장 시 투명도 유지 끄기 / 「투명도 보존」 해제, 또는 PDF 저장 → 고급 → 호환성 높은 버전 |
| **Acrobat Pro** | 인쇄 프로덕션 → 플래트너 미리보기 후 저장, 또는 PostScript 경유 PDF (품질·색 주의) |
| **공통** | 목표: PDF/X-1a 또는 「투명도 없음」 PDF |

### 2) 「Acrobat에서 보이는 그대로」가 기준이면

Quite Imposing처럼 **Acrobat이 연 파일 = 유일한 원본**으로 두는 Companion/플러그인 방향이 구조적으로 맞습니다.

EzImpo가 PDF를 다시 해석·재렌더하는 한, Acrobat과 100% 일치는 어렵습니다.

### 3) EzImpo 안에서는

- 사이드바 「페이지 지오메트리 자동 수정」(`fixPageGeometry`)은 회전·손상 복구용이지, Illustrator 그림자·크롭 반영용이 아님
- 「PDF/X로 변환」flatten은 **미리보기 확인용으로만** 쓰고, 최종 인쇄용 원본으로 쓰지 않는 것이 안전

---

## 진단 체크리스트

코드 없이 시험할 수 있는 것:

1. 원본을 Acrobat에서 열어 **플랫 PDF로 한 번 저장**한 뒤 EzImpo에 넣기 → 박스가 사라지면 **pdf.js 한계**가 맞음
2. EzImpo 「PDF/X 변환」 후 그 파일을 Acrobat에서 다시 열어 품질 확인
   - 여기서도 이상하면 → **flatten 품질 문제**
   - 여기서 정상이면 → **미리보기 엔진만 문제**

---

## 향후 제품 방향 (미결정)

> **현재 상태: 방향 미결정. 아래는 후보안이며 코드에 적용되지 않았습니다.**

한 가지 엔진으로 **미리보기 = 보내기 입력**을 맞추는 것이 핵심입니다.

```mermaid
flowchart LR
  subgraph goal [목표_일치_구조]
    E[Acrobat_Illustrator_편집_PDF]
    F["선택: Ghostscript/MuPDF/Acrobat 렌더로 보이는대로 1회 박제"]
    G["미리보기·조판·보내기 동일 파일 기준"]
    E --> F --> G
  end
```

| 접근 | 장점 | 단점 |
|------|------|------|
| Ghostscript pdfwrite + `-dPrinted` | 투명도 평탄화 업계 표준에 가까움 | CMYK·해상도·폰트 튜닝 필요 |
| MuPDF / PDFium 래스터 | pdf.js보다 투명·마스크 잘 나옴 | 여전히 래스터, 벡터 텍스트 손실 |
| Acrobat COM/인쇄 (플러그인) | 화면 = 진실 | SDK 없이는 제한적 |
| pdf.js만 업그레이드 | 구현 쉬움 | 복잡 Illustrator 효과는 한계 |
| 로드 시 무조건 flatten | 미리보기는 나아짐 | 지금처럼 인쇄 품질 저하 반복 |

**권장 구조 (후보):** 2단계 선택

- **기본:** 벡터 유지 (지금과 비슷, 가벼운 PDF)
- **「편집툴 PDF / 투명도 감지 시」:**
  - 「화면 그대로(래스터 박제)」 — 미리보기·출력 동일, 벡터 포기
  - 「벡터 유지」 — 회색 박스 감수

투명도·블렌드·SMask 존재 여부는 qpdf JSON / pdfcpu inspect 등으로 로드 전 감지할 수 있습니다. (현재 `check-pdf`는 회전·손상만 봅니다.)

---

## FAQ

| 질문 | 답 |
|------|-----|
| 메타(자르기·여백·크기)가 안 먹는 이유? | 편집이 박스/투명 레이어로만 남고, EzImpo는 회전 정규화 + pdf.js 렌더만 함 |
| PDF/X도 소용없는 이유? | X-4는 투명 허용, X라도 편집 박제 ≠ 파일 포맷 이름 |
| 회색 박스? | pdf.js가 그림자·SMask·블렌드를 제대로 합성 못하는 전형적 증상 |
| flatten 썼는데 인쇄가 더 나빠진 이유? | 300dpi JPEG 경유 + 조판 엔진 이중 처리, 미리보기·출력 파이프라인 불일치 |
| 근본 해결? | (1) 원본 툴에서 flatten 후 유입, (2) Acrobat 기준 워크플로, (3) 제품은 감지 → 선택적 박제 → 미리보기·출력 동일 엔진 |

---

## 관련 파일

| 주제 | 경로 |
|------|------|
| 프리뷰 렌더 | `hooks/usePdfManager.ts` |
| pdf.js 초기화 | `utils/pdfEngine.ts` |
| 프리뷰 표시 | `components/PreviewCanvas.tsx` |
| 정규화 모듈 | `pdfNormalizer_standalone.js` |
| Flatten UI | `components/sidebar/FileSection.tsx` |
| image-to-pdf IPC | `electron/main.js` |
| flatten-pdf IPC (미연결) | `electron/main.js` |
| check-pdf | `electron/main.js` |
| fixPageGeometry 설정 | `state/appReducer.ts` |
| JS sanitize/baking | `utils/pdfHelpers.ts` |
