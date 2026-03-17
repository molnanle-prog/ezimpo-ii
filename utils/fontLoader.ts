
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
export const injectFontsToCSS = async (userFonts: { name: string; fileName: string; data: Uint8Array }[] = []) => {
  const styleId = 'ezimpo-custom-fonts';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement;
  
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
 
  let css = '';

  // 1. 기본 전문 폰트 처리
  for (const font of PROFESSIONAL_FONTS) {
    // Regular 폰트 처리
    try {
      const regKey = font.id;
      const localData = await loadFontLocal(font.id, 'regular');
      let regSrc = '';

      if (localData && localData.byteLength > 1000) {
        if (activeBlobUrls[regKey]) URL.revokeObjectURL(activeBlobUrls[regKey]);
        const blob = new Blob([localData], { type: 'font/ttf' });
        const url = URL.createObjectURL(blob);
        activeBlobUrls[regKey] = url;
        regSrc = `url(${url})`;
      } else {
        regSrc = `url(./fonts/${font.fileName})`;
      }
      css += generateFontFace(font.id, regSrc, 'normal');
    } catch (e) { 
      css += generateFontFace(font.id, `url(./fonts/${font.fileName})`, 'normal');
    }

    // Bold 폰트 처리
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
        css += generateFontFace(font.id, `url(./fonts/${font.boldFileName})`, 'bold');
      }
    }
  }

  // 2. 사용자 추가 폰트 처리
  for (const font of userFonts) {
    try {
      const fontKey = `user_font_${font.name}`;
      if (activeBlobUrls[fontKey]) URL.revokeObjectURL(activeBlobUrls[fontKey]);
      
      const blob = new Blob([font.data as any], { type: 'font/ttf' });
      const url = URL.createObjectURL(blob);
      activeBlobUrls[fontKey] = url;
      
      css += generateFontFace(font.fileName, `url(${url})`, 'normal');
      // [TIP] 사용자 폰트는 일단 Regular 위주로 처리하거나, 파일명에 Bold가 있으면 Bold로 매핑할 수 있음
    } catch (e) {
      console.warn(`User font loading failed for ${font.name}:`, e);
    }
  }

  styleEl.innerHTML = css;
};
