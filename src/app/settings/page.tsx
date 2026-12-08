import { requireMember } from "@/lib/group";
import { buildInviteUrl } from "@/lib/invite";
import { Nav } from "@/components/nav";
import { SubmitButton } from "@/components/submit-button";
import { DirtyForm } from "@/components/dirty-form";
import { updateMyName } from "../actions";
import { GroupSettings } from "./group-settings";
import { PickingSettings } from "./picking-settings";
import { SettingsSection } from "./settings-section";
import { AvatarPicker } from "./avatar-picker";

/**
 * Settings, in sections: you, the group, and how the movie gets picked. Members see their
 * own settings and the group's rules; admins can change them.
 */
export default async function SettingsPage() {
  const membership = await requireMember();
  const { user, group, role } = membership;
  const admin = role === "admin";
  const inviteUrl = admin ? await buildInviteUrl(group.inviteCode) : null;

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">Settings</h1>

        <SettingsSection title="You" about="How the group sees you.">
          <AvatarPicker userId={user.id} name={user.name} url={user.avatarUrl} />
          <DirtyForm action={updateMyName} className="space-y-2">
            <label htmlFor="my-name" className="block text-sm text-muted">
              Display name
            </label>
            <div className="flex gap-2">
              {/* Keyed on the saved name so the form's reset after saving shows it. */}
              <input
                key={user.name}
                id="my-name"
                name="name"
                defaultValue={user.name}
                className="input min-w-0 flex-1"
              />
              <SubmitButton>Save</SubmitButton>
            </div>
          </DirtyForm>
        </SettingsSection>

        {admin ? (
          <>
            <SettingsSection title="The group" about="Its name, the rules, and who can join.">
              <GroupSettings
                name={group.name}
                nominationCap={group.nominationCap}
                inviteUrl={inviteUrl}
              />
            </SettingsSection>
            <SettingsSection
              title="Picking the movie"
              about="Which kind of game “How are we picking tonight?” opens on, and what Surprise me can draw."
            >
              <PickingSettings
                defaultFamily={group.defaultFamily}
                surpriseExcluded={group.surpriseExcluded}
              />
            </SettingsSection>
          </>
        ) : (
          <SettingsSection title="The group">
            <p className="text-sm text-muted">
              Each member can nominate {group.nominationCap} movie
              {group.nominationCap === 1 ? "" : "s"} per round. The admin sets this.
            </p>
          </SettingsSection>
        )}
      </main>
    </>
  );
}
