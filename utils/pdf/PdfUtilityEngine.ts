import { PDFDocument, rgb } from 'pdf-lib';

/**
 * [PdfUtilityEngine]
 * PDF 유틸리티 공간의 독립적인 가공 엔진입니다.
 * 사용자의 가공 순서를 그대로 반영하여 데이터를 누적 처리합니다.
 */
export class PdfUtilityEngine {
  private pdfDoc: PDFDocument | null = null;
  private currentPdfData: Uint8Array | null = null;

  constructor(initialData?: Uint8Array) {
    if (initialData) {
      this.currentPdfData = initialData;
    }
  }

  /**
   * 새로운 데이터로 엔진 초기화
   */
  async load(data: Uint8Array) {
    this.currentPdfData = data;
    this.pdfDoc = await PDFDocument.load(data);
  }

  /**
   * 결과 데이터 내보내기
   */
  async export(): Promise<Uint8Array> {
    if (!this.pdfDoc) throw new Error("No PDF loaded");
    return await this.pdfDoc.save();
  }

  /**
   * [Action] 페이지 회전 (90도 단위)
   */
  async rotatePages(indices: number[], degrees: number) {
    if (!this.pdfDoc) return;
    const pages = this.pdfDoc.getPages();
    indices.forEach(idx => {
      if (pages[idx]) {
        const currentRotation = pages[idx].getRotation().angle;
        pages[idx].setRotation({ angle: (currentRotation + degrees) % 360 } as any);
      }
    });
  }

  /**
   * [Action] 페이지 삭제
   */
  async deletePages(indices: number[]) {
    if (!this.pdfDoc) return;
    // 인덱스가 꼬이지 않도록 뒤에서부터 삭제
    const sortedIndices = [...indices].sort((a, b) => b - a);
    sortedIndices.forEach(idx => {
      this.pdfDoc?.removePage(idx);
    });
  }

  /**
   * [Action] 빈 페이지 삽입
   */
  async insertBlankPages(pos: 'before' | 'after', targetIdx: number, count: number) {
    if (!this.pdfDoc) return;
    const pages = this.pdfDoc.getPages();
    const firstPage = pages[0];
    const { width, height } = firstPage ? firstPage.getSize() : { width: 595, height: 842 };
    for (let i = 0; i < count; i++) {
      const actualIdx = pos === 'before' ? targetIdx : targetIdx + 1;
      this.pdfDoc.insertPage(actualIdx, [width, height]);
    }
  }

  /**
   * [Action] 크기 및 여백 조정 (전체 적용)
   */
  async resizeAndMargin(targetW: number, targetH: number, margins: {top:number, bottom:number, left:number, right:number}) {
    if (!this.pdfDoc) return;
    const pages = this.pdfDoc.getPages();
    pages.forEach(page => {
      // 1. 크기 조정
      if (targetW > 0 && targetH > 0) {
        page.setSize(targetW * 2.83465, targetH * 2.83465); // mm to points
      }
      // 2. 내용물 시프트 (여백 구현 시 필요하지만 여기서는 간단히 페이지 크기 위주로 구현)
      // 실제 정밀 구현은 추후 보강 가능
    });
  }
}
