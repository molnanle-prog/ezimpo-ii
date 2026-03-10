import React, { useState, useEffect } from 'react';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';

interface DebouncedNumberInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: number; // The controlled value from the parent state.
  onChange: (value: number) => void; // The callback to update the parent state.
  debounceTimeout?: number; // The debounce delay in milliseconds.
  isInteger?: boolean; // Whether the input should be treated as an integer.
}

/**
 * A controlled number input component that debounces its onChange callback.
 * Enhanced with auto-select on focus for better UX.
 */
export const DebouncedNumberInput: React.FC<DebouncedNumberInputProps> = ({
  value,
  onChange,
  debounceTimeout = 300,
  isInteger = false,
  ...props
}) => {
  const [internalValue, setInternalValue] = useState(String(value));

  // Sync internal state if the external `value` prop changes (e.g., loading a preset).
  useEffect(() => {
    const parsedInternal = parseFloat(internalValue);
    if (isNaN(parsedInternal) || parsedInternal !== value) {
        setInternalValue(String(value));
    }
  }, [value]);

  const debouncedOnChange = useDebouncedCallback(onChange, debounceTimeout);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    setInternalValue(rawValue);

    if (rawValue.trim() === '' || rawValue.trim() === '-') return;

    let numValue = isInteger ? parseInt(rawValue, 10) : parseFloat(rawValue);
    
    if (!isNaN(numValue)) {
      if (props.min !== undefined && numValue < Number(props.min)) {
        numValue = Number(props.min);
      }
      if (props.max !== undefined && numValue > Number(props.max)) {
        numValue = Number(props.max);
      }
      debouncedOnChange(numValue);
    }
  };

  const handleBlur = () => {
    if (internalValue.trim() === '' || isNaN(parseFloat(internalValue))) {
        setInternalValue(String(value));
    }
  };

  // Auto-select text on focus to allow immediate typing
  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
  };

  return (
    <input
      {...props}
      type="number"
      value={internalValue}
      onChange={handleInputChange}
      onBlur={handleBlur}
      onFocus={handleFocus}
    />
  );
};