import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { hasPublicDatabase, supabase, supabaseKey, supabaseUrl } from "./lib/supabase";

const id = z.string().min(1).max(256);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("session") }),
  z.object({ action: z.literal("jobs") }),
  z.object({ action: z.literal("posts") }),
  z.object({ action: z.literal("videos") }),
  z.object({ action: z.literal("status"), id, status: z.enum(["pending", "hired", "rejected"]) }),
  z.object({ action: z.literal("removePost"), id }),
  z.object({ action: z.literal("removeVideo"), id }),
  z.object({ action: z.literal("addPost"), post: z.object({
    id, slug: id, title: id, excerpt: z.string(), body: z.string(), category: id,
    publishedAt: z.string().datetime(),
  }) }),
  z.object({ action: z.literal("addVideo"), video: z.object({
    videoId: id, title: id, description: z.string(), publishedAt: z.string().datetime(),
    thumbnailUrl: z.string().url(), url: z.string().url().startsWith("https://"),
  }) }),
]);

export type Command = z.infer<typeof command>;

function reply(status: number, data: unknown = null) {
  return Response.json({ data }, { status, headers: {
    "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex",
  } });
}

export async function adminRequest(request: Request) {
  if (request.method !== "POST") return reply(405);
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401);
  if (!hasPublicDatabase) return reply(503);
  try {
    // Verify every request with Auth. Never trust a client-side role or a decoded JWT.
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return reply(401);
    if (user.is_anonymous || !user.email_confirmed_at || user.app_metadata?.jupiter_admin !== true) {
      return reply(403);
    }
    const parsed = command.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reply(400);
    const input = parsed.data;
    if (input.action === "session") return reply(200, user.id);

    // List the same public catalog as the site, even when the authenticated
    // role sees fewer public rows. Never use this client for private data or writes.
    if (input.action === "posts" || input.action === "videos") {
      const fields = input.action === "posts"
        ? "id,title,category,publishedAt"
        : "videoId,title,thumbnailUrl";
      const result = await supabase.from(input.action).select(fields)
        .order("publishedAt", { ascending: false }).abortSignal(AbortSignal.timeout(6000));
      return result.error ? reply(502) : reply(200, result.data);
    }

    // Private reads and all mutations use the caller's token and RLS.
    const db = createClient(supabaseUrl, supabaseKey, { accessToken: async () => token });
    const result = await (() => {
      switch (input.action) {
        case "jobs": return db.from("job_applications").select("*").order("created_at", { ascending: false });
        case "status": return db.from("job_applications").update({ status: input.status }).eq("id", input.id).select("id").single();
        case "removePost": return db.from("posts").delete().eq("id", input.id).select("id").single();
        case "removeVideo": return db.from("videos").delete().eq("videoId", input.id).select("videoId").single();
        case "addPost": return db.from("posts").insert(input.post);
        case "addVideo": return db.from("videos").insert(input.video);
      }
    })();
    return result.error ? reply(502) : reply(200, result.data);
  } catch {
    return reply(503);
  }
}
