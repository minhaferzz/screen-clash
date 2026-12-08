"use client";

import { useState } from "react";

/**
 * Copy text to the clipboard. The modern clipboard API only exists on secure pages (https
 * or localhost), so on a phone using the dev server by its LAN address (http://192.168…)
 * it's missing; fall back to the old select-and-copy trick, which works there.
 */
async function copy(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the old way.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  // Off screen, and 16px so iOS doesn't zoom in while it's focused.
  area.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;font-size:16px";
  document.body.appendChild(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, text.length); // iOS ignores select() on its own
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className={`btn-ghost shrink-0 whitespace-nowrap bg-surface-2 hover:border-muted/40 ${state === "copied" ? "text-emerald-300" : ""}`}
      onClick={async () => {
        setState((await copy(text)) ? "copied" : "failed");
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      {state === "copied" ? "Copied ✓" : state === "failed" ? "Couldn't copy" : label}
    </button>
  );
}
