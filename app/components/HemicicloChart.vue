<script setup lang="ts">
import { bloquePath } from "@/utils/bloque";
import { partidoPath } from "@/utils/partido";
import {
  RECINTO_SEATS as DIPUTADOS_RECINTO_SEATS,
  RECINTO_VIEWBOX as DIPUTADOS_RECINTO_VIEWBOX,
} from "@/lib/diputados-recinto-layout";
import {
  SENADORES_RECINTO_SEATS,
  SENADORES_RECINTO_VIEWBOX,
} from "@/lib/senadores-recinto-layout";

/** Miembro mínimo para hemiciclo (diputado o senador). */
export type HemicicloMember = {
  id: string;
  foto?: string | null;
  nombreCompleto?: string;
  apellido?: string;
  nombre?: string;
  nombreDePila?: string;
  provincia?: string;
  bloque?: string | null;
  partido?: string;
  tipoVoto?: string;
  /** Banca física del recinto (HCDN 0–256 o Senado 0–72). */
  banca?: number | null;
  /** Solo placeholders: grupo de asiento del miembro que dejó la banca. */
  vacantSeatGroup?: string;
  /** Solo el asiento del podio: quien preside la sesión. */
  presiding?: boolean;
};

const props = withDefaults(
  defineProps<{
    /** Preferido: lista unificada */
    members?: HemicicloMember[];
    /** Alias cámara Diputados */
    diputados?: HemicicloMember[];
    /** Alias cámara Senadores */
    senadores?: HemicicloMember[];
    /** Presidente de la sesión: asiento en el centro del hemiciclo. */
    president?: HemicicloMember | null;
    groupColors: Record<string, string>;
    groupBy?:
      "bloque" | "partido" | "tipoVoto" | ((d: HemicicloMember) => string);
    /**
     * Criterio de ordenamiento de bancas cuando no hay layout de recinto.
     * `auto`: respeta `groupBy` para bloque/partido y ordena por bloque/partido
     * cuando `groupBy === "tipoVoto"` (evita que las bancas salten al cambiar voto).
     */
    seatGroupBy?:
      "auto" | "bloque" | "partido" | ((d: HemicicloMember) => string);
    groupOrder?: string[];
    groupLabel?: (key: string) => string;
    clickable?: boolean;
    showLegend?: boolean;
    /** Fotos en los asientos (caro en home: ~257 requests). Default true. */
    showPhotos?: boolean;
    /** Cubre la foto con el color del grupo (semitransparente). */
    tintPhotos?: boolean;
    /** Tooltip al hover de bancas. Apagar en miniaturas (p. ej. dock del Poroteo). */
    showTooltip?: boolean;
    /** Apellido debajo de cada banca (truncate). */
    showSeatApellidos?: boolean;
    /** Nombre debajo del apellido (requiere showSeatApellidos). */
    showSeatNombres?: boolean;
    /** Sin relleno del hemiciclo: deja ver el fondo del contenedor. */
    transparentFloor?: boolean;
    /**
     * Si true, el click emite `select` en lugar de navegar a la ficha.
     * Útil para el Poroteo (asignar voto).
     */
    editable?: boolean;
    /** Forzar paleta clara/oscura (p. ej. card de export). */
    forcedColorMode?: "light" | "dark" | null;
    groupTo?: (key: string) => string | null | undefined;
    /** Base path para ficha: /diputados | /senadores */
    memberBasePath?: string;
    /**
     * `recinto`: coordenadas oficiales HCDN (requiere `banca`).
     * `grouped`: empaquetado por bloque/partido/voto.
     * `auto`: recinto si hay suficientes bancas (default).
     */
    seatLayout?: "grouped" | "recinto" | "auto";
    /**
     * Geometría del recinto. `auto`: senadores si max(banca)≤72 o el
     * `memberBasePath` apunta a /senadores; si no, diputados.
     */
    recintoChamber?: "auto" | "diputados" | "senadores";
    /** En modo recinto, dibujar bancas vacías en gris. */
    showVacantSeats?: boolean;
  }>(),
  {
    groupBy: "partido",
    seatGroupBy: "auto",
    clickable: true,
    showLegend: true,
    showPhotos: true,
    tintPhotos: false,
    showTooltip: true,
    showSeatApellidos: false,
    showSeatNombres: false,
    transparentFloor: false,
    editable: false,
    forcedColorMode: null,
    memberBasePath: "/senadores",
    president: null,
    seatLayout: "auto",
    recintoChamber: "auto",
    showVacantSeats: true,
  },
);

const emit = defineEmits<{
  select: [member: HemicicloMember];
}>();

const colorMode = useColorMode();
const isDark = computed(() => {
  if (props.forcedColorMode === "dark") return true;
  if (props.forcedColorMode === "light") return false;
  return colorMode.value === "dark";
});
const uid = useId();

const rawItems = computed(
  () => props.members || props.diputados || props.senadores || [],
);

/**
 * Quien preside puede ser un miembro de la cámara (p. ej. Abdala presidiendo
 * el Senado, o una vicepresidenta de Diputados) y no el presidente titular.
 * En ese caso su banca queda vacía y él ocupa el asiento del presidente.
 */
const presidingMember = computed(() => {
  const id = props.president?.id ? String(props.president.id) : "";
  if (!id) return null;
  return rawItems.value.find((d) => String(d.id) === id) ?? null;
});

/** Asientos de la cámara: el miembro que preside se reemplaza por una banca vacía. */
const items = computed<HemicicloMember[]>(() => {
  const presiding = presidingMember.value;
  if (!presiding) return rawItems.value;
  return rawItems.value.map((d) =>
    d === presiding
      ? {
          id: "vacant-presidente",
          nombreCompleto: "Banca vacante",
          banca: presiding.banca ?? null,
          vacantSeatGroup: seatGroupKey(presiding),
        }
      : d,
  );
});

