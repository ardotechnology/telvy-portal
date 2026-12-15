export const SITE_ORIGIN = 'https://telvy.net';
export const DEFAULT_OG_IMAGE = 'https://telvy.net/images/banner.jpg';

export interface SeoInput {
  title: string;
  description: string;
  pathname: string;
  keywords?: string;
  canonical?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export interface ResolvedSeo {
  title: string;
  description: string;
  keywords?: string;
  canonical: string;
  og: {
    type: string;
    locale: string;
    siteName: string;
    url: string;
    title: string;
    description: string;
    image: string;
  };
  twitter: {
    card: string;
    url: string;
    title: string;
    description: string;
    image: string;
  };
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

/**
 * Normaliza una ruta o URL canónica asegurando barra final (replica includes/SeoHelper.php e includes/header.php).
 */
export function buildCanonicalUrl(pathnameOrUrl: string, origin: string = SITE_ORIGIN): string {
  const raw = String(pathnameOrUrl || '/').trim();
  const baseOrigin = origin.replace(/\/+$/, '');

  if (/^https?:\/\//i.test(raw)) {
    const u = new URL(raw);
    const hasFileExt = /\.[a-z0-9]+$/i.test(u.pathname);
    if (!hasFileExt && !u.pathname.endsWith('/')) {
      u.pathname = `${u.pathname}/`;
    }
    return `${u.origin}${u.pathname}`;
  }

  let cleanPath = raw.split('?')[0].split('#')[0];
  if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;
  const hasFileExt = /\.[a-z0-9]+$/i.test(cleanPath);
  if (!hasFileExt && !cleanPath.endsWith('/')) {
    cleanPath = `${cleanPath}/`;
  }
  return `${baseOrigin}${cleanPath}`;
}

export function resolveSeoMeta(input: SeoInput): ResolvedSeo {
  const canonical = buildCanonicalUrl(input.canonical || input.pathname);
  const ogTitle = input.ogTitle || input.title;
  const ogDescription = input.ogDescription || input.description;
  const ogImage = input.ogImage || DEFAULT_OG_IMAGE;

  return {
    title: input.title,
    description: input.description,
    keywords: input.keywords,
    canonical,
    og: {
      type: input.ogType || 'website',
      locale: 'es_MX',
      siteName: 'Telvy',
      url: canonical,
      title: ogTitle,
      description: ogDescription,
      image: ogImage
    },
    twitter: {
      card: 'summary_large_image',
      url: canonical,
      title: ogTitle,
      description: ogDescription,
      image: ogImage
    },
    jsonLd: input.jsonLd
  };
}
