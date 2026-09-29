import { createClient } from "npm:@supabase/supabase-js@2.112.3";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST")
    return reply(405, { error: "Método no permitido." });
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer /i, "");
    if (!token) return reply(401, { error: "Inicia sesión nuevamente." });
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(token);
    if (authError || !user) return reply(401, { error: "Sesión inválida." });
    const { data: profile } = await admin
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.id)
      .single();
    if (
      !profile?.is_active ||
      !["owner", "admin", "superadmin"].includes(profile.role)
    )
      return reply(403, {
        error: "Solo un administrador puede crear cajeros.",
      });
    const bodyText = await req.text();
    if (bodyText.length > 4096)
      return reply(400, { error: "Solicitud demasiado grande." });
    const { request_id, email, name, password } = JSON.parse(bodyText);
    if (
      typeof request_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        request_id,
      ) ||
      typeof email !== "string" ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      email.length > 254 ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 120 ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      return reply(400, {
        error: "Revisa nombre, correo y contraseña (mínimo 12 caracteres).",
      });
    const normalized = email.trim().toLowerCase();
    const { data: existing } = await admin
      .from("profiles")
      .select("id,role,display_name")
      .eq("email", normalized)
      .maybeSingle();
    let target = existing?.id;
    if (target) {
      const { data } = await admin.auth.admin.getUserById(target);
      // Solo se recupera el alta de este mismo intento; nunca se cambia una cuenta existente.
      if (
        existing?.role !== "cashier" ||
        data.user?.app_metadata?.stocks_creation_request !== request_id ||
        data.user?.app_metadata?.stocks_created_by !== user.id
      )
        return reply(409, {
          error:
            "Este correo ya pertenece a un usuario. Revisa la lista de cajeros.",
        });
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: normalized,
        password,
        email_confirm: true,
        app_metadata: {
          stocks_creation_request: request_id,
          stocks_created_by: user.id,
        },
      });
      if (error || !data.user)
        return reply(400, {
          error:
            "No se pudo crear la cuenta. Revisa el correo o vuelve a verificar el mismo intento.",
        });
      target = data.user.id;
    }
    const { data: completed, error: profileError } = await admin.rpc(
      "finish_cashier_creation",
      {
        p_user_id: target,
        p_actor_id: user.id,
        p_request_id: request_id,
        p_name: name.trim(),
      },
    );
    if (profileError)
      return reply(503, {
        error:
          "El alta está pendiente de habilitación. Reintenta sin cambiar los datos.",
      });
    return reply(200, completed);
  } catch {
    return reply(500, {
      error: "No se pudo completar el alta. Verifica el mismo intento.",
    });
  }
});
