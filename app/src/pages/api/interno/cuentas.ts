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

/**
 * Ruta interna server-to-server (autenticada por SENTINEL_INTEGRACION_KEY):
 * Lista las cuentas del portal vinculadas a un cliente y verifica si el usuario de Auth sigue existiendo.
 */
export const GET: APIRoute = async ({ request, url, locals }) => {
  if (!validarClaveIntegracionInterna(request.headers.get('authorization'))) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Llave de integración interna requerida o inválida.' }),
      { status: 401, headers: JSON_HEADERS }
    );
  }

  const cliente = String(
    url.searchParams.get('cliente') ?? url.searchParams.get('cliente_username') ?? ''
  ).trim();
  if (!cliente) {
    return new Response(
      JSON.stringify({ ok: false, error: 'El parámetro cliente es obligatorio.' }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  try {
    const supabase: SupabaseClient = (locals as any)?.supabaseAdminOverride ?? getPortalServiceClient();

    const { data: filas, error: selectErr } = await supabase
      .from('portal_cuenta_usuario')
      .select('auth_user_id, email, estado')
      .eq('cliente', cliente);

    if (selectErr) {
      return new Response(
        JSON.stringify({ ok: false, error: `Error consultando portal_cuenta_usuario: ${selectErr.message}` }),
        { status: 500, headers: JSON_HEADERS }
      );
    }

    const cuentas: Array<{
      auth_user_id: string;
      email: string;
      estado: string;
      auth_existe: boolean;
    }> = [];

    for (const fila of filas || []) {
      const authUserId = String((fila as any).auth_user_id || '').trim();
      const email = String((fila as any).email || '').trim().toLowerCase();
      const estado = String((fila as any).estado || '').trim();

      let authExiste = false;
      if (authUserId) {
        const { data: authData, error: authErr } = await supabase.auth.admin.getUserById(authUserId);
        if (authErr) {
          const msg = String(authErr.message || '').toLowerCase();
          const notFound = (authErr as any)?.status === 404 || msg.includes('not found');
          if (!notFound) {
            return new Response(
              JSON.stringify({
                ok: false,
                error: `Error verificando usuario de Auth (${authUserId}): ${authErr.message}`
              }),
              { status: 502, headers: JSON_HEADERS }
            );
          }
          authExiste = false;
        } else {
          authExiste = Boolean(authData?.user);
        }
      }

      cuentas.push({
        auth_user_id: authUserId,
        email,
        estado,
        auth_existe: authExiste
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        cliente,
        cuentas
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error consultando cuentas del portal' }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
};
