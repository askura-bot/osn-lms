import { renderToString } from "katex";
import {
  DOMSerializer,
  DOMParser as PMDOMParser,
  type ResolvedPos,
  type Slice,
} from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

type LatexToken =
  | { kind: "text"; value: string }
  | { kind: "inline"; latex: string; raw: string }
  | { kind: "block"; latex: string; raw: string };

function isEscaped(value: string, index: number): boolean {
  let slashes = 0;
  for (let i = index - 1; i >= 0 && value[i] === "\\"; i -= 1) {
    slashes += 1;
  }
  return slashes % 2 === 1;
}

function findUnescaped(value: string, from: number, needle: string): number {
  let index = value.indexOf(needle, from);
  while (index >= 0) {
    if (!isEscaped(value, index)) {
      return index;
    }
    index = value.indexOf(needle, index + needle.length);
  }
  return -1;
}

function hasBlankLine(value: string): boolean {
  return /\n[ \t]*\n/.test(value);
}

function hasUnescapedDollar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === "$" && !isEscaped(value, i)) {
      return true;
    }
  }
  return false;
}

function findDollarClose(value: string, start: number): number {
  let index = value.indexOf("$", start);
  while (index >= 0) {
    if (!isEscaped(value, index)) {
      const content = value.slice(start, index);
      if (content.length > 0 && !hasBlankLine(content) && !hasUnescapedDollar(content)) {
        const before = value[index - 1];
        const after = value[index + 1];
        if (!/\s/.test(before) && after !== "$") {
          return index;
        }
      }
      if (hasUnescapedDollar(content)) {
        return -1;
      }
    }
    index = value.indexOf("$", index + 1);
  }
  return -1;
}

function findFenceEnd(value: string, start: number): number {
  const openingLineEnd = value.indexOf("\n", start + 3);
  if (openingLineEnd < 0) {
    return value.length;
  }
  const closing = value.indexOf("```", openingLineEnd + 1);
  return closing < 0 ? value.length : closing + 3;
}

function findInlineCodeEnd(value: string, start: number): number {
  let runLength = 1;
  while (value[start + runLength] === "`") {
    runLength += 1;
  }
  const delimiter = "`".repeat(runLength);
  const closing = value.indexOf(delimiter, start + runLength);
  if (closing < 0 || value.slice(start, closing).includes("\n")) {
    return -1;
  }
  return closing + runLength;
}

function tokenizeLatexText(input: string): LatexToken[] {
  const tokens: LatexToken[] = [];
  let textStart = 0;
  let index = 0;

  function pushText(end: number) {
    if (end > textStart) {
      tokens.push({ kind: "text", value: input.slice(textStart, end) });
    }
  }

  while (index < input.length) {
    if (input.startsWith("```", index)) {
      pushText(index);
      const end = findFenceEnd(input, index);
      tokens.push({ kind: "text", value: input.slice(index, end) });
      index = end;
      textStart = index;
      continue;
    }

    if (input[index] === "`") {
      const end = findInlineCodeEnd(input, index);
      if (end > index) {
        pushText(index);
        tokens.push({ kind: "text", value: input.slice(index, end) });
        index = end;
        textStart = index;
        continue;
      }
    }

    if (input.startsWith("$$", index) && !isEscaped(input, index)) {
      const closing = findUnescaped(input, index + 2, "$$");
      if (closing >= 0) {
        const latex = input.slice(index + 2, closing).trim();
        if (latex) {
          pushText(index);
          tokens.push({
            kind: "block",
            latex,
            raw: input.slice(index, closing + 2),
          });
          index = closing + 2;
          textStart = index;
          continue;
        }
      }
    }

    if (input.startsWith("\\[", index) && !isEscaped(input, index)) {
      const closing = findUnescaped(input, index + 2, "\\]");
      if (closing >= 0) {
        const latex = input.slice(index + 2, closing).trim();
        if (latex) {
          pushText(index);
          tokens.push({
            kind: "block",
            latex,
            raw: input.slice(index, closing + 2),
          });
          index = closing + 2;
          textStart = index;
          continue;
        }
      }
    }

    if (input.startsWith("\\(", index) && !isEscaped(input, index)) {
      const closing = findUnescaped(input, index + 2, "\\)");
      if (closing >= 0) {
        const latex = input.slice(index + 2, closing).trim();
        if (latex && !hasBlankLine(latex)) {
          pushText(index);
          tokens.push({
            kind: "inline",
            latex,
            raw: input.slice(index, closing + 2),
          });
          index = closing + 2;
          textStart = index;
          continue;
        }
      }
    }

    if (input[index] === "$" && !isEscaped(input, index) && input[index + 1] !== "$") {
      const next = input[index + 1];
      if (next && !/\s/.test(next)) {
        const closing = findDollarClose(input, index + 1);
        if (closing >= 0) {
          const latex = input.slice(index + 1, closing);
          if (latex && !hasBlankLine(latex)) {
            pushText(index);
            tokens.push({
              kind: "inline",
              latex,
              raw: input.slice(index, closing + 1),
            });
            index = closing + 1;
            textStart = index;
            continue;
          }
        }
      }
    }

    index += 1;
  }

  pushText(input.length);
  return tokens;
}

