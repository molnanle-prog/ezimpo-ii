import type { FocusEvent, MouseEvent } from 'react';

function createSelectAllHandlers<T extends HTMLInputElement | HTMLTextAreaElement>(
  options?: { allowMouseDownSelect?: boolean }
) {
  return {
    onFocus: (e: FocusEvent<T>) => {
      e.currentTarget.select();
    },
    onClick: (e: MouseEvent<T>) => {
      e.currentTarget.select();
    },
    ...(options?.allowMouseDownSelect
      ? {
          onMouseDown: (e: MouseEvent<T>) => {
            if (document.activeElement === e.currentTarget) {
              e.preventDefault();
              e.currentTarget.select();
            }
          }
        }
      : {})
  };
}

/** text 등: 클릭·포커스 시 값 전체 선택 */
export const selectAllInputProps = createSelectAllHandlers<HTMLInputElement>({
  allowMouseDownSelect: true
});

/** number: 스피너(▲▼) 클릭이 막히지 않도록 onMouseDown 미사용 */
export const selectAllNumberInputProps = createSelectAllHandlers<HTMLInputElement>();

/** textarea: 클릭·포커스 시 값 전체 선택 */
export const selectAllTextareaProps = createSelectAllHandlers<HTMLTextAreaElement>({
  allowMouseDownSelect: true
});
