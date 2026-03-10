
import React from 'react';
import { useSettings } from '../../state/AppContext';

interface SheetControlProps {
  currentSheet: number;
  sheetNavMax: number;
  totalSheets: number;
  label?: string;
}

export const SheetControl: React.FC<SheetControlProps> = ({ currentSheet, sheetNavMax, totalSheets, label }) => {
  const { dispatch } = useSettings();

  const handleSheetChange = (val: number) => {
    const newSheet = Math.max(1, Math.min(sheetNavMax, val));
    dispatch({ type: 'SET_UI_SETTING', payload: { field: 'currentSheet', value: newSheet } });
  };

  return (
    <div className="text-sm font-medium text-zinc-400 flex items-center shrink-0 whitespace-nowrap">
      {label || 'Sheet'}
      <input
        type="number"
        min={1}
        max={sheetNavMax}
        value={currentSheet}
        onChange={(e) => handleSheetChange(parseInt(e.target.value) || 1)}
        onFocus={(e) => e.currentTarget.select()}
        className="w-12 bg-zinc-800 border border-zinc-700 rounded text-center text-white text-sm outline-none mx-2 py-0.5"
      />
      <span className="text-zinc-600 mr-2">/</span> {totalSheets}
    </div>
  );
};