export function isValidLatex(latex: string, displayMode: boolean): boolean {
  const expression = latex.trim();
  if (!expression) {
    return false;
  }
  try {
    renderToString(expression, {
      displayMode,
      throwOnError: true,
      strict: "ignore",
      trust: false,
    });
    return true;
  } catch {
    return false;
  }
}

function createMathElement(doc: Document, latex: string, displayMode: boolean): HTMLElement {
  const element = doc.createElement("span");
  element.setAttribute("data-type", displayMode ? "math-block" : "math-inline");
  element.setAttribute("data-latex", latex);
  // Fallback for parsers that cannot map the custom node: keep the source
  // readable instead of rendering an empty inline element.
  element.textContent = latex;
  return element;
}

function replaceKatexAnnotations(doc: Document): number {
  let converted = 0;
  const candidates = Array.from(doc.querySelectorAll<HTMLElement>(".katex, math"));

  for (const candidate of candidates) {
    if (!candidate.isConnected) {
      continue;
    }
    const annotation = candidate.querySelector('annotation[encoding="application/x-tex"]');
    if (!annotation) {
      continue;
    }
    const latex = (annotation.textContent ?? "").trim();
    if (!latex) {
      continue;
    }
    const displayMode =
      Boolean(candidate.closest(".katex-display")) ||
      candidate.getAttribute("display") === "block";
    if (!isValidLatex(latex, displayMode)) {
      continue;
    }
    const target = candidate.closest(".katex-display") ?? candidate;
    target.replaceWith(createMathElement(doc, latex, displayMode));
    converted += 1;
  }

  return converted;
}

function convertLatexTextNodes(root: Node, doc: Document): number {
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) {
        return NodeFilter.FILTER_REJECT;
      }
      if (
        parent.closest(
          "pre, code, script, style, textarea, annotation, .katex, .katex-display, [data-type='math-inline'], [data-type='math-block']",
        )
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode as Text);
  }

  let converted = 0;
  for (const node of textNodes) {
    const tokens = tokenizeLatexText(node.data);
    if (!tokens.some((token) => token.kind !== "text")) {
      continue;
    }

    const fragment = doc.createDocumentFragment();
    for (const token of tokens) {
      if (token.kind === "text") {
        fragment.appendChild(doc.createTextNode(token.value));
        continue;
      }
      const displayMode = token.kind === "block";
      if (!isValidLatex(token.latex, displayMode)) {
        fragment.appendChild(doc.createTextNode(token.raw));
        continue;
      }
      fragment.appendChild(createMathElement(doc, token.latex, displayMode));
      converted += 1;
    }
    node.replaceWith(fragment);
  }

  return converted;
}

export function convertLatexInHtml(html: string): { html: string; converted: number } {
  if (typeof DOMParser === "undefined") {
    return { html, converted: 0 };
  }

  const doc = new DOMParser().parseFromString(html, "text/html");
  let converted = replaceKatexAnnotations(doc);
  converted += convertLatexTextNodes(doc.body, doc);

  return {
    html: converted > 0 ? doc.body.innerHTML : html,
    converted,
  };
}

export function buildPlainTextSlice(
  text: string,
  context: ResolvedPos,
  view: EditorView,
): { slice: Slice; converted: number } {
  const doc = view.dom.ownerDocument;
  const wrapper = doc.createElement("div");
  const schema = view.state.schema;
  const marks = context.marks();
  const serializer = DOMSerializer.fromSchema(schema);

  let paragraph: HTMLParagraphElement | null = null;
  let converted = 0;

  function ensureParagraph(): HTMLParagraphElement {
    if (!paragraph) {
      paragraph = doc.createElement("p");
      wrapper.appendChild(paragraph);
    }
    return paragraph;
  }

  function closeParagraph() {
    paragraph = null;
  }

  function appendRawText(value: string) {
    if (!value) {
      return;
    }
    ensureParagraph().appendChild(serializer.serializeNode(schema.text(value, marks)));
  }

  function appendText(value: string) {
    const lines = value.split(/\r\n?|\n/);
    lines.forEach((line, index) => {
      if (index > 0) {
        closeParagraph();
      }
      if (line.length > 0) {
        appendRawText(line);
      }
    });
  }

  for (const token of tokenizeLatexText(text)) {
    if (token.kind === "text") {
      appendText(token.value);
      continue;
    }

    const displayMode = token.kind === "block";
    if (displayMode) {
      closeParagraph();
    }
    if (!isValidLatex(token.latex, displayMode)) {
      appendRawText(token.raw);
      continue;
    }

    if (displayMode) {
      wrapper.appendChild(createMathElement(doc, token.latex, true));
    } else {
      ensureParagraph().appendChild(createMathElement(doc, token.latex, false));
    }
    converted += 1;
  }

  if (!wrapper.firstChild) {
    wrapper.appendChild(doc.createElement("p"));
  }

  const slice = PMDOMParser.fromSchema(schema).parseSlice(wrapper, {
    context,
    preserveWhitespace: true,
  });

  return { slice, converted };
}
