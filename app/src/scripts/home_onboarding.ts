/**
 * Lógica del buscador del hero y flujo de onboarding en 4 pasos (HOME-B).
 * Portada y depurada desde telvy/js/main.js con look Vetric puro.
 */
import { getPlanFeatures, renderPlanFeaturesListHtml } from '../data/planes_features.ts';

export interface CityLada {
  city: string;
  lada: string;
  state: string;
}

export interface CatalogPackage {
  slug: string;
  nombre: string;
  descripcion?: string | null;
  precio: number;
  moneda?: string | null;
  periodicidad?: string | null;
  dids_incluidos?: number | null;
  extensiones_incluidas?: number | null;
  llamadas_simultaneas?: number | null;
  canales_carrier?: number | null;
  usos_compatibles?: string[];
}

export interface AltaFormFields {
  planSlug: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  rfc: string;
  razonSocial: string;
  regimenFiscal: string;
  cp: string;
  correoFactura: string;
  termsAccepted: boolean;
}

export const MEXICAN_CITIES_LADAS: CityLada[] = [
  { city: 'Acapulco', lada: '744', state: 'Guerrero' },
  { city: 'Agua Prieta', lada: '633', state: 'Sonora' },
  { city: 'Aguascalientes', lada: '449', state: 'Aguascalientes' },
  { city: 'Altamirano', lada: '767', state: 'Guerrero' },
  { city: 'Alvarado', lada: '297', state: 'Veracruz' },
  { city: 'Atlajomulco', lada: '712', state: 'Estado de México' },
  { city: 'Atlixco', lada: '244', state: 'Puebla' },
  { city: 'Cabo San Lucas', lada: '624', state: 'Baja California Sur' },
  { city: 'Campeche', lada: '981', state: 'Campeche' },
  { city: 'Cancún', lada: '998', state: 'Quintana Roo' },
  { city: 'Cárdenas', lada: '937', state: 'Tabasco' },
  { city: 'Celaya', lada: '461', state: 'Guanajuato' },
  { city: 'Chapala', lada: '376', state: 'Jalisco' },
  { city: 'Chetumal', lada: '983', state: 'Quintana Roo' },
  { city: 'Chihuahua', lada: '614', state: 'Chihuahua' },
  { city: 'Chilpancingo', lada: '747', state: 'Guerrero' },
  { city: 'Ciudad de México', lada: '55', state: 'Ciudad de México' },
  { city: 'Ciudad Valles', lada: '481', state: 'San Luis Potosí' },
  { city: 'Ciudad Victoria', lada: '834', state: 'Tamaulipas' },
  { city: 'Colima', lada: '312', state: 'Colima' },
  { city: 'Cozumel', lada: '987', state: 'Quintana Roo' },
  { city: 'Cuauhtémoc', lada: '625', state: 'Chihuahua' },
  { city: 'Cuautla', lada: '735', state: 'Morelos' },
  { city: 'Cuernavaca', lada: '777', state: 'Morelos' },
  { city: 'Culiacán', lada: '667', state: 'Sinaloa' },
  { city: 'Dolores Hidalgo', lada: '418', state: 'Guanajuato' },
  { city: 'Ensenada', lada: '646', state: 'Baja California' },
  { city: 'Ezequiel Montes', lada: '441', state: 'Querétaro' },
  { city: 'Guadalajara', lada: '33', state: 'Jalisco' },
  { city: 'Guadalupe Victoria', lada: '639', state: 'Chihuahua' },
  { city: 'Guanajuato', lada: '473', state: 'Guanajuato' },
  { city: 'Guasave', lada: '687', state: 'Sinaloa' },
  { city: 'Guaymas', lada: '622', state: 'Sonora' },
  { city: 'Hermosillo', lada: '662', state: 'Sonora' },
  { city: 'Huatulco', lada: '958', state: 'Oaxaca' },
  { city: 'Iguala', lada: '733', state: 'Guerrero' },
  { city: 'Irapuato', lada: '462', state: 'Guanajuato' },
  { city: 'Jiménez', lada: '629', state: 'Chihuahua' },
  { city: 'Juárez', lada: '656', state: 'Chihuahua' },
  { city: 'La Paz', lada: '612', state: 'Baja California Sur' },
  { city: 'Lázaro Cárdenas', lada: '753', state: 'Michoacán' },
  { city: 'León', lada: '477', state: 'Guanajuato' },
  { city: 'Loreto', lada: '613', state: 'Baja California Sur' },
  { city: 'Manzanillo', lada: '314', state: 'Colima' },
  { city: 'Matamoros', lada: '868', state: 'Tamaulipas' },
  { city: 'Mazatlán', lada: '669', state: 'Sinaloa' },
  { city: 'Mérida', lada: '999', state: 'Yucatán' },
  { city: 'Mexicali', lada: '686', state: 'Baja California' },
  { city: 'Los Mochis', lada: '668', state: 'Sinaloa' },
  { city: 'Monclova', lada: '866', state: 'Coahuila' },
  { city: 'Monterrey', lada: '81', state: 'Nuevo León' },
  { city: 'Morelia', lada: '443', state: 'Michoacán' },
  { city: 'Nogales', lada: '631', state: 'Sonora' },
  { city: 'Nuevo Laredo', lada: '867', state: 'Tamaulipas' },
  { city: 'Oaxaca', lada: '951', state: 'Oaxaca' },
  { city: 'Orizaba', lada: '272', state: 'Veracruz' },
  { city: 'Pachuca', lada: '771', state: 'Hidalgo' },
  { city: 'Parral', lada: '627', state: 'Chihuahua' },
  { city: 'Pedro Escobedo', lada: '448', state: 'Querétaro' },
  { city: 'Piedras Negras', lada: '878', state: 'Coahuila' },
  { city: 'Pisté', lada: '985', state: 'Yucatán' },
  { city: 'Playa del Carmen', lada: '984', state: 'Quintana Roo' },
  { city: 'Poza Rica', lada: '782', state: 'Veracruz' },
  { city: 'Puebla', lada: '220', state: 'Puebla' },
  { city: 'Puerto Escondido', lada: '954', state: 'Oaxaca' },
  { city: 'Puerto Vallarta', lada: '322', state: 'Jalisco' },
  { city: 'Querétaro', lada: '442', state: 'Querétaro' },
  { city: 'Río Bravo', lada: '899', state: 'Tamaulipas' },
  { city: 'Salamanca', lada: '464', state: 'Guanajuato' },
  { city: 'Saltillo', lada: '844', state: 'Coahuila' },
  { city: 'San Juan del Río', lada: '427', state: 'Querétaro' },
  { city: 'San Luis Potosí', lada: '444', state: 'San Luis Potosí' },
  { city: 'San Miguel de Allende', lada: '415', state: 'Guanajuato' },
  { city: 'Santa Rosalía', lada: '615', state: 'Baja California Sur' },
  { city: 'Silao', lada: '472', state: 'Guanajuato' },
  { city: 'Tampico', lada: '833', state: 'Tamaulipas' },
  { city: 'Tapachula', lada: '962', state: 'Chiapas' },
  { city: 'Tepeji', lada: '773', state: 'Hidalgo' },
  { city: 'Tepic', lada: '311', state: 'Nayarit' },
  { city: 'Tequisquiapan', lada: '414', state: 'Querétaro' },
  { city: 'Tijuana', lada: '664', state: 'Baja California' },
  { city: 'Tizimín', lada: '986', state: 'Yucatán' },
  { city: 'Tlaxcala', lada: '246', state: 'Tlaxcala' },
  { city: 'Toluca', lada: '722', state: 'Estado de México' },
  { city: 'Torreón', lada: '871', state: 'Coahuila' },
  { city: 'Tulum', lada: '984', state: 'Quintana Roo' },
  { city: 'Tuxtla Gutiérrez', lada: '961', state: 'Chiapas' },
  { city: 'Veracruz', lada: '229', state: 'Veracruz' },
  { city: 'Durango', lada: '618', state: 'Durango' },
  { city: 'Villahermosa', lada: '993', state: 'Tabasco' },
  { city: 'Xalapa', lada: '228', state: 'Veracruz' },
  { city: 'Zacatecas', lada: '492', state: 'Zacatecas' },
  { city: 'Zihuatanejo', lada: '755', state: 'Guerrero' }
];

