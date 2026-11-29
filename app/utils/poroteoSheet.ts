import {
  parsePoroteoVoto,
  poroteoGroupColors,
  voteOf,
  type PoroteoMember,
  type PoroteoVoto,
  type PoroteoVotes,
} from "./poroteo";
import { POROTEO_ACTIONS } from "./poroteoExportDesign";

/** Utilidades para importar/copiar la vista Excel del Poroteo. */

const VOTO_LABEL = Object.fromEntries(
  POROTEO_ACTIONS.map((a) => [a.tipo, a.label]),
) as Record<PoroteoVoto, string>;

function norm(s: unknown) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Parser CSV mínimo (comillas, saltos de línea en celdas, BOM). */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const delim =
    delimiter ??
    (() => {
      const first = src.split(/\r?\n/, 1)[0] ?? "";
      const counts = [",", ";", "\t"].map((d) => [d, first.split(d).length]);
      counts.sort((a, b) => Number(b[1]) - Number(a[1]));
      return String(counts[0]![0]);
    })();

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export interface PoroteoImportResult {
  changes: Array<{ id: string; tipo: PoroteoVoto }>;
  notFound: string[];
  invalid: number;
}

/**
 * Cruza un CSV con los miembros (por columna ID o Nombre) y devuelve los
 * votos a asignar. Las celdas de voto vacías se ignoran.
 */
export function importPoroteoCsv(
  text: string,
  members: PoroteoMember[],
): PoroteoImportResult {
  const rows = parseCsv(text);
  const header = (rows[0] ?? []).map(norm);
  const votoIdx = header.findIndex((h) => h === "voto" || h === "vote");
  const idIdx = header.findIndex((h) => h === "id");
  const nombreIdx = header.findIndex(
    (h) => h === "nombre" || h === "legislador" || h === "name",
  );
  if (votoIdx < 0 || (idIdx < 0 && nombreIdx < 0)) {
    throw new Error(
      "El CSV necesita una fila de encabezado con la columna «Voto» y «ID» o «Nombre».",
    );
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const byName = new Map<string, PoroteoMember>();
  for (const m of members) {
    for (const n of [m.nombreCompleto, `${m.apellido} ${m.nombre}`]) {
      const k = norm(n);
      if (k && !byName.has(k)) byName.set(k, m);
    }
  }

  const result: PoroteoImportResult = { changes: [], notFound: [], invalid: 0 };
  for (const row of rows.slice(1)) {
    const rawVoto = row[votoIdx] ?? "";
    if (rawVoto.trim() === "") continue;
    const rawId = idIdx >= 0 ? (row[idIdx] ?? "").trim() : "";
    const rawName = nombreIdx >= 0 ? (row[nombreIdx] ?? "").trim() : "";
    const member =
      (rawId && byId.get(rawId)) || (rawName && byName.get(norm(rawName)));
    if (!member) {
      result.notFound.push(rawName || rawId);
      continue;
    }
    const tipo = parsePoroteoVoto(rawVoto);
    if (!tipo) {
      result.invalid++;
      continue;
    }
    result.changes.push({ id: member.id, tipo });
  }
  return result;
}

interface SheetRow {
  cells: string[];
  tipo: PoroteoVoto;
}

function sheetData(
  members: PoroteoMember[],
  votes: PoroteoVotes,
  groupField: "bloque" | "partido",
) {
  const hasBanca = members.some(
    (m) => m.banca != null && Number.isFinite(Number(m.banca)),
  );
  const header = [
    "Nombre",
    groupField === "bloque" ? "Bloque" : "Partido",
    "Provincia",
    ...(hasBanca ? ["Banca"] : []),
    "Voto",
  ];
  const rows: SheetRow[] = members.map((m) => {
    const tipo = voteOf(votes, m.id);
    return {
      tipo,
      cells: [
        m.nombreCompleto || m.apellido || m.id,
        (groupField === "bloque" ? m.bloque : m.partido)?.trim() || "",
        m.provincia?.trim() || "",
        ...(hasBanca ? [m.banca != null ? String(m.banca) : ""] : []),
        VOTO_LABEL[tipo],
      ],
    };
  });
  return { header, rows };
}

/** Texto plano separado por tabs: pega en celdas en Excel / Sheets. */
export function buildPoroteoTsv(
  members: PoroteoMember[],
  votes: PoroteoVotes,
  groupField: "bloque" | "partido",
) {
  const { header, rows } = sheetData(members, votes, groupField);
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ");
  return [header, ...rows.map((r) => r.cells)]
    .map((r) => r.map(clean).join("\t"))
    .join("\r\n");
}

/** Tabla HTML con colores en la columna Voto (texto enriquecido para Excel). */
export function buildPoroteoHtmlTable(
  members: PoroteoMember[],
  votes: PoroteoVotes,
  groupField: "bloque" | "partido",
) {
  const { header, rows } = sheetData(members, votes, groupField);
  const colors = poroteoGroupColors();
  const th = header
    .map(
      (h) =>
        `<th style="background:#f3f4f6;font-weight:bold;border:1px solid #d1d5db;text-align:left">${escapeHtml(h)}</th>`,
    )
    .join("");
  const body = rows
    .map((r) => {
      const last = r.cells.length - 1;
      const tds = r.cells
        .map((c, i) => {
          const base = "border:1px solid #d1d5db";
          if (i !== last) return `<td style="${base}">${escapeHtml(c)}</td>`;
          const color = r.tipo === "indeciso" ? "#111827" : "#ffffff";
          return `<td style="${base};background:${colors[r.tipo]};color:${color};font-weight:bold">${escapeHtml(c)}</td>`;
        })
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");
  return `<table style="border-collapse:collapse"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
}

export async function copyTextToClipboard(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  const ok = document.execCommand("copy");
  document.body.removeChild(ta);
  if (!ok) throw new Error("El navegador bloqueó el portapapeles");
}

/** Copia HTML (colores) + texto plano; cae a solo texto si no hay soporte. */
export async function copyRichToClipboard(html: string, plain: string) {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    return;
  }
  await copyTextToClipboard(plain);
}
