import { redirect } from "next/navigation";
import { authMode, getCurrentUser, requireUser } from "@/lib/auth";
import { getGroup, getMembership } from "@/lib/group";
import { joinGroup } from "@/app/actions";
import { joinWithName } from "@/app/sign-in/actions";

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params;
  // With AUTH_MODE=invite the link is how new people get in, so no sign-in is needed first.
  const anonymousOk = authMode() === "invite";
  const user = anonymousOk ? await getCurrentUser() : await requireUser();
  if (user && (await getMembership())) redirect("/");

  const group = await getGroup();
  const valid = group && group.inviteCode === code;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
      <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Screen Clash</h1>
      {!valid ? (
        <p className="mt-6 text-muted">
          This invite link is invalid or has been reset. Ask for a new one.
        </p>
      ) : user ? (
        <form action={joinGroup.bind(null, code)} className="mt-10 space-y-4">
          <p>
            {user.name}, you&apos;ve been invited to join <strong>{group.name}</strong>.
          </p>
          <button className="btn-primary w-full">Join the group</button>
        </form>
      ) : (
        <form action={joinWithName.bind(null, code)} className="mt-10 space-y-4 text-left">
          <p className="text-center">
            You&apos;ve been invited to join <strong>{group.name}</strong>.
          </p>
          <label className="block space-y-1">
            <span className="text-sm text-muted">Your name, as the group will see it</span>
            <input name="name" required maxLength={40} autoFocus className="input w-full" />
          </label>
          <button className="btn-primary w-full">Join the group</button>
          <p className="text-center text-xs text-muted">
            Already in the group on another device? Use the sign-in link in your Settings there
            instead, or you&apos;ll join a second time.
          </p>
        </form>
      )}
    </main>
  );
}
