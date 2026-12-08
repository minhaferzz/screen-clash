export async function register() {
  // Apply DB migrations once when the server starts (dev and the Docker image alike).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SKIP_MIGRATIONS !== "true") {
    const { runMigrations } = await import("./db/migrate");
    await runMigrations();
    console.log("[screen-clash] database migrations applied");
  }
}