export const COMMON_ALIASES: Record<string, { lada: string; city: string }> = {
  cdmx: { lada: '55', city: 'Ciudad de México' },
  df: { lada: '55', city: 'Ciudad de México' },
  mexico: { lada: '55', city: 'Ciudad de México' },
  'distrito federal': { lada: '55', city: 'Ciudad de México' },
  edomex: { lada: '722', city: 'Toluca' },
  mty: { lada: '81', city: 'Monterrey' },
  monterey: { lada: '81', city: 'Monterrey' },
  gdl: { lada: '33', city: 'Guadalajara' },
  guadaljara: { lada: '33', city: 'Guadalajara' },
  qro: { lada: '442', city: 'Querétaro' },
  queretaro: { lada: '442', city: 'Querétaro' },
  pue: { lada: '220', city: 'Puebla' },
  puebla: { lada: '220', city: 'Puebla' },
  sma: { lada: '415', city: 'San Miguel de Allende' },
  allende: { lada: '415', city: 'San Miguel de Allende' },
  'san miguel de allende': { lada: '415', city: 'San Miguel de Allende' },
  slp: { lada: '444', city: 'San Luis Potosí' },
  ags: { lada: '449', city: 'Aguascalientes' },
  bc: { lada: '664', city: 'Tijuana' },
  bcs: { lada: '612', city: 'La Paz' },
  vallarta: { lada: '322', city: 'Puerto Vallarta' },
  cuerna: { lada: '777', city: 'Cuernavaca' },
  juarez: { lada: '656', city: 'Juárez' },
  'ciudad juarez': { lada: '656', city: 'Juárez' },
  cabo: { lada: '624', city: 'Cabo San Lucas' },
  'los cabos': { lada: '624', city: 'Cabo San Lucas' },
  mochis: { lada: '668', city: 'Los Mochis' },
  'los mochis': { lada: '668', city: 'Los Mochis' },
  altamirano: { lada: '767', city: 'Altamirano' },
  'ciudad altamirano': { lada: '767', city: 'Altamirano' },
  tepeji: { lada: '773', city: 'Tepeji' },
  'tepeji del rio': { lada: '773', city: 'Tepeji' }
};

export function removeAccents(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      matrix[i][j] =
        b.charAt(i - 1) === a.charAt(j - 1)
          ? matrix[i - 1][j - 1]
          : Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
    }
  }
  return matrix[b.length][a.length];
}

function scoreLocation(item: CityLada, rawQuery: string): number {
  const normQ = removeAccents(rawQuery);
  const cleanDigits = rawQuery.replace(/\D/g, '');
  const normCity = removeAccents(item.city);
  const normState = removeAccents(item.state || '');
  const lada = item.lada;

  if (cleanDigits && lada === cleanDigits) return 1000;
  if (cleanDigits && lada.startsWith(cleanDigits)) return 900;
  if (normCity === normQ) return 850;
  if (normCity.startsWith(normQ)) return 800;
  if (normCity.includes(normQ)) return 700;
  if (normState === normQ) return 650;
  if (normState.startsWith(normQ)) return 600;
  if (normState.includes(normQ)) return 500;

  if (COMMON_ALIASES[normQ]) {
    const alias = COMMON_ALIASES[normQ];
    if (lada === alias.lada || normCity.includes(removeAccents(alias.city))) {
      return 750;
    }
  }

  const stopWords = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en']);
  const queryTokens = normQ.split(/[\s,.-]+/).filter((t) => t.length > 0);
  const targetTokens = [...normCity.split(/[\s,.-]+/), ...normState.split(/[\s,.-]+/)].filter((t) => t.length > 0);

  if (queryTokens.length > 0) {
    let matched = 0;
    let score = 0;
    for (const qt of queryTokens) {
      if (stopWords.has(qt) && queryTokens.length > 1) {
        matched += 0.5;
        continue;
      }
      let best = 0;
      for (const tt of targetTokens) {
        if (tt === qt) best = Math.max(best, 100);
        else if (tt.startsWith(qt) || qt.startsWith(tt)) best = Math.max(best, 80);
        else if (tt.includes(qt)) best = Math.max(best, 65);
        else {
          const maxDist = qt.length >= 6 ? 2 : qt.length >= 4 ? 1 : 0;
          if (maxDist > 0) {
            const dist = levenshtein(qt, tt);
            if (dist <= maxDist) best = Math.max(best, 55 - dist * 10);
          }
        }
      }
      if (best > 0) {
        matched++;
        score += best;
      }
    }
    const minRatio = queryTokens.length >= 2 ? 0.7 : 0.5;
    if (matched / queryTokens.length >= minRatio) {
      return 200 + score;
    }
  }
  return 0;
}

export function searchCitiesAndLadas(query: string, list: CityLada[] = MEXICAN_CITIES_LADAS): CityLada[] {
  if (!query || !query.trim()) return [];
  const rawQuery = query.trim();
  return list
    .map((item) => ({ item, score: scoreLocation(item, rawQuery) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.item.city.localeCompare(b.item.city, 'es'))
    .map((r) => r.item);
}

export function isAltaFormComplete(fields: AltaFormFields): boolean {
  if (!fields.planSlug.trim()) return false;
  if (!fields.fullName.trim()) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) return false;
  if (fields.phone.replace(/\D/g, '').length < 8) return false;
  if (fields.password.length < 8) return false;
  const rfcClean = fields.rfc.trim().toUpperCase();
  if (rfcClean.length < 12 || rfcClean.length > 13) return false;
  if (!fields.razonSocial.trim()) return false;
  if (!fields.regimenFiscal.trim()) return false;
  if (!/^\d{5}$/.test(fields.cp.trim())) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.correoFactura.trim())) return false;
  if (!fields.termsAccepted) return false;
  return true;
}

