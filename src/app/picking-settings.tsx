import { FAMILIES, SELECTOR_LIST, type Family } from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";
import { SubmitButton } from "@/components/submit-button";
import { updatePickingSettings } from "./actions";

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
    // Keyed on the saved settings: React resets the form after the action, and inputs
    // reset to the values they first mounted with, not the new ones.
    <form
      key={`${defaultFamily}|${surpriseExcluded.join(",")}`}
      action={updatePickingSettings}
      className="space-y-3"
    >
      <div className="space-y-2">
        <label htmlFor="family" className="block text-sm text-muted">
          Picking the movie: start with
        </label>
        <select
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

      <fieldset className="space-y-2">
        <legend className="text-sm text-muted">Surprise me can draw</legend>
        {families.map((f) => (
          <div key={f} className="space-y-1">
            <p className="text-xs text-muted">
              {FAMILIES[f].icon} {FAMILIES[f].name}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {SELECTOR_LIST.filter((s) => s.family === f).map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="surprise"
                    value={s.id}
                    defaultChecked={!surpriseExcluded.includes(s.id)}
                    className="accent-gold"
                  />
                  <SelectorIcon id={s.id} className="size-4 text-gold" />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
        ))}
        <p className="text-xs text-muted">
          Surprise me shows when at least two of a kind are ticked.
        </p>
      </fieldset>

      <SubmitButton>Save</SubmitButton>
    </form>
  );
}
