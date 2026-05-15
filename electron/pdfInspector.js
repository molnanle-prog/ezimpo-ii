const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * PDF Inspector Utility for EzImpo
 * Performs preflight checks using qpdf and internal parsing.
 */
class PdfInspector {
    constructor(qpdfPath) {
        this.qpdfPath = qpdfPath;
    }

    /**
     * Performs full preflight scan
     * @param {string} filePath - Absolute path to PDF
     * @returns {Promise<Object>} - Preflight results
     */
    async scan(filePath) {
        if (!this.qpdfPath) {
            return { 
                success: false, 
                error: "PDF 분석 엔진(qpdf.exe)을 찾을 수 없거나 설정되지 않았습니다.\n\n[해결 방법]\n1. 백신 프로그램(알약, V3, Windows Defender 등)에서 qpdf.exe를 차단했는지 확인\n2. 프로그램을 관리자 권한으로 다시 실행\n3. 프로그램 재설치" 
            };
        }
        try {
            const data = await this.getQpdfJson(filePath);

            const results = {
                pages: [],
                summary: {
                    lowResCount: 0,
                    rgbCount: 0,
                    missingFontCount: 0,
                    totalIssues: 0,
                    imageCount: 0,
                    fontCount: 0,
                    pageCount: data.pages ? data.pages.length : 0
                }
            };

            // 1. Analyze Pages
            const pages = data.pages || [];
            for (let i = 0; i < pages.length; i++) {
                const pageInfo = await this.analyzePage(i + 1, data);
                results.pages.push(pageInfo);

                results.summary.lowResCount += pageInfo.issues.filter(iss => iss.type === 'RESOLUTION').length;
                results.summary.rgbCount += pageInfo.issues.filter(iss => iss.type === 'COLORSPACE').length;
                results.summary.missingFontCount += pageInfo.issues.filter(iss => iss.type === 'FONT').length;

                results.summary.imageCount += pageInfo.stats.imageCount;
                results.summary.fontCount += pageInfo.stats.fontCount;
            }

            results.summary.totalIssues = results.summary.lowResCount + results.summary.rgbCount + results.summary.missingFontCount;

            return { success: true, results };
        } catch (error) {
            console.error("[PdfInspector] Scan failed:", error);
            return { success: false, error: error.message };
        }
    }

    getQpdfJson(filePath) {
        return new Promise((resolve, reject) => {
            // qpdf --json --json-key=pages --json-key=objects --json-key=trailers
            // We need pages and objects to find images and fonts.
            execFile(this.qpdfPath, ['--json', filePath], { maxBuffer: 100 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
                // [FIX] 종료 코드 1(경고)은 JSON이 정상적으로 출력되었다면 무시합니다.
                if (err && err.code !== 1) {
                    console.error("[QPDF Error]", stderr || err.message);
                    reject(err);
                } else {
                    try {
                        resolve(JSON.parse(stdout));
                    } catch (e) {
                        reject(new Error(`JSON Parsing failed: ${e.message}`));
                    }
                }
            });
        });
    }

    async analyzePage(pageNum, pdfData) {
        const pageIssues = [];
        const page = pdfData.pages[pageNum - 1];
        if (!page) return { page: pageNum, issues: [] };

        const resources = page.resources || {};
        const xobjects = resources['/XObject'] || resources.xobject || {};

        for (const [name, ref] of Object.entries(xobjects)) {
            const objId = typeof ref === 'string' ? ref.split(' ')[0] : null;
            if (!objId) continue;

            const objKey = `obj:${objId}`;
            const obj = pdfData.objects?.[objKey];

            if (obj && obj.value && obj.value['/Subtype'] === '/Image') {
                const width = obj.value['/Width'];
                const height = obj.value['/Height'];
                const colorSpace = obj.value['/ColorSpace'];

                // 1. ColorSpace Check (RGB Warning)
                const isRGB = colorSpace === '/DeviceRGB' ||
                    (Array.isArray(colorSpace) && colorSpace.includes('/DeviceRGB')) ||
                    (typeof colorSpace === 'string' && colorSpace.includes('RGB'));

                if (isRGB) {
                    pageIssues.push({
                        type: 'COLORSPACE',
                        severity: 'warning',
                        message: `이미지 '${name}'가 RGB 색상 공간을 사용합니다. 인쇄 시 색상 차이가 발생할 수 있습니다 (CMYK 권장).`,
                        details: { name, colorSpace: 'RGB' }
                    });
                }

                // 2. Resolution Check (DPI)
                // Simplified check: Images smaller than 300px on typical pages are often risky
                if (width < 300 || height < 300) {
                    pageIssues.push({
                        type: 'RESOLUTION',
                        severity: 'danger',
                        message: `이미지 '${name}'의 픽셀 크기가 작습니다 (${width}x${height}). 인쇄 시 흐리게 나울 수 있습니다.`,
                        details: { name, width, height }
                    });
                }
            }
        }

        // 3. Font Check
        const fonts = resources['/Font'] || resources.font || {};
        for (const [name, ref] of Object.entries(fonts)) {
            const objId = typeof ref === 'string' ? ref.split(' ')[0] : null;
            if (!objId) continue;

            const objKey = `obj:${objId}`;
            const obj = pdfData.objects?.[objKey];

            // Basic check if font is embedded
            const fontDescriptor = obj?.value?.['/FontDescriptor'];
            let isEmbedded = false;
            if (fontDescriptor) {
                const descId = typeof fontDescriptor === 'string' ? fontDescriptor.split(' ')[0] : null;
                const descObj = pdfData.objects?.[`obj:${descId}`];
                if (descObj?.value?.['/FontFile'] || descObj?.value?.['/FontFile2'] || descObj?.value?.['/FontFile3']) {
                    isEmbedded = true;
                }
            }

            if (!isEmbedded) {
                pageIssues.push({
                    type: 'FONT',
                    severity: 'warning',
                    message: `폰트 '${name}'가 문서에 포함(Embedded)되어 있지 않습니다. 출력 시 글자가 깨질 수 있습니다.`,
                    details: { name }
                });
            }
        }

        return {
            page: pageNum,
            mediaBox: page.mediabox || [],
            cropBox: page.cropbox || page.mediabox || [],
            rotate: page.rotate || 0,
            issues: pageIssues,
            stats: {
                imageCount: Object.keys(xobjects).filter(name => {
                    const objId = typeof xobjects[name] === 'string' ? xobjects[name].split(' ')[0] : null;
                    return pdfData.objects?.[`obj:${objId}`]?.value?.['/Subtype'] === '/Image';
                }).length,
                fontCount: Object.keys(fonts).length
            }
        };
    }
}

module.exports = PdfInspector;
