import {
  poroteoLegendLabel,
  voteOf,
  type PoroteoMember,
  type PoroteoVotes,
  type PoroteoVoto,
} from "./poroteo";
import { POROTEO_VOTO_ORDER } from "./votoTipo";

export type PoroteoCsvMode = "members" | "group" | "provincia";
export type PoroteoCsvDelimiter = "," | ";";
export type PoroteoCsvColumn =
  "id" | "nombre" | "grupo" | "provincia" | "banca" | "voto";

export interface PoroteoCsvOptions {
  mode: PoroteoCsvMode;
  delimiter: PoroteoCsvDelimiter;
  includeHeader: boolean;
  includeBom: boolean;
  columns: PoroteoCsvColumn[];
  votesFilter: PoroteoVoto[];
}

export function defaultPoroteoCsvOptions(hasBanca: boolean): PoroteoCsvOptions {
  return {
    mode: "members",
    delimiter: ",",
    includeHeader: true,
    includeBom: true,
    columns: hasBanca
      ? ["nombre", "grupo", "provincia", "banca", "voto"]
      : ["nombre", "grupo", "provincia", "voto"],
    votesFilter: [...POROTEO_VOTO_ORDER],
  };
}

function escapeCsvCell(raw: string | number | null | undefined, delim: string) {
  const value = raw == null ? "" : String(raw);
  if (
    value.includes(delim) ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r")
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCsvRow(
  cells: Array<string | number | null | undefined>,
  delimiter: PoroteoCsvDelimiter,
) {
  return cells.map((c) => escapeCsvCell(c, delimiter)).join(delimiter);
}

export interface PoroteoCsvResult {
  content: string;
  rowCount: number;
  previewLines: string[];
}

export function buildPoroteoCsv(
  members: PoroteoMember[],
  votes: PoroteoVotes,
  groupField: "bloque" | "partido",
  options: PoroteoCsvOptions,
): PoroteoCsvResult {
  const groupLabel = groupField === "bloque" ? "Bloque" : "Partido";
  const lines: string[] = [];

  if (options.mode === "members") {
    const allowedVotes = new Set(options.votesFilter);
    const cols: PoroteoCsvColumn[] = options.columns.length
      ? options.columns
      : ["nombre", "voto"];

    const headerLabels: Record<PoroteoCsvColumn, string> = {
      id: "ID",
      nombre: "Nombre",
      grupo: groupLabel,
      provincia: "Provincia",
      banca: "Banca",
      voto: "Voto",
    };

    if (options.includeHeader) {
      lines.push(
        formatCsvRow(
          cols.map((c) => headerLabels[c]),
          options.delimiter,
        ),
      );
    }

    const sorted = [...members].sort((a, b) =>
      (a.nombreCompleto || a.id).localeCompare(b.nombreCompleto || b.id, "es"),
    );

    let rowCount = 0;
    for (const m of sorted) {
      const voto = voteOf(votes, m.id);
      if (!allowedVotes.has(voto)) continue;
      const grupo =
        (groupField === "bloque" ? m.bloque : m.partido)?.trim() || "";
      const values: Record<PoroteoCsvColumn, string | number> = {
        id: m.id,
        nombre: m.nombreCompleto || m.apellido || m.id,
        grupo,
        provincia: m.provincia?.trim() || "",
        banca: m.banca != null ? m.banca : "",
        voto: poroteoLegendLabel(voto),
      };
      lines.push(
        formatCsvRow(
          cols.map((c) => values[c]),
          options.delimiter,
        ),
      );
      rowCount++;
    }

    const body = lines.join("\r\n");
    return {
      content: options.includeBom ? `\uFEFF${body}` : body,
      rowCount,
      previewLines: lines.slice(0, 6),
    };
  }

  // Modo resumen: por bloque/partido o por provincia
  const summaryLabel = options.mode === "group" ? groupLabel : "Provincia";
  if (options.includeHeader) {
    lines.push(
      formatCsvRow(
        [
          summaryLabel,
          ...POROTEO_VOTO_ORDER.map((v) => poroteoLegendLabel(v)),
          "Total",
        ],
        options.delimiter,
      ),
    );
  }

  const buckets = new Map<string, Record<PoroteoVoto, number>>();
  for (const m of members) {
    const raw =
      options.mode === "group"
        ? (groupField === "bloque" ? m.bloque : m.partido)?.trim() ||
          `Sin ${groupField}`
        : m.provincia?.trim() || "Sin provincia";
    let counts = buckets.get(raw);
    if (!counts) {
      counts = {
        afirmativo: 0,
        negativo: 0,
        indeciso: 0,
        abstencion: 0,
        ausente: 0,
      };
      buckets.set(raw, counts);
    }
    const voto = voteOf(votes, m.id);
    counts[voto] += 1;
  }

  const entries = [...buckets.entries()].sort((a, b) => {
    const totalA = Object.values(a[1]).reduce((s, n) => s + n, 0);
    const totalB = Object.values(b[1]).reduce((s, n) => s + n, 0);
    return totalB - totalA || a[0].localeCompare(b[0], "es");
  });

  for (const [label, counts] of entries) {
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    lines.push(
      formatCsvRow(
        [label, ...POROTEO_VOTO_ORDER.map((v) => counts[v]), total],
        options.delimiter,
      ),
    );
  }

  const body = lines.join("\r\n");
  return {
    content: options.includeBom ? `\uFEFF${body}` : body,
    rowCount: entries.length,
    previewLines: lines.slice(0, 6),
  };
}
