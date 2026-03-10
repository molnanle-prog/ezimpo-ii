
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// [FIX] Suppress benign ResizeObserver errors and specific deprecation warnings
const IGNORED_ERRORS = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications'
];

const IGNORED_WARNINGS = [
  'The keyword \'slider-vertical\' specified to an \'appearance\' property is not standardized'
];

const originalOnError = window.onerror;
window.onerror = (msg, ...args) => {
  if (typeof msg === 'string' && IGNORED_ERRORS.some(err => msg.includes(err))) {
    return true; // Suppress
  }
  return originalOnError ? originalOnError(msg, ...args) : false;
};

const originalWarn = console.warn;
console.warn = (msg, ...args) => {
  if (typeof msg === 'string' && IGNORED_WARNINGS.some(warn => msg.includes(warn))) {
    return; // Suppress
  }
  originalWarn(msg, ...args);
};

window.addEventListener('error', (e) => {
  if (IGNORED_ERRORS.some(err => e.message.includes(err))) {
    e.stopImmediatePropagation();
    e.preventDefault();
  }
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <App />
);
