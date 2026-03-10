
import { PROFESSIONAL_FONTS } from '../constants/fonts';
import { loadFontLocal } from './fontDb';

const activeBlobUrls: Record<string, string> = {};

/**
 * 폰트 스타일 생성 함수
 */
const generateFontFace = (fontFamily: string, src: string, fontWeight: string) => `
  @font-face {
    font-family: '${fontFamily}';
    src: ${src};
    font-weight: ${fontWeight};
    font-style: normal;
    font-display: swap;
  }
`;

/**
 * 로컬 DB(IndexDB) 또는 서버(public/fonts) 경로에서 폰트를 불러와 스타일시트에 주입합니다.
 */
export const injectFontsToCSS = async () => {
  const styleId = 'ezimpo-custom-fonts';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement;
  
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  let css = '';

  for (const font of PROFESSIONAL_FONTS) {
    // 1. Regular 폰트 처리
    try {
      const regKey = font.id;
      const localData = await loadFontLocal(font.id, 'regular');
      let regSrc = '';

      // 수동 업로드 데이터가 우선
      if (localData && localData.byteLength > 1000) {
        if (activeBlobUrls[regKey]) URL.revokeObjectURL(activeBlobUrls[regKey]);
        const blob = new Blob([localData], { type: 'font/ttf' });
        const url = URL.createObjectURL(blob);
        activeBlobUrls[regKey] = url;
        regSrc = `url(${url})`;
      } else {
        // 자동 로드 모드: public/fonts 폴더 참조 (Electron 배포 시에도 유효한 상대경로)
        regSrc = `url(./fonts/${font.fileName})`;
      }
      css += generateFontFace(font.id, regSrc, 'normal');
    } catch (e) { 
      console.warn(`Font loading failed for ${font.id} (Regular):`, e);
      // 실패 시에도 시스템 폰트 경로는 유지
      css += generateFontFace(font.id, `url(./fonts/${font.fileName})`, 'normal');
    }

    // 2. Bold 폰트 처리
    if (font.boldFileName) {
      try {
        const boldKey = `${font.id}_bold`;
        const localBoldData = await loadFontLocal(font.id, 'bold');
        let boldSrc = '';

        if (localBoldData && localBoldData.byteLength > 1000) {
          if (activeBlobUrls[boldKey]) URL.revokeObjectURL(activeBlobUrls[boldKey]);
          const blob = new Blob([localBoldData], { type: 'font/ttf' });
          const url = URL.createObjectURL(blob);
          activeBlobUrls[boldKey] = url;
          boldSrc = `url(${url})`;
        } else {
          boldSrc = `url(./fonts/${font.boldFileName})`;
        }
        css += generateFontFace(font.id, boldSrc, 'bold');
      } catch (e) { 
        console.warn(`Font loading failed for ${font.id} (Bold):`, e);
        css += generateFontFace(font.id, `url(./fonts/${font.boldFileName})`, 'bold');
      }
    }
  }

  styleEl.innerHTML = css;
};
