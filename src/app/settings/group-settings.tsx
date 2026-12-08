import { NOMINATION_CAP_MAX, NOMINATION_CAP_MIN } from "@/lib/cycles";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { DirtyForm } from "@/components/dirty-form";
import { regenerateInvite, updateGroupName, updateNominationCap } from "../actions";

/** The group's name. Anyone in the group can change it, admin or not. */
export function GroupNameForm({ name }: { name: string }) {
  return (
    <DirtyForm action={updateGroupName} className="space-y-2">
      <label htmlFor="group-name" className="block text-sm text-muted">
        Name
      </label>
      <div className="flex gap-2">
        {/* Keyed on the saved name so the form's reset after saving shows it. */}
        <input
          key={name}
          id="group-name"
          name="name"
          required
          maxLength={60}
          defaultValue={name}
          className="input min-w-0 flex-1"
        />
        <SubmitButton>Save</SubmitButton>
      </div>
    </DirtyForm>
  );
}

/** Admin: how many nominations each member gets, and the invite link. */
export function GroupSettings({
  nominationCap,
  inviteUrl,
}: {
  nominationCap: number;
  inviteUrl: string | null;
}) {
  return (
    <>
      <DirtyForm action={updateNominationCap} className="space-y-2">
        <label htmlFor="cap" className="block text-sm text-muted">
          Nominations per member, per round
        </label>
        <div className="flex gap-2">
          {/* Keyed on the saved value: React resets the form after the action, and a
              <select> resets to the value it first mounted with, not the new one. */}
          <select
            key={nominationCap}
            id="cap"
            name="cap"
            defaultValue={nominationCap}
            className="input select min-w-0 flex-1"
          >
            {Array.from(
              { length: NOMINATION_CAP_MAX - NOMINATION_CAP_MIN + 1 },
              (_, i) => NOMINATION_CAP_MIN + i,
            ).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <SubmitButton>Save</SubmitButton>
        </div>
        <p className="text-xs text-muted">
          Lowering it keeps nominations already made; people just can&apos;t add more.
        </p>
      </DirtyForm>

      {inviteUrl && (
        <div className="space-y-2">
          <label htmlFor="invite" className="block text-sm text-muted">
            Invite link
          </label>
          <div className="flex gap-2">
            <input
              id="invite"
              readOnly
              value={inviteUrl}
              className="input input-readonly min-w-0 flex-1 select-all"
            />
            <CopyButton text={inviteUrl} />
          </div>
          <form action={regenerateInvite}>
            <SubmitButton
              className="text-xs text-muted underline"
              pendingLabel="Resetting…"
              doneLabel="New link made ✓"
            >
              Reset link (old one stops working)
            </SubmitButton>
          </form>
        </div>
      )}
    </>
  );
}
