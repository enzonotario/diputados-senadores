/**
 * Períodos legislativos para filtrar actas / miembros / charts.
 *
 * - Diputados: catálogo oficial HCDN (`/v1/diputados/periodos`); la clave
 *   coincide con `acta.periodo` (p. ej. "144"). Fallback: se deriva de actas.
 * - Senadores: la API no manda período → se deriva un “período ordinario”
 *   por fecha (1 mar Y → fin feb Y+1), clave = año de inicio (`"2025"`).
 *
 * `sin` = sin período conocido (acta sin clave, o miembro fuera de todos los rangos).
 */

export const SIN_PERIODO_KEY = "sin";
export const TODOS_PERIODO_KEY = "todos";

export type PeriodoInfo = {
  key: string;
  label: string;
  /** ISO date (YYYY-MM-DD) inclusive */
  minFecha: string;
  /** ISO date (YYYY-MM-DD) inclusive */
  maxFecha: string;
  /**
   * Métrica primaria del timeline (largo de barra).
   * Por defecto = cantidad de actas/votaciones del catálogo.
   * En listados de miembros se reemplaza por integrantes del período.
   */
  count: number;
  /** Sustantivo del `count` (tooltip/aria). Default implícito: "votaciones". */
  countNoun?: string;
  /** Dimensión secundaria (p. ej. votaciones cuando `count` = integrantes). */
  secondaryCount?: number;
  secondaryNoun?: string;
};

export type PeriodosCatalog = {
  periods: PeriodoInfo[];
  /** Incluye `sin` si hay actas sin período. */
  hasSin: boolean;
  defaultKey: string;
};

type ActaPeriodoRow = {
  fecha?: string | null;
  periodo?: string | null;
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

/** Un solo formatter: crear Intl por fecha congelaba al filtrar miles de votos. */
const AR_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha civil en Argentina a partir de un ISO/date string. */
export function datePartsAr(fecha: string | null | undefined): {
  y: number;
  m: number;
  d: number;
} | null {
  const raw = String(fecha || "").trim();
  if (!raw) return null;

  // Fast path: YYYY-MM-DD… sin Z/UTC (la mayoría de actas HCDN).
  const prefix = raw.match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/);
  if (prefix) {
    const rest = prefix[4] || "";
    const hasUtcOrOffset = /[Zz]|[+-]\d{2}:?\d{2}\s*$/.test(rest);
    if (!hasUtcOrOffset || /[+-]0?3:?00\s*$/.test(rest)) {
      const y = Number(prefix[1]);
      const m = Number(prefix[2]);
      const d = Number(prefix[3]);
      if (y && m && d) return { y, m, d };
    }
  }

  const t = new Date(raw);
  if (Number.isNaN(t.getTime())) return null;
  const parts = AR_DATE_FMT.formatToParts(t);
  const y = Number(parts.find((p) => p.type === "year")?.value);
  const m = Number(parts.find((p) => p.type === "month")?.value);
  const d = Number(parts.find((p) => p.type === "day")?.value);
  if (!y || !m || !d) return null;
  return { y, m, d };
}

export function toIsoDateAr(fecha: string | null | undefined): string | null {
  const p = datePartsAr(fecha);
  if (!p) return null;
  return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
}

/**
 * Año de inicio del período ordinario argentino (mar–feb).
 * Ene/feb → año anterior.
 */
export function legislativeYearStartFromFecha(
  fecha: string | null | undefined,
): number | null {
  const p = datePartsAr(fecha);
  if (!p) return null;
  return p.m < 3 ? p.y - 1 : p.y;
}

export function legislativeYearBounds(startYear: number): {
  minFecha: string;
  maxFecha: string;
} {
  const endY = startYear + 1;
  const lastDay = isLeapYear(endY) ? 29 : 28;
  return {
    minFecha: `${startYear}-03-01`,
    maxFecha: `${endY}-02-${pad2(lastDay)}`,
  };
}