/** Miembro que se dibuja en el asiento del presidente (conserva su voto, si votó). */
const presidentMember = computed<HemicicloMember | null>(() => {
  const president = props.president;
  if (!president) return null;
  return {
    ...president,
    tipoVoto:
      presidingMember.value?.tipoVoto || president.tipoVoto || PRESIDENT_GROUP,
    presiding: true,
  };
});

/** Layout oficial si hay suficientes `banca` en los miembros. */
const useRecintoLayout = computed(() => {
  if (props.seatLayout === "grouped") return false;
  const withBanca = rawItems.value.filter(
    (d) => d.banca != null && Number.isFinite(Number(d.banca)),
  ).length;
  if (withBanca < 20) return false;
  return props.seatLayout === "recinto" || props.seatLayout === "auto";
});

/** Mayor `banca` entre miembros (string o number). */
const membersMaxBanca = computed(() => {
  let max = 0;
  for (const m of rawItems.value) {
    if (m.banca == null) continue;
    const b = Number(m.banca);
    if (Number.isFinite(b) && b > max) max = b;
  }
  return max;
});

/**
 * HCDN (≤256) vs Senado (≤72). Prioriza `recintoChamber`, luego el rango de
 * bancas ocupadas (más fiable que `memberBasePath` tras minify/hydration).
 */
const useSenadoresRecinto = computed(() => {
  if (props.recintoChamber === "senadores") return true;
  if (props.recintoChamber === "diputados") return false;
  const max = membersMaxBanca.value;
  if (max > 0 && max <= 72) return true;
  if (max > 72) return false;
  return Boolean(props.memberBasePath?.includes("senadores"));
});

const recintoSeats = computed(() =>
  useSenadoresRecinto.value
    ? SENADORES_RECINTO_SEATS
    : DIPUTADOS_RECINTO_SEATS,
);

const recintoViewBox = computed(() =>
  useSenadoresRecinto.value
    ? SENADORES_RECINTO_VIEWBOX
    : DIPUTADOS_RECINTO_VIEWBOX,
);

const recintoMaxBanca = computed(() => {
  let max = 1;
  for (const s of recintoSeats.value) {
    if (s.banca > max) max = s.banca;
  }
  return max;
});

function groupKey(d: HemicicloMember): string {
  if (d.id.startsWith("vacant-")) return "__vacant__";
  if (typeof props.groupBy === "function") return props.groupBy(d);
  if (props.groupBy === "tipoVoto") {
    return (d.tipoVoto || "ausente").toLowerCase();
  }
  if (props.groupBy === "bloque") {
    return d.bloque || "Sin bloque";
  }
  return d.partido || "Sin partido";
}

const autoPoliticalSeatField = computed<"bloque" | "partido">(() => {
  const list = rawItems.value;
  if (!list.length) return "bloque";
  let withBloque = 0;
  let withPartido = 0;
  for (const d of list) {
    if (d.bloque?.trim()) withBloque++;
    if (d.partido?.trim()) withPartido++;
  }
  if (
    withBloque > 0 &&
    (withPartido === 0 || withBloque >= list.length * 0.5)
  ) {
    return "bloque";
  }
  return "partido";
});

function seatGroupKey(d: HemicicloMember): string {
  if (d.id.startsWith("vacant-")) return d.vacantSeatGroup ?? "__vacant__";
  if (typeof props.seatGroupBy === "function") return props.seatGroupBy(d);
  if (props.seatGroupBy === "bloque") {
    return d.bloque?.trim() || d.partido?.trim() || "Sin bloque";
  }
  if (props.seatGroupBy === "partido") {
    return d.partido?.trim() || d.bloque?.trim() || "Sin partido";
  }
  if (typeof props.groupBy === "function") return props.groupBy(d);
  if (props.groupBy === "bloque") {
    return d.bloque?.trim() || "Sin bloque";
  }
  if (props.groupBy === "partido") {
    return d.partido?.trim() || "Sin partido";
  }
  // groupBy === "tipoVoto": ordenar por bloque/partido (posición estable).
  if (autoPoliticalSeatField.value === "bloque") {
    return d.bloque?.trim() || d.partido?.trim() || "Sin bloque";
  }
  return d.partido?.trim() || d.bloque?.trim() || "Sin partido";
}

function colorFor(d: HemicicloMember): string {
  if (d.id.startsWith("vacant-")) return "#a9a9a9";
  return props.groupColors[groupKey(d)] ?? "#6b7280";
}

function labelFor(key: string): string {
  return props.groupLabel?.(key) ?? key;
}

function groupMeta(d: HemicicloMember) {
  return d.bloque || d.partido || "";
}

function groupMetaPath(d: HemicicloMember) {
  if (d.bloque) return bloquePath(d.bloque);
  if (d.partido) return partidoPath(d.partido);
  return null;
}

const groupConteo = computed(() => {
  // Cuenta a todos los votantes, incluido quien preside (su banca está vacía).
  const map: Record<string, number> = {};
  for (const d of rawItems.value) {
    const k = groupKey(d);
    if (k === "__vacant__") continue;
    map[k] = (map[k] || 0) + 1;
  }
  return map;
});

const groupsOrdenados = computed(() => {
  const keys = Object.keys(groupConteo.value);
  if (props.groupOrder?.length) {
    const order = props.groupOrder;
    return keys.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return (groupConteo.value[b] || 0) - (groupConteo.value[a] || 0);
    });
  }
  return keys.sort(
    (a, b) => (groupConteo.value[b] || 0) - (groupConteo.value[a] || 0),
  );
});

const seatGroupConteo = computed(() => {
  const map: Record<string, number> = {};
  for (const d of items.value) {
    const k = seatGroupKey(d);
    if (k === "__vacant__") continue;
    map[k] = (map[k] || 0) + 1;
  }
  return map;
});

