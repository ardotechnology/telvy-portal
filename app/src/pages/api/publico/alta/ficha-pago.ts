import type { APIRoute } from 'astro';
import {
  crearProformaAltaSentinel,
  obtenerDatosFiscalesSentinel,
  verificarTokenFichaAlta
} from '../../../../lib/sentinel_fiscales.ts';
import { registrarEventoAlta } from '../../../../lib/alta_log.ts';

const RUTA = '/api/publico/alta/ficha-pago' as const;

/**
 * CN4: Consulta el registro de alta y garantiza la creación idempotente de la proforma
 * al confirmar el alta. Distingue espera legítima (404 mientras termina el registro en
 * facturación) de un fallo real.
 */
export const GET: APIRoute = async ({ url }) => {
  const token = url.searchParams.get('token');
  const payload = verificarTokenFichaAlta(token);
  if (!payload) {
    registrarEventoAlta({
      ruta: RUTA,
      resultado: 'error',
      status: 401,
      motivo: 'Enlace de consulta expirado o inválido.'
    });
    return new Response(
      JSON.stringify({ ok: false, error: 'Enlace de consulta expirado o inválido.' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  const res = await obtenerDatosFiscalesSentinel({
    servidor: payload.servidor,
    cliente_username: payload.cliente
  });

  if (!res.ok) {
    const esperando = res.status === 404;
    registrarEventoAlta({
      ruta: RUTA,
      resultado: esperando ? 'esperando' : 'error',
      status: 200,
      motorStatus: res.status,
      motivo: esperando
        ? 'Tu alta aún no termina de registrarse en facturación.'
        : (res.error || 'No se pudo consultar tu cuenta en facturación.')
    });
    return new Response(
      JSON.stringify({
        ok: true,
        lista: false,
        esperando,
        plan_slug: payload.plan_slug || null,
        registro_alta: null,
        factura_pendiente: null,
        motivo: esperando
          ? 'Tu alta aún no termina de registrarse en facturación.'
          : (res.error || 'No se pudo consultar tu cuenta en facturación.'),
        error: esperando
          ? null
          : (res.error || 'No se pudo consultar tu cuenta en facturación.')
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  let facturaPendiente = res.factura_pendiente ?? null;
  let proformaError: string | null = null;
  let proformaStatus: number | null = null;

  if (
    !facturaPendiente?.ficha_pago_url &&
    res.registro_alta &&
    String(res.registro_alta.estado_pago_alta || '').toLowerCase() !== 'pagado' &&
    res.registro_alta.paquete_precio !== null &&
    Number(res.registro_alta.paquete_precio) > 0
  ) {
    const profRes = await crearProformaAltaSentinel({
      servidor: payload.servidor,
      cliente_username: payload.cliente
    });
    proformaStatus = profRes.status ?? null;
    if (profRes.ok && profRes.ficha_pago_url) {
      facturaPendiente = {
        id: String(profRes.factura_id || ''),
        folio: String(profRes.folio || ''),
        descripcion: profRes.descripcion || null,
        total: Number(profRes.total ?? res.registro_alta.paquete_precio),
        moneda: profRes.moneda || res.registro_alta.paquete_moneda || 'MXN',
        estado_pago: 'pendiente',
        ficha_pago_url: profRes.ficha_pago_url,
        fecha_emision: null
      };
    } else {
      proformaError = profRes.error || 'No se pudo generar la proforma de pago en facturación.';
    }
  }

  const tieneDatosPago = Boolean(
    facturaPendiente?.ficha_pago_url ||
      (res.registro_alta &&
        res.registro_alta.paquete_precio !== null &&
        Number(res.registro_alta.paquete_precio) > 0)
  );
  const esperando = !tieneDatosPago && !proformaError;

  registrarEventoAlta({
    ruta: RUTA,
    resultado: proformaError ? 'error' : esperando ? 'esperando' : 'ok',
    status: 200,
    motorStatus: proformaStatus ?? res.status,
    motivo: proformaError || (esperando ? 'Tu alta aún no termina de registrarse en facturación.' : null)
  });

  return new Response(
    JSON.stringify({
      ok: true,
      lista: tieneDatosPago,
      esperando,
      plan_slug: payload.plan_slug || res.registro_alta?.plan_slug || null,
      registro_alta: res.registro_alta ?? null,
      factura_pendiente: facturaPendiente,
      motivo: proformaError || (esperando ? 'Tu alta aún no termina de registrarse en facturación.' : null),
      error: proformaError
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
