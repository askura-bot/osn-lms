const BLOCK_HTML_START_RE =
  /^\s*<(?:p|h[1-6]|ul|ol|pre|blockquote|table|img|div|hr)\b/i;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Legacy hints were stored as plain text. New hints are stored as the HTML
 * produced by the Tiptap serializer. Wrap plain text so it still renders and
 * opens in the editor as paragraphs.
 */
export function normalizeRichTextHtml(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  if (BLOCK_HTML_START_RE.test(trimmed)) {
    return trimmed;
  }
  return `<p>${escapeHtml(trimmed).replace(/\r?\n/g, "<br>")}</p>`;
}

/**
 * A hint is considered empty when its HTML has no real text, image, or KaTeX
 * formula. Empty hints are ignored so they never affect 1 + total_hints.
 */
export function hasRichContent(html: string): boolean {
  const value = html.trim();
  if (!value) {
    return false;
  }
  if (/<img\b/i.test(value)) {
    return true;
  }
  if (/katex/i.test(value)) {
    return true;
  }
  if (/data-type=["']math-(?:inline|block)["']/i.test(value)) {
    return true;
  }
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, "");
  return text.length > 0;
}
