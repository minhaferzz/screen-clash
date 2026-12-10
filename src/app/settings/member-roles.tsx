import { Avatar } from "@/components/avatar";
import { ActionButton } from "@/components/action-button";
import { removeMember, setMemberRole } from "../actions";

type Member = { id: number; name: string; avatarUrl: string | null; role: "admin" | "member" };

/**
 * Who's an admin, for admins to change, and removing people. The last admin has no role
 * button: the group always keeps one (the action checks too). You can't remove yourself.
 */
export function MemberRoles({ members, youId }: { members: Member[]; youId: number }) {
  const admins = members.filter((m) => m.role === "admin").length;
  return (
    <ul className="divide-y divide-border">
      {members.map((m) => {
        const admin = m.role === "admin";
        const you = m.id === youId;
        const last = admin && admins <= 1;
        return (
          <li key={m.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <Avatar userId={m.id} name={m.name} url={m.avatarUrl} size="sm" />
            <p className="min-w-0 flex-1 text-sm">
              <span className="block truncate">
                {m.name} {you && <span className="text-xs text-muted">(you)</span>}
              </span>
              <span className={`text-xs ${admin ? "text-gold" : "text-muted"}`}>
                {admin ? "Admin" : "Member"}
              </span>
            </p>
            {last ? (
              <span className="shrink-0 text-xs text-muted">Only admin</span>
            ) : (
              <ActionButton
                action={setMemberRole.bind(null, m.id, admin ? "member" : "admin")}
                confirm={
                  admin
                    ? you
                      ? "Stop being an admin? You won't be able to change the group's settings."
                      : `Remove ${m.name} as an admin?`
                    : `Make ${m.name} an admin? They'll be able to change the group's settings.`
                }
                wrapperClassName="inline-flex shrink-0 flex-col items-end"
                className="btn-secondary px-3 py-1 text-xs"
              >
                {admin ? (you ? "Step down" : "Remove admin") : "Make admin"}
              </ActionButton>
            )}
            {!you && (
              <ActionButton
                action={removeMember.bind(null, m.id)}
                confirm={`Remove ${m.name} from the group? Their past nominations, votes and ratings stay. If they still have the invite link, reset it too.`}
                wrapperClassName="inline-flex shrink-0 flex-col items-end"
                className="px-1 py-1 text-xs text-muted underline hover:text-marquee"
              >
                Remove
              </ActionButton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
