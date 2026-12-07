// Cron heartbeat Worker. Each scheduled job pings /beat/<job> when it finishes;
// this Worker's own cron checks for missed beats and posts an alert.
// Bindings: BEATS (KV namespace), ALERT_WEBHOOK_URL (secret, set with wrangler secret put).

export interface Env {
  BEATS: KVNamespace;
  ALERT_WEBHOOK_URL: string;
}

// job name -> longest allowed gap in minutes
const JOBS: Record<string, number> = { "nightly-backup": 26 * 60, "sync-invoices": 45 };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const m = new URL(req.url).pathname.match(/^\/beat\/([a-z0-9-]+)$/);
    if (req.method !== "POST" || !m || !(m[1] in JOBS)) return new Response("Not found", { status: 404 });
    await env.BEATS.put(m[1], String(Date.now()));
    return new Response("ok");
  },

  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const now = Date.now();
    const late: string[] = [];
    for (const [job, maxGap] of Object.entries(JOBS)) {
      const last = Number(await env.BEATS.get(job)) || 0;
      if (now - last > maxGap * 60_000) late.push(`${job} (last beat ${last ? new Date(last).toISOString() : "never"})`);
    }
    if (late.length) {
      await fetch(env.ALERT_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: `Missed cron heartbeats: ${late.join(", ")}` }),
      });
    }
  },
};
