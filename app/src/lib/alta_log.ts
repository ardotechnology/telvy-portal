/**
 * Ayudante único de registro para las rutas públicas del alta en telvy-portal.
 *
 * Formato: UNA línea plana por evento con campos fijos para filtrar con grep:
 *   [portal-alta] ts=<ISO> ruta=<ruta> resultado=<res> status=<http> correo=<email|-> motor_status=<http|-> motivo=<texto|->
 *
 * Reglas:
 * - Sin saltos de línea ni objetos anidados.
 * - NUNCA registra tokens (ficha_token, token_hash, access_token, ref KYC),
 *   cabeceras de autorización, secretos, datos de identificación ni contenido de documentos.
 * - El correo SÍ se registra como única llave para rastrear un alta concreta.
 * - Un fallo al escribir el registro NUNCA puede tumbar ni alterar la respuesta de la ruta.
 */

export type RutaAltaPublica =
  | '/api/publico/alta/confirmar'
  | '/api/publico/alta/reenviar'
  | '/api/publico/alta/ficha-pago'
  | '/api/publico/alta/pagar';

export type ResultadoAltaLog =
  | 'ok'
  | 'error'
  | 'esperando'
  | 'kyc_requerido'
  | 'cuerpo_ilegible';

export interface AltaLogEvento {
  ruta: RutaAltaPublica;
  resultado: ResultadoAltaLog;
  status: number;
  correo?: string | null;
  motorStatus?: number | null;
  motivo?: string | null;
}

export type AltaLogWriter = (linea: string) => void;

let customWriter: AltaLogWriter | null = null;

/**
 * Permite inyectar un escritor en pruebas (o restaurar el default pasando null).
 */
export function setAltaLogWriter(writer: AltaLogWriter | null): void {
  customWriter = writer;
}

function sanitizarTextoPlano(valor: string, maxLen: number): string {
  let limpio = valor
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Defensa en profundidad: redactar cualquier rastro de token o cabecera Authorization en mensajes upstream
  limpio = limpio
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
    .replace(/Authorization\s*:\s*[^,;\s]+(?:\s+[^,;\s]+)?/gi, 'Authorization:[redacted]')
    .replace(/(ficha_token|token_hash|access_token|refresh_token|api[_-]?key|x-internal-key|x-sentinel-key|ref)\s*[:=]\s*[^\s&;,]+/gi, '$1=[redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted]')
    .replace(/\b[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{24,}\b/g, '[redacted]');

  if (limpio.length > maxLen) {
    limpio = `${limpio.slice(0, maxLen - 3)}...`;
  }
  return limpio;
}

function sanitizarCorreo(correo: string | null | undefined): string {
  if (!correo || typeof correo !== 'string') return '-';
  const c = correo.replace(/[\r\n\t\s]+/g, '').trim().toLowerCase();
  if (!c || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return '-';
  return c;
}

export function formatearLineaAltaLog(
  evento: AltaLogEvento,
  nowIso: string = new Date().toISOString()
): string {
  const ts = sanitizarTextoPlano(nowIso, 40) || '-';
  const ruta = evento.ruta;
  const resultado = evento.resultado;
  const status = Number.isFinite(evento.status) ? String(Math.trunc(evento.status)) : '-';
  const correo = sanitizarCorreo(evento.correo);
  const motorStatus =
    typeof evento.motorStatus === 'number' && Number.isFinite(evento.motorStatus)
      ? String(Math.trunc(evento.motorStatus))
      : '-';
  const motivo =
    typeof evento.motivo === 'string' && evento.motivo.trim()
      ? sanitizarTextoPlano(evento.motivo, 240)
      : '-';

  return `[portal-alta] ts=${ts} ruta=${ruta} resultado=${resultado} status=${status} correo=${correo} motor_status=${motorStatus} motivo=${motivo}`;
}

export function registrarEventoAlta(evento: AltaLogEvento): void {
  try {
    const linea = formatearLineaAltaLog(evento);
    if (customWriter) {
      customWriter(linea);
      return;
    }
    if (evento.resultado === 'error' || evento.resultado === 'cuerpo_ilegible') {
      console.error(linea);
    } else {
      console.log(linea);
    }
  } catch {
    // Nunca tumbar ni alterar la respuesta de la ruta si falla el registro
  }
}
