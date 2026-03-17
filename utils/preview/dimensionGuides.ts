
import { JobSettings, SlotLayout } from '../../types';

/**
 * 2P 모드에서 시각적으로 가장 상단에 위치한 슬라이드의 치수 안내선 SVG를 생성합니다.
 * 모든 상수는 시각적 좌표(Visual/Sheet coordinates)를 기준으로 합니다.
 */
export const getTwoPageDimensionGuideSvg = (
    trimBox: { x: number; y: number; width: number; height: number },
    slides: { box: { x: number; y: number; width: number; height: number } }[]
): string => {
    if (slides.length < 2) return '';

    // 시각적으로 위에 있는 슬라이드를 찾습니다 (y 좌표가 더 작은 것).
    const slide1 = slides.reduce((a, b) => a.box.y < b.box.y ? a : b);
    const slide2 = slides.find(s => s !== slide1)!;

    const guideOff = 5;
    const tickLen = 2.5;
    const blueColor = "#0ea5e9";
    const orangeColor = "#f97316"; // 새 안내선 색상
    const fontSize = 8;

    let svg = '<g class="dimension-guide" pointer-events="none" font-family="sans-serif">';

    // --- 기존: 내용물 전체 크기 (파란색) ---
    const { width: slideW, height: slideH, x: slideX, y: slideY } = slide1.box;
    const lineY_w = slideY - guideOff;
    svg += '<g stroke="' + blueColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
              '<line x1="' + slideX + '" y1="' + lineY_w + '" x2="' + (slideX + slideW) + '" y2="' + lineY_w + '" />' +
              '<line x1="' + slideX + '" y1="' + (lineY_w - tickLen) + '" x2="' + slideX + '" y2="' + (lineY_w + tickLen) + '" />' +
              '<line x1="' + (slideX + slideW) + '" y1="' + (lineY_w - tickLen) + '" x2="' + (slideX + slideW) + '" y2="' + (lineY_w + tickLen) + '" />' +
            '</g>';
    svg += '<text x="' + (slideX + slideW / 2) + '" y="' + (lineY_w - 2.5) + '" font-size="' + fontSize + '" fill="' + blueColor + '" text-anchor="middle" font-weight="black">' + slideW.toFixed(1) + 'mm</text>';

    const lineX_h = slideX - guideOff;
    svg += '<g stroke="' + blueColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
              '<line x1="' + lineX_h + '" y1="' + slideY + '" x2="' + lineX_h + '" y2="' + (slideY + slideH) + '" />' +
              '<line x1="' + (lineX_h - tickLen) + '" y1="' + slideY + '" x2="' + (lineX_h + tickLen) + '" y2="' + slideY + '" />' +
              '<line x1="' + (lineX_h - tickLen) + '" y1="' + (slideY + slideH) + '" x2="' + (lineX_h + tickLen) + '" y2="' + (slideY + slideH) + '" />' +
            '</g>';
    const textX_h = lineX_h - 2.5;
    const textY_h = slideY + slideH / 2;
    svg += '<text x="' + textX_h + '" y="' + textY_h + '" font-size="' + fontSize + '" fill="' + blueColor + '" text-anchor="middle" font-weight="black" transform="rotate(-90, ' + textX_h + ', ' + textY_h + ')">' + slideH.toFixed(1) + 'mm</text>';

    // --- 신규: 재단선 기준 여백 및 간격 (주황색) ---
    const topMargin = slide1.box.y - trimBox.y;
    const bottomMargin = (trimBox.y + trimBox.height) - (slide2.box.y + slide2.box.height);
    const leftMargin = slide1.box.x - trimBox.x;
    const rightMargin = (trimBox.x + trimBox.width) - (slide1.box.x + slide1.box.width);
    const gap = slide2.box.y - (slide1.box.y + slide1.box.height);

    // 1. 상단 여백
    if (topMargin > 0.1) {
        const y = trimBox.y + topMargin / 2;
        const x = trimBox.x - guideOff;
        svg += '<g stroke="' + orangeColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
                    '<line x1="' + x + '" y1="' + trimBox.y + '" x2="' + x + '" y2="' + slide1.box.y + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + trimBox.y + '" x2="' + (x + tickLen) + '" y2="' + trimBox.y + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + slide1.box.y + '" x2="' + (x + tickLen) + '" y2="' + slide1.box.y + '" />' +
                '</g>';
        svg += '<text x="' + (x - 2.5) + '" y="' + y + '" font-size="' + fontSize + '" fill="' + orangeColor + '" text-anchor="middle" font-weight="bold" transform="rotate(-90, ' + (x - 2.5) + ', ' + y + ')">' + topMargin.toFixed(1) + '</text>';
    }
    // 2. 하단 여백
    if (bottomMargin > 0.1) {
        const y = slide2.box.y + slide2.box.height + bottomMargin / 2;
        const x = trimBox.x - guideOff;
        svg += '<g stroke="' + orangeColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
                    '<line x1="' + x + '" y1="' + (slide2.box.y + slide2.box.height) + '" x2="' + x + '" y2="' + (trimBox.y + trimBox.height) + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + (slide2.box.y + slide2.box.height) + '" x2="' + (x + tickLen) + '" y2="' + (slide2.box.y + slide2.box.height) + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + (trimBox.y + trimBox.height) + '" x2="' + (x + tickLen) + '" y2="' + (trimBox.y + trimBox.height) + '" />' +
                '</g>';
        svg += '<text x="' + (x - 2.5) + '" y="' + y + '" font-size="' + fontSize + '" fill="' + orangeColor + '" text-anchor="middle" font-weight="bold" transform="rotate(-90, ' + (x - 2.5) + ', ' + y + ')">' + bottomMargin.toFixed(1) + '</text>';
    }
    // 3. 좌측 여백
    if (leftMargin > 0.1) {
        const x = trimBox.x + leftMargin / 2;
        const y = trimBox.y - guideOff;
        svg += '<g stroke="' + orangeColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
                    '<line x1="' + trimBox.x + '" y1="' + y + '" x2="' + slide1.box.x + '" y2="' + y + '" />' +
                    '<line x1="' + trimBox.x + '" y1="' + (y - tickLen) + '" x2="' + trimBox.x + '" y2="' + (y + tickLen) + '" />' +
                    '<line x1="' + slide1.box.x + '" y1="' + (y - tickLen) + '" x2="' + slide1.box.x + '" y2="' + (y + tickLen) + '" />' +
                '</g>';
        svg += '<text x="' + x + '" y="' + (y - 2.5) + '" font-size="' + fontSize + '" fill="' + orangeColor + '" text-anchor="middle" font-weight="bold">' + leftMargin.toFixed(1) + '</text>';
    }
    // 4. 우측 여백
    if (rightMargin > 0.1) {
        const x = slide1.box.x + slide1.box.width + rightMargin / 2;
        const y = trimBox.y - guideOff;
        svg += '<g stroke="' + orangeColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
                    '<line x1="' + (slide1.box.x + slide1.box.width) + '" y1="' + y + '" x2="' + (trimBox.x + trimBox.width) + '" y2="' + y + '" />' +
                    '<line x1="' + (slide1.box.x + slide1.box.width) + '" y1="' + (y - tickLen) + '" x2="' + (slide1.box.x + slide1.box.width) + '" y2="' + (y + tickLen) + '" />' +
                    '<line x1="' + (trimBox.x + trimBox.width) + '" y1="' + (y - tickLen) + '" x2="' + (trimBox.x + trimBox.width) + '" y2="' + (y + tickLen) + '" />' +
                '</g>';
        svg += '<text x="' + x + '" y="' + (y - 2.5) + '" font-size="' + fontSize + '" fill="' + orangeColor + '" text-anchor="middle" font-weight="bold">' + rightMargin.toFixed(1) + '</text>';
    }
    // 5. 중간 간격
    if (gap > 0.1) {
        const y = slide1.box.y + slide1.box.height + gap / 2;
        const x = trimBox.x + trimBox.width + guideOff;
        svg += '<g stroke="' + orangeColor + '" stroke-width="0.4" shape-rendering="crispEdges">' +
                    '<line x1="' + x + '" y1="' + (slide1.box.y + slide1.box.height) + '" x2="' + x + '" y2="' + slide2.box.y + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + (slide1.box.y + slide1.box.height) + '" x2="' + (x + tickLen) + '" y2="' + (slide1.box.y + slide1.box.height) + '" />' +
                    '<line x1="' + (x - tickLen) + '" y1="' + slide2.box.y + '" x2="' + (x + tickLen) + '" y2="' + slide2.box.y + '" />' +
                '</g>';
        svg += '<text x="' + (x + 5) + '" y="' + y + '" font-size="' + fontSize + '" fill="' + orangeColor + '" text-anchor="middle" dominant-baseline="middle" font-weight="bold" transform="rotate(-90, ' + (x + 5) + ', ' + y + ')">' + gap.toFixed(1) + '</text>';
    }

    svg += '</g>';
    return svg;
};