function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Período fake para Senado a partir de la fecha del acta. */
export function fakeSenadoPeriodoKey(fecha: string | null | undefined): string {
  const y = legislativeYearStartFromFecha(fecha);
  return y == null ? SIN_PERIODO_KEY : String(y);
}

export function formatPeriodoLabel(
  key: string,
  chamber: "diputados" | "senadores",
): string {
  if (key === SIN_PERIODO_KEY) return "Sin período conocido";
  if (key === TODOS_PERIODO_KEY) return "Todos los períodos";
  if (chamber === "senadores") {
    const y = Number(key);
    if (Number.isFinite(y) && y > 1800) return `${y}–${y + 1}`;
  }
  return `Período ${key}`;
}

/**
 * Clave de período de un acta.
 * Diputados: API. Senadores: deriva si falta.
 */
export function resolveActaPeriodoKey(
  acta: ActaPeriodoRow,
  chamber: "diputados" | "senadores",
): string {
  const raw = String(acta.periodo || "").trim();
  if (raw) return raw;
  if (chamber === "senadores") return fakeSenadoPeriodoKey(acta.fecha);
  return SIN_PERIODO_KEY;
}

export function buildPeriodosCatalog(
  actas: ActaPeriodoRow[],
  chamber: "diputados" | "senadores",
): PeriodosCatalog {
  const map = new Map<string, { min: string; max: string; count: number }>();

  for (const a of actas || []) {
    const key = resolveActaPeriodoKey(a, chamber);
    const iso = toIsoDateAr(a.fecha);
    let row = map.get(key);
    if (!row) {
      row = { min: iso || "", max: iso || "", count: 0 };
      map.set(key, row);
    }
    row.count += 1;
    if (iso) {
      if (!row.min || iso < row.min) row.min = iso;
      if (!row.max || iso > row.max) row.max = iso;
    }
  }

  // Senadores: rangos oficiales mar–feb (más estables que min/max de actas).
  if (chamber === "senadores") {
    for (const [key, row] of map) {
      if (key === SIN_PERIODO_KEY) continue;
      const y = Number(key);
      if (!Number.isFinite(y)) continue;
      const bounds = legislativeYearBounds(y);
      row.min = bounds.minFecha;
      row.max = bounds.maxFecha;
    }
  }

  const hasSin = (map.get(SIN_PERIODO_KEY)?.count || 0) > 0;
  const known = [...map.entries()]
    .filter(([k]) => k !== SIN_PERIODO_KEY)
    .map(([key, row]) => ({
      key,
      label: formatPeriodoLabel(key, chamber),
      minFecha: row.min || "0000-01-01",
      maxFecha: row.max || "9999-12-31",
      count: row.count,
    }));

  known.sort((a, b) => {
    const an = Number(a.key);
    const bn = Number(b.key);
    if (Number.isFinite(an) && Number.isFinite(bn)) return bn - an;
    return b.maxFecha.localeCompare(a.maxFecha);
  });

  const periods: PeriodoInfo[] = [...known];
  if (hasSin) {
    const sin = map.get(SIN_PERIODO_KEY)!;
    periods.push({
      key: SIN_PERIODO_KEY,
      label: formatPeriodoLabel(SIN_PERIODO_KEY, chamber),
      minFecha: sin.min || "0000-01-01",
      maxFecha: sin.max || "9999-12-31",
      count: sin.count,
    });
  }

  return {
    periods,
    hasSin,
    defaultKey: pickDefaultPeriodoKey(periods),
  };
}

/**
 * Catálogo de períodos a partir de la fuente oficial HCDN (`/v1/diputados/periodos`).
 * Los conteos de votaciones se cruzan con las actas (misma clave `acta.periodo`).
 */