const seatGroupsOrdenados = computed(() => {
  const keys = Object.keys(seatGroupConteo.value);
  const useGroupOrder =
    props.groupOrder?.length &&
    props.seatGroupBy === "auto" &&
    props.groupBy !== "tipoVoto";
  if (useGroupOrder) {
    const order = props.groupOrder!;
    return keys.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return (
        (seatGroupConteo.value[b] || 0) - (seatGroupConteo.value[a] || 0) ||
        a.localeCompare(b, "es")
      );
    });
  }
  return keys.sort(
    (a, b) =>
      (seatGroupConteo.value[b] || 0) - (seatGroupConteo.value[a] || 0) ||
      a.localeCompare(b, "es"),
  );
});

// --- Geometría del hemiciclo (escala según cantidad de bancas) ---
// Ancho del contenedor (no solo viewport): el sticky del Poroteo es angosto y el
// zoom del browser cambia los CSS px de min-width, lo que rompía el layout.
const chartRootRef = ref<HTMLElement | null>(null);
const { width: chartWidth } = useElementSize(chartRootRef);
const isDesktop = computed(() => {
  const w = chartWidth.value;
  if (w > 0) return w >= 420;
  // Antes del primer layout: asumir desktop para no saltar de geom chica → grande.
  if (!import.meta.client) return true;
  return window.matchMedia("(min-width: 768px)").matches;
});

const geom = computed(() => {
  if (useRecintoLayout.value) {
    const W = recintoViewBox.value.width;
    const H = recintoViewBox.value.height;
    const dotR = recintoSeats.value[1]?.r ?? 15.5;
    const cx = W / 2;
    const cy = H - 40;
    const angleMargin = (4 * Math.PI) / 180;
    const aLeft = Math.PI - angleMargin;
    const aRight = angleMargin;
    return {
      W,
      H,
      cx,
      cy,
      innerR: 200,
      outerR: Math.min(cx, cy) - 24,
      numRows: 6,
      dotR,
      pitch: dotR * 2.4,
      rowPitch: dotR * 2.4,
      aLeft,
      aRight,
      sweep: aLeft - aRight,
    };
  }

  const n = Math.max(1, items.value.length);
  const desktop = isDesktop.value;
  const showApellidos = props.showSeatApellidos;
  const showNombres = showApellidos && props.showSeatNombres;
  // Bloque de texto bajo cada banca (espacio radial extra entre filas).
  const labelBlock = showApellidos ? (showNombres ? 38 : 22) : 0;
  const labelCanvasExtra = showApellidos ? (showNombres ? 120 : 80) : 0;

  // Con labels: más filas y canvas más grande para poder abrir el pitch.
  const targetRows = showApellidos
    ? n <= 36
      ? 4
      : n <= 90
        ? 5
        : n <= 150
          ? 7
          : n <= 220
            ? 9
            : 10
    : n <= 36
      ? 3
      : n <= 90
        ? 4
        : n <= 150
          ? 6
          : n <= 220
            ? 7
            : 8;
  const compact = n <= 100;

  const baseW = desktop ? (compact ? 1080 : 1280) : compact ? 880 : 1000;
  const baseH = desktop ? (compact ? 580 : 680) : compact ? 440 : 500;
  const W = showApellidos ? Math.round(baseW * 1.22) : baseW;
  const H = baseH + labelCanvasExtra;
  const cx = W / 2;

  const maxDot = showApellidos
    ? desktop
      ? compact
        ? 22
        : 14
      : compact
        ? 16
        : 11
    : desktop
      ? compact
        ? 30
        : 17
      : compact
        ? 22
        : 13;
  const minDot = showApellidos
    ? desktop
      ? compact
        ? 12
        : 10
      : compact
        ? 10
        : 9
    : desktop
      ? compact
        ? 18
        : 14
      : compact
        ? 14
        : 11;
  // cy cerca de H-8 hacía que las bancas del borde inferior pintaran fuera del
  // viewBox (SVG con overflow:visible) y se montaran sobre la leyenda/contadores.
  const bottomPad = maxDot + 18 + labelBlock;
  const cy = H - bottomPad;

  const angleMargin = ((desktop ? (compact ? 6 : 4) : 8) * Math.PI) / 180;
  const aLeft = Math.PI - angleMargin;
  const aRight = angleMargin;
  const sweep = aLeft - aRight;

  type Geom = {
    W: number;
    H: number;
    cx: number;
    cy: number;
    innerR: number;
    outerR: number;
    numRows: number;
    dotR: number;
    /** Separación tangencial (arco) entre centros de banca. */
    pitch: number;
    /** Separación radial entre filas (incluye espacio para labels). */
    rowPitch: number;
    aLeft: number;
    aRight: number;
    sweep: number;
  };

  function pitchesFor(dotR: number): { pitch: number; rowPitch: number } {
    // Sin labels: hueco chico. Con labels: hueco ancho para el texto + bloque vertical.
    const gap = showApellidos
      ? Math.max(Math.round(dotR * 1.55), showNombres ? 34 : 28)
      : Math.max(3, Math.round(dotR * 0.22));
    const pitch = 2 * dotR + gap;
    const rowPitch = pitch + labelBlock;
    return { pitch, rowPitch };
  }

  function tryGeom(dotR: number, outerScale = 1): Geom | null {
    const { pitch, rowPitch } = pitchesFor(dotR);
    const pad = dotR + 12;
    const outerRMax = Math.min(cx - pad, cy - pad);
    const outerR = outerRMax * outerScale;

    let numRows = targetRows;
    // Evitar hemiciclo demasiado "grueso" radialmente
    while (numRows > 2 && (numRows - 1) * rowPitch > outerR * 0.62) {
      numRows -= 1;
    }

    const innerR = outerR - (numRows - 1) * rowPitch;
    if (innerR < Math.max(56, pad + 16)) return null;

    const radii = Array.from({ length: numRows }, (_, row) =>
      numRows === 1
        ? innerR
        : innerR + ((outerR - innerR) * row) / (numRows - 1),
    );
    const capacity = radii.reduce(
      (sum, r) => sum + Math.max(1, Math.floor((r * sweep) / pitch) + 1),
      0,
    );
    if (capacity < n) return null;

    return {
      W,
      H,
      cx,
      cy,
      innerR,
      outerR,
      numRows,
      dotR,
      pitch,
      rowPitch,
      aLeft,
      aRight,
      sweep,
    };
  }

  function capacityOf(g: Geom): number {
    const radii = Array.from({ length: g.numRows }, (_, row) =>
      g.numRows === 1
        ? g.innerR
        : g.innerR + ((g.outerR - g.innerR) * row) / (g.numRows - 1),
    );
    return radii.reduce(
      (sum, r) => sum + Math.max(1, Math.floor((r * g.sweep) / g.pitch) + 1),
      0,
    );
  }

  // La banca más grande que todavía entra a escala completa
  let best: Geom | null = null;
  for (let dotR = maxDot; dotR >= minDot; dotR -= 1) {
    const g = tryGeom(dotR, 1);
    if (g) {
      best = g;
      break;
    }
  }

  if (best) {
    // Compactar el radio si sobra capacidad — NO con labels (necesitamos aire).
    if (!showApellidos) {
      const idealCap = Math.ceil(n * 1.1);
      if (capacityOf(best) > idealCap) {
        let lo = 0.55;
        let hi = 1;
        let tight = best;
        for (let i = 0; i < 12; i++) {
          const mid = (lo + hi) / 2;
          const g = tryGeom(best.dotR, mid);
          if (g && capacityOf(g) >= n) {
            tight = g;
            hi = mid;
          } else {
            lo = mid;
          }
        }
        best = tight;
      }
    }
    return best;
  }

  // Fallback: forzar minDot aunque quede un poco justo
  const { pitch, rowPitch } = pitchesFor(minDot);
  const pad = minDot + 12;
  const outerR = Math.min(cx - pad, cy - pad);
  const numRows = Math.max(2, targetRows);
  const innerR = Math.max(pad + 24, outerR - (numRows - 1) * rowPitch);

  return {
    W,
    H,
    cx,
    cy,
    innerR,
    outerR,
    numRows,
    dotR: minDot,
    pitch,
    rowPitch,
    aLeft,
    aRight,
    sweep,
  };
});

