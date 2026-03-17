

import { JobTemplate, ImpositionMode } from '../types';

export const DEFAULT_JOB_TEMPLATES: JobTemplate[] = [
  {
    name: '90*50 명함판',
    createdAt: 1672531200000,
    isDefault: true,
    settings: {
      paperName: '318x468mm',
      paperWidth: 318,
      paperHeight: 468,
      rotatePaper: false,
      trimWidth: 90,
      trimHeight: 50,
      contentScaleX: 90,
      contentScaleY: 50,
      contentRotation: 0,
      bleed: 2,
      cropMarkOffset: 2,
      gutterHorizontal: 7,
      gutterVertical: 5,
      // FIX: Add missing properties
      bindingGutter: 0,
      fullBleedMode: false,
      creepMargin: 0,
      isContentScaleUserDefined: false,
      rotatePage1: false,
      doubleSided: true,
      showCropMarks: true,
      showBleedMarks: true,
      showJobInfo: false,
      fixPageGeometry: true,
      keepRatio: true,
      enableAutoRotate: true,
      numbering: {
        enabled: false,
        startNumber: 1,
        endNumber: 100,
        step: 1,
        digits: 3,
        prefix: '',
        suffix: '',
        fontSize: 45,
        fontFamily: 'NotoSansKR',
        fontScale: 100,
        bold: false,
        color: { c: 0, m: 0, y: 0, k: 100 },
        cutAndStack: false,
        reverseOrder: false,
        doubleSided: true,
        frontSide: true,
        backSide: false,
        positions: [
          { x: 0, y: 0, enabled: true, rotation: 0, align: 'C', fontSize: 45 },
          { x: 35, y: 0, enabled: false, rotation: 0, align: 'C', fontSize: 45 },
          { x: 0, y: 15, enabled: false, rotation: 0, align: 'C', fontSize: 45 }
        ]
      },
      mode: ImpositionMode.StepAndRepeat,
      autoFlow: false,
      rows: 8,
      cols: 3,
      // FIX: Add missing properties
      creepPaperWeight: 0,
      nUpStackOrder: false,
      nUpReverseOrder: false,
      twoPageLayoutMode: false,
      twoPageSlideWidth: 180,
      twoPageGap: 20,
      twoPageVerticalOffset: 0,
      twoPageHorizontalOffset: 0,
      twoPageBorderEnabled: false,
      twoPageBorderThickness: 0.2,
      twoPageBorderColor: { c: 0, m: 0, y: 0, k: 100 },
      pageNumbering: {
        enabled: false,
        fontFamily: 'NotoSansKR',
        fontSize: 12,
        color: 'black',
        bold: false,
        position: 'bottom-center',
        offsetX: 0,
        offsetY: 10,
        format: '- {page} -',
        formatEven: '',
        startAtPage: 1,
        pageStartingNumber: 1,
        excludePages: '',
      },
      blankPageConfig: {
        enabled: false,
        frontCount: 0,
        backCount: 0
      }
    }
  }
];