export function buildAltaIdempotencyKey(email: string, didRaw: string, planSlug: string): string {
  const cleanEmail = email.trim().toLowerCase() || 'sin-correo';
  const cleanDid = didRaw.trim() || 'sin-did';
  const cleanPlan = planSlug.trim() || 'sin-plan';
  return `alta-home:${cleanEmail}:${cleanDid}:${cleanPlan}`;
}

function isPackageCompatibleWithUsage(pkg: CatalogPackage, usage: string | null): boolean {
  if (!pkg || !usage) return true;
  if (!Array.isArray(pkg.usos_compatibles) || pkg.usos_compatibles.length === 0) return true;
  return pkg.usos_compatibles.includes(usage);
}

function isPackageWithoutPbx(pkg: CatalogPackage): boolean {
  return (
    Array.isArray(pkg.usos_compatibles) &&
    pkg.usos_compatibles.includes('pbx_existing') &&
    !pkg.usos_compatibles.includes('pbx_telvy')
  );
}

export function formatPackageFeatures(pkg: CatalogPackage): string {
  const dids = Number(pkg.dids_incluidos || 0);
  const exts = Number(pkg.extensiones_incluidas || 0);
  const calls = Number(pkg.llamadas_simultaneas || 0);
  const channels = Number(pkg.canales_carrier || 0);
  const items = [
    dids > 0 ? `${dids} ${dids === 1 ? 'DID' : 'DIDs'}` : null,
    exts > 0 ? `${exts} ${exts === 1 ? 'extensión' : 'extensiones'} SIP` : null,
    calls > 0 ? `${calls} ${calls === 1 ? 'llamada simultánea' : 'llamadas simultáneas'}` : null,
    channels > 0 ? `${channels} ${channels === 1 ? 'canal carrier' : 'canales carrier'}` : null
  ].filter(Boolean);
  return items.join(' · ') || pkg.descripcion || '';
}

// Casa definitiva de esta curación: el CMS (decisión comercial de qué planes se muestran); vive aquí mientras el CMS no esté disponible.
export const ONBOARDING_CURATED_PLAN_SLUGS = ['solo-100', 'team-500', 'tbx'] as const;
export const ONBOARDING_PBX_EXISTING_SLUG = 'did-suelto' as const;

export function findMissingCuratedSlugs(paquetes: CatalogPackage[]): string[] {
  const available = new Set(paquetes.map((p) => String(p.slug || '').trim().toLowerCase()));
  const expected: string[] = [...ONBOARDING_CURATED_PLAN_SLUGS, ONBOARDING_PBX_EXISTING_SLUG];
  return expected.filter((slug) => !available.has(slug));
}

export function selectPackagesForOnboardingStep3(
  paquetes: CatalogPackage[],
  usageType: string | null
): CatalogPackage[] {
  const bySlug = new Map<string, CatalogPackage>();
  for (const pkg of paquetes) {
    bySlug.set(String(pkg.slug || '').trim().toLowerCase(), pkg);
  }

  if (usageType === 'pbx_existing') {
    const didSuelto = bySlug.get(ONBOARDING_PBX_EXISTING_SLUG);
    if (didSuelto) return [didSuelto];
    const compat = paquetes.filter((p) => isPackageCompatibleWithUsage(p, 'pbx_existing'));
    return compat.length > 0 ? [compat[0]] : paquetes.slice(0, 1);
  }

  const curated: CatalogPackage[] = [];
  for (const slug of ONBOARDING_CURATED_PLAN_SLUGS) {
    const pkg = bySlug.get(slug);
    if (pkg && isPackageCompatibleWithUsage(pkg, usageType)) {
      curated.push(pkg);
    }
  }
  if (curated.length > 0) return curated;
  const compat = usageType ? paquetes.filter((p) => isPackageCompatibleWithUsage(p, usageType)) : paquetes;
  return compat.length > 0 ? compat : paquetes;
}

