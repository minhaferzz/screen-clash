import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getGroup, getMembership } from "@/lib/group";
import { joinGroup } from "@/app/actions";

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params;
  const user = await requireUser();
  if (await getMembership()) redirect("/");

  const group = await getGroup();
  const valid = group && group.inviteCode === code;

  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center sm:px-6 sm:py-24">
      <h1 className="font-display text-5xl tracking-wide text-gold sm:text-6xl">Screen Clash</h1>
      {valid ? (
        <form action={joinGroup.bind(null, code)} className="mt-10 space-y-4">
          <p>
            {user.name}, you&apos;ve been invited to join <strong>{group.name}</strong>.
          </p>
          <button className="btn-primary w-full">Join the group</button>
        </form>
      ) : (
        <p className="mt-6 text-muted">
          This invite link is invalid or has been reset. Ask for a new one.
        </p>
      )}
    </main>
  );
}
