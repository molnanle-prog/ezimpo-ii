
import { useRef, useEffect, useCallback } from 'react';

// This custom hook creates a debounced version of a callback function.
// It ensures that the function is only called after a specified delay has passed
// without any new calls, preventing rapid, successive executions.
export function useDebouncedCallback<A extends any[]>(
  callback: (...args: A) => void,
  delay: number
): (...args: A) => void {
  const timeoutRef = useRef<number | null>(null);

  // Effect to clean up the timeout when the component unmounts or dependencies change.
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Returns a memoized debounced function.
  const debouncedCallback = useCallback((...args: A) => {
    // Clear any existing timeout.
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }
    // Set a new timeout.
    timeoutRef.current = window.setTimeout(() => {
      callback(...args);
    }, delay);
  }, [callback, delay]);

  return debouncedCallback;
}
