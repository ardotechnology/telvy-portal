import type { APIRoute } from 'astro';

const TELVY_GATE_URL = process.env.VOIP_GATE_URL || process.env.TELVY_GATE_URL || 'http://host.docker.internal:4100';
const CLIENT_API_INTERNAL_KEY = process.env.VOIP_GATE_INTERNAL_KEY || process.env.CLIENT_API_INTERNAL_KEY || '';

/**
 * Construye una Idempotency-Key determinista para alta de cuenta/recurso cuando el cliente no envía una explícita.
 * Evita caer en un UUID aleatorio que duplicaría la orden ante reintentos.
 */
export function construirIdempotencyKeyAltaCuenta(params: {
  cliente: string;
  plan?: string | null;
  recurso?: string | null;
  operacionId?: string | null;
}): string {
  const plan = String(params.plan || 'default').trim().toLowerCase() || 'default';
  const recurso = String(params.recurso || '').trim();
  const base = recurso
    ? `alta-cuenta:${params.cliente.trim()}:${plan}:${recurso}`
    : `alta-cuenta:${params.cliente.trim()}:${plan}`;
  const op = String(params.operacionId || '').trim();
  return op ? `${base}:${op}` : base;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const cliente = locals.portalCuenta?.cliente;
  if (!cliente) {
    return new Response(JSON.stringify({ ok: false, error: 'Sesión no vinculada a un cliente' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'JSON inválido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const idempotencyKey =
    request.headers.get('idempotency-key')?.trim() ||
    String(body?.idempotency_key || '').trim() ||
    construirIdempotencyKeyAltaCuenta({
      cliente,
      plan: body?.plan_id || body?.paquete_id || body?.plan || body?.tipo || null,
      recurso: body?.did || body?.numero || body?.extension || null,
      operacionId: body?.operacion_id || body?.intento_id || null
    });

  try {
    const res = await fetch(`${TELVY_GATE_URL}/v1/cliente/alta`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Key': CLIENT_API_INTERNAL_KEY,
        'X-Authenticated-Client': cliente,
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({ ok: false }));
    return new Response(JSON.stringify(data), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err.message || 'Error conectando con el motor' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};

