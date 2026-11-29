import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { copyToClipboard } from "../apps/web/src/lib/clipboard.js";

const g = globalThis as unknown as {
  window?: unknown;
  document?: unknown;
  navigator?: unknown;
};

const originalWindow = g.window;
const originalDocument = g.document;
const originalNavigator = g.navigator;

afterEach(() => {
  Object.defineProperty(globalThis, "window", {
    value: originalWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: originalDocument,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: originalNavigator,
    configurable: true,
    writable: true,
  });
});

function createFakeDom(execResult: boolean) {
  let appendedNode: Record<string, unknown> | null = null;
  let copiedValue = "";
  let removed = false;

  const fakeTextarea = {
    value: "",
    tabIndex: 0,
    style: {} as Record<string, string>,
    parentNode: null as { removeChild: (node: unknown) => void } | null,
    setAttribute() {},
    focus() {},
    select() {
      copiedValue = this.value;
    },
    setSelectionRange() {},
  };

  const fakeBody = {
    appendChild(node: typeof fakeTextarea) {
      appendedNode = node as unknown as Record<string, unknown>;
      node.parentNode = {
        removeChild() {
          removed = true;
          appendedNode = null;
        },
      };
    },
  };

  const fakeDocument = {
    body: fakeBody,
    activeElement: null,
    contains: () => false,
    getSelection: () => null,
    createElement: (tag: string) => {
      assert.equal(tag, "textarea");
      return fakeTextarea;
    },
    execCommand: (cmd: string) => {
      assert.equal(cmd, "copy");
      return execResult;
    },
  };

  return {
    fakeDocument,
    getCopiedValue: () => copiedValue,
    wasRemoved: () => removed && appendedNode === null,
  };
}

test("copyToClipboard uses execCommand synchronously in iframe when navigator.clipboard rejects", async () => {
  const { fakeDocument, getCopiedValue, wasRemoved } = createFakeDom(true);
  Object.defineProperty(globalThis, "window", {
    value: { self: {}, top: {} },
    configurable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: fakeDocument,
    configurable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: {
        writeText: async () => {
          throw new Error("NotAllowedError: Permissions-Policy");
        },
      },
    },
    configurable: true,
  });

  const ok = await copyToClipboard("# Pactline\nhello");
  assert.equal(ok, true);
  assert.equal(getCopiedValue(), "# Pactline\nhello");
  assert.equal(wasRemoved(), true);
});

test("copyToClipboard uses navigator.clipboard in top-level window and falls back to execCommand on rejection", async () => {
  const sameWin = {};
  Object.defineProperty(sameWin, "self", { value: sameWin });
  Object.defineProperty(sameWin, "top", { value: sameWin });

  const clipboardWrites: string[] = [];
  const { fakeDocument: doc1 } = createFakeDom(true);

  Object.defineProperty(globalThis, "window", { value: sameWin, configurable: true });
  Object.defineProperty(globalThis, "document", { value: doc1, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: {
        writeText: async (txt: string) => {
          clipboardWrites.push(txt);
        },
      },
    },
    configurable: true,
  });

  assert.equal(await copyToClipboard("top-level-ok"), true);
  assert.deepEqual(clipboardWrites, ["top-level-ok"]);

  const { fakeDocument: doc2, getCopiedValue, wasRemoved } = createFakeDom(true);
  Object.defineProperty(globalThis, "document", { value: doc2, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: {
        writeText: async () => {
          throw new Error("Denied");
        },
      },
    },
    configurable: true,
  });

  assert.equal(await copyToClipboard("fallback-ok"), true);
  assert.equal(getCopiedValue(), "fallback-ok");
  assert.equal(wasRemoved(), true);
});

test("copyToClipboard returns false and cleans up textarea when both strategies fail", async () => {
  const { fakeDocument, wasRemoved } = createFakeDom(false);
  Object.defineProperty(globalThis, "window", {
    value: { self: {}, top: {} },
    configurable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: fakeDocument,
    configurable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: {
        writeText: async () => {
          throw new Error("Denied");
        },
      },
    },
    configurable: true,
  });

  const ok = await copyToClipboard("should-fail");
  assert.equal(ok, false);
  assert.equal(wasRemoved(), true);
});
