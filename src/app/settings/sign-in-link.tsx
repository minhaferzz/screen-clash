import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { makeSignInLink, resetSignInLink } from "../sign-in/actions";

/**
 * AUTH_MODE=invite: your personal link for signing in on another device (there are no
 * passwords). Made on first ask; resetting it also signs out every other device.
 */
export function SignInLink({ url }: { url: string | null }) {
  return (
    <div className="space-y-2">
      <p className="block text-sm text-muted">Sign in on another device</p>
      {url ? (
        <>
          <div className="flex gap-2">
            <input
              aria-label="Your sign-in link"
              readOnly
              value={url}
              className="input input-readonly min-w-0 flex-1 select-all"
            />
            <CopyButton text={url} />
          </div>
          <p className="text-xs text-muted">
            Open it on your other phone or computer. Keep it to yourself: anyone with it can sign
            in as you.
          </p>
          <form action={resetSignInLink}>
            <SubmitButton
              className="text-xs text-muted underline"
              pendingLabel="Resetting…"
              doneLabel="New link made ✓"
            >
              Reset link and sign out other devices
            </SubmitButton>
          </form>
        </>
      ) : (
        <form action={makeSignInLink} className="space-y-2">
          <p className="text-xs text-muted">
            There are no passwords here: a personal link signs you in on your other phone or
            computer.
          </p>
          <SubmitButton className="btn-secondary px-3 py-1.5 text-sm" pendingLabel="Making…">
            Get my sign-in link
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
