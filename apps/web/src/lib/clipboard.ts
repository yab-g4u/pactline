interface ClipboardRange {
  cloneRange(): ClipboardRange;
}

interface ClipboardSelection {
  rangeCount: number;
  getRangeAt(index: number): ClipboardRange;
  removeAllRanges(): void;
  addRange(range: ClipboardRange): void;
}

interface ClipboardTextarea {
  value: string;
  tabIndex: number;
  style: Record<string, string>;
  parentNode: { removeChild(node: ClipboardTextarea): void } | null;
  setAttribute(name: string, value: string): void;
  focus?(options?: { preventScroll?: boolean }): void;
  select?(): void;
  setSelectionRange?(start: number, end: number): void;
}

interface ClipboardDocument {
  body?: { appendChild(node: ClipboardTextarea): void } | null;
  activeElement?: { focus?: (options?: { preventScroll?: boolean }) => void } | null;
  contains?(node: unknown): boolean;
  getSelection?(): ClipboardSelection | null;
  createElement(tag: "textarea"): ClipboardTextarea;
  execCommand?(commandId: string): boolean;
}

interface ClipboardWindow {
  self?: unknown;
  top?: unknown;
}

interface ClipboardNavigator {
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
}

function getBrowserGlobals(): {
  win?: ClipboardWindow;
  doc?: ClipboardDocument;
  nav?: ClipboardNavigator;
} {
  const g = globalThis as unknown as {
    window?: ClipboardWindow;
    document?: ClipboardDocument;
    navigator?: ClipboardNavigator;
  };
  return {
    win: g.window,
    doc: g.document,
    nav: g.navigator,
  };
}

function execCommandCopy(text: string): boolean {
  const { doc } = getBrowserGlobals();
  if (!doc || !doc.body) {
    return false;
  }

  const textarea = doc.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-hidden", "true");
  textarea.tabIndex = -1;
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.width = "1px";
  textarea.style.height = "1px";
  textarea.style.padding = "0";
  textarea.style.border = "0";
  textarea.style.outline = "none";
  textarea.style.opacity = "0";
  textarea.style.fontSize = "16px";

  const previousFocus = doc.activeElement ?? null;
  const selection = typeof doc.getSelection === "function" ? doc.getSelection() : null;
  const savedRanges: ClipboardRange[] = [];
  if (selection) {
    for (let i = 0; i < selection.rangeCount; i++) {
      savedRanges.push(selection.getRangeAt(i).cloneRange());
    }
  }

  doc.body.appendChild(textarea);

  try {
    if (typeof textarea.focus === "function") {
      textarea.focus({ preventScroll: true });
    }
    if (typeof textarea.select === "function") {
      textarea.select();
    }
    if (typeof textarea.setSelectionRange === "function") {
      textarea.setSelectionRange(0, text.length);
    }
    return typeof doc.execCommand === "function" && doc.execCommand("copy");
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    if (selection) {
      try {
        selection.removeAllRanges();
        for (const range of savedRanges) {
          selection.addRange(range);
        }
      } catch {
        // Ignore selection restoration failures
      }
    }
    if (
      previousFocus &&
      typeof previousFocus.focus === "function" &&
      (typeof doc.contains !== "function" || doc.contains(previousFocus))
    ) {
      try {
        previousFocus.focus({ preventScroll: true });
      } catch {
        // Ignore focus restoration failures
      }
    }
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  const { win, nav } = getBrowserGlobals();
  if (!win) {
    return false;
  }

  let inIframe = false;
  try {
    inIframe = win.self !== win.top;
  } catch {
    inIframe = true;
  }

  // Cross-origin preview iframes frequently block async navigator.clipboard.writeText
  // via Permissions-Policy; running synchronous execCommand("copy") first preserves
  // transient user activation from the click event.
  if (inIframe && execCommandCopy(text)) {
    return true;
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (!inIframe) {
    return execCommandCopy(text);
  }

  return false;
}
