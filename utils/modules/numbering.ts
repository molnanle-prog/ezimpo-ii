
import { JobSettings, UIState, ImpositionMode } from '../../types';

export const getSheetNumberingValues = (settings: JobSettings & UIState): (number | null)[] => {
  const { numbering, currentSheet, rows, cols, mode, doubleSided } = settings;
  const itemsPerSheet = rows * cols;
  const numbers: (number | null)[] = new Array(itemsPerSheet).fill(null);

  if (!numbering?.enabled || itemsPerSheet === 0) {
    return numbers;
  }

  const isJobDouble = doubleSided || mode === ImpositionMode.SaddleStitch;
  const isCurrentSheetFront = currentSheet % 2 !== 0;
  
  let shouldDisplayNumber = false;
  let numberedBatchIndex = 0;

  if (!isJobDouble) {
    shouldDisplayNumber = true; 
    numberedBatchIndex = currentSheet - 1;
  } else {
    const isNumDouble = numbering.doubleSided;
    if (!isNumDouble) {
      if (isCurrentSheetFront) shouldDisplayNumber = true;
    } else {
      if (isCurrentSheetFront && numbering.frontSide) shouldDisplayNumber = true;
      if (!isCurrentSheetFront && numbering.backSide) shouldDisplayNumber = true;
    }
    numberedBatchIndex = Math.floor((currentSheet - 1) / 2);
  }

  if (!shouldDisplayNumber) return numbers;

  const step = numbering.step || 1;
  const totalNumberingItemsCount = Math.floor((Math.abs(numbering.endNumber - numbering.startNumber) / step)) + 1;
  const stackDepth = Math.ceil(totalNumberingItemsCount / itemsPerSheet);

  for (let i = 0; i < itemsPerSheet; i++) {
    const offsetIndex = numbering.cutAndStack
      ? (i * stackDepth) + numberedBatchIndex
      : (numberedBatchIndex * itemsPerSheet) + i;
    
    const offsetValue = offsetIndex * step;
    const currentNum = numbering.reverseOrder
      ? numbering.endNumber - offsetValue
      : numbering.startNumber + offsetValue;
    
    const isInRange = numbering.reverseOrder
      ? (currentNum >= numbering.startNumber && currentNum <= numbering.endNumber)
      : (currentNum <= numbering.endNumber && currentNum >= numbering.startNumber);

    if (isInRange) {
      numbers[i] = currentNum;
    }
  }

  if (isJobDouble && !isCurrentSheetFront) {
      const mirrored: (number | null)[] = [];
      for (let r = 0; r < rows; r++) {
          const rowStart = r * cols;
          const rowItems = numbers.slice(rowStart, rowStart + cols);
          mirrored.push(...rowItems.reverse());
      }
      return mirrored;
  }
  
  return numbers;
};
