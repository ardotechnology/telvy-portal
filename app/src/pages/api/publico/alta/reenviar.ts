import type { APIRoute } from 'astro';
import { buildCorsHeaders, checkPublicRateLimit, getClientIp } from '../../../../lib/public_did_proxy.ts';
import { resendSupabaseConfirmationEmail } from '../../../../lib/supabase_admin.ts';
import { registrarEventoAlta } from '../../../../lib/alta_log.ts';

const RUTA = '/api/publico/alta/reenviar' as const;

export const OPTIONS: APIRoute = async ({ request }) => {
  return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
};

export const POST: APIRoute = async (ctx) => {
  const headers = new Headers(buildCorsHeaders(ctx.request));
  const clientIp = getClientIp(ctx);

  if (!checkPublicRateLimit(clientIp, 'publico_alta_reenviar_ip', 10, 60_000)) {
    const msg = 'Demasiados intentos de reenvío desde esta IP.';
    registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 429, motivo: msg });
    return new Response(
      JSON.stringify({ ok: false, error: msg }),
      { status: 429, headers }
    );
  }

  let body: Record<string, any> = {};
  try {
    body = await ctx.request.json();
  } catch (err: any) {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'cuerpo_ilegible',
      status: 400,
      motivo: `JSON inválido: ${err?.message || 'error de parseo'}`
    });
    return new Response(JSON.stringify({ ok: false, error: 'JSON inválido' }), { status: 400, headers });
  }

  const correo = String(body?.correo || body?.email || '').trim().toLowerCase();
  if (!correo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 400, motivo: 'Correo inválido' });
    return new Response(JSON.stringify({ ok: false, error: 'Correo inválido' }), { status: 400, headers });
  }

  if (!checkPublicRateLimit(correo, 'publico_alta_reenviar_email', 3, 60_000)) {
    const msg = 'Espera un minuto antes de solicitar otro correo.';
    registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 429, correo, motivo: msg });
    return new Response(
      JSON.stringify({ ok: false, error: msg }),
      { status: 429, headers }
    );
  }

  const res = await resendSupabaseConfirmationEmail(correo);
  if (!res.ok) {
    const msg = res.error || 'No se pudo reenviar el correo de confirmación.';
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: res.status,
      correo,
      motorStatus: res.status,
      motivo: msg
    });
    return new Response(
      JSON.stringify({ ok: false, error: msg }),
      { status: res.status, headers }
    );
  }

  registrarEventoAlta({ ruta: RUTA, resultado: 'ok', status: 200, correo });
  return new Response(
    JSON.stringify({
      ok: true,
      mensaje: 'Enviamos un nuevo enlace de confirmación. Revisa tu bandeja de entrada.'
    }),
    { status: 200, headers }
  );
};
