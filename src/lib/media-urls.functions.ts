import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  paths: z.array(z.string().min(1).max(500)).max(1000),
  ttl: z.number().int().min(60).max(60 * 60 * 24 * 7),
  download: z.string().max(300).optional(),
});

/** Signs media links: the caller's own files, or files of songs shared publicly. */
export const signMediaUrls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const own = (p: string) => p.startsWith(`${context.userId}/`);
    const others = [...new Set(data.paths.filter((p) => !own(p)))];
    const allowed = new Set(data.paths.filter(own));
    if (others.length) {
      const { data: rows } = await context.supabase
        .from("tracks").select("storage_path").eq("is_public", true).in("storage_path", others);
      for (const r of rows ?? []) if (r.storage_path) allowed.add(r.storage_path);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const out: Record<string, string> = {};
    await Promise.all([...allowed].map(async (p) => {
      const { data: s } = await supabaseAdmin.storage.from("media")
        .createSignedUrl(p, data.ttl, data.download ? { download: data.download } : undefined);
      if (s?.signedUrl) out[p] = s.signedUrl;
    }));
    return out;
  });
