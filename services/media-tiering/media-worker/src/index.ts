import { handleApi } from "./api";
import { secretsProblem } from "./config";
import { runScheduled } from "./cron";
import { getDeliveryState } from "./db";
import { HttpError, json, logError } from "./http";
import { serveMedia } from "./media";
import { isRoutedPath, routeMedia } from "./route";

export { PromoteVideo } from "./promote";

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    // A missing or weak secret would make signatures forgeable: serve nothing instead.
    const problem = secretsProblem(env);
    if (problem) {
      logError("not_configured", new Error(problem));
      return json({ error: "media service is not configured" }, 500);
    }
    try {
      if (url.pathname.startsWith("/v/")) return await serveMedia(request, env, ctx, url);
      if (isRoutedPath(url.pathname)) return await routeMedia(request, env, ctx, url);
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, ctx, url);
      if (url.pathname === "/healthz") {
        const state = await getDeliveryState(env.DB);
        return json({ ok: true, mode: state.mode, r2Degraded: state.health.degraded });
      }
      return new Response("not found", { status: 404 });
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      logError("unhandled", err, { method: request.method, path: url.pathname });
      return json({ error: "internal error" }, 500);
    }
  },

  async scheduled(controller, env): Promise<void> {
    const problem = secretsProblem(env);
    if (problem) {
      logError("not_configured", new Error(problem));
      return;
    }
    await runScheduled(controller, env);
  },
} satisfies ExportedHandler<Env>;
