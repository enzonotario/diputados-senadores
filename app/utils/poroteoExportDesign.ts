import type { PoroteoVoto } from "./poroteo";

/** Opciones de diseño de la imagen exportable del Poroteo. */
export type PoroteoExportLayout = "tablero" | "clasico";

export interface PoroteoExportDesign {
  /** `tablero`: réplica del panel del recinto (si la cámara lo tiene). */
  layout: PoroteoExportLayout;
  backgroundColor: string;
  showPhotos: boolean;
  /** Cubre la foto con el color del voto (semitransparente). */
  showVoteTint: boolean;
  /** Tablero: fotos de legisladores en las bancas (no es parte del tablero real). */
  boardPhotos: boolean;
  showTitle: boolean;
  showCounters: boolean;
  showFooter: boolean;
  showSeatApellidos: boolean;
  showSeatNombres: boolean;
}

export const EXPORT_DESIGN_DEFAULTS: PoroteoExportDesign = {
  layout: "clasico",
  backgroundColor: "#0a0a0a",
  showPhotos: true,
  showVoteTint: true,
  boardPhotos: false,
  showTitle: true,
  showCounters: true,
  showFooter: true,
  showSeatApellidos: false,
  showSeatNombres: false,
};

/** Cámaras con réplica del tablero real. */
export function chamberHasBoard(chamber: string) {
  return chamber === "senadores" || chamber === "diputados";
}

/** Diseño por defecto: tablero real si la cámara lo tiene. */
export function getExportDesignDefaults(chamber: string): PoroteoExportDesign {
  return {
    ...EXPORT_DESIGN_DEFAULTS,
    layout: chamberHasBoard(chamber) ? "tablero" : "clasico",
  };
}

export const EXPORT_BG_PRESETS = [
  { label: "Oscuro", value: "#0a0a0a" },
  { label: "Claro", value: "#ffffff" },
  { label: "Slate", value: "#0f172a" },
  { label: "Crema", value: "#f5f0e8" },
] as const;

export function hexLuminance(hex: string): number {
  const raw = hex.trim().replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const m = full.match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 0;
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = toLin(parseInt(m[1]!, 16));
  const g = toLin(parseInt(m[2]!, 16));
  const b = toLin(parseInt(m[3]!, 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function buildPoroteoExportStyles(design: PoroteoExportDesign) {
  const isLight = hexLuminance(design.backgroundColor) > 0.45;
  return {
    rootStyle: {
      backgroundColor: design.backgroundColor,
      color: isLight ? "#111827" : "#ffffff",
      borderRadius: "16px",
      padding: "32px",
    } as Record<string, string>,
    /** Título siempre legible: chip neutro sobre cualquier fondo. */
    titleStyle: {
      color: "#111827",
      backgroundColor: "rgba(255,255,255,0.92)",
      boxShadow: "0 1px 2px rgba(0,0,0,0.12)",
    } as Record<string, string>,
    mutedColor: isLight ? "#6b7280" : "#9ca3af",
    forcedColorMode: (isLight ? "light" : "dark") as "dark" | "light",
  };
}

export type PoroteoAction = {
  tipo: PoroteoVoto;
  label: string;
  short: string;
  color: "success" | "error" | "warning" | "info" | "neutral";
};

export const POROTEO_ACTIONS: PoroteoAction[] = [
  { tipo: "afirmativo", label: "A favor", short: "Favor", color: "success" },
  { tipo: "negativo", label: "En contra", short: "Contra", color: "error" },
  { tipo: "indeciso", label: "Indecisos", short: "Indec.", color: "warning" },
  { tipo: "abstencion", label: "Abstención", short: "Abst.", color: "info" },
  { tipo: "ausente", label: "Ausentes", short: "Aus.", color: "neutral" },
];
