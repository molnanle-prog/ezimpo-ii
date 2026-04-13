/**
 * [SECURITY] Secure Path Translation Utility
 * Converts local file paths into the custom 'ezimpo-file://' protocol
 * to comply with webSecurity standards.
 */

export const toSecurePath = (filePath: string | null | undefined): string => {
  if (!filePath) return '';

  // 1. Normalize slashes for processing
  let normalized = filePath.replace(/\\/g, '/');

  // 2. Remove leading 'file:///' if present to prevent double protocol
  if (normalized.startsWith('file:///')) {
    normalized = normalized.substring(8);
  } else if (normalized.startsWith('file:')) {
    normalized = normalized.substring(5);
  }

  // 3. Ensure Windows paths like C:/ are handled correctly
  // Browsers expect ezimpo-file:///C:/...
  if (!normalized.startsWith('/')) {
    normalized = '/' + normalized;
  }

  // 4. URI encode the path components (keeping slashes)
  // Note: encodeURI is generally safer than encodeURIComponent for full paths 
  // as it preserves structure (/, :)
  const secureUrl = `ezimpo-file://${encodeURI(normalized)}`;

  return secureUrl;
};

/**
 * Checks if a path is already using the secure protocol
 */
export const isSecurePath = (path: string): boolean => {
  return path.startsWith('ezimpo-file://');
};
