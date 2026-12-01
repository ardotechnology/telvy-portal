import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { defineMiddleware } from 'astro:middleware';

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

export const onRequest = defineMiddleware(async (context, next) => {
  const pathname = context.url.pathname;

  // Nunca instanciar Supabase ni llamar a getUser()/refresco en assets estáticos:
  // evita refrescos concurrentes del mismo refresh token en paralelo al cargar/recargar páginas.
  if (esRutaAssetEstatico(pathname)) {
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

  // Rutas públicas que no requieren autenticación
  const isPublicRoute =
    pathname === '/login' ||
    pathname === '/recuperar' ||
    pathname === '/restablecer' ||
    pathname === '/cuenta-no-vinculada' ||
    pathname === '/paquetes' ||
    pathname === '/alta-confirmada' ||
    pathname === '/verificacion-identidad' ||
    pathname.startsWith('/api/publico/') ||
    pathname.startsWith('/api/interno/') ||
    pathname.startsWith('/_astro') ||
    pathname.startsWith('/api/auth') ||
    pathname === '/favicon.ico';

  // AM3: las rutas de API públicas, internas server-to-server y /alta-confirmada nunca cargan ni operan sobre una sesión ajena
  if (
    pathname.startsWith('/api/publico/') ||
    pathname.startsWith('/api/interno/') ||
    pathname === '/alta-confirmada' ||
    pathname === '/verificacion-identidad'
  ) {
    context.locals.user = null;
    context.locals.portalCuenta = null;
    return next();
  }

  // Validar sesión con Supabase Auth
  const {
    data: { user }
  } = await context.locals.supabase.auth.getUser();

  context.locals.user = user ?? null;
  context.locals.portalCuenta = null;

  // 1. Sin sesión en ruta protegida -> redirigir a /login
  if (!user) {
    if (!isPublicRoute) {
      return context.redirect('/login');
    }
    return next();
  }

  // 2. Con sesión en /login -> redirigir a /
  if (pathname === '/login') {
    return context.redirect('/');
  }

  // 3. Buscar vinculación en portal_cuenta_usuario para este auth_user_id
  const { data: cuenta } = await context.locals.supabase
    .from('portal_cuenta_usuario')
    .select('cliente, email, estado')
    .eq('auth_user_id', user.id)
    .single();

  context.locals.portalCuenta = cuenta ?? null;

  // 4. Si tiene sesión pero no está vinculado o estado != 'activa' -> /cuenta-no-vinculada
  if (!isPublicRoute && pathname !== '/cuenta-no-vinculada') {
    if (!cuenta || cuenta.estado !== 'activa') {
      return context.redirect('/cuenta-no-vinculada');
    }
  }

  return next();
});

