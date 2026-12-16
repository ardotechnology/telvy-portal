// Fuente única de características de los planes publicados en el home y el onboarding.
// Textos exactos del home con los dos errores de plural corregidos (sin características inventadas).

export interface PlanFeatureItem {
  text: string;
  html?: string;
}

export type CuratedPlanSlug = 'solo-100' | 'team-500' | 'tbx';

export const PLANES_FEATURES: Record<CuratedPlanSlug, readonly PlanFeatureItem[]> = {
  'solo-100': [
    { text: '1 Número Virtual DID Nacional incluido' },
    {
      text: '1 Extensión SIP de alta fidelidad',
      html: '<strong>1 Extensión SIP de alta fidelidad</strong>'
    },
    {
      text: '100 minutos para llamadas salientes',
      html: '<strong>100 minutos</strong> para llamadas salientes'
    },
    {
      text: '2 Llamadas simultáneas',
      html: '<strong>2 Llamadas simultáneas</strong>'
    },
    { text: 'Registro detallado de llamadas (CDR en vivo)' },
    { text: 'App Softphone para iOS, Android y PC' }
  ],
  'team-500': [
    { text: '1 Número Virtual DID Nacional incluido' },
    {
      text: '5 Extensiones SIP de alta fidelidad',
      html: '<strong>5 Extensiones SIP de alta fidelidad</strong>'
    },
    {
      text: '500 minutos para llamadas salientes',
      html: '<strong>500 minutos</strong> para llamadas salientes'
    },
    {
      text: '3 Llamadas simultáneas',
      html: '<strong>3 Llamadas simultáneas</strong>'
    },
    { text: 'Registro detallado de llamadas (CDR en vivo)' },
    { text: 'App Softphone para iOS, Android y PC' }
  ],
  tbx: [
    { text: '1 Número Virtual DID Nacional incluido' },
    {
      text: '10 Extensiones SIP dedicadas',
      html: '<strong>10 Extensiones SIP dedicadas</strong>'
    },
    {
      text: '4 Llamadas simultáneas de alta disponibilidad',
      html: '<strong>4 Llamadas simultáneas</strong> de alta disponibilidad'
    },
    { text: 'Menús IVR avanzados multinivel e interactivos' },
    { text: 'Enrutamiento inteligente por habilidades / agentes' },
    { text: 'Registro detallado de llamadas (CDR en vivo)' },
    { text: 'App Softphone para iOS, Android y PC' },
    { text: 'Buzón de voz a email' }
  ]
};

const CHECK_ICON_SVG = `<svg class="feature-check-icon" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" /></svg>`;

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPlanFeatures(slug: string | null | undefined): readonly PlanFeatureItem[] {
  const key = String(slug || '').trim().toLowerCase() as CuratedPlanSlug;
  return PLANES_FEATURES[key] || [];
}

export function renderPlanFeaturesListHtml(slug: string | null | undefined): string {
  const items = getPlanFeatures(slug);
  if (items.length === 0) return '';
  const lis = items
    .map((item) => `<li>${CHECK_ICON_SVG}<span>${item.html ?? escapeHtml(item.text)}</span></li>`)
    .join('');
  return `<ul class="pricing-features-list">${lis}</ul>`;
}
