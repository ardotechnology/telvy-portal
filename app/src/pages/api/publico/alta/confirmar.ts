import type { APIRoute } from 'astro';
import {
  buildCorsHeaders,
  checkPublicRateLimit,
  forwardToMotor,
  getClientIp
} from '../../../../lib/public_did_proxy.ts';
import { verifySupabaseEmailToken } from '../../../../lib/supabase_admin.ts';
import { cerrarSesionPortal } from '../../../../lib/session_cleanup.ts';
import { firmarTokenFichaAlta } from '../../../../lib/sentinel_fiscales.ts';
import { resolverPasoPostConfirmacionCorreo } from '../../../../lib/sentinel_kyc.ts';
import { registrarEventoAlta } from '../../../../lib/alta_log.ts';

const RUTA = '/api/publico/alta/confirmar' as const;

export const OPTIONS: APIRoute = async ({ request }) => {
  return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
};

function wantsHtmlRedirect(request: Request): boolean {
  if (request.method !== 'GET') return false;
  const accept = request.headers.get('accept') || '';
  return accept.includes('text/html') && !accept.includes('application/json');
}

function redirectConfirmacion(
  estado: 'ok' | 'error',
  motivo?: string,
  correo?: string | null,
  fichaToken?: string | null
): Response {
  const qs = new URLSearchParams({ estado });
  if (motivo) qs.set('motivo', motivo);
  if (correo && correo.trim()) qs.set('correo', correo.trim().toLowerCase());
  if (fichaToken) qs.set('ficha_token', fichaToken);
  return new Response(null, {
    status: 302,
    headers: {
      Location: `/alta-confirmada?${qs.toString()}`,
      'Cache-Control': 'no-store'
    }
  });
}

async function handleConfirmacion(
  ctx: Parameters<APIRoute>[0],
  params: { token_hash?: string; type?: string; code?: string; access_token?: string }
): Promise<Response> {
  // AM1: nunca dejar activa una sesión previa al confirmar un alta pública
  await cerrarSesionPortal(ctx);
  const headers = new Headers(buildCorsHeaders(ctx.request));
  const clientIp = getClientIp(ctx);
  const isBrowser = wantsHtmlRedirect(ctx.request);

  if (!checkPublicRateLimit(clientIp, 'publico_alta_confirmar', 20, 60_000)) {
    const msg = 'Demasiados intentos de confirmación.';
    registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 429, motivo: msg });
    return isBrowser
      ? redirectConfirmacion('error', msg)
      : new Response(JSON.stringify({ ok: false, error: msg }), { status: 429, headers });
  }

  if (!params.token_hash && !params.code && !params.access_token) {
    const msg = 'Token de confirmación requerido o ausente.';
    registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 400, motivo: msg });
    return isBrowser
      ? redirectConfirmacion('error', msg)
      : new Response(JSON.stringify({ ok: false, error: msg }), { status: 400, headers });
  }

  const verified = await verifySupabaseEmailToken(params);
  if (!verified.ok || !verified.userId) {
    const msg = verified.error || 'El enlace de confirmación es inválido o ya expiró.';
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: verified.status || 400,
      correo: verified.email,
      motivo: msg
    });
    return isBrowser
      ? redirectConfirmacion('error', msg)
      : new Response(JSON.stringify({ ok: false, error: msg }), { status: verified.status || 400, headers });
  }

  // Enganche KYC por tenant: si está prendido en Sentinel, pasar por verificación antes de aprovisionar servicio.
  // Si está apagado, sigue exactamente el camino actual (forwardToMotor '/v1/publico/alta/confirmar').
  const pasoKyc = await resolverPasoPostConfirmacionCorreo({
    authUserId: verified.userId,
    correo: verified.email,
    nombre: verified.nombre,
    telefono: verified.telefono,
    portalOrigin: ctx.url.origin
  });

  if (!pasoKyc.ok) {
    const msg = pasoKyc.error || 'No se pudo iniciar la verificación de identidad.';
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: pasoKyc.status || 502,
      correo: verified.email,
      motorStatus: pasoKyc.status || null,
      motivo: msg
    });
    return isBrowser
      ? redirectConfirmacion('error', msg, verified.email)
      : new Response(JSON.stringify({ ok: false, error: msg }), { status: pasoKyc.status || 502, headers });
  }

  if (pasoKyc.modo === 'kyc_requerido') {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'kyc_requerido',
      status: isBrowser ? 302 : 200,
      correo: verified.email
    });
    if (isBrowser) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: pasoKyc.kycUrl,
          'Cache-Control': 'no-store'
        }
      });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        kyc_requerido: true,
        kyc_url: pasoKyc.kycUrl,
        session_id: pasoKyc.sessionId
      }),
      { status: 200, headers }
    );
  }

  const motorRes = await forwardToMotor('/v1/publico/alta/confirmar', {
    method: 'POST',
    clientIp,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_user_id: verified.userId,
      correo: verified.email
    })
  });

  let data: any;
  try {
    data = await motorRes.json();
  } catch {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'cuerpo_ilegible',
      status: motorRes.status,
      correo: verified.email,
      motorStatus: motorRes.status,
      motivo: 'Respuesta inválida del motor'
    });
    data = { ok: false, error: 'Respuesta inválida del motor' };
  }

  if (motorRes.ok && data.ok) {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'ok',
      status: isBrowser ? 302 : motorRes.status,
      correo: verified.email,
      motorStatus: motorRes.status
    });
  } else {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: isBrowser ? 302 : motorRes.status,
      correo: verified.email,
      motorStatus: motorRes.status,
      motivo: data.error || 'No se pudo confirmar tu alta.'
    });
  }

  if (isBrowser) {
    if (motorRes.ok && data.ok) {
      const fichaToken = data.cliente
        ? firmarTokenFichaAlta({
            cliente: String(data.cliente),
            servidor: data.servidor ? String(data.servidor) : undefined,
            plan_slug: data.plan_slug ? String(data.plan_slug) : undefined
          })
        : null;
      return redirectConfirmacion('ok', undefined, verified.email, fichaToken);
    }
    return redirectConfirmacion('error', data.error || 'No se pudo confirmar tu alta.');
  }

  return new Response(JSON.stringify(data), { status: motorRes.status, headers });
}

export const GET: APIRoute = async (ctx) => {
  const token_hash = ctx.url.searchParams.get('token_hash') || undefined;
  const type = ctx.url.searchParams.get('type') || undefined;
  const code = ctx.url.searchParams.get('code') || undefined;
  const access_token = ctx.url.searchParams.get('access_token') || undefined;
  return handleConfirmacion(ctx, { token_hash, type, code, access_token });
};

export const POST: APIRoute = async (ctx) => {
  let body: Record<string, any> = {};
  try {
    body = await ctx.request.json();
  } catch (err: any) {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'cuerpo_ilegible',
      status: 400,
      motivo: `No se pudo leer el cuerpo JSON: ${err?.message || 'error de parseo'}`
    });
    body = {};
  }
  return handleConfirmacion(ctx, {
    token_hash: body.token_hash ? String(body.token_hash) : undefined,
    type: body.type ? String(body.type) : undefined,
    code: body.code ? String(body.code) : undefined,
    access_token: body.access_token ? String(body.access_token) : undefined
  });
};