const W = computed(() => geom.value.W);
const H = computed(() => geom.value.H);
const DOT_R = computed(() => geom.value.dotR);

function seatXY(r: number, p: number, g = geom.value) {
  const angle = g.aLeft - p * (g.aLeft - g.aRight);
  return {
    x: g.cx + r * Math.cos(angle),
    y: g.cy - r * Math.sin(angle),
  };
}

function rowRadii(g = geom.value) {
  return Array.from({ length: g.numRows }, (_, row) =>
    g.numRows === 1
      ? g.innerR
      : g.innerR + ((g.outerR - g.innerR) * row) / (g.numRows - 1),
  );
}

/** Capacidad máxima de una fila sin solapar (arco / pitch) */
function rowCapacity(r: number, g = geom.value) {
  const arc = r * g.sweep;
  return Math.max(1, Math.floor(arc / g.pitch) + 1);
}

const seatsPerRow = computed(() => {
  const g = geom.value;
  const total = items.value.length;
  const radii = rowRadii(g);
  const caps = radii.map((r) => rowCapacity(r, g));
  const counts = Array(g.numRows).fill(0) as number[];

  if (!total) return counts;

  // Reparto proporcional al radio, respetando capacidad de cada fila
  const totalR = radii.reduce((s, r) => s + r, 0);
  let remaining = total;

  for (let i = 0; i < g.numRows; i++) {
    const ideal = Math.round((total * (radii[i] ?? 0)) / totalR);
    const n = Math.min(caps[i] ?? 1, Math.max(0, ideal));
    counts[i] = n;
    remaining -= n;
  }

  // Excedentes → filas con capacidad libre (de afuera hacia adentro)
  for (let i = g.numRows - 1; i >= 0 && remaining > 0; i--) {
    const room = (caps[i] ?? 0) - (counts[i] ?? 0);
    const add = Math.min(room, remaining);
    counts[i] = (counts[i] ?? 0) + add;
    remaining -= add;
  }

  // Si aún sobran (muy densos), forzar en las filas exteriores
  for (let i = g.numRows - 1; i >= 0 && remaining > 0; i--) {
    counts[i] = (counts[i] ?? 0) + 1;
    remaining -= 1;
  }

  // Ajuste fino si nos pasamos por el redondeo
  let diff = total - counts.reduce((s, n) => s + n, 0);
  for (let i = g.numRows - 1; i >= 0 && diff !== 0; i--) {
    if (diff > 0) {
      const room = (caps[i] ?? Infinity) - (counts[i] ?? 0);
      if (room <= 0 && caps[i] !== undefined) continue;
      counts[i] = (counts[i] ?? 0) + 1;
      diff -= 1;
    } else if ((counts[i] ?? 0) > 0) {
      counts[i] = (counts[i] ?? 0) - 1;
      diff += 1;
    }
  }

  return counts;
});

const allSeats = computed(() => {
  type Seat = { x: number; y: number; p: number };
  const g = geom.value;
  const seats: Seat[] = [];
  const counts = seatsPerRow.value;
  const radii = rowRadii(g);

  for (let row = 0; row < g.numRows; row++) {
    const r = radii[row] ?? g.innerR;
    const n = counts[row] ?? 0;
    for (let j = 0; j < n; j++) {
      const p = n > 1 ? j / (n - 1) : 0.5;
      const { x, y } = seatXY(r, p, g);
      seats.push({ x, y, p });
    }
  }

  return seats.sort((a, b) => a.p - b.p);
});

