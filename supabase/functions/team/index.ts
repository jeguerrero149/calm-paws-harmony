import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("invite"),
    email: z.string().trim().toLowerCase().email().max(255),
    role: z.enum(["admin", "comercial"]),
  }),
  z.object({ action: z.literal("remove"), user_id: z.string().uuid() }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const TEAM_ROLES = ["admin", "comercial"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Only signed-in administrators may manage the team.
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: auth } = await admin.auth.getUser(token);
    const caller = auth?.user;
    if (!caller) return json({ error: "Sesión no válida" }, 401);
    const { data: callerRole } = await admin.from("user_roles").select("id")
      .eq("user_id", caller.id).eq("role", "admin").maybeSingle();
    if (!callerRole) return json({ error: "Solo un administrador puede gestionar el equipo" }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Datos inválidos", fields: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;

    const { data: list, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;
    const users = list.users;

    if (body.action === "list") {
      const { data: roles, error } = await admin.from("user_roles").select("user_id, role, created_at").in("role", TEAM_ROLES);
      if (error) throw error;
      const members = new Map<string, { user_id: string; email: string; role: string; pending: boolean; is_self: boolean }>();
      for (const row of roles ?? []) {
        const existing = members.get(row.user_id);
        if (existing && existing.role === "admin") continue;
        const u = users.find((x) => x.id === row.user_id);
        members.set(row.user_id, {
          user_id: row.user_id, email: u?.email ?? "(sin correo)", role: row.role,
          pending: !u?.last_sign_in_at, is_self: row.user_id === caller.id,
        });
      }
      return json({ members: [...members.values()].sort((a, b) => a.email.localeCompare(b.email)) });
    }

    if (body.action === "invite") {
      let target = users.find((u) => u.email?.toLowerCase() === body.email);
      if (target?.id === caller.id) return json({ error: "No puedes cambiar tu propio acceso" }, 400);
      let invited = false;
      if (!target) {
        const origin = req.headers.get("origin") ?? "";
        const base = /^https:\/\/([a-z0-9-]+\.)*(lovable\.app|somosfil\.com)$/.test(origin) ? origin : "https://somosfil.com";
        const { data, error } = await admin.auth.admin.inviteUserByEmail(body.email, {
          redirectTo: `${base}/admin`, data: { needs_password: true },
        });
        if (error || !data.user) return json({ error: "No se pudo enviar la invitación. Intenta de nuevo en unos minutos." }, 502);
        target = data.user;
        invited = true;
      }
      const { error: delError } = await admin.from("user_roles").delete().eq("user_id", target.id).in("role", TEAM_ROLES);
      if (delError) throw delError;
      const { error: insError } = await admin.from("user_roles").insert({ user_id: target.id, role: body.role });
      if (insError) throw insError;
      return json({ ok: true, invited });
    }

    if (body.user_id === caller.id) return json({ error: "No puedes quitar tu propio acceso" }, 400);
    const { error } = await admin.from("user_roles").delete().eq("user_id", body.user_id).in("role", TEAM_ROLES);
    if (error) throw error;
    return json({ ok: true });
  } catch (e) {
    console.error("team error", e);
    return json({ error: "No se pudo completar la acción" }, 500);
  }
});