export function buildPeriodosCatalogFromOfficial(
  official: Array<{
    periodo: string;
    inicio: string;
    fin: string;
  }>,
  actas: ActaPeriodoRow[],
  chamber: "diputados" | "senadores" = "diputados",
): PeriodosCatalog {
  const countByKey = new Map<string, number>();
  let sinCount = 0;
  let sinMin = "";
  let sinMax = "";

  for (const a of actas || []) {
    const key = resolveActaPeriodoKey(a, chamber);
    const iso = toIsoDateAr(a.fecha);
    if (key === SIN_PERIODO_KEY) {
      sinCount += 1;
      if (iso) {
        if (!sinMin || iso < sinMin) sinMin = iso;
        if (!sinMax || iso > sinMax) sinMax = iso;
      }
      continue;
    }
    countByKey.set(key, (countByKey.get(key) || 0) + 1);
  }

  const knownKeys = new Set<string>();
  const periods: PeriodoInfo[] = [];

  for (const p of official || []) {
    const key = String(p.periodo || "").trim();
    if (!key) continue;
    knownKeys.add(key);
    const minFecha =
      toIsoDateAr(p.inicio) || String(p.inicio || "").slice(0, 10);
    const maxFecha = toIsoDateAr(p.fin) || String(p.fin || "").slice(0, 10);
    if (!minFecha || !maxFecha) continue;
    periods.push({
      key,
      label: formatPeriodoLabel(key, chamber),
      minFecha,
      maxFecha,
      count: countByKey.get(key) || 0,
    });
  }

  // Actas con período no listado en HCDN: se agregan con rango derivado de fechas.
  for (const [key, count] of countByKey) {
    if (knownKeys.has(key)) continue;
    let min = "";
    let max = "";
    for (const a of actas || []) {
      if (resolveActaPeriodoKey(a, chamber) !== key) continue;
      const iso = toIsoDateAr(a.fecha);
      if (!iso) continue;
      if (!min || iso < min) min = iso;
      if (!max || iso > max) max = iso;
    }
    periods.push({
      key,
      label: formatPeriodoLabel(key, chamber),
      minFecha: min || "0000-01-01",
      maxFecha: max || "9999-12-31",
      count,
    });
  }

  periods.sort((a, b) => {
    const an = Number(a.key);
    const bn = Number(b.key);
    if (Number.isFinite(an) && Number.isFinite(bn)) return bn - an;
    return b.maxFecha.localeCompare(a.maxFecha);
  });

  const hasSin = sinCount > 0;
  if (hasSin) {
    periods.push({
      key: SIN_PERIODO_KEY,
      label: formatPeriodoLabel(SIN_PERIODO_KEY, chamber),
      minFecha: sinMin || "0000-01-01",
      maxFecha: sinMax || "9999-12-31",
      count: sinCount,
    });
  }

  return {
    periods,
    hasSin,
    defaultKey: pickDefaultPeriodoKey(periods),
  };
}

export function pickDefaultPeriodoKey(periods: PeriodoInfo[]): string {
  const known = periods.filter((p) => p.key !== SIN_PERIODO_KEY);
  if (!known.length) {
    return periods[0]?.key || SIN_PERIODO_KEY;
  }

  const today = toIsoDateAr(new Date().toISOString()) || "";
  const current = known.find((p) => p.minFecha <= today && today <= p.maxFecha);
  if (current) return current.key;

  return [...known].sort((a, b) => b.maxFecha.localeCompare(a.maxFecha))[0]!
    .key;
}

export function findPeriodo(
  catalog: PeriodosCatalog | null | undefined,
  key: string | null | undefined,
): PeriodoInfo | null {
  if (!catalog || !key) return null;
  return catalog.periods.find((p) => p.key === key) || null;
}

/**
 * Últimos N períodos conocidos del catálogo (ya ordenado de más reciente a más viejo).
 * Excluye `sin`.
 */
export function recentPeriodoKeys(
  catalog: PeriodosCatalog | null | undefined,
  limit: number,
): string[] {
  if (!catalog || limit <= 0) return [];
  return catalog.periods
    .filter((p) => p.key !== SIN_PERIODO_KEY)
    .slice(0, limit)
    .map((p) => p.key);
}

