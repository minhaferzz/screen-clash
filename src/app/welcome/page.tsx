import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authMode, getCurrentUser } from "@/lib/auth";
import { getGroup } from "@/lib/group";
import { setUpGroup } from "../sign-in/actions";

/**
 * Where signed-out visitors land when AUTH_MODE=invite: setting up the group on a fresh
 * install, else how to get in. (The group's name isn't shown: that's for people with the link.)
 */
export default async function WelcomePage() {
  await connection();
  if (authMode() !== "invite" || (await getCurrentUser())) redirect("/");
  const group = await getGroup();

  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
      <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Screen Clash</h1>
      {group ? (
        <div className="mt-6 space-y-4 text-muted">
          <p>To join, open the invite link someone in the group sent you.</p>
          <p className="text-sm">
            Already in the group on another device? There, open Settings and use{" "}
            <strong>Sign in on another device</strong>.
          </p>
          <p className="text-sm">
            <Link href="/games" className="text-gold hover:underline">
              Try the games we pick movies with →
            </Link>
          </p>
        </div>
      ) : (
        <form action={setUpGroup} className="mt-10 space-y-3 text-left">
          <p className="text-muted">No group yet. You&apos;ll set it up and be its admin.</p>
          <label className="block space-y-1">
            <span className="text-sm text-muted">Your name</span>
            <input name="name" required maxLength={40} className="input w-full" />
          </label>
          <label className="block space-y-1">
            <span className="text-sm text-muted">Group name</span>
            <input name="group" required maxLength={60} className="input w-full" />
          </label>
          <button className="btn-primary w-full">Create group</button>
        </form>
      )}
    </main>
  );
}
