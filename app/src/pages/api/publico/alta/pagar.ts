import type { APIRoute } from 'astro';
import {
  crearProformaAltaSentinel,
  resolverServidorClienteMotor,
  verificarTokenFichaAlta
} from '../../../../lib/sentinel_fiscales.ts';
import { registrarEventoAlta } from '../../../../lib/alta_log.ts';

const RUTA = '/api/publico/alta/pagar' as const;

/**
 * Resuelve el cliente vinculado a la sesión propia de Supabase cuando la ruta pública
 * es invocada desde el portal autenticado (el middleware no carga sesión en /api/publico/*).
 * Nunca lee el cliente desde el body ni desde parámetros de la petición.
 */
async function resolverClienteDesdeSesionPropia(locals: any): Promise<string> {
  const cuentaLocal = locals?.portalCuenta;
  if (cuentaLocal?.cliente && (!cuentaLocal.estado || cuentaLocal.estado === 'activa')) {
    return String(cuentaLocal.cliente).trim();
  }

  const supabase = locals?.supabase;
  if (!supabase?.auth?.getUser || typeof supabase.from !== 'function') {
    return '';
  }

  try {
    const {
      data: { user },
      error: userErr
    } = await supabase.auth.getUser();
    if (userErr || !user?.id) return '';

    const { data: cuenta, error: cuentaErr } = await supabase
      .from('portal_cuenta_usuario')
      .select('cliente, estado')
      .eq('auth_user_id', user.id)
      .single();

    if (cuentaErr || !cuenta?.cliente || cuenta.estado !== 'activa') {
      return '';
    }
    return String(cuenta.cliente).trim();
  } catch {
    return '';
  }
}

/**
 * B.4-B.6 / CJ2: Único endpoint que crea (de forma idempotente) la proforma en borrador
 * cuando el cliente pulsa el botón "Pagar", ya sea desde /alta-confirmada (con ficha_token)
 * o desde el portal autenticado (con sesión activa).
 */
export const POST: APIRoute = async ({ request, locals }) => {
  let body: Record<string, any> = {};
  try {
    body = (await request.json()) as Record<string, any>;
  } catch (err: any) {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'cuerpo_ilegible',
      status: 400,
      motivo: `No se pudo leer el cuerpo JSON: ${err?.message || 'error de parseo'}`
    });
    body = {};
  }

  let clienteUsername = '';
  let servidor = '';

  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (token) {
    const payload = verificarTokenFichaAlta(token);
    if (!payload) {
      const msg = 'Tu enlace de pago expiró. Inicia sesión en tu portal para continuar.';
      registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 401, motivo: msg });
      return new Response(
        JSON.stringify({ ok: false, error: msg }),
        { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    clienteUsername = payload.cliente;
    servidor = payload.servidor;
  } else {
    const clienteSesion = await resolverClienteDesdeSesionPropia(locals);
    if (!clienteSesion) {
      const msg = 'Sesión o token de alta requerido para generar la proforma.';
      registrarEventoAlta({ ruta: RUTA, resultado: 'error', status: 401, motivo: msg });
      return new Response(
        JSON.stringify({ ok: false, error: msg }),
        { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    clienteUsername = clienteSesion;
    servidor = await resolverServidorClienteMotor(clienteUsername);
  }

  const res = await crearProformaAltaSentinel({
    servidor,
    cliente_username: clienteUsername
  });

  if (!res.ok || !res.ficha_pago_url) {
    const msg = res.error || 'No se pudo generar tu proforma de pago en este momento.';
    const statusFinal = res.status || 502;
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: statusFinal,
      motorStatus: res.status || null,
      motivo: msg
    });
    return new Response(
      JSON.stringify({
        ok: false,
        error: msg
      }),
      { status: statusFinal, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  registrarEventoAlta({
    ruta: RUTA,
    resultado: 'ok',
    status: 200,
    motorStatus: res.status || 200
  });
  return new Response(
    JSON.stringify({
      ok: true,
      existente: Boolean(res.existente),
      factura_id: res.factura_id,
      folio: res.folio,
      descripcion: res.descripcion || null,
      total: res.total,
      moneda: res.moneda,
      ficha_pago_url: res.ficha_pago_url
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