/** Normaliza query/`periodo=` a lista de claves (sin `todos`). */
export function normalizePeriodoKeys(periodo: unknown): string[] {
  const raw = Array.isArray(periodo)
    ? periodo
    : periodo == null || periodo === ""
      ? []
      : String(periodo).split(",");
  const keys = raw
    .map((k) => String(k || "").trim())
    .filter((k) => k && k !== TODOS_PERIODO_KEY);
  return [...new Set(keys)];
}

/** Rutas donde `?periodo=` filtra datos en pantalla (FilterPeriodo). */
export function routeUsesPeriodoQuery(path: string): boolean {
  const p = (path.split("?")[0] || "/").replace(/\/+$/, "") || "/";

  // `/` (home) siempre muestra el período vigente: no usa `?periodo=`.
  if (p === "/actas") return true;
  if (p === "/diputados" || p === "/senadores") return true;
  if (p === "/diputados/bloques" || p === "/senadores/partidos") return true;
  if (/^\/diputados\/bloques\/[^/]+$/.test(p)) return true;
  if (/^\/senadores\/partidos\/[^/]+$/.test(p)) return true;
  if (/^\/diputados\/[^/]+\/afinidad$/.test(p)) return true;
  if (/^\/senadores\/[^/]+\/afinidad$/.test(p)) return true;
  if (/^\/diputados\/[^/]+$/.test(p)) return true;
  if (/^\/senadores\/[^/]+$/.test(p)) return true;

  return false;
}

export function isTodosPeriodoSelection(
  periodo: string | string[] | null | undefined,
): boolean {
  const keys = normalizePeriodoKeys(periodo);
  if (!keys.length) return true;
  return keys.includes(TODOS_PERIODO_KEY);
}

export function actaMatchesPeriodo(
  acta: ActaPeriodoRow,
  periodo: string | string[] | null | undefined,
  chamber: "diputados" | "senadores",
): boolean {
  if (isTodosPeriodoSelection(periodo)) return true;
  const keys = new Set(normalizePeriodoKeys(periodo));
  return keys.has(resolveActaPeriodoKey(acta, chamber));
}

export function filterActasByPeriodo<T extends ActaPeriodoRow>(
  actas: T[],
  periodo: string | string[] | null | undefined,
  chamber: "diputados" | "senadores",
): T[] {
  if (isTodosPeriodoSelection(periodo)) return actas;
  return actas.filter((a) => actaMatchesPeriodo(a, periodo, chamber));
}

type DateRange = { inicio?: string | null; fin?: string | null };

function parseMs(fecha: string | null | undefined): number | null {
  const iso = toIsoDateAr(fecha);
  if (!iso) return null;
  const t = new Date(`${iso}T12:00:00`).getTime();
  return Number.isNaN(t) ? null : t;
}

function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function memberMandatoRange(member: {
  periodoMandato?: DateRange | null;
  ceseFecha?: string | null;
  periodoReal?: DateRange | null;
  periodoLegal?: DateRange | null;
}): { inicio: string | null; fin: string | null } {
  if (member.periodoMandato?.inicio) {
    return {
      inicio: member.periodoMandato.inicio || null,
      fin: member.ceseFecha || member.periodoMandato.fin || null,
    };
  }
  const real = member.periodoReal;
  const legal = member.periodoLegal;
  return {
    inicio: real?.inicio || legal?.inicio || null,
    fin: real?.fin || legal?.fin || null,
  };
}

export function memberOverlapsDateRange(
  member: {
    periodoMandato?: DateRange | null;
    ceseFecha?: string | null;
    periodoReal?: DateRange | null;
    periodoLegal?: DateRange | null;
  },
  minFecha: string,
  maxFecha: string,
): boolean {
  const { inicio, fin } = memberMandatoRange(member);
  const mStart = parseMs(inicio);
  if (mStart == null) return false;
  const mEnd = parseMs(fin) ?? parseMs("9999-12-31")!;
  const pStart = parseMs(minFecha);
  const pEnd = parseMs(maxFecha);
  if (pStart == null || pEnd == null) return false;
  return rangesOverlap(mStart, mEnd, pStart, pEnd);
}

