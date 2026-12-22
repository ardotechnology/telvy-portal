export type EstadoLineaPortal = 'activa' | 'desactivada' | 'error';

export interface DidLineaItem {
  reservado?: boolean;
  estado_inventario?: string;
  retenido_por_baja?: boolean;
  tiene_destino?: unknown;
  timbra_en?: unknown;
}

export interface ServiciosLineaInput {
  errorConexionServicios: boolean;
  extensiones: unknown[];
  troncales: unknown[];
  dids: DidLineaItem[];
}

export function filtrarDidsActivos<T extends DidLineaItem>(dids: T[]): T[] {
  return (dids || []).filter(
    (d) => !d.reservado && d.estado_inventario !== 'reservado' && Boolean(d.tiene_destino || d.timbra_en)
  );
}

/**
 * Regla única de derivación del estado de línea del portal.
 * - errorConexionServicios -> 'error'
 * - sin extensiones, troncales ni DIDs activos (un DID reservado NO es servicio activo) -> 'desactivada'
 * - en otro caso -> 'activa'
 * El saldo NO interviene en la decisión.
 */
export function derivarEstadoLinea(input: ServiciosLineaInput): {
  estadoLinea: EstadoLineaPortal;
  sinServiciosActivos: boolean;
  didsActivos: DidLineaItem[];
} {
  const didsActivos = filtrarDidsActivos(input.dids);
  const sinServiciosActivos =
    !input.errorConexionServicios &&
    input.extensiones.length === 0 &&
    input.troncales.length === 0 &&
    didsActivos.length === 0;

  const estadoLinea: EstadoLineaPortal = input.errorConexionServicios
    ? 'error'
    : sinServiciosActivos
      ? 'desactivada'
      : 'activa';

  return {
    estadoLinea,
    sinServiciosActivos,
    didsActivos,
  };
}

export async function consultarEstadoLineaPortal(
  clienteId: string,
  deps: { fetchFn?: typeof fetch; gateUrl?: string; internalKey?: string } = {}
): Promise<EstadoLineaPortal> {
  const cliente = String(clienteId || '').trim();
  if (!cliente) return 'error';

  const fetchFn = deps.fetchFn || fetch;
  const gateUrl = deps.gateUrl || process.env.TELVY_GATE_URL || 'http://host.docker.internal:4100';
  const internalKey = deps.internalKey ?? (process.env.CLIENT_API_INTERNAL_KEY || '');

  const headers = {
    'X-Internal-Key': internalKey,
    'X-Authenticated-Client': cliente,
  };

  let conexionFallida = false;
  let errorSaldo = false;
  let errorExt = false;
  let errorTronk = false;
  let errorDids = false;

  let extensiones: unknown[] = [];
  let troncales: unknown[] = [];
  let dids: DidLineaItem[] = [];

  try {
    const [resSaldo, resExt, resTronk, resDids] = await Promise.all([
      fetchFn(`${gateUrl}/v1/cliente/saldo`, { headers })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
        .catch(() => {
          conexionFallida = true;
          return { ok: false, data: {} };
        }),
      fetchFn(`${gateUrl}/v1/cliente/extensiones`, { headers })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
        .catch(() => {
          conexionFallida = true;
          return { ok: false, data: {} };
        }),
      fetchFn(`${gateUrl}/v1/cliente/troncales`, { headers })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
        .catch(() => {
          conexionFallida = true;
          return { ok: false, data: {} };
        }),
      fetchFn(`${gateUrl}/v1/cliente/dids`, { headers })
        .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
        .catch(() => {
          conexionFallida = true;
          return { ok: false, data: {} };
        }),
    ]);

    if (!(resSaldo.ok && resSaldo.data?.ok)) errorSaldo = true;

    if (resExt.ok && resExt.data?.ok) {
      extensiones = resExt.data.extensiones || [];
    } else {
      errorExt = true;
    }

    if (resTronk.ok && resTronk.data?.ok) {
      troncales = resTronk.data.troncales || [];
    } else {
      errorTronk = true;
    }

    if (resDids.ok && resDids.data?.ok) {
      const rawDids = resDids.data.dids || [];
      dids = rawDids.filter(
        (d: DidLineaItem) =>
          d.estado_inventario === 'asignado' ||
          d.estado_inventario === 'reservado' ||
          d.retenido_por_baja
      );
    } else {
      errorDids = true;
    }
  } catch {
    conexionFallida = true;
  }

  const errorConexionServicios =
    conexionFallida || errorSaldo || errorExt || errorTronk || errorDids;

  return derivarEstadoLinea({
    errorConexionServicios,
    extensiones,
    troncales,
    dids,
  }).estadoLinea;
}
