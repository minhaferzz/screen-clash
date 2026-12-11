import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authMode, DEV_COOKIE } from "@/lib/auth";

async function devLogin(formData: FormData) {
  "use server";
  if (authMode() !== "dev") throw new Error("Dev login is disabled");
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) redirect("/dev-login");
  (await cookies()).set(DEV_COOKIE, email, { httpOnly: true, sameSite: "lax", path: "/" });
  const next = String(formData.get("next") || "/");
  // Only same-site paths, never "//other-host".
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

async function devLogout() {
  "use server";
  (await cookies()).delete(DEV_COOKIE);
  redirect("/dev-login");
}

export default async function DevLoginPage({ searchParams }: PageProps<"/dev-login">) {
  await connection();
  if (authMode() !== "dev") redirect("/");
  const { next } = await searchParams;
  const current = (await cookies()).get(DEV_COOKIE)?.value;

  return (
    <main className="mx-auto w-full max-w-sm px-6 py-24">
      <h1 className="font-display text-3xl text-gold">Dev login</h1>
      <p className="mt-2 text-sm text-muted">
        Local development only. In production, sign-in uses Cloudflare Access, a sign-in proxy
        header, or invite links.
      </p>
      <form action={devLogin} className="mt-8 space-y-3">
        <input type="hidden" name="next" value={typeof next === "string" ? next : "/"} />
        <input
          name="email"
          type="email"
          required
          placeholder="you@example.com"
          defaultValue={current}
          className="input w-full"
        />
        <button className="btn-primary w-full">Sign in</button>
      </form>
      {current && (
        <form action={devLogout} className="mt-4">
          <button className="text-sm text-muted underline">Sign out of {current}</button>
        </form>
      )}
    </main>
  );
}
