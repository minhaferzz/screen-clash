import { FAMILIES, SELECTOR_LIST, type Family } from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";
import { SubmitButton } from "@/components/submit-button";
import { DirtyForm } from "@/components/dirty-form";
import { updatePickingSettings } from "../actions";

/**
 * Admin: how the group picks its movie. The kind of game "How are we picking tonight?"
 * opens on, and which games Surprise me may draw.
 */
export function PickingSettings({
  defaultFamily,
  surpriseExcluded,
}: {
  defaultFamily: string | null;
  surpriseExcluded: string[];
}) {
  const families = Object.keys(FAMILIES) as Family[];
  return (
    // Each field is keyed on its saved value: React resets the form after the action, and
    // inputs reset to the values they first mounted with, not the new ones. (Keying the
    // fields, not the form, keeps the Save button's "Saved ✓".)
    <DirtyForm action={updatePickingSettings} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="family" className="block text-sm text-muted">
          Start on
        </label>
        <select
          key={defaultFamily ?? ""}
          id="family"
          name="family"
          defaultValue={defaultFamily ?? ""}
          className="input select w-full"
        >
          <option value="">Ask each time</option>
          {families.map((f) => (
            <option key={f} value={f}>
              {FAMILIES[f].icon} {FAMILIES[f].name}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm text-muted">Surprise me can draw</legend>
        {families.map((f) => (
          <div key={f} className="space-y-1.5">
            <p className="text-xs text-muted">
              {FAMILIES[f].icon} {FAMILIES[f].name}
            </p>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              {SELECTOR_LIST.filter((s) => s.family === f).map((s) => {
                const on = !surpriseExcluded.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2 text-sm transition-colors hover:border-muted/40 has-[:checked]:border-gold/40"
                  >
                    <input
                      key={`${s.id}:${on}`}
                      type="checkbox"
                      name="surprise"
                      value={s.id}
                      defaultChecked={on}
                      className="accent-gold"
                    />
                    <SelectorIcon id={s.id} className="size-4 shrink-0 text-gold" />
                    <span className="truncate">{s.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        <p className="text-xs text-muted">
          Surprise me shows when at least two of a kind are ticked.
        </p>
      </fieldset>

      <SubmitButton>Save</SubmitButton>
    </DirtyForm>
  );
}
