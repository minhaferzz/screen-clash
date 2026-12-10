import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { APP_COMMIT, APP_VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

export async function GET() {
  const build = { version: APP_VERSION, commit: APP_COMMIT };
  try {
    await db.run(sql`select 1`);
    return NextResponse.json({ ok: true, ...build });
  } catch {
    return NextResponse.json({ ok: false, ...build }, { status: 503 });
  }
}
