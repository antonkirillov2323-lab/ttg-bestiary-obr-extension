/**
 * Resolve an extension asset against the page that actually loaded the
 * extension, not against the Owlbear origin. Owlbear resolves relative modal
 * and icon URLs from the root of the extension host, which breaks when the
 * extension lives in a subfolder (for example GitHub Pages).
 */
export function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}