/**
 * Fecha de referencia para la composición de un período:
 * hoy si el período sigue abierto; si no, el último día del período.
 */
export function periodAsOfFecha(
  info: Pick<PeriodoInfo, "minFecha" | "maxFecha">,
  now = new Date(),
): string {
  const today = toIsoDateAr(now.toISOString()) || info.maxFecha;
  return today < info.maxFecha ? today : info.maxFecha;
}

/**
 * ¿El miembro estaba en el cargo en `asOfFecha` (YYYY-MM-DD)?
 * El cese es exclusivo (alineado a `isDiputadoActivo`: `ceseFecha > now`).
 */
export function memberActiveOnFecha(
  member: {
    periodoMandato?: DateRange | null;
    ceseFecha?: string | null;
    periodoReal?: DateRange | null;
    periodoLegal?: DateRange | null;
  },
  asOfFecha: string,
): boolean {
  const { inicio, fin } = memberMandatoRange(member);
  const mStart = parseMs(inicio);
  if (mStart == null) return false;
  const mEnd = parseMs(fin) ?? parseMs("9999-12-31")!;
  const asOf = parseMs(asOfFecha);
  if (asOf == null) return false;
  return mStart <= asOf && asOf < mEnd;
}

function memberMatchesSinglePeriodo(
  member: {
    periodoMandato?: DateRange | null;
    ceseFecha?: string | null;
    periodoReal?: DateRange | null;
    periodoLegal?: DateRange | null;
  },
  periodoKey: string,
  catalog: PeriodosCatalog,
): boolean {
  if (periodoKey === SIN_PERIODO_KEY) {
    const known = catalog.periods.filter((p) => p.key !== SIN_PERIODO_KEY);
    if (!known.length) return true;
    return !known.some((p) =>
      memberOverlapsDateRange(member, p.minFecha, p.maxFecha),
    );
  }
  const info = findPeriodo(catalog, periodoKey);
  if (!info) return false;
  // Composición al cierre (o hoy si sigue abierto): un cese mid-period
  // (p. ej. Ravier 28/11 dentro del 144) no debe inflar el conteo del bloque.
  return memberActiveOnFecha(member, periodAsOfFecha(info));
}

/**
 * ¿El miembro entra en los períodos seleccionados?
 * - vacío / todos: sí
 * - uno o más: solapa al menos uno (unión)
 */
export function memberMatchesPeriodo(
  member: {
    periodoMandato?: DateRange | null;
    ceseFecha?: string | null;
    periodoReal?: DateRange | null;
    periodoLegal?: DateRange | null;
  },
  periodo: string | string[] | null | undefined,
  catalog: PeriodosCatalog | null | undefined,
): boolean {
  if (isTodosPeriodoSelection(periodo)) return true;
  if (!catalog) return true;
  const keys = normalizePeriodoKeys(periodo);
  return keys.some((k) => memberMatchesSinglePeriodo(member, k, catalog));
}

export function filterMembersByPeriodo<
  T extends {
    periodoMandato?: DateRange | null;
    ceseFecha?: string | null;
    periodoReal?: DateRange | null;
    periodoLegal?: DateRange | null;
  },
>(
  members: T[],
  periodo: string | string[] | null | undefined,
  catalog: PeriodosCatalog | null | undefined,
): T[] {
  if (isTodosPeriodoSelection(periodo)) return members;
  return members.filter((m) => memberMatchesPeriodo(m, periodo, catalog));
}

type VotePeriodoFilter = {
  ranges: Array<{ min: string; max: string }>;
  includeSin: boolean;
  knownRanges: Array<{ min: string; max: string }>;
};

