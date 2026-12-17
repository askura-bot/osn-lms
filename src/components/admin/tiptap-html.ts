import { renderMathToHtml } from "@/components/admin/tiptap-math";

interface TiptapMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

interface TiptapNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  text?: string;
  marks?: TiptapMark[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeLinkHref(value: string): string | null {
  const href = value.trim();
  if (!href) {
    return null;
  }
  if (href.startsWith("/") || href.startsWith("#")) {
    return href;
  }
  if (/^(https?:|mailto:)/i.test(href)) {
    return href;
  }
  return null;
}

function safeImageSrc(value: string): string | null {
  const src = value.trim();
  if (!src) {
    return null;
  }
  if (src.startsWith("/") || /^https?:\/\//i.test(src)) {
    return src;
  }
  return null;
}

function renderChildren(node: TiptapNode): string {
  if (!Array.isArray(node.content)) {
    return "";
  }
  return node.content.map(renderNode).join("");
}

function positiveInt(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }
  return Math.floor(parsed);
}

function renderTableCell(node: TiptapNode, tag: "th" | "td"): string {
  const attrs: string[] = [];
  const colspan = positiveInt(node.attrs?.colspan);
  const rowspan = positiveInt(node.attrs?.rowspan);
  if (colspan && colspan > 1) {
    attrs.push(`colspan="${colspan}"`);
  }
  if (rowspan && rowspan > 1) {
    attrs.push(`rowspan="${rowspan}"`);
  }

  const styles: string[] = [];
  const colwidth = node.attrs?.colwidth;
  if (Array.isArray(colwidth)) {
    const width = colwidth
      .map((value) => positiveInt(value) ?? 0)
      .reduce((total, value) => total + value, 0);
    if (width > 0) {
      styles.push(`width: ${width}px`);
    }
  }
  if (styles.length > 0) {
    attrs.push(`style="${styles.join("; ")}"`);
  }

  const attributeText = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
  return `<${tag}${attributeText}>${renderChildren(node)}</${tag}>`;
}

function renderTable(node: TiptapNode): string {
  const attrs: string[] = [];
  if (typeof node.attrs?.class === "string" && node.attrs.class.trim()) {
    attrs.push(`class="${escapeHtml(node.attrs.class.trim())}"`);
  }
  if (typeof node.attrs?.style === "string" && node.attrs.style.trim()) {
    attrs.push(`style="${escapeHtml(node.attrs.style.trim())}"`);
  }
  const attributeText = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
  return `<div class="tableWrapper"><table${attributeText}><tbody>${renderChildren(node)}</tbody></table></div>`;
}

function renderText(node: TiptapNode): string {
  let output = escapeHtml(node.text ?? "");
  const marks = node.marks ?? [];
  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        output = `<strong>${output}</strong>`;
        break;
      case "italic":
        output = `<em>${output}</em>`;
        break;
      case "strike":
        output = `<s>${output}</s>`;
        break;
      case "underline":
        output = `<u>${output}</u>`;
        break;
      case "code":
        output = `<code>${output}</code>`;
        break;
      case "link": {
        const href = safeLinkHref(String(mark.attrs?.href ?? ""));
        if (href) {
          output = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${output}</a>`;
        }
        break;
      }
      default:
        break;
    }
  }
  return output;
}

function renderNode(node: TiptapNode): string {
  switch (node.type) {
    case "doc":
      return renderChildren(node);
    case "text":
      return renderText(node);
    case "paragraph":
      return `<p>${renderChildren(node)}</p>`;
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      return `<h${level}>${renderChildren(node)}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${renderChildren(node)}</ul>`;
    case "orderedList": {
      const start = Number(node.attrs?.start);
      const startAttribute = Number.isFinite(start) && start !== 1 ? ` start="${start}"` : "";
      return `<ol${startAttribute}>${renderChildren(node)}</ol>`;
    }
    case "listItem":
      return `<li>${renderChildren(node)}</li>`;
    case "blockquote":
      return `<blockquote>${renderChildren(node)}</blockquote>`;
    case "codeBlock": {
      const language =
        typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
      const className = language ? ` class="language-${escapeHtml(language)}"` : "";
      return `<pre><code${className}>${renderChildren(node)}</code></pre>`;
    }
    case "hardBreak":
      return "<br>";
    case "horizontalRule":
      return "<hr>";
    case "table":
      return renderTable(node);
    case "tableRow":
      return `<tr>${renderChildren(node)}</tr>`;
    case "tableHeader":
      return renderTableCell(node, "th");
    case "tableCell":
      return renderTableCell(node, "td");
    case "image": {
      const src = safeImageSrc(String(node.attrs?.src ?? ""));
      if (!src) {
        return "";
      }
      const alt = escapeHtml(String(node.attrs?.alt ?? ""));
      const title =
        typeof node.attrs?.title === "string" && node.attrs.title.trim()
          ? ` title="${escapeHtml(node.attrs.title.trim())}"`
          : "";
      return `<img src="${escapeHtml(src)}" alt="${alt}"${title}>`;
    }
    case "mathInline": {
      const latex = String(node.attrs?.latex ?? "");
      return `<span class="math-inline" data-type="math-inline" data-latex="${escapeHtml(latex)}">${renderMathToHtml(latex, false)}</span>`;
    }
    case "mathBlock": {
      const latex = String(node.attrs?.latex ?? "");
      return `<div class="math-block" data-type="math-block" data-latex="${escapeHtml(latex)}">${renderMathToHtml(latex, true)}</div>`;
    }
    default:
      return renderChildren(node);
  }
}

export function tiptapJsonToHtml(doc: unknown): string {
  if (!doc || typeof doc !== "object") {
    return "";
  }
  const root = doc as TiptapNode;
  if (root.type !== "doc") {
    return "";
  }
  return renderChildren(root);
}
