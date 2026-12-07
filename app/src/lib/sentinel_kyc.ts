import crypto from 'node:crypto';

const SENTINEL_URL_DEFAULT = 'https://sentinel.ardo.group';

export interface SentinelKycOptions {
  sentinelUrl?: string;
  integracionKey?: string;
  fetcher?: typeof fetch;
}

export type PasoPostConfirmacionResult =
  | { ok: true; modo: 'alta_directa' }
  | { ok: true; modo: 'kyc_requerido'; kycUrl: string; sessionId: string }
  | { ok: false; status: number; error: string };

function resolveSentinelKycConfig(opts?: SentinelKycOptions) {
  const sentinelUrl = (opts?.sentinelUrl || process.env.SENTINEL_URL || SENTINEL_URL_DEFAULT)
    .trim()
    .replace(/\/+$/, '');
  const integracionKey = (opts?.integracionKey ?? process.env.SENTINEL_INTEGRACION_KEY ?? '').trim();
  const fetcher = opts?.fetcher || fetch;
  return { sentinelUrl, integracionKey, fetcher };
}

function getKycRefSecret(override?: string): string {
  return (
    override ||
    process.env.SENTINEL_INTEGRACION_KEY ||
    process.env.CLIENT_API_INTERNAL_KEY ||
    ''
  ).trim();
}

export function firmarTokenKycRef(
  payload: { correlacion: string; correo?: string },
  opts?: { ttlMs?: number; nowMs?: number; secret?: string }
): string | null {
  const secret = getKycRefSecret(opts?.secret);
  if (!secret) return null;
  const body = {
    correlacion: String(payload.correlacion || '').trim(),
    ...(payload.correo ? { correo: String(payload.correo).trim().toLowerCase() } : {}),
    exp: (opts?.nowMs ?? Date.now()) + (opts?.ttlMs ?? 24 * 60 * 60_000)
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verificarTokenKycRef(
  token: string | null | undefined,
  opts?: { nowMs?: number; secret?: string }
): { correlacion: string; correo?: string } | null {
  const raw = String(token || '').trim();
  if (!raw) return null;
  const secret = getKycRefSecret(opts?.secret);
  if (!secret) return null;
  const parts = raw.split('.');
  const encoded = parts[0];
  const sig = parts[1];

  if (parts.length !== 2 || !encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      correlacion?: string;
      correo?: string;
      exp?: number;
    };
    if (!parsed?.correlacion || !parsed?.exp || parsed.exp < (opts?.nowMs ?? Date.now())) {
      return null;
    }
    return {
      correlacion: String(parsed.correlacion).trim(),
      ...(parsed.correo ? { correo: String(parsed.correo).trim().toLowerCase() } : {})
    };
  } catch {
    return null;
  }
}

export async function consultarKycHabilitadoSentinel(
  opts?: SentinelKycOptions
): Promise<{ ok: true; habilitado: boolean } | { ok: false; status: number; error: string }> {
  const { sentinelUrl, integracionKey, fetcher } = resolveSentinelKycConfig(opts);
  if (!integracionKey) {
    return { ok: false, status: 503, error: 'Integración KYC no configurada.' };
  }

  try {
    const res = await fetcher(`${sentinelUrl}/api/integracion/kyc/config`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${integracionKey}`,
        Accept: 'application/json'
      }
    });
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: res.status || 502,
        error: data?.error || `Error consultando configuración KYC (HTTP ${res.status})`
      };
    }
    return { ok: true, habilitado: Boolean(data.habilitado) };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      error: err?.message || 'No se pudo consultar la configuración de KYC en Sentinel.'
    };
  }
}

export async function resolverPasoPostConfirmacionCorreo(
  input: {
    authUserId: string;
    correo?: string | null;
    nombre?: string | null;
    telefono?: string | null;
    portalOrigin: string;
  },
  opts?: SentinelKycOptions
): Promise<PasoPostConfirmacionResult> {
  const cfg = await consultarKycHabilitadoSentinel(opts);
  if (!cfg.ok) {
    return { ok: false, status: cfg.status, error: cfg.error };
  }

  if (!cfg.habilitado) {
    return { ok: true, modo: 'alta_directa' };
  }

  const { sentinelUrl, integracionKey, fetcher } = resolveSentinelKycConfig(opts);
  const origin = String(input.portalOrigin || process.env.PUBLIC_PORTAL_URL || 'https://portal.telvy.net')
    .trim()
    .replace(/\/+$/, '');
  const refToken = firmarTokenKycRef(
    {
      correlacion: input.authUserId,
      ...(input.correo ? { correo: input.correo } : {})
    },
    { secret: integracionKey }
  );
  if (!refToken) {
    return {
      ok: false,
      status: 503,
      error: 'No se pudo preparar la verificación de identidad.'
    };
  }
  const callback = `${origin}/verificacion-identidad?ref=${encodeURIComponent(refToken)}`;

  try {
    const res = await fetcher(`${sentinelUrl}/api/integracion/kyc/sesion`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${integracionKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        correlacion: input.authUserId,
        callback,
        auth_user_id: input.authUserId,
        ...(input.correo ? { correo: input.correo } : {}),
        ...(input.nombre ? { nombre: input.nombre } : {}),
        ...(input.telefono ? { telefono: input.telefono } : {})
      })
    });
    const data = (await res.json().catch(() => null)) as any;

    if (res.status === 409 && data?.codigo === 'kyc_deshabilitado') {
      return { ok: true, modo: 'alta_directa' };
    }

    if (!res.ok || !data?.ok || !data?.url || !data?.session_id) {
      return {
        ok: false,
        status: res.status || 502,
        error: data?.error || 'No se pudo iniciar la verificación de identidad.'
      };
    }

    return {
      ok: true,
      modo: 'kyc_requerido',
      kycUrl: String(data.url),
      sessionId: String(data.session_id)
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      error: err?.message || 'Error iniciando la verificación de identidad.'
    };
  }
}

export async function consultarEstadoKycSentinel(
  params: { correlacion?: string; sessionId?: string },
  opts?: SentinelKycOptions
): Promise<
  | { ok: true; estado: string; aprobadoAt: string | null }
  | { ok: false; status: number; error: string }
> {
  const { sentinelUrl, integracionKey, fetcher } = resolveSentinelKycConfig(opts);
  if (!integracionKey) {
    return { ok: false, status: 503, error: 'Integración KYC no configurada.' };
  }
  const qs = new URLSearchParams();
  if (params.correlacion) qs.set('correlacion', params.correlacion);
  if (params.sessionId) qs.set('session_id', params.sessionId);

  try {
    const res = await fetcher(`${sentinelUrl}/api/integracion/kyc/estado?${qs.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${integracionKey}`,
        Accept: 'application/json'
      }
    });
    const data = (await res.json().catch(() => null)) as any;
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: res.status || 404,
        error: data?.error || 'No se encontró el estado de tu verificación.'
      };
    }
    return {
      ok: true,
      estado: String(data.estado || 'pendiente'),
      aprobadoAt: data.aprobado_at ? String(data.aprobado_at) : null
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      error: err?.message || 'No se pudo consultar el estado de la verificación.'
    };
  }
}
