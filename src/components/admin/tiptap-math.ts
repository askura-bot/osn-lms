import { Node, mergeAttributes, type NodeViewRendererProps } from "@tiptap/core";
import { renderToString } from "katex";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderMathToHtml(latex: string, displayMode: boolean): string {
  const expression = latex.trim();
  if (!expression) {
    return "";
  }
  try {
    return renderToString(expression, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch {
    return `<span class="math-error">${escapeHtml(expression)}</span>`;
  }
}

function createMathNodeView(displayMode: boolean) {
  return ({ node }: NodeViewRendererProps) => {
    const nodeName = node.type.name;
    const dom = document.createElement(displayMode ? "div" : "span");
    dom.className = displayMode ? "tiptap-math-block" : "tiptap-math-inline";
    dom.contentEditable = "false";
    dom.setAttribute("data-math-node", displayMode ? "block" : "inline");

    let currentLatex = "";

    const render = (latex: string) => {
      currentLatex = latex;
      dom.innerHTML = renderMathToHtml(latex, displayMode);
      dom.title = latex;
      dom.setAttribute("aria-label", `Rumus: ${latex}`);
      dom.setAttribute("data-latex", latex);
    };

    render(String(node.attrs.latex ?? ""));

    return {
      dom,
      update: (updatedNode: typeof node) => {
        if (updatedNode.type.name !== nodeName) {
          return false;
        }
        const nextLatex = String(updatedNode.attrs.latex ?? "");
        if (nextLatex !== currentLatex) {
          render(nextLatex);
        }
        return true;
      },
      ignoreMutation: () => true,
    };
  };
}

export const MathInline = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-latex") ?? "",
        renderHTML: (attributes) => ({ "data-latex": attributes.latex ?? "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-type="math-inline"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, { "data-type": "math-inline", class: "math-inline" }),
    ];
  },
  addNodeView() {
    return createMathNodeView(false);
  },
});

export const MathBlock = Node.create({
  name: "mathBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-latex") ?? "",
        renderHTML: (attributes) => ({ "data-latex": attributes.latex ?? "" }),
      },
    };
  },
  parseHTML() {
    return [
      { tag: 'div[data-type="math-block"]' },
      // Paste conversion creates an inline span first so a display formula can
      // appear inside a paragraph without breaking the surrounding HTML.
      // ProseMirror lifts the block node to the nearest valid block position.
      { tag: 'span[data-type="math-block"]' },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "math-block", class: "math-block" }),
    ];
  },
  addNodeView() {
    return createMathNodeView(true);
  },
});