const membersSorted = computed(() => {
  const order: Record<string, number> = {};
  seatGroupsOrdenados.value.forEach((g, i) => {
    order[g] = i;
  });
  return [...items.value].sort((a, b) => {
    const diff =
      (order[seatGroupKey(a)] ?? 999) - (order[seatGroupKey(b)] ?? 999);
    if (diff !== 0) return diff;
    return (
      (a.nombreCompleto ?? "").localeCompare(b.nombreCompleto ?? "", "es") ||
      String(a.id).localeCompare(String(b.id))
    );
  });
});

type Punto = {
  x: number;
  y: number;
  p: number;
  member: HemicicloMember;
  vacant?: boolean;
  banca?: number;
};

const puntos = computed<Punto[]>(() => {
  if (useRecintoLayout.value) {
    const byBanca = new Map<number, HemicicloMember>();
    for (const m of items.value) {
      if (m.id.startsWith("vacant-")) continue;
      if (m.banca == null || !Number.isFinite(Number(m.banca))) continue;
      const b = Number(m.banca);
      // Colisión (banca 0): preferir quien tiene bloque.
      const prev = byBanca.get(b);
      if (!prev || (!prev.bloque && m.bloque)) byBanca.set(b, m);
    }
    const out: Punto[] = [];
    const maxB = recintoMaxBanca.value;
    for (const seat of recintoSeats.value) {
      let member = byBanca.get(seat.banca);
      // Banca 0 = podio: siempre quien preside (el presidente titular puede
      // figurar ausente en la lista de votos).
      if (seat.banca === 0 && presidentMember.value) {
        member = { ...presidentMember.value, banca: 0 };
      }
      if (member) {
        out.push({
          x: seat.x,
          y: seat.y,
          p: seat.banca / maxB,
          member,
          banca: seat.banca,
        });
        continue;
      }
      if (!props.showVacantSeats) continue;
      out.push({
        x: seat.x,
        y: seat.y,
        p: seat.banca / maxB,
        banca: seat.banca,
        vacant: true,
        member: {
          id: `vacant-${seat.banca}`,
          nombreCompleto: `Banca ${seat.banca}`,
          apellido: String(seat.banca),
        },
      });
    }
    return out;
  }

  return allSeats.value.map((s, i) => {
    const member = membersSorted.value[i]!;
    return { ...s, member, vacant: member.id.startsWith("vacant-") };
  });
});

const PRESIDENT_GROUP = "presidente";
const presidentColor = computed(
  () => props.groupColors[PRESIDENT_GROUP] ?? "#d97706",
);

const presidentDotR = computed(() => Math.round(DOT_R.value * 1.2));

/** Asiento del presidente en el podio (abajo-centro del hemiciclo). */
const presidentSeat = computed(() => {
  // En layout recinto la banca 0 ya es el podio oficial.
  if (useRecintoLayout.value) return null;
  const member = presidentMember.value;
  if (!member) return null;
  const g = geom.value;
  const r = presidentDotR.value;
  // Un poco arriba de la baseline para que el label "Presidente" no
  // se meta en la leyenda de votos (overflow visible del SVG).
  return {
    x: g.cx,
    y: g.cy - r * 1.55,
    member,
  };
});

/** Grupo del asiento del presidente: su voto si votó, si no "presidente". */
const presidentGroupKey = computed(() => {
  const m = presidentSeat.value?.member;
  if (!m || (m.tipoVoto || "").toLowerCase() === PRESIDENT_GROUP) {
    return PRESIDENT_GROUP;
  }
  return groupKey(m);
});

/** Relleno del asiento del presidente: color del voto si votó. */
const presidentFill = computed(() => {
  const m = presidentSeat.value?.member;
  if (!m || presidentGroupKey.value === PRESIDENT_GROUP) {
    return presidentColor.value;
  }
  return colorFor(m);
});

const bgPath = computed(() => {
  const g = geom.value;
  const { cx, cy, outerR, innerR, aLeft, aRight } = g;
  const lx = cx + outerR * Math.cos(aLeft);
  const ly = cy - outerR * Math.sin(aLeft);
  const rx = cx + outerR * Math.cos(aRight);
  const ry = cy - outerR * Math.sin(aRight);
  const ilx = cx + innerR * Math.cos(aLeft);
  const ily = cy - innerR * Math.sin(aLeft);
  const irx = cx + innerR * Math.cos(aRight);
  const iry = cy - innerR * Math.sin(aRight);
  return [
    `M ${lx} ${ly}`,
    `A ${outerR} ${outerR} 0 0 1 ${rx} ${ry}`,
    `L ${irx} ${iry}`,
    `A ${innerR} ${innerR} 0 0 0 ${ilx} ${ily}`,
    "Z",
  ].join(" ");
});

type GroupRange = { group: string; from: number; to: number };

const groupRanges = computed<GroupRange[]>(() => {
  const ranges: GroupRange[] = [];
  let i = 0;
  for (const group of seatGroupsOrdenados.value) {
    const count = seatGroupConteo.value[group] ?? 0;
    if (count > 0) {
      ranges.push({ group, from: i, to: i + count - 1 });
      i += count;
    }
  }
  return ranges;
});

const separadores = computed(() => {
  if (useRecintoLayout.value) return [];
  const g = geom.value;
  const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const pts = puntos.value;
  const ranges = groupRanges.value;

  for (let r = 0; r < ranges.length - 1; r++) {
    const lastIdx = ranges[r]!.to;
    const nextIdx = ranges[r + 1]!.from;
    if (lastIdx < 0 || nextIdx >= pts.length) continue;

    const pMid = (pts[lastIdx]!.p + pts[nextIdx]!.p) / 2;
    const inner = seatXY(g.innerR - 8, pMid, g);
    const outer = seatXY(g.outerR + 8, pMid, g);
    lines.push({ x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y });
  }
  return lines;
});

