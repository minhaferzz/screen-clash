import { requireMember } from "@/lib/group";
import { buildInviteUrl, buildSignInUrl } from "@/lib/invite";
import { authMode } from "@/lib/auth";
import { SignInLink } from "./sign-in-link";
import { Nav } from "@/components/nav";
import { SubmitButton } from "@/components/submit-button";
import { DirtyForm } from "@/components/dirty-form";
import { updateMyName } from "../actions";
import { GroupNameForm, GroupSettings } from "./group-settings";
import { PickingSettings } from "./picking-settings";
import { SettingsSection } from "./settings-section";
import { AvatarPicker } from "./avatar-picker";
import { MemberRoles } from "./member-roles";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { APP_COMMIT, APP_VERSION, commitUrl } from "@/lib/version";

/**
 * Settings, in sections: you, the group, and how the movie gets picked. Members see their
 * own settings and the group's rules; admins can change them.
 */
export default async function SettingsPage() {
  const membership = await requireMember();
  const { user, group, role } = membership;
  const admin = role === "admin";
  const inviteMode = authMode() === "invite";
  const [inviteUrl, members, signInUrl] = await Promise.all([
    admin ? buildInviteUrl(group.inviteCode) : null,
    admin
      ? db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            avatarUrl: schema.users.avatarUrl,
            role: schema.groupMembers.role,
          })
          .from(schema.groupMembers)
          .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
          .where(eq(schema.groupMembers.groupId, group.id))
          .orderBy(asc(sql`lower(${schema.users.name})`), asc(schema.users.id))
      : [],
    inviteMode
      ? db
          .select({ token: schema.users.signInToken })
          .from(schema.users)
          .where(eq(schema.users.id, user.id))
          .then(([row]) => (row?.token ? buildSignInUrl(row.token) : null))
      : null,
  ]);

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 sm:px-6 sm:py-10 md:max-w-4xl">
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
          {inviteMode && <SignInLink url={signInUrl} />}
        </SettingsSection>

        {admin && process.env.DATABASE_URL ? (
          // Set only on installs that came over from 1.x (see src/db/postgres-import.ts).
          <p className="rounded-lg border border-border p-4 text-sm text-muted">
            Your data now lives in Screen Clash&apos;s own data folder, and backups are made
            automatically. The old Postgres database is no longer used: you can remove the
            screen-clash-db container and the Database URL setting.
          </p>
        ) : null}

        {admin ? (
          <>
            <SettingsSection
              title="The group"
              about="Its name (anyone can change it), the rules, and who can join."
            >
              <GroupNameForm name={group.name} />
              <GroupSettings nominationCap={group.nominationCap} inviteUrl={inviteUrl} />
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
            <SettingsSection
              title="Admins"
              about="Admins change these settings, send movies to Radarr, can fix anyone's nominations and check-ins, and can remove people from the group. Anyone can mark the night as watched once it comes."
            >
              <MemberRoles members={members} youId={user.id} />
            </SettingsSection>
          </>
        ) : (
          <SettingsSection title="The group" about="Anyone can rename it. Admins set the rules.">
            <GroupNameForm name={group.name} />
            <p className="text-sm text-muted">
              Each member can nominate {group.nominationCap} movie
              {group.nominationCap === 1 ? "" : "s"} per round. Admins set this.
            </p>
          </SettingsSection>
        )}

        <p className="text-xs text-muted">
          Screen Clash {APP_VERSION}
          {APP_COMMIT ? (
            <>
              {" · "}
              <a
                href={commitUrl(APP_COMMIT)}
                target="_blank"
                rel="noreferrer"
                className="font-mono underline-offset-2 hover:underline"
              >
                {APP_COMMIT}
              </a>
            </>
          ) : null}
        </p>
      </main>
    </>
  );
}
