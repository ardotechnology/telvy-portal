export const PORTAL_CLIENTE_ACTIVO_COOKIE = 'telvy_portal_cliente';

export interface PortalCuentaResumen {
  cliente: string;
  email: string;
  estado: string;
}

/**
 * Resuelve de forma determinista la cuenta activa de un usuario del portal.
 * - Ordena siempre las cuentas activas por `cliente` (comparación numérica/alfabética)
 *   para no depender nunca del orden en que Postgres devuelva las filas.
 * - Si viene un `clientePreferido` (cookie `telvy_portal_cliente`) que pertenece a las
 *   cuentas activas de este usuario, activa esa cuenta.
 * - Si no hay preferencia válida, elige la primera cuenta activa ordenada (determinista).
 */
export function resolverCuentaActivaPortal(
  cuentasRaw: PortalCuentaResumen[] | null | undefined,
  clientePreferido?: string | null
): {
  cuentasActivas: PortalCuentaResumen[];
  cuentaActiva: PortalCuentaResumen | null;
} {
  const lista = Array.isArray(cuentasRaw) ? cuentasRaw : [];
  const cuentasActivas = lista
    .filter((c) => c && String(c.cliente || '').trim() && c.estado === 'activa')
    .map((c) => ({
      cliente: String(c.cliente).trim(),
      email: String(c.email || '').trim().toLowerCase(),
      estado: String(c.estado).trim()
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, 'es', { numeric: true }));

  if (cuentasActivas.length === 0) {
    return { cuentasActivas: [], cuentaActiva: null };
  }

  const pref = String(clientePreferido || '').trim();
  if (pref) {
    const elegida = cuentasActivas.find((c) => c.cliente === pref);
    if (elegida) {
      return { cuentasActivas, cuentaActiva: elegida };
    }
  }

  return { cuentasActivas, cuentaActiva: cuentasActivas[0] };
}
