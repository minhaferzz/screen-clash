import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { authMode, getCurrentUser } from "@/lib/auth";
import { Avatar } from "@/components/avatar";
import { signInWithLink } from "../actions";

/**
 * A member's personal sign-in link (AUTH_MODE=invite). Signing in takes a click, not just
 * opening the page, so a chat app fetching a preview of the link signs nobody in.
 */
export default async function SignInPage({ params }: PageProps<"/sign-in/[token]">) {
  await connection();
  if (authMode() !== "invite") redirect("/");
  const { token } = await params;
  const [user, current] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.signInToken, token) }),
    getCurrentUser(),
  ]);
  if (user && current?.id === user.id) redirect("/");

  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
      <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Screen Clash</h1>
      {user ? (
        <form action={signInWithLink.bind(null, token)} className="mt-10 space-y-4">
          <div className="flex justify-center">
            {/* Initials: photos are for signed-in members only. */}
            <Avatar userId={user.id} name={user.name} url={null} size="lg" />
          </div>
          <p>
            Sign in on this device as <strong>{user.name}</strong>?
          </p>
          {current && (
            <p className="text-sm text-muted">
              This replaces {current.name} on this device.
            </p>
          )}
          <button className="btn-primary w-full">Sign in</button>
          <p className="text-xs text-muted">
            This link is yours alone: anyone who has it can sign in as you.
          </p>
        </form>
      ) : (
        <p className="mt-6 text-muted">
          This sign-in link is invalid or has been reset. Get a new one from Settings on a device
          where you&apos;re signed in.
        </p>
      )}
    </main>
  );
}
