import { SubmitButton } from "@/components/submit-button";
import { updateMyName } from "../actions";
import { GroupSettings } from "./group-settings";
import { PickingSettings } from "./picking-settings";
import { SettingsSection } from "./settings-section";

/**
 * The home page's Settings card, in sections: you, the group, and how the movie gets
 * picked. Members see their own settings and the group's rules; admins can change them.
 */
export function SettingsCard({
  userName,
  admin,
  group,
  inviteUrl,
}: {
  userName: string;
  admin: boolean;
  group: {
    name: string;
    nominationCap: number;
    defaultFamily: string | null;
    surpriseExcluded: string[];
  };
  inviteUrl: string | null;
}) {
  return (
    <div className="card min-w-0 p-5">
      <h2 className="font-display text-2xl tracking-wide text-gold">Settings</h2>
      <div className="mt-4 space-y-5">
        <SettingsSection title="You" about="How the group sees you.">
          <form action={updateMyName} className="space-y-2">
            <label htmlFor="my-name" className="block text-sm text-muted">
              Display name
            </label>
            <div className="flex gap-2">
              <input
                id="my-name"
                name="name"
                defaultValue={userName}
                className="input min-w-0 flex-1"
              />
              <SubmitButton>Save</SubmitButton>
            </div>
          </form>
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
              about="What “How are we picking tonight?” shows first, and what Surprise me can draw."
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
      </div>
    </div>
  );
}
