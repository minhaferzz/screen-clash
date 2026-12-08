import { redirect } from "next/navigation";
import { and, eq, max, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { listEvents, loadPeriodData } from "@/lib/awards";
import { Nav } from "@/components/nav";
import { BackLink } from "@/components/back-link";
import { SetupForm } from "./setup-form";

export default async function NewAwardsPage() {
  const membership = await requireMember();
  if (membership.role !== "admin") redirect("/awards");
  const groupId = membership.group.id;
  const { awardEvents } = schema;

  const open = await db.query.awardEvents.findFirst({
    where: and(eq(awardEvents.groupId, groupId), ne(awardEvents.status, "revealed")),
  });
  if (open) redirect(`/awards/${open.id}`);

  const [[{ last }], data, events] = await Promise.all([
    db.select({ last: max(awardEvents.number) }).from(awardEvents).where(eq(awardEvents.groupId, groupId)),
    loadPeriodData(groupId),
    listEvents(groupId),
  ]);
  const past = events.map((e) => ({ name: e.name, start: e.periodStart, end: e.periodEnd }));

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        <header>
          <BackLink href="/awards">Awards</BackLink>
          <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">Start new awards</h1>
          <p className="text-muted">Pick the movie nights it honors and the categories. Everyone nominates next.</p>
        </header>
        <SetupForm number={(last ?? 0) + 1} groupName={membership.group.name} data={data} past={past} />
      </main>
    </>
  );
}