function formatPriceAmount(precio: number): string {
  const n = Number(precio || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function renderPricingCardInnerHtml(pkg: CatalogPackage, isSelected: boolean): string {
  const moneda = pkg.moneda || 'MXN';
  const periodicidadRaw = (pkg.periodicidad || 'mensual').trim().toLowerCase();
  const periodUnit = periodicidadRaw === 'mensual' ? 'mes' : periodicidadRaw;
  const amount = formatPriceAmount(pkg.precio);
  const desc = (pkg.descripcion || '').trim();

  const dids = Number(pkg.dids_incluidos || 0);
  const exts = Number(pkg.extensiones_incluidas || 0);
  const calls = Number(pkg.llamadas_simultaneas || 0);
  const channels = Number(pkg.canales_carrier || 0);

  const chips: Array<{ num: number; label: string }> = [];
  if (dids > 0) chips.push({ num: dids, label: dids === 1 ? 'DID' : 'DIDs' });
  if (exts > 0) chips.push({ num: exts, label: exts === 1 ? 'Extensión SIP' : 'Extensiones SIP' });
  if (calls > 0 && chips.length < 3) chips.push({ num: calls, label: calls === 1 ? 'Llamada sim.' : 'Llamadas sim.' });
  if (channels > 0 && chips.length < 3) chips.push({ num: channels, label: channels === 1 ? 'Canal carrier' : 'Canales carrier' });

  const specsHtml =
    chips.length > 0
      ? `<div class="pricing-specs-row">${chips
          .map(
            (c) =>
              `<div class="pricing-spec-chip"><span class="spec-chip-num">${c.num}</span><span class="spec-chip-label">${escapeHtml(c.label)}</span></div>`
          )
          .join('')}</div>`
      : '';

  const descHtml = desc ? `<p class="pricing-plan-desc">${escapeHtml(desc)}</p>` : '';
  const featuresHtml = renderPlanFeaturesListHtml(pkg.slug);
  const btnText = isSelected ? '✓ Plan seleccionado' : 'Elegir plan';

  return `
    <div class="pricing-card-header">
      <h3 class="pricing-plan-name">${escapeHtml(pkg.nombre || pkg.slug)}</h3>
      ${descHtml}
    </div>
    <div class="pricing-price-box">
      <div class="pricing-price-row">
        <span class="pricing-currency">$</span>
        <span class="pricing-amount">${escapeHtml(amount)}</span>
        <span class="pricing-period">${escapeHtml(moneda)} / ${escapeHtml(periodUnit)}</span>
      </div>
      <div class="pricing-cycle-hint">Facturación ${escapeHtml(periodicidadRaw)}</div>
    </div>
    ${specsHtml}
    ${featuresHtml}
    <div class="pricing-card-footer">
      <button type="button" class="btn-pricing-action btn-pricing-outline">${btnText}</button>
    </div>
  `;
}

export function buildStep4PlanFeaturesHtml(pkg: CatalogPackage): string {
  const planFeats = getPlanFeatures(pkg.slug);
  if (planFeats.length > 0) {
    return `<ul class="step4-confirm-features-list">${planFeats
      .map((f) => `<li>${escapeHtml(f.text)}</li>`)
      .join('')}</ul>`;
  }
  return escapeHtml(formatPackageFeatures(pkg));
}

export function getBackLabelForStep(step: number): string {
  if (step === 1) return 'Volver a buscar';
  if (step === 2) return 'Volver a números';
  if (step === 3) return 'Volver a uso';
  return 'Volver a paquete';
}

export function resolvePrevStep(step: number): number | null {
  if (step === 4) return 3;
  if (step === 3) return 2;
  if (step === 2) return 1;
  return null;
}

export function canAdvanceFromStep3(planSlug: string | null | undefined): boolean {
  return Boolean(planSlug && planSlug.trim().length > 0);
}

function getUsageLabel(usageType: string | null): string {
  if (usageType === 'personal') return 'Línea Individual (Móvil / Softphone)';
  if (usageType === 'pbx_existing') return 'SIP Trunk a Conmutador existente';
  return 'Conmutador Telvy Cloud';
}

export function initHomeOnboarding(): void {
  if (typeof document === 'undefined') return;

  const state = {
    selectedCity: 'Ciudad de México',
    selectedLada: '55',
    selectedDidId: null as string | null,
    selectedNumber: null as string | null,
    selectedDidRaw: null as string | null,
    selectedPlanSlug: null as string | null,
    catalogPackages: [] as CatalogPackage[],
    reservedUntil: null as string | null,
    usageType: null as string | null,
    currentStep: 1,
    altaIdempotencyKey: null as string | null,
    didReleasedOnFailure: false
  };

  let selectedLocation: CityLada | null = null;
  let sharedCatalogPromise: Promise<CatalogPackage[]> | null = null;

  async function loadPublicCatalogPackages(): Promise<CatalogPackage[]> {
    if (state.catalogPackages.length > 0) return state.catalogPackages;
    if (!sharedCatalogPromise) {
      sharedCatalogPromise = fetch(`/api/publico/paquetes?_t=${Date.now()}`, {
        headers: { Accept: 'application/json' }
      })
        .then((res) => (res.ok ? res.json().catch(() => null) : null))
        .then((data) => {
          if (data && data.ok && Array.isArray(data.paquetes) && data.paquetes.length > 0) {
            state.catalogPackages = data.paquetes;
            return data.paquetes as CatalogPackage[];
          }
          return [];
        })
        .catch(() => [])
        .finally(() => {
          sharedCatalogPromise = null;
        });
    }
    return sharedCatalogPromise;
  }

  async function syncLocationsFromApi(): Promise<void> {
    try {
      const res = await fetch('/api/publico/dids/locations');
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok && Array.isArray(data.locations) && data.locations.length > 0) {
        const valid = data.locations.filter(
          (loc: any) => (loc.localidad || loc.ciudad) && loc.lada && parseInt(String(loc.n || '0'), 10) > 0
        );
        for (const loc of valid) {
          const ladaStr = String(loc.lada);
          const cityName = String(loc.localidad || loc.ciudad);
          const normCity = removeAccents(cityName);
          const exists = MEXICAN_CITIES_LADAS.some((c) => c.lada === ladaStr || removeAccents(c.city) === normCity);
          if (!exists) {
            MEXICAN_CITIES_LADAS.push({ city: cityName, lada: ladaStr, state: String(loc.edo || '') });
          }
        }
        MEXICAN_CITIES_LADAS.sort((a, b) => a.city.localeCompare(b.city, 'es'));
      }
    } catch {
      // El catálogo local pre-indexado provee cobertura inmediata
    }
  }

  function showFormError(msg: string): void {
    const errBox = document.getElementById('authFormError');
    if (errBox) {
      errBox.textContent = msg;
      errBox.style.display = 'block';
    }
  }

  function clearFormError(): void {
    const errBox = document.getElementById('authFormError');
    if (errBox) {
      errBox.textContent = '';
      errBox.style.display = 'none';
    }
  }

  function syncAltaSubmitButton(): void {
    const btn = document.getElementById('authSubmitBtn') as HTMLButtonElement | null;
    if (!btn) return;
    const fullNameEl = document.getElementById('authFullName') as HTMLInputElement | null;
    const emailEl = document.getElementById('authEmail') as HTMLInputElement | null;
    const phoneEl = document.getElementById('authPhone') as HTMLInputElement | null;
    const passEl = document.getElementById('authPassword') as HTMLInputElement | null;
    const rfcEl = document.getElementById('authRfc') as HTMLInputElement | null;
    const razonEl = document.getElementById('authRazonSocial') as HTMLInputElement | null;
    const regimenEl = document.getElementById('authRegimenFiscal') as HTMLSelectElement | null;
    const cpEl = document.getElementById('authCp') as HTMLInputElement | null;
    const correoFactEl = document.getElementById('authCorreoFactura') as HTMLInputElement | null;
    const termsEl = document.getElementById('authTermsCheckbox') as HTMLInputElement | null;

    const ok = isAltaFormComplete({
      planSlug: (state.selectedPlanSlug || '').trim(),
      fullName: fullNameEl?.value || '',
      email: emailEl?.value || '',
      phone: phoneEl?.value || '',
      password: passEl?.value || '',
      rfc: rfcEl?.value || '',
      razonSocial: razonEl?.value || '',
      regimenFiscal: regimenEl?.value || '',
      cp: cpEl?.value || '',
      correoFactura: correoFactEl?.value || '',
      termsAccepted: Boolean(termsEl?.checked)
    });
    btn.disabled = !ok;
  }

  function syncStep3ContinueButton(pkg: CatalogPackage | null): void {
    const continueBtn = document.getElementById('btn-continue-step3') as HTMLButtonElement | null;
    const previewText = document.getElementById('selected-plan-preview-text');
    const canContinue = canAdvanceFromStep3(state.selectedPlanSlug);
    if (continueBtn) continueBtn.disabled = !canContinue;
    if (previewText) {
      if (pkg) {
        const precio = Number(pkg.precio || 0).toFixed(2);
        const moneda = pkg.moneda || 'MXN';
        previewText.textContent = `${pkg.nombre || pkg.slug} — $${precio} ${moneda}/mes`;
      } else {
        previewText.textContent = 'Selecciona un paquete del catálogo';
      }
    }
  }

  async function renderStep3Packages(): Promise<void> {
    const grid = document.getElementById('step3-packages-grid');
    if (!grid) return;
    grid.innerHTML = `<div class="onboarding-loading-box"><div class="onboarding-spinner"></div><span>Cargando catálogo de paquetes...</span></div>`;
    syncStep3ContinueButton(null);

    const paquetes = await loadPublicCatalogPackages();
    if (paquetes.length === 0) {
      grid.innerHTML = `<div class="onboarding-empty-box">No pudimos leer el catálogo de paquetes. Intenta de nuevo en unos momentos.</div>`;
      return;
    }

    const missing = findMissingCuratedSlugs(paquetes);
    if (missing.length > 0) {
      console.warn(`[Onboarding] Faltan slugs curados en /api/publico/paquetes: ${missing.join(', ')}`);
    }

    const list = selectPackagesForOnboardingStep3(paquetes, state.usageType);

    if (state.selectedPlanSlug && !list.some((p) => p.slug === state.selectedPlanSlug)) {
      state.selectedPlanSlug = null;
    }

    grid.setAttribute('data-count', String(list.length));
    grid.innerHTML = '';
    for (const pkg of list) {
      const isSelected = state.selectedPlanSlug === pkg.slug;
      const card = document.createElement('div');
      card.className = `pricing-card${isSelected ? ' pricing-card-selected' : ''}`;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      card.setAttribute('tabindex', '0');
      card.setAttribute('data-plan-slug', pkg.slug);
      card.innerHTML = renderPricingCardInnerHtml(pkg, isSelected);

      const selectPkg = () => {
        grid.querySelectorAll<HTMLElement>('.pricing-card').forEach((c) => {
          c.classList.remove('pricing-card-selected');
          c.setAttribute('aria-checked', 'false');
          const b = c.querySelector('.btn-pricing-action');
          if (b) b.textContent = 'Elegir plan';
        });
        card.classList.add('pricing-card-selected');
        card.setAttribute('aria-checked', 'true');
        const activeBtn = card.querySelector('.btn-pricing-action');
        if (activeBtn) activeBtn.textContent = '✓ Plan seleccionado';
        state.selectedPlanSlug = pkg.slug;
        if (!state.usageType) {
          state.usageType = isPackageWithoutPbx(pkg) ? 'pbx_existing' : 'pbx_telvy';
        }
        syncStep3ContinueButton(pkg);
      };
      card.addEventListener('click', selectPkg);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectPkg();
        }
      });
      grid.appendChild(card);
    }

    const activePkg = state.selectedPlanSlug ? list.find((p) => p.slug === state.selectedPlanSlug) || null : null;
    syncStep3ContinueButton(activePkg);
  }

  function renderStep4Confirmation(): void {
    const cityStr = `${state.selectedCity} (${state.selectedLada})`;
    const usageLabel = getUsageLabel(state.usageType);
    const pkg = state.catalogPackages.find((p) => p.slug === state.selectedPlanSlug) || null;

    const finalNum = document.getElementById('reg-final-number');
    const finalLoc = document.getElementById('reg-final-location');
    const finalUsage = document.getElementById('reg-final-usage');
    const planNameEl = document.getElementById('reg-confirm-plan-name');
    const planPriceEl = document.getElementById('reg-confirm-plan-price');
    const planFeatEl = document.getElementById('reg-confirm-plan-features');

    if (finalNum) finalNum.textContent = state.selectedNumber || '';
    if (finalLoc) finalLoc.textContent = cityStr;
    if (finalUsage) finalUsage.textContent = usageLabel;

    if (pkg) {
      const precio = Number(pkg.precio || 0).toFixed(2);
      const moneda = pkg.moneda || 'MXN';
      if (planNameEl) planNameEl.textContent = pkg.nombre || pkg.slug;
      if (planPriceEl) planPriceEl.textContent = `$${precio} ${moneda} / mes`;
      if (planFeatEl) {
        planFeatEl.innerHTML = buildStep4PlanFeaturesHtml(pkg);
      }
    } else {
      if (planNameEl) planNameEl.textContent = state.selectedPlanSlug || 'Sin paquete seleccionado';
      if (planPriceEl) planPriceEl.textContent = '';
      if (planFeatEl) planFeatEl.textContent = '';
    }
  }

  async function renderNumbersGrid(city: string, lada: string): Promise<void> {
    const grid = document.getElementById('numbers-list-grid');
    const confirmBtn = document.getElementById('btn-continue-step1') as HTMLButtonElement | null;
    const previewText = document.getElementById('selected-number-preview-text');
    if (!grid) return;

    grid.innerHTML = `
      <div class="onboarding-loading-box">
        <div class="onboarding-spinner"></div>
        <span>Consultando inventario de DIDs en ${escapeHtml(city)} (${escapeHtml(lada)})...</span>
      </div>
    `;
    if (confirmBtn) confirmBtn.disabled = true;
    if (previewText) previewText.textContent = 'Selecciona un número de la lista';

    let numbers: Array<{ id: string; did_number: string; formatted: string }> = [];
    try {
      const apiUrl = `/api/publico/dids?lada=${encodeURIComponent(lada)}&n=20&_t=${Date.now()}`;
      const res = await fetch(apiUrl, { credentials: 'include' });
      const data = await res.json();
      if (data.ok && Array.isArray(data.dids) && data.dids.length > 0) {
        numbers = data.dids.map((d: any) => ({
          id: String(d.did_number),
          did_number: String(d.did_number),
          formatted: String(d.formatted || d.did_number)
        }));
      }
    } catch {
      numbers = [];
    }

    if (numbers.length === 0) {
      grid.innerHTML = `
        <div class="onboarding-empty-box">
          <h4 style="margin:0;color:#0f172a;">Sin disponibilidad inmediata en ${escapeHtml(city)} (${escapeHtml(lada)})</h4>
          <p style="margin:0;max-width:460px;font-size:0.88rem;">
            Todos los números provienen del inventario real de Telvy. Elige otra plaza con disponibilidad inmediata:
          </p>
          <div class="onboarding-fallback-chips">
            <button type="button" class="btn-chip-fallback" data-city="Ciudad de México" data-lada="55">CDMX (55)</button>
            <button type="button" class="btn-chip-fallback" data-city="Guadalajara" data-lada="33">Guadalajara (33)</button>
            <button type="button" class="btn-chip-fallback" data-city="Monterrey" data-lada="81">Monterrey (81)</button>
            <button type="button" class="btn-chip-fallback" data-city="Querétaro" data-lada="442">Querétaro (442)</button>
            <button type="button" class="btn-chip-fallback" data-city="Acapulco" data-lada="744">Acapulco (744)</button>
          </div>
        </div>
      `;
      grid.querySelectorAll('.btn-chip-fallback').forEach((chip) => {
        chip.addEventListener('click', () => {
          startOnboarding(chip.getAttribute('data-city') || 'Ciudad de México', chip.getAttribute('data-lada') || '55');
        });
      });
      if (confirmBtn) confirmBtn.disabled = true;
      if (previewText) previewText.textContent = 'Sin número seleccionado';
      return;
    }

    grid.innerHTML = '';
    for (const numObj of numbers) {
      const card = document.createElement('div');
      card.className = 'number-card';
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', 'false');
      card.setAttribute('tabindex', '0');
      card.innerHTML = `
        <div class="number-card-top">
          <span class="num-tag tag-hd">Voz HD</span>
          <div class="num-check-icon">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
        </div>
        <div class="num-val">${escapeHtml(numObj.formatted)}</div>
      `;
      const selectNum = () => {
        grid.querySelectorAll('.number-card').forEach((c) => {
          c.classList.remove('selected');
          c.setAttribute('aria-checked', 'false');
        });
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        state.selectedDidId = numObj.id;
        state.selectedNumber = numObj.formatted;
        state.selectedDidRaw = numObj.did_number;
        if (previewText) previewText.textContent = `${numObj.formatted} (Voz HD)`;
        if (confirmBtn) confirmBtn.disabled = false;
      };
      card.addEventListener('click', selectNum);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectNum();
        }
      });
      grid.appendChild(card);
    }
  }

  function goToStep(step: number): void {
    state.currentStep = step;
    [1, 2, 3, 4].forEach((n) => {
      const pane = document.getElementById(`onboarding-pane-${n}`);
      if (pane) pane.classList.toggle('active', n === step);
      const badge = document.getElementById(`step-badge-${n}`);
      if (badge) {
        badge.classList.remove('active', 'completed');
        if (n === step) badge.classList.add('active');
        else if (n < step) badge.classList.add('completed');
      }
    });

    const backLabel = document.getElementById('onboarding-back-label');
    if (backLabel) {
      backLabel.textContent = getBackLabelForStep(step);
    }

    const screen = document.getElementById('onboarding-screen');
    if (screen) screen.scrollTop = 0;

    if (step === 2) {
      const pillNum = document.getElementById('step2-number-pill');
      const pillCity = document.getElementById('step2-city-pill');
      if (pillNum) pillNum.textContent = state.selectedNumber || '';
      if (pillCity) pillCity.textContent = `${state.selectedCity} (${state.selectedLada})`;
    }

    if (step === 3) {
      const pillNum = document.getElementById('step3-number-pill');
      const pillCity = document.getElementById('step3-city-pill');
      const pillUsage = document.getElementById('step3-usage-pill');
      if (pillNum) pillNum.textContent = state.selectedNumber || '';
      if (pillCity) pillCity.textContent = `${state.selectedCity} (${state.selectedLada})`;
      if (pillUsage) pillUsage.textContent = getUsageLabel(state.usageType);
      renderStep3Packages();
    }

    if (step === 4) {
      const cityStr = `${state.selectedCity} (${state.selectedLada})`;
      const setVal = (id: string, val: string) => {
        const el = document.getElementById(id) as HTMLInputElement | null;
        if (el) el.value = val;
      };
      setVal('authReservedNumber', state.selectedNumber || '');
      setVal('authReservedCity', cityStr);
      setVal('authReservedUsage', state.usageType || 'pbx_telvy');
      setVal('authReservedDidId', state.selectedDidId || '');
      setVal('authReservedDidRaw', state.selectedDidRaw || '');
      renderStep4Confirmation();
      syncAltaSubmitButton();
    }
  }

  function startOnboarding(city: string, lada: string): void {
    state.selectedCity = city || 'Ciudad de México';
    state.selectedLada = lada || '55';
    state.selectedNumber = null;
    state.selectedDidId = null;
    state.selectedDidRaw = null;
    state.usageType = null;
    state.altaIdempotencyKey = null;
    state.didReleasedOnFailure = false;

    const screen = document.getElementById('onboarding-screen');
    if (screen) {
      screen.classList.add('active');
      screen.setAttribute('aria-hidden', 'false');
      document.body.classList.add('onboarding-open');
      screen.scrollTop = 0;
    }

    const cityEl = document.getElementById('onboarding-city-name');
    const ladaEl = document.getElementById('onboarding-lada-code');
    if (cityEl) cityEl.textContent = state.selectedCity;
    if (ladaEl) ladaEl.textContent = `(${state.selectedLada})`;

    const authForm = document.getElementById('authMainForm');
    const checkView = document.getElementById('authCheckEmailView');
    if (authForm) authForm.style.display = '';
    if (checkView) checkView.style.display = 'none';
    clearFormError();

    renderNumbersGrid(state.selectedCity, state.selectedLada);
    goToStep(1);
  }

  function closeOnboarding(): void {
    const screen = document.getElementById('onboarding-screen');
    if (screen) {
      screen.classList.remove('active');
      screen.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('onboarding-open');
    }
  }

  // --- 1. Buscador del hero y autocompletado ---
  const searchInput = document.getElementById('location-search-input') as HTMLInputElement | null;
  const dropdown = document.getElementById('autocomplete-dropdown');
  const searchForm = document.getElementById('hero-search-form');
  const heroSection = document.getElementById('hero');

  const showDropdown = () => {
    if (dropdown) dropdown.classList.add('show');
    if (heroSection) heroSection.classList.add('dropdown-active');
  };
  const hideDropdown = () => {
    if (dropdown) dropdown.classList.remove('show');
    if (heroSection) heroSection.classList.remove('dropdown-active');
  };

  let currentFocus = -1;

  function renderAutocomplete(matches: CityLada[], query: string): void {
    if (!dropdown) return;
    dropdown.innerHTML = '';
    if (matches.length === 0) {
      dropdown.innerHTML = `<div style="padding:14px 18px;font-size:13.5px;color:#64748b;">No encontramos ciudades con "<strong>${escapeHtml(query)}</strong>".</div>`;
      showDropdown();
      return;
    }
    const header = document.createElement('div');
    header.className = 'autocomplete-header';
    header.textContent = `Coincidencias encontradas (${matches.length})`;
    dropdown.appendChild(header);

    matches.slice(0, 10).forEach((item) => {
      const el = document.createElement('div');
      el.className = 'autocomplete-item';
      el.innerHTML = `
        <div class="autocomplete-item-city">
          <span>${escapeHtml(item.city)}</span>
          <span style="font-size:12px;color:#64748b;font-weight:normal;">• ${escapeHtml(item.state)}</span>
        </div>
        <div class="autocomplete-item-lada">(${escapeHtml(item.lada)})</div>
      `;
      el.addEventListener('click', () => {
        selectedLocation = item;
        if (searchInput) searchInput.value = `${item.city} (${item.lada})`;
        hideDropdown();
        startOnboarding(item.city, item.lada);
      });
      dropdown.appendChild(el);
    });
    showDropdown();
  }

  if (searchInput && dropdown) {
    searchInput.addEventListener('input', () => {
      selectedLocation = null;
      const q = searchInput.value.trim();
      currentFocus = -1;
      if (!q) {
        hideDropdown();
        dropdown.innerHTML = '';
        return;
      }
      renderAutocomplete(searchCitiesAndLadas(q), q);
    });

    searchInput.addEventListener('keydown', (e) => {
      const items = dropdown.querySelectorAll<HTMLElement>('.autocomplete-item');
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        currentFocus = (currentFocus + 1) % items.length;
        items.forEach((it, idx) => (it.style.backgroundColor = idx === currentFocus ? '#eff6ff' : ''));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        currentFocus = (currentFocus - 1 + items.length) % items.length;
        items.forEach((it, idx) => (it.style.backgroundColor = idx === currentFocus ? '#eff6ff' : ''));
      } else if (e.key === 'Enter' && currentFocus > -1 && items[currentFocus]) {
        e.preventDefault();
        items[currentFocus].click();
      } else if (e.key === 'Escape') {
        hideDropdown();
      }
    });

    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && !target.closest('.hero-search-wrapper')) hideDropdown();
    });
  }

  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      hideDropdown();
      if (selectedLocation) {
        startOnboarding(selectedLocation.city, selectedLocation.lada);
        return;
      }
      const val = searchInput.value.trim();
      if (!val) {
        startOnboarding('Ciudad de México', '55');
        return;
      }
      const results = searchCitiesAndLadas(val);
      if (results.length > 0) {
        startOnboarding(results[0].city, results[0].lada);
        return;
      }
      const digits = val.replace(/\D/g, '');
      if (digits.length === 2 || digits.length === 3) {
        startOnboarding(`LADA ${digits}`, digits);
        return;
      }
      const norm = removeAccents(val);
      if (COMMON_ALIASES[norm]) {
        startOnboarding(COMMON_ALIASES[norm].city, COMMON_ALIASES[norm].lada);
        return;
      }
      startOnboarding(val, '55');
    });
  }

  document.querySelectorAll<HTMLElement>('.tag-badge[data-lada]').forEach((tag) => {
    tag.addEventListener('click', () => {
      const city = tag.getAttribute('data-city') || 'Ciudad de México';
      const lada = tag.getAttribute('data-lada') || '55';
      if (searchInput) searchInput.value = `${city} (${lada})`;
      startOnboarding(city, lada);
    });
  });

  // --- 2. Navegación del modal (retroceso 4->3->2->1, cierre, Escape) ---
  document.getElementById('onboarding-global-back')?.addEventListener('click', () => {
    const prev = resolvePrevStep(state.currentStep);
    if (prev !== null) goToStep(prev);
    else closeOnboarding();
  });
  document.getElementById('onboarding-global-close')?.addEventListener('click', closeOnboarding);
  document.getElementById('onboarding-logo-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeOnboarding();
  });
  document.getElementById('step-badge-1')?.addEventListener('click', () => {
    if (state.currentStep > 1) goToStep(1);
  });
  document.getElementById('step-badge-2')?.addEventListener('click', () => {
    if (state.currentStep > 2) goToStep(2);
  });
  document.getElementById('step-badge-3')?.addEventListener('click', () => {
    if (state.currentStep > 3) goToStep(3);
  });
  document.getElementById('btn-change-plan-step4')?.addEventListener('click', () => {
    goToStep(3);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const screen = document.getElementById('onboarding-screen');
      if (screen && screen.classList.contains('active')) closeOnboarding();
    }
  });

  // --- 3. Paso 1 -> reservar DID real en /api/publico/dids/reservar ---
  const continueStep1Btn = document.getElementById('btn-continue-step1') as HTMLButtonElement | null;
  continueStep1Btn?.addEventListener('click', async () => {
    if (!state.selectedDidRaw) return;
    const originalHtml = continueStep1Btn.innerHTML;
    continueStep1Btn.disabled = true;
    continueStep1Btn.innerHTML = '<span>Apartando línea...</span>';
    try {
      const res = await fetch('/api/publico/dids/reservar', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ did_number: state.selectedDidRaw })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida' }));
      if (!res.ok || !data.ok) {
        alert(data.error || 'El número ya no está disponible. Elige otro número de la lista.');
        continueStep1Btn.innerHTML = originalHtml;
        continueStep1Btn.disabled = false;
        renderNumbersGrid(state.selectedCity, state.selectedLada);
        return;
      }
      state.reservedUntil = data.reserva_expira_at || null;
      if (data.did?.id) state.selectedDidId = String(data.did.id);
      continueStep1Btn.innerHTML = originalHtml;
      continueStep1Btn.disabled = false;
      goToStep(2);
    } catch {
      alert('No se pudo conectar con el servidor para apartar la línea. Intenta de nuevo.');
      continueStep1Btn.innerHTML = originalHtml;
      continueStep1Btn.disabled = false;
    }
  });

  // --- 4. Paso 2 -> selección de modalidad avanza al paso 3 (Paquete) ---
  document.querySelectorAll<HTMLElement>('.usage-card[data-usage]').forEach((card) => {
    const pickUsage = () => {
      const usage = card.getAttribute('data-usage');
      if (!usage) return;
      state.usageType = usage;
      document.querySelectorAll('.usage-card').forEach((c) => c.classList.toggle('selected', c === card));
      goToStep(3);
    };
    card.addEventListener('click', pickUsage);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pickUsage();
      }
    });
  });

  // --- 4b. Paso 3 -> continuar al paso 4 (sólo si hay plan_slug elegido) ---
  document.getElementById('btn-continue-step3')?.addEventListener('click', () => {
    if (!canAdvanceFromStep3(state.selectedPlanSlug)) return;
    goToStep(4);
  });

  // --- 5. Paso 4 -> controles del formulario y envío a /api/publico/alta ---
  const authForm = document.getElementById('authMainForm') as HTMLFormElement | null;

  const countrySelect = document.getElementById('authPhone_country') as HTMLSelectElement | null;
  countrySelect?.addEventListener('change', () => {
    const opt = countrySelect.options[countrySelect.selectedIndex];
    const flagEl = document.getElementById('authPhone_flag_disp');
    const dialEl = document.getElementById('authPhone_dial_disp');
    if (flagEl) flagEl.textContent = opt?.getAttribute('data-flag') || '🇲🇽';
    if (dialEl) dialEl.textContent = countrySelect.value;
  });

  const togglePassBtn = document.getElementById('btn-toggle-password');
  const passInput = document.getElementById('authPassword') as HTMLInputElement | null;
  togglePassBtn?.addEventListener('click', () => {
    if (!passInput) return;
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    togglePassBtn.setAttribute('aria-label', isPass ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });

  // Público en general (XAXX010101000 / 616)
  const chkPg = document.getElementById('authPublicoGeneral') as HTMLInputElement | null;
  const rfcEl = document.getElementById('authRfc') as HTMLInputElement | null;
  const regimenEl = document.getElementById('authRegimenFiscal') as HTMLSelectElement | null;
  const cpHelpEl = document.getElementById('authCpHelpPublicoGeneral');
  const razonHelpEl = document.getElementById('authRazonHelpPublicoGeneral');
  let prevRfc = '';
  let prevRegimen = '';
  chkPg?.addEventListener('change', () => {
    if (!rfcEl || !regimenEl) return;
    if (chkPg.checked) {
      if (rfcEl.value.trim().toUpperCase() !== 'XAXX010101000') prevRfc = rfcEl.value;
      if (regimenEl.value && regimenEl.value !== '616') prevRegimen = regimenEl.value;
      rfcEl.value = 'XAXX010101000';
      rfcEl.readOnly = true;
      regimenEl.value = '616';
      if (cpHelpEl) cpHelpEl.style.display = 'block';
      if (razonHelpEl) razonHelpEl.style.display = 'block';
    } else {
      rfcEl.readOnly = false;
      if (rfcEl.value.trim().toUpperCase() === 'XAXX010101000') rfcEl.value = prevRfc;
      if (regimenEl.value === '616' && prevRegimen !== '616') regimenEl.value = prevRegimen;
      if (cpHelpEl) cpHelpEl.style.display = 'none';
      if (razonHelpEl) razonHelpEl.style.display = 'none';
    }
    syncAltaSubmitButton();
  });

  const termsCheckbox = document.getElementById('authTermsCheckbox') as HTMLInputElement | null;
  const termsTs = document.getElementById('authTermsTimestamp') as HTMLInputElement | null;
  termsCheckbox?.addEventListener('change', () => {
    if (termsCheckbox.checked && termsTs) termsTs.value = new Date().toISOString();
    const termsMsg = document.getElementById('termsValidationMsg');
    if (termsMsg && termsCheckbox.checked) termsMsg.style.display = 'none';
    syncAltaSubmitButton();
  });

  if (authForm) {
    authForm.addEventListener('input', syncAltaSubmitButton);
    authForm.addEventListener('change', syncAltaSubmitButton);

    let isSubmitting = false;
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('authSubmitBtn') as HTMLButtonElement | null;
      const submitText = document.getElementById('authSubmitBtnText');
      if (isSubmitting || (submitBtn && submitBtn.disabled)) return;

      clearFormError();
      const fullName = (document.getElementById('authFullName') as HTMLInputElement | null)?.value.trim() || '';
      const email = (document.getElementById('authEmail') as HTMLInputElement | null)?.value.trim() || '';
      const rawPhone = (document.getElementById('authPhone') as HTMLInputElement | null)?.value.trim() || '';
      const dial = countrySelect?.value || '+52';
      const fullPhone = rawPhone.startsWith('+') ? rawPhone : `${dial}${rawPhone.replace(/\D/g, '')}`;
      const password = passInput?.value || '';
      const esPg = Boolean(chkPg?.checked);
      const rfc = esPg ? 'XAXX010101000' : (rfcEl?.value.trim().toUpperCase() || '');
      const razonSocial = (document.getElementById('authRazonSocial') as HTMLInputElement | null)?.value.trim() || '';
      const regimenFiscal = esPg ? '616' : (regimenEl?.value.trim() || '');
      const cp = (document.getElementById('authCp') as HTMLInputElement | null)?.value.trim() || '';
      const correoFactura = (document.getElementById('authCorreoFactura') as HTMLInputElement | null)?.value.trim() || '';
      const planSlug = (state.selectedPlanSlug || '').trim();

      if (!isAltaFormComplete({
        planSlug,
        fullName,
        email,
        phone: rawPhone,
        password,
        rfc,
        razonSocial,
        regimenFiscal,
        cp,
        correoFactura,
        termsAccepted: Boolean(termsCheckbox?.checked)
      })) {
        showFormError('Completa todos los campos obligatorios y acepta los términos para continuar.');
        return;
      }

      isSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'Enviando registro...';
      if (!state.altaIdempotencyKey) {
        state.altaIdempotencyKey = buildAltaIdempotencyKey(email, state.selectedDidRaw || '', planSlug);
      }

      try {
        if (state.didReleasedOnFailure && state.selectedDidRaw) {
          const reRes = await fetch('/api/publico/dids/reservar', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ did_number: state.selectedDidRaw })
          });
          if (reRes.ok) state.didReleasedOnFailure = false;
        }

        const res = await fetch('/api/publico/alta', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': state.altaIdempotencyKey
          },
          body: JSON.stringify({
            nombre: fullName,
            correo: email,
            telefono: fullPhone,
            password,
            plan_slug: planSlug,
            ...(state.usageType ? { uso: state.usageType } : {}),
            rfc,
            razon_social: razonSocial,
            regimen_fiscal: regimenFiscal,
            cp,
            correo_factura: correoFactura,
            did_reservado: state.selectedDidRaw || '',
            terms_timestamp: termsTs?.value || new Date().toISOString()
          })
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor' }));
        if (res.status !== 202 || !data.ok) {
          state.altaIdempotencyKey = null;
          state.didReleasedOnFailure = true;
          showFormError(data.error || 'No se pudo completar el registro. Verifica tus datos.');
          isSubmitting = false;
          if (submitText) submitText.textContent = 'Crear cuenta y Reservar Número';
          syncAltaSubmitButton();
          return;
        }

        const checkView = document.getElementById('authCheckEmailView');
        const checkMsg = document.getElementById('authCheckEmailMsg');
        if (checkView) {
          authForm.style.display = 'none';
          if (checkMsg) {
            checkMsg.textContent = `Enviamos un enlace de confirmación a ${email}. Tu número ${state.selectedNumber || ''} queda reservado por 24 horas y tu cuenta aún no está activa hasta que confirmes tu correo.`;
          }
          checkView.style.display = 'block';
        }
      } catch {
        state.altaIdempotencyKey = null;
        state.didReleasedOnFailure = true;
        showFormError('Error de conexión al enviar tu registro. Intenta de nuevo.');
        isSubmitting = false;
        if (submitText) submitText.textContent = 'Crear cuenta y Reservar Número';
        syncAltaSubmitButton();
      }
    });
  }

  // Sincronización no bloqueante de ubicaciones en segundo plano
  syncLocationsFromApi();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHomeOnboarding);
  } else {
    initHomeOnboarding();
  }
}
