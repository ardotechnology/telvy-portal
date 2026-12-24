import crypto from 'node:crypto';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { defineMiddleware } from 'astro:middleware';
import {
  PORTAL_CLIENTE_ACTIVO_COOKIE,
  resolverCuentaActivaPortal
} from './lib/portal_cuenta_activa';

function validarClaveIntegracionInterna(authorizationHeader: string | null): boolean {
  const expected = (process.env.SENTINEL_INTEGRACION_KEY || '').trim();
  if (!expected || !authorizationHeader) return false;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = match[1].trim();
  if (!provided) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function esRutaAssetEstatico(pathname: string): boolean {
  if (
    pathname.startsWith('/_astro/') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml'
  ) {
    return true;
  }
  return /\.(?:js|mjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot)$/i.test(pathname);
}

const TELEFONIA_CITY_ALIASES: Record<string, string> = {
  lapaz: 'la-paz',
  juarez: 'ciudad-juarez',
  'guadalupe-victoria-durango': 'guadalupe-victoria',
  sma: 'san-miguel-de-allende',
  vallarta: 'puerto-vallarta',
  loscabos: 'los-cabos'
};

export const onRequest = defineMiddleware(async (context, next) => {
  const pathname = context.url.pathname;
  const hostname = context.url.hostname.toLowerCase();
  const isLocalLoopback = hostname === '127.0.0.1' || hostname === 'localhost';
  const isPortalHost =
    hostname === 'portal.telvy.net' ||
    (isLocalLoopback && process.env.PORTAL_TEST_FORCE_PORTAL_HOST === '1');
  const fromRootRewrite = Boolean((context.locals as Record<string, unknown>).__fromRootRewrite);

  // Home de marketing: servida en / mediante context.rewrite('/inicio/') cuando el dominio NO es portal.telvy.net.
  // El panel del cliente en index.astro no se toca y sigue sirviendo portal.telvy.net/.
  if (pathname === '/' && !isPortalHost) {
    (context.locals as Record<string, unknown>).__fromRootRewrite = true;
    return context.rewrite('/inicio/');
  }

  // Evitar URL duplicada: una petición directa a /inicio/ redirige 301 a /
  if ((pathname === '/inicio' || pathname === '/inicio/') && !fromRootRewrite) {
    return new Response(null, {
      status: 301,
      headers: { Location: '/' }
    });
  }

  // 6 alias heredados de telefonia/index.php (líneas 26-33): 301 permanente con y sin barra final
  const telefoniaAliasMatch = pathname.match(/^\/telefonia\/([a-z0-9-]+)\/?$/i);
  if (telefoniaAliasMatch) {
    const aliasTarget = TELEFONIA_CITY_ALIASES[telefoniaAliasMatch[1].toLowerCase()];
    if (aliasTarget) {
      return new Response(null, {
        status: 301,
        headers: { Location: `/telefonia/${aliasTarget}/` }
      });
    }
  }

  // Nunca instanciar Supabase ni llamar a getUser()/refresco en assets estáticos
  // ni en páginas públicas de marketing (Fases 1, 2, 3 y Bloque 2 de servicios):
  const isPublicMarketingRoute =
    pathname === '/cobertura' ||
    pathname === '/cobertura/' ||
    pathname.startsWith('/cobertura-mapa/') ||
    pathname === '/conmutador' ||
    pathname === '/conmutador/' ||
    pathname === '/casos-de-estudio' ||
    pathname === '/casos-de-estudio/' ||
    pathname.startsWith('/casos-de-estudio/') ||
    pathname === '/blog' ||
    pathname === '/blog/' ||
    pathname.startsWith('/blog/') ||
    pathname === '/centralita-virtual' ||
    pathname === '/centralita-virtual/' ||
    pathname === '/pbx-en-la-nube' ||
    pathname === '/pbx-en-la-nube/' ||
    pathname === '/servidor-en-la-nube' ||
    pathname === '/servidor-en-la-nube/' ||
    pathname === '/comunicaciones-unificadas' ||
    pathname === '/comunicaciones-unificadas/' ||
    pathname === '/numeros-virtuales' ||
    pathname === '/numeros-virtuales/' ||
    pathname === '/troncal-sip' ||
    pathname === '/troncal-sip/' ||
    pathname === '/conectividad-global' ||
    pathname === '/conectividad-global/' ||
    pathname === '/telefonia' ||
    pathname.startsWith('/telefonia/') ||
    pathname === '/aviso-de-privacidad' ||
    pathname === '/aviso-de-privacidad/' ||
    pathname === '/tyc' ||
    pathname === '/tyc/' ||
    pathname === '/politica-de-uso-justo' ||
    pathname === '/politica-de-uso-justo/' ||
    pathname === '/colaboracion-con-la-justicia' ||
    pathname === '/colaboracion-con-la-justicia/' ||
    pathname === '/responsabilidad-social' ||
    pathname === '/responsabilidad-social/' ||
    pathname === '/soporte-tecnico' ||
    pathname === '/soporte-tecnico/' ||
    pathname === '/nosotros' ||
    pathname === '/nosotros/' ||
    pathname === '/contacto' ||
    pathname === '/contacto/' ||
    pathname === '/sitemap' ||
    pathname === '/sitemap/' ||
    pathname === '/hazte-partner' ||
    pathname === '/hazte-partner/' ||
    pathname === '/soluciones-pyme' ||
    pathname === '/soluciones-pyme/' ||
    pathname === '/gpd' ||
    pathname === '/gpd/' ||
    pathname === '/punto180' ||
    pathname === '/punto180/' ||
    pathname === '/sap-office' ||
    pathname === '/sap-office/' ||
    pathname === '/linkwork' ||
    pathname === '/linkwork/' ||
    pathname === '/centros' ||
    pathname === '/centros/' ||
    pathname === '/inicio' ||
    pathname === '/inicio/';

  if (pathname === '/api/health' || esRutaAssetEstatico(pathname) || isPublicMarketingRoute) {
    return next();
  }

  const cookieHeader = context.request.headers.get('Cookie') ?? '';

  const supabaseUrl = process.env.SUPABASE_URL || 'https://mottolvjcmvvcohrvroe.supabase.co';
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY || '';

  // Instanciar cliente Supabase SSR con almacenamiento en cookies del servidor
  context.locals.supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(cookieHeader);
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          context.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/'
          });
        });
      }
    }
  });

  // #44: /api/interno/* NO es ruta pública — guardia explícita por SENTINEL_INTEGRACION_KEY (defensa en profundidad)
  if (pathname.startsWith('/api/interno/')) {
    if (!validarClaveIntegracionInterna(context.request.headers.get('Authorization'))) {
      return new Response(
        JSON.stringify({ ok: false, error: 'No autorizado' }),
        { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }
    context.locals.user = null;
    context.locals.portalCuenta = null;
    context.locals.portalCuentas = [];
    return next();
  }

  // Rutas protegidas del área de cliente (explícitas: lo que no existe devuelve 404 natural)
  const isRutaProtegidaDelPortal =
    pathname === '/' ||
    pathname === '/cuenta' ||
    pathname.startsWith('/cuenta/') ||
    pathname.startsWith('/api/cuenta/');

  // AM3: las rutas de API públicas y /alta-confirmada nunca cargan ni operan sobre una sesión ajena
  if (
    pathname.startsWith('/api/publico/') ||
    pathname === '/alta-confirmada' ||
    pathname === '/verificacion-identidad'
  ) {
    context.locals.user = null;
    context.locals.portalCuenta = null;
    context.locals.portalCuentas = [];
    return next();
  }

  // Validar sesión con Supabase Auth
  const {
    data: { user }
  } = await context.locals.supabase.auth.getUser();

  context.locals.user = user ?? null;
  context.locals.portalCuenta = null;
  context.locals.portalCuentas = [];

  // 1. Sin sesión en ruta protegida del portal -> redirigir a /login; lo que no existe -> 404 natural
  if (!user) {
    if (isRutaProtegidaDelPortal) {
      return context.redirect('/login');
    }
    return next();
  }

  // 2. Con sesión en /login -> redirigir a /
  if (pathname === '/login') {
    return context.redirect('/');
  }

  // 3. Traer TODAS las cuentas vinculadas a este auth_user_id (relación muchos-a-muchos)
  //    y resolver la cuenta activa mediante cookie persistente `telvy_portal_cliente` o default determinista.
  const { data: cuentasRaw } = await context.locals.supabase
    .from('portal_cuenta_usuario')
    .select('cliente, email, estado')
    .eq('auth_user_id', user.id)
    .order('cliente', { ascending: true });

  const cookieCliente = context.cookies.get(PORTAL_CLIENTE_ACTIVO_COOKIE)?.value ?? null;
  const { cuentasActivas, cuentaActiva } = resolverCuentaActivaPortal(cuentasRaw, cookieCliente);

  context.locals.portalCuentas = cuentasActivas;
  context.locals.portalCuenta = cuentaActiva;

  // 4. Si tiene sesión pero no tiene ninguna cuenta activa vinculada -> /cuenta-no-vinculada
  if (isRutaProtegidaDelPortal) {
    if (!cuentaActiva) {
      return context.redirect('/cuenta-no-vinculada');
    }
  }

  return next();
});