function buildVotePeriodoFilter(
  keys: string[],
  catalog: PeriodosCatalog,
): VotePeriodoFilter {
  const ranges: Array<{ min: string; max: string }> = [];
  let includeSin = false;
  for (const key of keys) {
    if (key === SIN_PERIODO_KEY) {
      includeSin = true;
      continue;
    }
    const info = findPeriodo(catalog, key);
    if (info?.minFecha && info.maxFecha) {
      ranges.push({ min: info.minFecha, max: info.maxFecha });
    }
  }
  const knownRanges = catalog.periods
    .filter((p) => p.key !== SIN_PERIODO_KEY && p.minFecha && p.maxFecha)
    .map((p) => ({ min: p.minFecha, max: p.maxFecha }));
  return { ranges, includeSin, knownRanges };
}

function voteMatchesFilter(
  iso: string | null,
  filter: VotePeriodoFilter,
): boolean {
  if (!iso) return filter.includeSin;
  for (const r of filter.ranges) {
    if (r.min <= iso && iso <= r.max) return true;
  }
  if (filter.includeSin) {
    return !filter.knownRanges.some((r) => r.min <= iso && iso <= r.max);
  }
  return false;
}

/** Filtra votos de afinidad por rango(s) de fechas del/los período(s). */
export function filterVotesByPeriodo<T extends { fecha?: string | null }>(
  votes: T[],
  periodo: string | string[] | null | undefined,
  catalog: PeriodosCatalog | null | undefined,
): T[] {
  if (isTodosPeriodoSelection(periodo)) return votes;
  if (!catalog) return votes;
  const keys = normalizePeriodoKeys(periodo);
  if (!keys.length) return votes;
  const filter = buildVotePeriodoFilter(keys, catalog);
  if (!filter.ranges.length && !filter.includeSin) return [];
  return votes.filter((v) => voteMatchesFilter(toIsoDateAr(v.fecha), filter));
}

/** Filtra muchos miembros con votos (peers de afinidad) de una sola pasada. */
export function filterAffinityPeersByPeriodo<
  T extends { votes?: Array<{ fecha?: string | null }> | null },
>(
  peers: T[],
  periodo: string | string[] | null | undefined,
  catalog: PeriodosCatalog | null | undefined,
): T[] {
  if (isTodosPeriodoSelection(periodo) || !catalog) return peers;
  const keys = normalizePeriodoKeys(periodo);
  if (!keys.length) return peers;
  const filter = buildVotePeriodoFilter(keys, catalog);
  if (!filter.ranges.length && !filter.includeSin) {
    return peers.map((p) => ({ ...p, votes: [] }));
  }
  return peers.map((p) => ({
    ...p,
    votes: (p.votes || []).filter((v) =>
      voteMatchesFilter(toIsoDateAr(v.fecha), filter),
    ),
  }));
}

type MemberPeriodoLike = {
  periodoMandato?: DateRange | null;
  ceseFecha?: string | null;
  periodoReal?: DateRange | null;
  periodoLegal?: DateRange | null;
};

/**
 * Reescribe el timeline: barra = integrantes que solapan el período;
 * las actas originales quedan como `secondaryCount`.
 */
export function periodosWithMemberCounts<T extends MemberPeriodoLike>(
  periods: PeriodoInfo[],
  members: T[],
  opts?: { countNoun?: string; secondaryNoun?: string },
): PeriodoInfo[] {
  const countNoun = opts?.countNoun || "integrantes";
  const secondaryNoun = opts?.secondaryNoun || "votaciones";
  const known = periods.filter((p) => p.key !== SIN_PERIODO_KEY);

  return periods.map((p) => {
    const actasCount = p.count;
    let membersCount: number;
    if (p.key === SIN_PERIODO_KEY) {
      membersCount = members.filter(
        (m) =>
          !known.some((k) =>
            memberOverlapsDateRange(m, k.minFecha, k.maxFecha),
          ),
      ).length;
    } else {
      membersCount = members.filter((m) =>
        memberActiveOnFecha(m, periodAsOfFecha(p)),
      ).length;
    }
    return {
      ...p,
      count: membersCount,
      countNoun,
      secondaryCount: actasCount,
      secondaryNoun,
    };
  });
}
