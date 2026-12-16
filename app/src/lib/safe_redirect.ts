/**
 * Valida que una URL de redirección post-login sea estrictamente una ruta relativa del propio sitio.
 * Rechaza URLs absolutas, protocol-relative (//), backslashes (/\), esquemas y saltos de línea.
 */
export function sanitizeLoginRedirect(raw: string | null | undefined): string {
  const val = String(raw || '').trim();
  if (
    !val ||
    !val.startsWith('/') ||
    val.startsWith('//') ||
    val.startsWith('/\\') ||
    val.includes('://') ||
    /[\r\n]/.test(val)
  ) {
    return '/';
  }
  return val;
}
