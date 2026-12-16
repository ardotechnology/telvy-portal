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

    // 0. Antes de crear o tocar nada en Auth, verificar si el CLIENTE ya tiene cuenta en portal_cuenta_usuario.
    const { data: cuentaDelCliente, error: cuentaDelClienteErr } = await supabase
      .from('portal_cuenta_usuario')
      .select('auth_user_id, cliente, email, estado')
      .eq('cliente', cliente)
      .maybeSingle();

    if (cuentaDelClienteErr) {
      console.error(
        `[api/interno/crear-cuenta] Error consultando cuenta existente del cliente=${cliente}: ${cuentaDelClienteErr.message}`
      );
      return new Response(
        JSON.stringify({ ok: false, error: 'No se pudo verificar si el cliente ya tiene cuenta en el portal.' }),
        { status: 500, headers: JSON_HEADERS }
      );
    }

    if (cuentaDelCliente) {
      const correoExistente = String(cuentaDelCliente.email || '').trim().toLowerCase();
      const estadoExistente = String(cuentaDelCliente.estado || 'activa').trim();
      if (correoExistente && correoExistente !== emailNorm) {
        return new Response(
          JSON.stringify({
            ok: false,
            ya_existia: true,
            cliente_ya_tiene_cuenta: true,
            email_existente: correoExistente,
            estado: estadoExistente,
            error: `Este cliente ya tiene una cuenta en el portal con el correo ${correoExistente}. Para usar otro, da de baja la cuenta actual primero.`
          }),
          { status: 409, headers: JSON_HEADERS }
        );
      }
    }

    const existente = await buscarUsuarioAuthPorEmail(supabase, emailNorm);
    if (existente.error) {
      console.error(
        `[api/interno/crear-cuenta] Error consultando usuarios de Auth para cliente=${cliente} email=${emailNorm}: ${existente.error}`
      );
      return new Response(
        JSON.stringify({ ok: false, error: 'No se pudo consultar el servicio de autenticación del portal.' }),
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
        console.error(
          `[api/interno/crear-cuenta] Error consultando vínculo auth_user_id=${authUserId}: ${vinculoErr.message}`
        );
        return new Response(
          JSON.stringify({ ok: false, error: 'No se pudo consultar el vínculo de la cuenta en el portal.' }),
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
          console.error(
            `[api/interno/crear-cuenta] Error vinculando auth_user_id=${authUserId} a cliente=${cliente}: ${insertErr.message}`
          );
          const esDuplicado =
            (insertErr as any)?.code === '23505' ||
            String(insertErr.message || '').toLowerCase().includes('duplicate key');
          return new Response(
            JSON.stringify({
              ok: false,
              error: esDuplicado
                ? 'Este cliente ya tiene una cuenta registrada en el portal. Para usar otro correo, da de baja la cuenta actual primero.'
                : 'No se pudo vincular la cuenta al cliente en el portal.'
            }),
            { status: esDuplicado ? 409 : 500, headers: JSON_HEADERS }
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
          console.error(
            `[api/interno/crear-cuenta] Error en generateLink (usuario existente) email=${emailNorm}: ${linkErr?.message || 'sin action_link'}`
          );
          return new Response(
            JSON.stringify({
              ok: false,
              ya_existia: true,
              auth_user_id: authUserId,
              cliente,
              email: emailNorm,
              estado: estadoFinal,
              error: 'El usuario ya existía, pero no se pudo generar el enlace de acceso al portal.'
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
      console.error(
        `[api/interno/crear-cuenta] Error creando usuario en Auth email=${emailNorm}: ${createErr?.message || 'sin user.id'}`
      );
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'No se pudo crear el usuario en el servicio de autenticación del portal.'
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
      console.error(
        `[api/interno/crear-cuenta] Error vinculando portal_cuenta_usuario cliente=${cliente} auth_user_id=${authUserId}: ${insertErr.message}`
      );
      const esDuplicado =
        (insertErr as any)?.code === '23505' ||
        String(insertErr.message || '').toLowerCase().includes('duplicate key');
      return new Response(
        JSON.stringify({
          ok: false,
          error: esDuplicado
            ? 'Este cliente ya tiene una cuenta registrada en el portal. Para usar otro correo, da de baja la cuenta actual primero.'
            : 'No se pudo vincular la cuenta al cliente en el portal.'
        }),
        { status: esDuplicado ? 409 : 500, headers: JSON_HEADERS }
      );
    }

    // 4. Generar enlace de acción con generateLink (sin enviar correo desde Supabase).
    const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
      type: 'recovery',
      email: emailNorm,
      options: { redirectTo }
    });

    if (linkErr || !linkData?.properties?.action_link) {
      console.error(
        `[api/interno/crear-cuenta] Error en generateLink (usuario nuevo) email=${emailNorm}: ${linkErr?.message || 'sin action_link'}`
      );
      return new Response(
        JSON.stringify({
          ok: false,
          auth_user_id: authUserId,
          cliente,
          email: emailNorm,
          estado: 'activa',
          error: 'La cuenta se creó y vinculó, pero no se pudo generar el enlace de acceso al portal.'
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
    console.error(`[api/interno/crear-cuenta] Error inesperado: ${err?.message || String(err)}`);
    return new Response(
      JSON.stringify({ ok: false, error: 'Ocurrió un error interno al crear la cuenta del portal.' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