function initials(d: HemicicloMember): string {
  const apellido = (d.apellido || d.nombreCompleto || "").charAt(0);
  const nombre = (d.nombreDePila || d.nombre || "").charAt(0);
  return (apellido + nombre).toUpperCase();
}

type Tooltip = { member: HemicicloMember; x: number; y: number };
type HoveredSeat = { kind: "member"; id: string } | { kind: "president" };

const hoveredSeat = ref<HoveredSeat | null>(null);
const hoveredLegendGroup = ref<string | null>(null);

const tooltip = computed<Tooltip | null>(() => {
  if (!props.showTooltip || !hoveredSeat.value) return null;
  if (hoveredSeat.value.kind === "president") {
    const seat = presidentSeat.value;
    return seat ? { member: seat.member, x: seat.x, y: seat.y } : null;
  }
  const id = hoveredSeat.value.id;
  const pt = puntos.value.find((p) => p.member.id === id);
  return pt ? { member: pt.member, x: pt.x, y: pt.y } : null;
});

/** Bloque/partido/voto resaltado (leyenda o banca). */
const hoveredGroup = computed<string | null>(() => {
  if (hoveredLegendGroup.value) return hoveredLegendGroup.value;
  if (!hoveredSeat.value) return null;
  if (hoveredSeat.value.kind === "president") return presidentGroupKey.value;
  return tooltip.value ? groupKey(tooltip.value.member) : null;
});

function onEnter(p: Punto) {
  if (!props.showTooltip) return;
  hoveredSeat.value = { kind: "member", id: p.member.id };
}
function onEnterPresident() {
  if (!props.showTooltip) return;
  if (!presidentSeat.value) return;
  hoveredSeat.value = { kind: "president" };
}
function onLeave() {
  hoveredSeat.value = null;
}

function onLegendEnter(group: string) {
  hoveredLegendGroup.value = group;
}
function onLegendLeave() {
  hoveredLegendGroup.value = null;
}

function seatOpacity(d: HemicicloMember): number {
  if (d.id.startsWith("vacant-")) {
    if (!hoveredGroup.value) return 0.4;
    return 0.12;
  }
  if (!hoveredGroup.value) return 1;
  return groupKey(d) === hoveredGroup.value ? 1 : 0.22;
}

function presidentOpacity(): number {
  if (!hoveredGroup.value) return 1;
  return hoveredGroup.value === presidentGroupKey.value ? 1 : 0.22;
}

function onClick(d: HemicicloMember) {
  if (d.id.startsWith("vacant-")) return;
  if (props.editable) {
    emit("select", d);
    return;
  }
  if (!props.clickable) return;
  // Presidente del Senado (VP) no tiene ficha de senador.
  if (!d.id) return;
  navigateTo(`${props.memberBasePath}/${d.id}`);
}

const tooltipStyle = computed(() => {
  if (!tooltip.value) return {};
  const xPct = (tooltip.value.x / W.value) * 100;
  const yPct = (tooltip.value.y / H.value) * 100;
  const isTop = tooltip.value.y < H.value * 0.3;
  return {
    left: `${xPct}%`,
    top: `${yPct}%`,
    transform: isTop
      ? "translate(-50%, 16px)"
      : "translate(-50%, calc(-100% - 10px))",
  };
});

function clipId(i: number | string) {
  return `hemiciclo-clip-${uid}-${i}`;
}

function tooltipRoleLabel(m: HemicicloMember): string {
  if (m.id.startsWith("vacant-")) return "Vacante";
  if ((m.tipoVoto || "").toLowerCase() === PRESIDENT_GROUP) {
    return "Presidente";
  }
  if (m.presiding) return `Presidente · ${labelFor(groupKey(m))}`;
  return labelFor(groupKey(m));
}

function tooltipBanca(m: HemicicloMember): number | null {
  if (m.banca != null && Number.isFinite(Number(m.banca))) {
    return Number(m.banca);
  }
  const vacant = /^vacant-(\d+)$/.exec(m.id);
  return vacant ? Number(vacant[1]) : null;
}

function tooltipColor(m: HemicicloMember): string {
  if ((m.tipoVoto || "").toLowerCase() === PRESIDENT_GROUP) {
    return presidentColor.value;
  }
  return colorFor(m);
}

const seatLabelColor = computed(() => (isDark.value ? "#e2e8f0" : "#1e293b"));
const seatSubLabelColor = computed(() =>
  isDark.value ? "#94a3b8" : "#64748b",
);

function seatApellido(m: HemicicloMember): string {
  return (m.apellido || m.nombreCompleto || "").trim();
}

function seatNombre(m: HemicicloMember): string {
  return (m.nombre || m.nombreDePila || "").trim();
}

