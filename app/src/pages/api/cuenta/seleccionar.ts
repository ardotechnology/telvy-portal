import type { APIRoute } from 'astro';
import { PORTAL_CLIENTE_ACTIVO_COOKIE } from '../../../lib/portal_cuenta_activa';

/**
 * Cambia la cuenta activa del usuario autenticado cuando tiene 2+ clientes vinculados.
 * Valida en servidor que el cliente elegido pertenezca a `locals.portalCuentas`.
 */
export const POST: APIRoute = async ({ request, locals, cookies, redirect }) => {
  const cuentas = Array.isArray(locals.portalCuentas) ? locals.portalCuentas : [];
  if (cuentas.length === 0) {
    return new Response(JSON.stringify({ ok: false, error: 'Sin cuentas activas vinculadas.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }

  const contentType = request.headers.get('content-type') || '';
  let clienteSolicitado = '';
  let redirectTo = '/';
  let esForm = false;

  if (contentType.includes('application/json')) {
    try {
      const body = (await request.json()) as Record<string, any>;
      clienteSolicitado = String(body?.cliente || '').trim();
      if (typeof body?.redirect === 'string' && body.redirect.startsWith('/') && !body.redirect.startsWith('//')) {
        redirectTo = body.redirect;
      }
    } catch {
      return new Response(JSON.stringify({ ok: false, error: 'Cuerpo JSON inválido.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }
  } else {
    esForm = true;
    const form = await request.formData();
    clienteSolicitado = String(form.get('cliente') || '').trim();
    const nextPath = String(form.get('redirect') || '/').trim();
    if (nextPath.startsWith('/') && !nextPath.startsWith('//')) {
      redirectTo = nextPath;
    }
  }

  const encontrada = cuentas.find((c) => c.cliente === clienteSolicitado);
  if (!encontrada) {
    return new Response(
      JSON.stringify({ ok: false, error: 'La cuenta seleccionada no pertenece a tu sesión.' }),
      { status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  cookies.set(PORTAL_CLIENTE_ACTIVO_COOKIE, encontrada.cliente, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30
  });

  if (esForm) {
    return redirect(redirectTo, 303);
  }

  return new Response(JSON.stringify({ ok: true, cliente: encontrada.cliente }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
};
