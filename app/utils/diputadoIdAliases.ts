/**
 * Unificación virtual de IDs HCDN de reelecciones.
 *
 * La HCDN asigna un ID nuevo por inscripción/mandato. Misma lógica que
 * `esjs-argentina-datos-api` (`unifyPersonas.ts`) y el career (`personKey` + gap).
 */

import { personKeyFromParts, yearsBetweenPeriods } from "./memberCareer";

export const DIPUTADO_PERSONA_MAX_GAP_YEARS = 12;

type MandatoRow = {
  id: string;
  apellido?: string | null;
  nombre?: string | null;
  provincia?: string | null;
  periodoMandato?: { inicio?: string | null; fin?: string | null } | null;
  ceseFecha?: string | null;
};

function preferCanonicalId(a: string, b: string): string {
  const aGen = a.startsWith("HCDN-GEN-");
  const bGen = b.startsWith("HCDN-GEN-");
  if (aGen !== bGen) return aGen ? b : a;
  return a >= b ? a : b;
}

/** oldId → canonicalId (solo entradas donde difieren). */
export function buildDiputadoIdAliasesFromRaw(
  rows: MandatoRow[],
  maxGapYears: number = DIPUTADO_PERSONA_MAX_GAP_YEARS,
): Record<string, string> {
  const byKey = new Map<string, MandatoRow[]>();
  for (const row of rows) {
    if (!row?.id) continue;
    const key = personKeyFromParts({
      apellido: row.apellido,
      nombre: row.nombre,
      provincia: row.provincia,
    });
    if (!key) continue;
    const list = byKey.get(key);
    if (list) list.push(row);
    else byKey.set(key, [row]);
  }

  const aliases: Record<string, string> = {};

  for (const group of byKey.values()) {
    const byId = new Map<
      string,
      { id: string; inicio: string; fin: string | null }
    >();
    for (const row of group) {
      const id = String(row.id);
      const inicio = String(row.periodoMandato?.inicio || "");
      if (!inicio) continue;
      const fin = row.periodoMandato?.fin
        ? String(row.periodoMandato.fin)
        : row.ceseFecha
          ? String(row.ceseFecha)
          : null;
      const prev = byId.get(id);
      if (!prev || inicio >= prev.inicio) {
        byId.set(id, { id, inicio, fin });
      }
    }

    const members = [...byId.values()].sort((a, b) =>
      a.inicio.localeCompare(b.inicio),
    );
    if (members.length < 2) continue;

    const accepted: typeof members = [];
    for (const m of members) {
      const ok =
        !accepted.length ||
        accepted.some(
          (k) => yearsBetweenPeriods(m, k) <= maxGapYears,
        );
      if (ok) accepted.push(m);
    }

    const acceptedIds = [...new Set(accepted.map((m) => m.id))];
    if (acceptedIds.length < 2) continue;

    let canonical = acceptedIds[0]!;
    let bestInicio = "";
    for (const m of accepted) {
      if (m.inicio > bestInicio) {
        bestInicio = m.inicio;
        canonical = m.id;
      } else if (m.inicio === bestInicio) {
        canonical = preferCanonicalId(canonical, m.id);
      }
    }

    for (const id of acceptedIds) {
      if (id !== canonical) aliases[id] = canonical;
    }
  }

  return aliases;
}

export function resolveDiputadoCanonicalId(
  id: string,
  aliases: Record<string, string> | null | undefined,
): string {
  const key = String(id || "");
  if (!key) return key;
  return aliases?.[key] || key;
}

/** Reescribe `id` al canónico y completa `idsAnteriores`. */
export function applyDiputadoIdAliases<T extends MandatoRow>(
  rows: T[],
  aliases: Record<string, string>,
): Array<T & { id: string; idsAnteriores?: string[] }> {
  if (!aliases || !Object.keys(aliases).length) {
    return rows as Array<T & { id: string; idsAnteriores?: string[] }>;
  }

  const anterioresByCanonical = new Map<string, Set<string>>();
  for (const [oldId, canonical] of Object.entries(aliases)) {
    let set = anterioresByCanonical.get(canonical);
    if (!set) {
      set = new Set();
      anterioresByCanonical.set(canonical, set);
    }
    set.add(oldId);
  }

  return rows.map((row) => {
    const originalId = String(row.id);
    const canonical = aliases[originalId] || originalId;
    const anteriores = anterioresByCanonical.get(canonical);
    if (canonical === originalId && !anteriores?.size) {
      return row as T & { id: string; idsAnteriores?: string[] };
    }
    return {
      ...row,
      id: canonical,
      ...(anteriores?.size
        ? { idsAnteriores: [...anteriores].sort() }
        : {}),
    };
  });
}