function clipSeatLabel(text: string): string {
  const font = Math.max(7, DOT_R.value * 0.42);
  // Caber en el pitch tangencial (con un poco de margen entre vecinos).
  const max = Math.max(
    4,
    Math.floor((geom.value.pitch * 0.85) / (font * 0.55)),
  );
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(1, max - 1))}…`;
}

const seatLabelFontSize = computed(() => Math.max(7, DOT_R.value * 0.42));
</script>

<template>
  <div>
    <slot name="header" />

    <div
      ref="chartRootRef"
      class="relative mx-auto w-full max-w-3xl md:max-w-4xl overflow-hidden"
      :style="{ aspectRatio: `${W} / ${H}` }"
    >
      <svg
        :viewBox="`0 0 ${W} ${H}`"
        class="absolute inset-0 block size-full overflow-hidden"
        preserveAspectRatio="xMidYMid meet"
        @mouseleave="onLeave"
      >
        <path
          v-if="!transparentFloor && !useRecintoLayout"
          :d="bgPath"
          :fill="isDark ? '#1e293b' : '#f1f5f9'"
          stroke="none"
        />

        <defs>
          <clipPath v-for="(p, i) in puntos" :id="clipId(i)" :key="clipId(i)">
            <circle :cx="p.x" :cy="p.y" :r="DOT_R - 1" />
          </clipPath>
          <clipPath v-if="presidentSeat" :id="clipId('president')">
            <circle
              :cx="presidentSeat.x"
              :cy="presidentSeat.y"
              :r="presidentDotR - 1"
            />
          </clipPath>
        </defs>

        <line
          v-for="(sep, i) in separadores"
          :key="`sep-${i}`"
          :x1="sep.x1"
          :y1="sep.y1"
          :x2="sep.x2"
          :y2="sep.y2"
          :stroke="
            transparentFloor
              ? isDark
                ? 'rgba(255,255,255,0.22)'
                : 'rgba(0,0,0,0.18)'
              : isDark
                ? '#0f172a'
                : '#ffffff'
          "
          stroke-width="1.5"
          stroke-linecap="round"
          opacity="0.6"
        />

        <g
          v-for="(p, i) in puntos"
          :key="p.banca != null ? `banca-${p.banca}` : i"
          :class="
            p.vacant
              ? 'cursor-default'
              : editable || clickable
                ? 'cursor-pointer'
                : 'cursor-default'
          "
          :style="{
            opacity: seatOpacity(p.member),
            transition: 'opacity 0.15s ease',
          }"
          @mouseenter="onEnter(p)"
          @click="onClick(p.member)"
        >
          <circle :cx="p.x" :cy="p.y" :r="DOT_R" :fill="colorFor(p.member)" />
          <text
            v-if="p.vacant || !showPhotos || !p.member.foto"
            :x="p.x"
            :y="p.y"
            text-anchor="middle"
            dominant-baseline="central"
            fill="white"
            :font-size="p.vacant ? DOT_R * 0.55 : DOT_R * 0.75"
            font-weight="700"
            pointer-events="none"
          >
            {{ p.vacant ? p.banca : initials(p.member) }}
          </text>
          <image
            v-if="!p.vacant && showPhotos && p.member.foto"
            :clip-path="`url(#${clipId(i)})`"
            :href="p.member.foto"
            :x="p.x - DOT_R"
            :y="p.y - DOT_R"
            :width="DOT_R * 2"
            :height="DOT_R * 2"
            preserveAspectRatio="xMidYMid slice"
            pointer-events="none"
          />
          <circle
            v-if="!p.vacant && showPhotos && tintPhotos && p.member.foto"
            :cx="p.x"
            :cy="p.y"
            :r="DOT_R"
            :fill="colorFor(p.member)"
            fill-opacity="0.45"
            pointer-events="none"
          />
          <circle
            :cx="p.x"
            :cy="p.y"
            :r="DOT_R"
            fill="none"
            :stroke="colorFor(p.member)"
            stroke-width="2.5"
            pointer-events="none"
          />
          <text
            v-if="!p.vacant && showSeatApellidos && seatApellido(p.member)"
            :x="p.x"
            :y="p.y + DOT_R + seatLabelFontSize * 0.95"
            text-anchor="middle"
            :fill="seatLabelColor"
            :font-size="seatLabelFontSize"
            font-weight="600"
            pointer-events="none"
          >
            {{ clipSeatLabel(seatApellido(p.member)) }}
          </text>
          <text
            v-if="
              !p.vacant &&
              showSeatApellidos &&
              showSeatNombres &&
              seatNombre(p.member)
            "
            :x="p.x"
            :y="p.y + DOT_R + seatLabelFontSize * 2.05"
            text-anchor="middle"
            :fill="seatSubLabelColor"
            :font-size="seatLabelFontSize * 0.9"
            font-weight="500"
            pointer-events="none"
          >
            {{ clipSeatLabel(seatNombre(p.member)) }}
          </text>
        </g>

        <!-- Presidente: banca central (podio) -->
        <g
          v-if="presidentSeat"
          :class="
            editable || (clickable && presidentSeat.member.id)
              ? 'cursor-pointer'
              : 'cursor-default'
          "
          :style="{
            opacity: presidentOpacity(),
            transition: 'opacity 0.15s ease',
          }"
          @mouseenter="onEnterPresident"
          @click="onClick(presidentSeat.member)"
        >
          <circle
            :cx="presidentSeat.x"
            :cy="presidentSeat.y"
            :r="presidentDotR + 4"
            :fill="isDark ? '#0f172a' : '#ffffff'"
            opacity="0.85"
          />
          <circle
            :cx="presidentSeat.x"
            :cy="presidentSeat.y"
            :r="presidentDotR"
            :fill="presidentFill"
          />
          <text
            v-if="!showPhotos || !presidentSeat.member.foto"
            :x="presidentSeat.x"
            :y="presidentSeat.y"
            text-anchor="middle"
            dominant-baseline="central"
            fill="white"
            :font-size="presidentDotR * 0.7"
            font-weight="700"
            pointer-events="none"
          >
            {{ initials(presidentSeat.member) }}
          </text>
          <image
            v-if="showPhotos && presidentSeat.member.foto"
            :clip-path="`url(#${clipId('president')})`"
            :href="presidentSeat.member.foto"
            :x="presidentSeat.x - presidentDotR"
            :y="presidentSeat.y - presidentDotR"
            :width="presidentDotR * 2"
            :height="presidentDotR * 2"
            preserveAspectRatio="xMidYMid slice"
            pointer-events="none"
          />
          <circle
            :cx="presidentSeat.x"
            :cy="presidentSeat.y"
            :r="presidentDotR"
            fill="none"
            :stroke="presidentColor"
            stroke-width="3"
            pointer-events="none"
          />
          <text
            :x="presidentSeat.x"
            :y="presidentSeat.y + presidentDotR + 14"
            text-anchor="middle"
            :fill="isDark ? '#cbd5e1' : '#475569'"
            font-size="12"
            font-weight="600"
            pointer-events="none"
          >
            Presidente
          </text>
        </g>

        <circle
          v-if="tooltip"
          :cx="tooltip.x"
          :cy="tooltip.y"
          :r="
            presidentSeat && tooltip.member.id === presidentSeat.member.id
              ? presidentDotR + 4
              : DOT_R + 4
          "
          fill="none"
          :stroke="isDark ? 'white' : '#1e293b'"
          stroke-width="2"
          opacity="0.9"
          pointer-events="none"
        />
      </svg>

      <Transition name="fade">
        <div
          v-if="tooltip"
          class="pointer-events-none absolute z-10 min-w-40 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-lg dark:border-gray-700 dark:bg-gray-800"
          :style="tooltipStyle"
        >
          <slot name="tooltip" :member="tooltip.member">
            <div class="flex items-center gap-2.5">
              <div
                class="size-9 flex-shrink-0 overflow-hidden rounded-full"
                :style="{
                  border: `2.5px solid ${tooltipColor(tooltip.member)}`,
                  background: tooltipColor(tooltip.member),
                }"
              >
                <img
                  v-if="tooltip.member.foto"
                  :src="tooltip.member.foto"
                  :alt="tooltip.member.nombreCompleto"
                  class="size-full object-cover"
                />
                <span
                  v-else
                  class="flex size-full items-center justify-center text-xs font-bold text-white"
                >
                  {{ initials(tooltip.member) }}
                </span>
              </div>
              <div class="min-w-0">
                <p class="text-sm font-semibold leading-tight">
                  {{ tooltip.member.nombreCompleto }}
                </p>
                <p
                  class="mt-0.5 flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400"
                >
                  <span
                    class="inline-block size-2 flex-shrink-0 rounded-full"
                    :style="{ backgroundColor: tooltipColor(tooltip.member) }"
                  />
                  <NuxtLink
                    v-if="
                      (tooltip.member.tipoVoto || '').toLowerCase() !==
                        PRESIDENT_GROUP && groupTo?.(groupKey(tooltip.member))
                    "
                    :to="groupTo(groupKey(tooltip.member))!"
                    class="hover:underline pointer-events-auto"
                  >
                    {{ tooltipRoleLabel(tooltip.member) }}
                  </NuxtLink>
                  <template v-else>
                    {{ tooltipRoleLabel(tooltip.member) }}
                  </template>
                </p>
                <p
                  v-if="
                    groupMeta(tooltip.member) &&
                    groupKey(tooltip.member) !== groupMeta(tooltip.member) &&
                    (tooltip.member.tipoVoto || '').toLowerCase() !==
                      PRESIDENT_GROUP
                  "
                  class="text-xs text-gray-600 dark:text-gray-400"
                >
                  <NuxtLink
                    v-if="groupMetaPath(tooltip.member)"
                    :to="groupMetaPath(tooltip.member)!"
                    class="hover:underline pointer-events-auto"
                  >
                    {{ groupMeta(tooltip.member) }}
                  </NuxtLink>
                  <template v-else>{{ groupMeta(tooltip.member) }}</template>
                </p>
                <p
                  v-else-if="
                    (tooltip.member.tipoVoto || '').toLowerCase() ===
                      PRESIDENT_GROUP && groupMeta(tooltip.member)
                  "
                  class="text-xs text-gray-600 dark:text-gray-400"
                >
                  <NuxtLink
                    v-if="groupMetaPath(tooltip.member)"
                    :to="groupMetaPath(tooltip.member)!"
                    class="hover:underline pointer-events-auto"
                  >
                    {{ groupMeta(tooltip.member) }}
                  </NuxtLink>
                  <template v-else>{{ groupMeta(tooltip.member) }}</template>
                </p>
                <p
                  v-if="tooltipBanca(tooltip.member) != null"
                  class="text-xs text-gray-600 dark:text-gray-400"
                >
                  Banca {{ tooltipBanca(tooltip.member) }}
                </p>
                <p
                  v-if="tooltip.member.provincia"
                  class="text-xs text-gray-600 dark:text-gray-400"
                >
                  {{ tooltip.member.provincia }}
                </p>
              </div>
            </div>
          </slot>
        </div>
      </Transition>
    </div>

    <div
      v-if="showLegend"
      class="mx-auto flex w-full max-w-3xl md:max-w-4xl flex-wrap justify-center gap-x-4 gap-y-2"
      :class="presidentSeat ? 'mt-7' : ''"
    >
      <template v-for="group in groupsOrdenados" :key="group">
        <NuxtLink
          v-if="groupTo?.(group)"
          :to="groupTo(group)!"
          class="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-opacity hover:underline underline-offset-2"
          :class="
            hoveredGroup && hoveredGroup !== group
              ? 'opacity-40'
              : 'opacity-100'
          "
          @mouseenter="onLegendEnter(group)"
          @mouseleave="onLegendLeave"
        >
          <span
            class="inline-block size-3 flex-shrink-0 rounded-full"
            :style="{ backgroundColor: groupColors[group] ?? '#6b7280' }"
          />
          <span class="text-xs text-gray-700 dark:text-gray-300">
            {{ labelFor(group) }}
            <span class="text-gray-600 dark:text-gray-400"
              >({{ groupConteo[group] }})</span
            >
          </span>
        </NuxtLink>
        <div
          v-else
          class="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-opacity"
          :class="
            hoveredGroup && hoveredGroup !== group
              ? 'opacity-40'
              : 'opacity-100'
          "
          @mouseenter="onLegendEnter(group)"
          @mouseleave="onLegendLeave"
        >
          <span
            class="inline-block size-3 flex-shrink-0 rounded-full"
            :style="{ backgroundColor: groupColors[group] ?? '#6b7280' }"
          />
          <span class="text-xs text-gray-700 dark:text-gray-300">
            {{ labelFor(group) }}
            <span class="text-gray-600 dark:text-gray-400"
              >({{ groupConteo[group] }})</span
            >
          </span>
        </div>
      </template>
    </div>

    <slot name="footer" />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.1s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
