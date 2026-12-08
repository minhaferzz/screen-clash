"use client";

import { createContext, useRef, useState, type ComponentProps } from "react";

/**
 * Inside a DirtyForm: has any field changed from its saved value? null outside one, so a
 * SubmitButton elsewhere behaves as it always has.
 */
export const DirtyContext = createContext<boolean | null>(null);

/**
 * A <form> that knows when it has unsaved changes, so its SubmitButton can stay quiet
 * until there's something to save. "Saved" means each field's default (its defaultValue,
 * defaultChecked or the option's defaultSelected), which React keeps current, so after
 * saving and the form's reset it reads clean again.
 */
export function DirtyForm({ children, ...props }: ComponentProps<"form">) {
  const form = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const check = () => form.current && setDirty(hasChanges(form.current));
  return (
    <DirtyContext value={dirty}>
      <form
        ref={form}
        {...props}
        onInput={check}
        onChange={check}
        // The reset event fires before the fields go back, so look a moment later.
        onReset={() => setTimeout(check, 0)}
      >
        {children}
      </form>
    </DirtyContext>
  );
}

function hasChanges(form: HTMLFormElement) {
  for (const el of Array.from(form.elements)) {
    if (el instanceof HTMLInputElement) {
      if (el.type === "checkbox" || el.type === "radio") {
        if (el.checked !== el.defaultChecked) return true;
      } else if (el.type !== "hidden" && el.type !== "submit" && el.value !== el.defaultValue) {
        return true;
      }
    } else if (el instanceof HTMLSelectElement) {
      if (Array.from(el.options).some((o) => o.selected !== o.defaultSelected)) return true;
    } else if (el instanceof HTMLTextAreaElement) {
      if (el.value !== el.defaultValue) return true;
    }
  }
  return false;
}
