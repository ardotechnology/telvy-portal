import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};

function validarClaveIntegracionInterna(authorizationHeader: string | null): boolean {
  const expected = (process.env.SENTINEL_INTEGRACION_KEY || '').trim();
  if (!expected || !authorizationHeader) return false;

  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const provided = match[1].trim();
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function getPortalServiceClient(): SupabaseClient {
  const url = (process.env.SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas en el servidor');
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

function getRecoveryRedirectUrl(): string {
  const base = (process.env.PUBLIC_PORTAL_URL || 'https://portal.telvy.net').trim().replace(/\/+$/, '');
  return `${base}/restablecer`;
}

async function buscarUsuarioAuthPorEmail(
  supabase: SupabaseClient,
  emailNorm: string
): Promise<{ user: { id: string; email?: string } | null; error?: string }> {
  let page = 1;
  while (page <= 10) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      return { user: null, error: error.message || String(error) };
    }
    const users = data?.users || [];
    if (users.length === 0) break;
    const match = users.find((u: any) => String(u?.email || '').trim().toLowerCase() === emailNorm);
    if (match) {
      return { user: { id: match.id, email: match.email } };
    }
    if (users.length < 200) break;
    page++;
  }
  return { user: null };
}

/**
 * Ruta interna server-to-server (autenticada por SENTINEL_INTEGRACION_KEY):
 * Crea o vincula una cuenta de portal para un cliente y devuelve el action_link generado
 * por Supabase Admin API (generateLink) sin enviar correo desde Supabase.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  if (!validarClaveIntegracionInterna(request.headers.get('authorization'))) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Llave de integración interna requerida o inválida.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  let body: Record<string, any> = {};
  try {
    body = (await request.json()) as Record<string, any>;
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: 'Cuerpo JSON inválido.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const cliente = String(body?.cliente ?? body?.cliente_username ?? '').trim();
  const emailNorm = String(body?.email ?? '').trim().toLowerCase();
  const nombre = String(body?.nombre ?? '').trim();

  if (!cliente) {
    return new Response(
      JSON.stringify({ ok: false, error: 'El campo cliente es obligatorio.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }
  if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'El campo email es obligatorio y debe ser un correo válido.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  try {
    const supabase: SupabaseClient = (locals as any)?.supabaseAdminOverride ?? getPortalServiceClient();
    const redirectTo = getRecoveryRedirectUrl();

    const existente = await buscarUsuarioAuthPorEmail(supabase, emailNorm);
    if (existente.error) {
      return new Response(
        JSON.stringify({ ok: false, error: `Error consultando usuarios de Auth: ${existente.error}` }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    // 1. Si ya existe usuario de Auth con ese correo: NO duplicar.
    if (existente.user) {
      const authUserId = existente.user.id;
      const { data: vinculo, error: vinculoErr } = await supabase
        .from('portal_cuenta_usuario')
        .select('auth_user_id, cliente, email, estado')
        .eq('auth_user_id', authUserId)
        .maybeSingle();

      if (vinculoErr) {
        return new Response(
          JSON.stringify({ ok: false, error: `Error consultando portal_cuenta_usuario: ${vinculoErr.message}` }),
          { status: 500, headers: JSON_HEADERS }
        );
      }

      if (vinculo && String(vinculo.cliente || '').trim() !== cliente) {
        return new Response(
          JSON.stringify({
            ok: false,
            ya_existia: true,
            auth_user_id: authUserId,
            email: emailNorm,
            estado: String(vinculo.estado || ''),
            vinculado_a_otro_cliente: true,
            error: 'Este correo ya está registrado y vinculado a otro cliente del portal.'
          }),
          { status: 409, headers: JSON_HEADERS }
        );
      }

      let estadoFinal = vinculo ? String(vinculo.estado || 'activa') : 'activa';
      if (!vinculo) {
        const { error: insertErr } = await supabase.from('portal_cuenta_usuario').insert({
          auth_user_id: authUserId,
          cliente,
          email: emailNorm,
          estado: 'activa'
        });
        if (insertErr) {
          return new Response(
            JSON.stringify({ ok: false, error: `Error vinculando portal_cuenta_usuario: ${insertErr.message}` }),
            { status: 500, headers: JSON_HEADERS }
          );
        }
        estadoFinal = 'activa';
      }

      let actionLink: string | null = null;
      if (estadoFinal !== 'baja') {
        const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
          type: 'recovery',
          email: emailNorm,
          options: { redirectTo }
        });
        if (linkErr || !linkData?.properties?.action_link) {
          return new Response(
            JSON.stringify({
              ok: false,
              ya_existia: true,
              auth_user_id: authUserId,
              cliente,
              email: emailNorm,
              estado: estadoFinal,
              error: `El usuario ya existía, pero falló generateLink: ${linkErr?.message || 'sin action_link'}`
            }),
            { status: 502, headers: JSON_HEADERS }
          );
        }
        actionLink = linkData.properties.action_link;
      }

      return new Response(
        JSON.stringify({
          ok: true,
          ya_existia: true,
          auth_user_id: authUserId,
          cliente,
          email: emailNorm,
          estado: estadoFinal,
          action_link: actionLink,
          mensaje:
            estadoFinal === 'baja'
              ? 'El usuario ya existía en el portal con estado baja; no se generó enlace de recuperación.'
              : 'El usuario ya existía en Auth; no se duplicó y se generó enlace de recuperación.'
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    // 2. No existe usuario en Auth: crearlo sin mandar correo desde Supabase.
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: emailNorm,
      email_confirm: true,
      user_metadata: nombre ? { nombre, full_name: nombre } : {}
    });

    if (createErr || !created?.user?.id) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Error creando usuario en Auth: ${createErr?.message || 'sin user.id'}`
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    const authUserId = created.user.id;

    // 3. Vincular auth_user_id al cliente en portal_cuenta_usuario (PK = auth_user_id, sin columna id).
    const { error: insertErr } = await supabase.from('portal_cuenta_usuario').insert({
      auth_user_id: authUserId,
      cliente,
      email: emailNorm,
      estado: 'activa'
    });

    if (insertErr) {
      await supabase.auth.admin.deleteUser(authUserId).catch(() => {});
      return new Response(
        JSON.stringify({ ok: false, error: `Error vinculando portal_cuenta_usuario: ${insertErr.message}` }),
        { status: 500, headers: JSON_HEADERS }
      );
    }

    // 4. Generar enlace de acción con generateLink (sin enviar correo desde Supabase).
    const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
      type: 'recovery',
      email: emailNorm,
      options: { redirectTo }
    });

    if (linkErr || !linkData?.properties?.action_link) {
      return new Response(
        JSON.stringify({
          ok: false,
          auth_user_id: authUserId,
          cliente,
          email: emailNorm,
          estado: 'activa',
          error: `Cuenta creada y vinculada, pero falló generateLink: ${linkErr?.message || 'sin action_link'}`
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        ya_existia: false,
        auth_user_id: authUserId,
        cliente,
        email: emailNorm,
        estado: 'activa',
        action_link: linkData.properties.action_link,
        mensaje: 'Cuenta creada y vinculada al portal.'
      }),
      { status: 201, headers: JSON_HEADERS }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error creando cuenta del portal' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
