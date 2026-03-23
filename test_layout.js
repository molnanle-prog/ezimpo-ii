
const { ImpositionMode } = require('./types');
const { generateSheetLayout } = require('./utils/impositionCalc');

const jobSettings = {
    paperWidth: 430,
    paperHeight: 305,
    trimWidth: 216,
    trimHeight: 303,
    originalSize: { width: 210, height: 297 },
    sourcePageCount: 2,
    mode: 'PERFECT_BINDING',
    rows: 1,
    cols: 2,
    bindingGutter: 0,
    gutterHorizontal: 0,
    gutterVertical: 0,
    bleed: 3,
    cropMarkOffset: 3,
    doubleSided: true,
    rotatePage1: true,
    showCropMarks: true,
    enableAutoRotate: false,
    contentRotation: 0,
    contentScaleX: 210,
    contentScaleY: 297,
    isContentScaleUserDefined: false,
    keepRatio: true,
    twoPageLayoutMode: false,
    pageNumbering: { enabled: false },
    blankPageConfig: { enabled: false }
};

const uiState = {
    currentSheet: 1,
    totalPageCount: 2,
};

const layout = generateSheetLayout({ ...jobSettings, ...uiState });
console.log(JSON.stringify(layout, null, 2));
