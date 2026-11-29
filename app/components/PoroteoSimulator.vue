<script setup lang="ts">
import { useRouteQuery } from "@vueuse/router";
import type { LocationQueryRaw } from "vue-router";
import { domToBlob } from "modern-screenshot";
import type { NavigationMenuItem, TableColumn } from "@nuxt/ui";
import { getBloqueColores } from "@/lib/diputados-data";
import { getPartidoColores } from "@/lib/senadores-data";
import {
  cyclePoroteoVoto,
  countPoroteoVotes,
  poroteoGroupColors,
  poroteoLegendLabel,
  resetVotes,
  setGroupVotes,
  voteOf,
  type PoroteoMember,
  type PoroteoVoto,
  type PoroteoVotes,
} from "@/utils/poroteo";
import {
  buildPoroteoCsv,
  defaultPoroteoCsvOptions,
  type PoroteoCsvColumn,
  type PoroteoCsvDelimiter,
  type PoroteoCsvMode,
  type PoroteoCsvOptions,
} from "@/utils/poroteoCsv";
import {
  buildPoroteoShareUrl,
  decodePoroteoShare,
  encodePoroteoShare,
  POROTEO_SHARE_QUERY,
} from "@/utils/poroteoShare";
import {
  EXPORT_DESIGN_DEFAULTS,
  POROTEO_ACTIONS,
  type PoroteoExportDesign,
} from "@/utils/poroteoExportDesign";
import {
  buildPoroteoHtmlTable,
  buildPoroteoTsv,
  importPoroteoCsv,
} from "@/utils/poroteoSheet";
import { POROTEO_VOTO_ORDER } from "@/utils/votoTipo";
import { sortableHeader } from "@/utils/sortableHeader";

const props = defineProps<{
  members: PoroteoMember[];
  groupField: "bloque" | "partido";
  membersLabel: string;
  memberBasePath: string;
  pending?: boolean;
  /** Storage key suffix (chamber). */
  storageKey: string;
}>();

const route = useRoute();
const router = useRouter();
const title = useRouteQuery("titulo", "Poroteo");
const votes = ref<PoroteoVotes>({});
const expandedGroups = ref<Record<string, boolean>>({});
/** Ausente = expandido (default). Solo `false` colapsa. */
function isGroupExpanded(key: string) {
  return expandedGroups.value[key] !== false;
}
const exporting = ref(false);
const copyingImage = ref(false);
const sharing = ref(false);
const toast = useToast();

const verPor = useLocalStorage<"grupo" | "provincia" | "hemiciclo">(
  "poroteo-ver-por",
  "grupo",
  {
    initOnMounted: true,
  },
);
const verComo = useLocalStorage<"grid" | "tabla" | "excel">(
  "poroteo-ver-como",
  "grid",
  {
    initOnMounted: true,
  },
);

const exportDesign = useLocalStorage<PoroteoExportDesign>(
  "poroteo-export-design",
  { ...EXPORT_DESIGN_DEFAULTS },
  { mergeDefaults: true, initOnMounted: true },
);

function resetExportDesign() {
  exportDesign.value = { ...EXPORT_DESIGN_DEFAULTS };
}

watch(
  () => exportDesign.value.showSeatApellidos,
  (on) => {
    if (!on) exportDesign.value.showSeatNombres = false;
  },
);

const dockExpanded = ref(false);
const dockPinned = ref(false);
const designPanelOpen = ref(false);

const dockPreviewRef = ref<{
  root: HTMLElement | null;
  zoom: number;
  dragging: boolean;
} | null>(null);
const modalPreviewRef = ref<{ root: HTMLElement | null } | null>(null);
const dockBarRef = ref<HTMLElement | null>(null);
const hemiZoneRef = ref<HTMLElement | null>(null);

const { sorting } = useTableSorting("nombreCompleto", false, {
  syncQuery: false,
});

/** Evita que el write a URL pise el bootstrap desde `?s=`. */
const suppressUrlWrite = ref(true);
const bootstrappedKey = ref("");

const dockLeftActions = POROTEO_ACTIONS.filter(
  (a) =>
    a.tipo === "afirmativo" || a.tipo === "negativo" || a.tipo === "indeciso",
);
const dockRightActions = POROTEO_ACTIONS.filter(
  (a) => a.tipo === "abstencion" || a.tipo === "ausente",
);

const verPorGroupLabel = computed(() =>
  props.groupField === "bloque" ? "Bloque" : "Partido",
);

const votoSelectItems = POROTEO_ACTIONS.map((a) => ({
  label: a.label,
  value: a.tipo,
}));

function votoSelectColor(
  tipo: PoroteoVoto,
): "success" | "error" | "warning" | "info" | "neutral" {
  return POROTEO_ACTIONS.find((a) => a.tipo === tipo)?.color ?? "neutral";
}

function votoBadgeTextClass(tipo: PoroteoVoto): string {
  return tipo === "indeciso" ? "text-gray-900" : "text-white";
}

function votoAction(tipo: PoroteoVoto) {
  return POROTEO_ACTIONS.find((a) => a.tipo === tipo);
}

function memberVotoMenuItems(memberId: string) {
  const current = voteOf(votes.value, memberId);
  return [
    POROTEO_ACTIONS.map((action) => ({
      label: action.label,
      color: action.color,
      icon: current === action.tipo ? "i-lucide-check" : undefined,
      onSelect: () => assignMember(memberId, action.tipo),
    })),
  ];
}

function memberIds(): string[] {
  return props.members.map((m) => m.id);
}

function fillMissingVotes(base: PoroteoVotes): PoroteoVotes {
  const next = { ...base };
  for (const id of memberIds()) {
    if (!next[id]) next[id] = "indeciso";
  }
  return next;
}

function bootstrapVotes() {
  const ids = memberIds();
  if (!ids.length) return;

  const key = props.storageKey;
  const urlEncoded = String(route.query[POROTEO_SHARE_QUERY] || "");
  const bootKey = `${key}::${urlEncoded}`;
  if (bootstrappedKey.value === bootKey) return;

  suppressUrlWrite.value = true;
  bootstrappedKey.value = bootKey;

  // Preferir `?s=` también en SSR para que badges/colores no hidraten como indeciso.
  const fromUrl = decodePoroteoShare(urlEncoded, ids);
  if (fromUrl) {
    votes.value = fillMissingVotes(fromUrl);
  } else if (import.meta.client) {
    try {
      const raw = localStorage.getItem(`poroteo:${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as PoroteoVotes;
        votes.value = fillMissingVotes(
          parsed && typeof parsed === "object" ? parsed : {},
        );
      } else {
        votes.value = resetVotes(ids);
      }
    } catch {
      votes.value = resetVotes(ids);
    }
  } else {
    votes.value = resetVotes(ids);
  }

  nextTick(() => {
    suppressUrlWrite.value = false;
  });
}

watch(
  () =>
    [
      props.storageKey,
      props.members.map((m) => m.id).join(","),
      String(route.query[POROTEO_SHARE_QUERY] || ""),
    ] as const,
  () => bootstrapVotes(),
  { immediate: true },
);

function applyShareToUrl() {
  if (!import.meta.client || suppressUrlWrite.value) return;
  const encoded = encodePoroteoShare(votes.value);
  const nextQuery: LocationQueryRaw = {
    ...route.query,
  };
  if (encoded) nextQuery[POROTEO_SHARE_QUERY] = encoded;
  // vue-router omite claves `undefined` al serializar.
  else nextQuery[POROTEO_SHARE_QUERY] = undefined;

  const cur = String(route.query[POROTEO_SHARE_QUERY] || "");
  const nxt = encoded || "";
  if (cur === nxt) return;

  return router.replace({ query: nextQuery });
}

const syncShareToUrl = useDebounceFn(applyShareToUrl, 400);

watch(
  votes,
  (v) => {
    if (!import.meta.client || !props.storageKey) return;
    try {
      localStorage.setItem(`poroteo:${props.storageKey}`, JSON.stringify(v));
    } catch {
      /* ignore quota */
    }
    syncShareToUrl();
  },
  { deep: true },
);

const hemicicloMembers = computed(() =>
  props.members.map((m) => ({
    ...m,
    tipoVoto: voteOf(votes.value, m.id),
  })),
);

const counts = computed(() => countPoroteoVotes(props.members, votes.value));

const groupColors = computed(() => poroteoGroupColors());

const accentColors = computed(() => {
  if (verPor.value === "provincia") return {} as Record<string, string>;
  const keys = [
    ...new Set(
      props.members
        .map((m) => (props.groupField === "bloque" ? m.bloque : m.partido))
        .filter(Boolean) as string[],
    ),
  ];
  return props.groupField === "bloque"
    ? getBloqueColores(keys)
    : getPartidoColores(keys);
});

type PoroteoGroup = {
  key: string;
  label: string;
  color: string;
  members: PoroteoMember[];
  counts: Record<PoroteoVoto, number>;
};

const groups = computed<PoroteoGroup[]>(() => {
  const map = new Map<string, PoroteoMember[]>();
  for (const m of props.members) {
    let raw: string;
    if (verPor.value === "provincia") {
      raw = m.provincia?.trim() || "Sin dato";
    } else {
      raw =
        (props.groupField === "bloque" ? m.bloque : m.partido)?.trim() ||
        "Sin dato";
    }
    const list = map.get(raw);
    if (list) list.push(m);
    else map.set(raw, [m]);
  }
  return [...map.entries()]
    .map(([key, members]) => {
      let label: string;
      let color: string;
      if (verPor.value === "provincia") {
        label = key === "Sin dato" ? "Sin provincia" : key;
        color = "#6b7280";
      } else {
        label = key === "Sin dato" ? `Sin ${props.groupField}` : key;
        color = accentColors.value[key] || "#6b7280";
      }
      return {
        key,
        label,
        color,
        members,
        counts: countPoroteoVotes(members, votes.value),
      };
    })
    .sort((a, b) => b.members.length - a.members.length);
});

type PoroteoTableRow = PoroteoMember & {
  grupo: string;
  voto: PoroteoVoto;
};

const tableRows = computed<PoroteoTableRow[]>(() =>
  props.members.map((m) => ({
    ...m,
    grupo:
      verPor.value === "provincia"
        ? m.provincia?.trim() || "—"
        : (props.groupField === "bloque" ? m.bloque : m.partido)?.trim() || "—",
    voto: voteOf(votes.value, m.id),
  })),
);

const columnPinning = ref({
  left: ["foto", "nombreCompleto"],
  right: [] as string[],
});

const tableColumns = computed(() => {
  const cols: TableColumn<PoroteoTableRow>[] = [
    {
      id: "foto",
      accessorKey: "foto",
      header: "",
      enableSorting: false,
      size: 56,
      meta: {
        class: {
          th: "w-14 px-2",
          td: "w-14 px-2",
        },
      },
    },
    {
      id: "nombreCompleto",
      accessorKey: "nombreCompleto",
      header: sortableHeader("Nombre"),
      size: 220,
      meta: {
        class: {
          th: "min-w-44",
          td: "min-w-44",
        },
      },
    },
  ];

  if (verPor.value === "grupo") {
    cols.push({
      id: "grupo",
      accessorKey: "grupo",
      header: sortableHeader(verPorGroupLabel.value),
      size: 200,
      meta: {
        class: {
          th: "min-w-36",
          td: "min-w-36",
        },
      },
    });
  } else {
    cols.push({
      id: "provincia",
      accessorKey: "provincia",
      header: sortableHeader("Provincia"),
      size: 140,
      meta: {
        class: {
          th: "min-w-28",
          td: "min-w-28",
        },
      },
    });
  }

  cols.push({
    id: "voto",
    accessorKey: "voto",
    header: sortableHeader("Intención"),
    size: 180,
    meta: {
      class: {
        th: "min-w-44",
        td: "min-w-44",
      },
    },
  });

  return cols;
});

function onSeatSelect(member: { id: string }) {
  const cur = voteOf(votes.value, member.id);
  votes.value = {
    ...votes.value,
    [member.id]: cyclePoroteoVoto(cur),
  };
}

function assignGroup(group: PoroteoGroup, tipo: PoroteoVoto) {
  votes.value = setGroupVotes(
    votes.value,
    group.members.map((m) => m.id),
    tipo,
  );
}

function onExcelAssign(changes: Array<{ id: string; tipo: PoroteoVoto }>) {
  const next = { ...votes.value };
  for (const c of changes) next[c.id] = c.tipo;
  votes.value = next;
}

function assignMember(id: string, tipo: PoroteoVoto) {
  votes.value = { ...votes.value, [id]: tipo };
}

function toggleGroup(key: string) {
  expandedGroups.value = {
    ...expandedGroups.value,
    [key]: !isGroupExpanded(key),
  };
}

const allGroupsExpanded = computed(() =>
  groups.value.every((g) => isGroupExpanded(g.key)),
);
const noGroupsExpanded = computed(() =>
  groups.value.every((g) => !isGroupExpanded(g.key)),
);

function expandAllGroups() {
  expandedGroups.value = {};
}

function collapseAllGroups() {
  const next: Record<string, boolean> = {};
  for (const g of groups.value) next[g.key] = false;
  expandedGroups.value = next;
}

watch(verPor, () => {
  expandedGroups.value = {};
});

function expandDock() {
  cancelDockCollapse();
  dockExpanded.value = true;
}

let dockCollapseTimer: ReturnType<typeof setTimeout> | null = null;

function cancelDockCollapse() {
  if (dockCollapseTimer) {
    clearTimeout(dockCollapseTimer);
    dockCollapseTimer = null;
  }
}

function scheduleDockCollapse() {
  cancelDockCollapse();
  dockCollapseTimer = setTimeout(() => {
    if (
      !dockPinned.value &&
      !designPanelOpen.value &&
      (dockPreviewRef.value?.zoom ?? 1) <= 1 &&
      !dockPreviewRef.value?.dragging
    ) {
      dockExpanded.value = false;
    }
  }, 200);
}

function onHemiZoneLeave() {
  scheduleDockCollapse();
}

function toggleDockPin() {
  if (dockExpanded.value && dockPinned.value) {
    closeDock();
    return;
  }
  dockPinned.value = true;
  dockExpanded.value = true;
}

function closeDock() {
  cancelDockCollapse();
  dockExpanded.value = false;
  dockPinned.value = false;
  designPanelOpen.value = false;
}

// Animación del popup: entra de abajo hacia arriba y sale de arriba hacia abajo.
// Se mantiene visible (posicionado) mientras corre la animación de salida.
const DOCK_LEAVE_MS = 180;
const dockLeaving = ref(false);
const dockPopupVisible = computed(
  () => dockExpanded.value || dockLeaving.value,
);
let dockLeaveTimer: ReturnType<typeof setTimeout> | null = null;

watch(dockExpanded, (open) => {
  if (dockLeaveTimer) {
    clearTimeout(dockLeaveTimer);
    dockLeaveTimer = null;
  }
  if (open) {
    dockLeaving.value = false;
    return;
  }
  dockLeaving.value = true;
  dockLeaveTimer = setTimeout(() => {
    dockLeaving.value = false;
    dockLeaveTimer = null;
  }, DOCK_LEAVE_MS);
});

function onDockKeydown(e: KeyboardEvent) {
  if (!dockExpanded.value) return;
  if (e.key === "Escape") closeDock();
}

onMounted(() => {
  if (!import.meta.client) return;
  window.addEventListener("keydown", onDockKeydown);
});

onUnmounted(() => {
  cancelDockCollapse();
  if (dockLeaveTimer) clearTimeout(dockLeaveTimer);
  if (!import.meta.client) return;
  window.removeEventListener("keydown", onDockKeydown);
});

function clearAll() {
  votes.value = resetVotes(props.members.map((m) => m.id));
  toast.add({
    title: "Poroteo reiniciado",
    description: "Todos quedaron como indecisos.",
    color: "neutral",
  });
}

async function copyShareUrl() {
  if (!import.meta.client || sharing.value) return;
  sharing.value = true;
  try {
    const url = buildPoroteoShareUrl(
      window.location.href,
      votes.value,
      String(title.value || ""),
    );
    const parsed = new URL(url);
    const nextQuery: Record<string, string> = {};
    parsed.searchParams.forEach((value, key) => {
      nextQuery[key] = value;
    });
    await router.replace({ query: nextQuery });
    await copyTextToClipboard(url);
    toast.add({
      title: "Link copiado",
      description: "Quien abra el link verá esta simulación.",
      color: "success",
    });
  } catch (e: any) {
    toast.add({
      title: "No se pudo copiar",
      description: e?.message || "Probá de nuevo.",
      color: "error",
    });
  } finally {
    sharing.value = false;
  }
}

async function copyTextToClipboard(text: string) {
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

/** Imagen visible en el modal (tab Imagen) o la del dock (offscreen si está colapsado). */
function getExportRoot(): HTMLElement | null {
  if (shareModalOpen.value && shareTab.value === "imagen") {
    return modalPreviewRef.value?.root ?? null;
  }
  return dockPreviewRef.value?.root ?? null;
}

async function renderExportPngBlob(): Promise<Blob> {
  // Asegurar layout (el preview vive en el modal o offscreen con el mismo markup).
  await nextTick();
  const root = getExportRoot();
  if (!root) throw new Error("No hay imagen para exportar");
  const blob = await domToBlob(root, {
    scale: 2,
    backgroundColor: exportDesign.value.backgroundColor,
    // Evitar controles de UI si quedaran dentro del nodo.
    filter: (el) => {
      if (!(el instanceof HTMLElement)) return true;
      return !el.hasAttribute("data-export-ignore");
    },
  });
  if (!blob) throw new Error("No se pudo generar la imagen");
  return blob.type.startsWith("image/")
    ? blob
    : new Blob([blob], { type: "image/png" });
}

async function exportPng() {
  if (!getExportRoot() || exporting.value || copyingImage.value) return;
  exporting.value = true;
  try {
    const blob = await renderExportPngBlob();
    const dataUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = String(title.value || "poroteo")
      .toLowerCase()
      .replace(/[^a-z0-9áéíóúñü]+/gi, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    a.href = dataUrl;
    a.download = `${slug || "poroteo"}.png`;
    a.click();
    URL.revokeObjectURL(dataUrl);
    toast.add({
      title: "Imagen descargada",
      description: "Lista para compartir.",
      color: "success",
    });
  } catch (e: any) {
    toast.add({
      title: "No se pudo exportar",
      description: e?.message || "Probá de nuevo.",
      color: "error",
    });
  } finally {
    exporting.value = false;
  }
}

async function copyImageToClipboard() {
  if (!getExportRoot() || copyingImage.value || exporting.value) return;
  copyingImage.value = true;
  try {
    const blob = await renderExportPngBlob();
    const pngBlob =
      blob.type === "image/png"
        ? blob
        : new Blob([await blob.arrayBuffer()], { type: "image/png" });

    if (
      typeof navigator === "undefined" ||
      !navigator.clipboard?.write ||
      typeof ClipboardItem === "undefined"
    ) {
      throw new Error(
        "Este navegador no permite copiar imágenes al portapapeles. Usá Descargar imagen.",
      );
    }

    await navigator.clipboard.write([
      new ClipboardItem({
        "image/png": pngBlob,
      }),
    ]);
    toast.add({
      title: "Imagen copiada",
      description: "Pegala en X/Twitter u otra app (Ctrl/⌘+V).",
      color: "success",
    });
  } catch (e: any) {
    toast.add({
      title: "No se pudo copiar la imagen",
      description: e?.message || "Probá Descargar imagen.",
      color: "error",
    });
  } finally {
    copyingImage.value = false;
  }
}

function groupLabel(key: string) {
  return poroteoLegendLabel(key as PoroteoVoto);
}

const groupsSectionTitle = computed(() => {
  if (verComo.value === "tabla") return props.membersLabel;
  return verPor.value === "provincia"
    ? "Por provincia"
    : `Por ${props.groupField}`;
});

// --- Dashboard sidebar & Export CSV ---
const sidebarOpen = ref(false);
const shareModalOpen = ref(false);
const shareDesignOpen = ref(true);
type ShareTab = "imagen" | "link" | "csv";
const shareTab = ref<ShareTab>("imagen");
const shareTabItems = [
  { label: "Imagen", icon: "i-lucide-image", value: "imagen" },
  { label: "Link", icon: "i-lucide-link", value: "link" },
  { label: "CSV", icon: "i-lucide-file-spreadsheet", value: "csv" },
];
const copyingCsv = ref(false);

const hasBanca = computed(() =>
  props.members.some(
    (m) => m.banca != null && Number.isFinite(Number(m.banca)),
  ),
);

const csvOptions = ref<PoroteoCsvOptions>(
  defaultPoroteoCsvOptions(hasBanca.value),
);

watch(hasBanca, (next) => {
  const cols = csvOptions.value.columns;
  if (next && !cols.includes("banca")) {
    const idx = cols.indexOf("voto");
    const copy = [...cols];
    if (idx >= 0) copy.splice(idx, 0, "banca");
    else copy.push("banca");
    csvOptions.value = { ...csvOptions.value, columns: copy };
  } else if (!next && cols.includes("banca")) {
    csvOptions.value = {
      ...csvOptions.value,
      columns: cols.filter((c) => c !== "banca"),
    };
  }
});

const csvModeItems = computed<{ label: string; value: PoroteoCsvMode }[]>(
  () => [
    { label: `Por ${props.membersLabel.toLowerCase()}`, value: "members" },
    { label: `Resumen por ${props.groupField}`, value: "group" },
    { label: "Resumen por provincia", value: "provincia" },
  ],
);

const csvColumnItems = computed<
  Array<{ key: PoroteoCsvColumn; label: string }>
>(() => {
  const items: Array<{ key: PoroteoCsvColumn; label: string }> = [
    { key: "nombre", label: "Nombre" },
    { key: "grupo", label: verPorGroupLabel.value },
    { key: "provincia", label: "Provincia" },
  ];
  if (hasBanca.value) items.push({ key: "banca", label: "Banca" });
  items.push({ key: "voto", label: "Voto" }, { key: "id", label: "ID" });
  return items;
});

const csvDelimiterItems: Array<{ label: string; value: PoroteoCsvDelimiter }> =
  [
    { label: "Coma (,)", value: "," },
    { label: "Punto y coma (;) · Excel ES", value: ";" },
  ];

function toggleCsvColumn(col: PoroteoCsvColumn) {
  const current = csvOptions.value.columns;
  if (current.includes(col)) {
    if (current.length <= 1) return;
    csvOptions.value = {
      ...csvOptions.value,
      columns: current.filter((c) => c !== col),
    };
  } else {
    const order: PoroteoCsvColumn[] = [
      "id",
      "nombre",
      "grupo",
      "provincia",
      "banca",
      "voto",
    ];
    csvOptions.value = {
      ...csvOptions.value,
      columns: order.filter((c) => c === col || current.includes(c)),
    };
  }
}

function toggleCsvVoteFilter(voto: PoroteoVoto) {
  const current = csvOptions.value.votesFilter;
  if (current.includes(voto)) {
    csvOptions.value = {
      ...csvOptions.value,
      votesFilter: current.filter((v) => v !== voto),
    };
  } else {
    csvOptions.value = {
      ...csvOptions.value,
      votesFilter: POROTEO_VOTO_ORDER.filter(
        (v) => v === voto || current.includes(v),
      ),
    };
  }
}

function resetCsvOptions() {
  csvOptions.value = defaultPoroteoCsvOptions(hasBanca.value);
}

const csvPreview = computed(() =>
  buildPoroteoCsv(
    props.members,
    votes.value,
    props.groupField,
    csvOptions.value,
  ),
);

function poroteoFileSlug() {
  return (
    String(title.value || "poroteo")
      .toLowerCase()
      .replace(/[^a-z0-9áéíóúñü]+/gi, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "poroteo"
  );
}

function downloadCsv() {
  if (!import.meta.client) return;
  const blob = new Blob([csvPreview.value.content], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${poroteoFileSlug()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.add({
    title: "CSV descargado",
    description: `${csvPreview.value.rowCount} filas exportadas.`,
    color: "success",
  });
}

async function copyCsvToClipboard() {
  if (!import.meta.client || copyingCsv.value) return;
  copyingCsv.value = true;
  try {
    await copyTextToClipboard(csvPreview.value.content.replace(/^\uFEFF/, ""));
    toast.add({
      title: "CSV copiado",
      description: `${csvPreview.value.rowCount} filas copiadas al portapapeles.`,
      color: "success",
    });
  } catch (e: any) {
    toast.add({
      title: "No se pudo copiar el CSV",
      description: e?.message || "Probá descargar el archivo.",
      color: "error",
    });
  } finally {
    copyingCsv.value = false;
  }
}

const excelImportInput = ref<HTMLInputElement | null>(null);

function pickExcelImport() {
  excelImportInput.value?.click();
}

async function onExcelImportFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const res = importPoroteoCsv(await file.text(), props.members);
    if (res.changes.length) onExcelAssign(res.changes);
    const extra: string[] = [];
    if (res.notFound.length)
      extra.push(`${res.notFound.length} sin coincidencia`);
    if (res.invalid) extra.push(`${res.invalid} votos no reconocidos`);
    toast.add({
      title: res.changes.length ? "CSV importado" : "Nada para importar",
      description:
        `${res.changes.length} votos asignados` +
        (extra.length ? ` (${extra.join(", ")})` : "."),
      color: res.changes.length ? "success" : "warning",
    });
  } catch (err: any) {
    toast.add({
      title: "No se pudo importar el CSV",
      description: err?.message || "Revisá el formato del archivo.",
      color: "error",
    });
  }
}

async function copyExcelCsv() {
  try {
    const csv = buildPoroteoCsv(
      props.members,
      votes.value,
      props.groupField,
      defaultPoroteoCsvOptions(hasBanca.value),
    );
    await copyTextToClipboard(csv.content.replace(/^\uFEFF/, ""));
    toast.add({
      title: "CSV copiado",
      description: `${csv.rowCount} filas copiadas al portapapeles.`,
      color: "success",
    });
  } catch (err: any) {
    toast.add({
      title: "No se pudo copiar",
      description: err?.message || "Probá de nuevo.",
      color: "error",
    });
  }
}

async function copyExcelRich() {
  try {
    const html = buildPoroteoHtmlTable(
      props.members,
      votes.value,
      props.groupField,
    );
    const tsv = buildPoroteoTsv(props.members, votes.value, props.groupField);
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([tsv], { type: "text/plain" }),
        }),
      ]);
    } else {
      await copyTextToClipboard(tsv);
    }
    toast.add({
      title: "Copiado para Excel",
      description: "Pegalo en Excel o Sheets: conserva columnas y colores.",
      color: "success",
    });
  } catch (err: any) {
    toast.add({
      title: "No se pudo copiar",
      description: err?.message || "Probá de nuevo.",
      color: "error",
    });
  }
}

const excelCopyItems = [
  [
    {
      label: "Texto enriquecido (Excel)",
      icon: "i-lucide-table-2",
      onSelect: () => void copyExcelRich(),
    },
    {
      label: "CSV",
      icon: "i-lucide-file-text",
      onSelect: () => void copyExcelCsv(),
    },
  ],
];

function openShareModal() {
  closeDock();
  shareModalOpen.value = true;
}

function closeSidebar() {
  sidebarOpen.value = false;
}

function verComoNavItems(): NavigationMenuItem[] {
  return [
    {
      label: "Ver como",
      type: "label",
    },
    {
      label: "Grid",
      icon: "i-lucide-layout-grid",
      active: verComo.value === "grid",
      onSelect: () => {
        verComo.value = "grid";
        closeSidebar();
      },
    },
    {
      label: "Tabla",
      icon: "i-lucide-table",
      active: verComo.value === "tabla",
      onSelect: () => {
        verComo.value = "tabla";
        closeSidebar();
      },
    },
    {
      label: "Excel",
      icon: "i-lucide-sheet",
      active: verComo.value === "excel",
      onSelect: () => {
        verComo.value = "excel";
        closeSidebar();
      },
    },
  ];
}

const sidebarNavItems = computed<NavigationMenuItem[]>(() => [
  {
    label: "Ver por",
    type: "label",
  },
  {
    label: verPorGroupLabel.value,
    icon: "i-lucide-shapes",
    active: verPor.value === "grupo",
    onSelect: () => {
      verPor.value = "grupo";
      closeSidebar();
    },
  },
  {
    label: "Provincia",
    icon: "i-lucide-map-pin",
    active: verPor.value === "provincia",
    onSelect: () => {
      verPor.value = "provincia";
      closeSidebar();
    },
  },
  {
    label: "Hemiciclo",
    icon: "i-lucide-chart-pie",
    active: verPor.value === "hemiciclo",
    onSelect: () => {
      verPor.value = "hemiciclo";
      closeSidebar();
    },
  },
  // "Ver como" no aplica al hemiciclo.
  ...(verPor.value === "hemiciclo" ? [] : verComoNavItems()),
]);
</script>

<template>
  <UDashboardGroup
    unit="rem"
    storage="local"
    storage-key="poroteo-dashboard"
    class="!relative !inset-auto min-h-0 flex-1 max-lg:!h-auto max-lg:!overflow-visible lg:!h-full lg:!flex-row lg:!overflow-hidden"
  >
    <UDashboardSidebar
      id="poroteo"
      v-model:open="sidebarOpen"
      resizable
      :min-size="14"
      :default-size="17"
      :max-size="22"
      class="bg-elevated/25 h-full !min-h-0"
      :ui="{
        root: 'h-full !min-h-0',
        footer: 'lg:border-t lg:border-default',
      }"
    >
      <template #header>
        <PoroteoChamberSwitcher />
      </template>

      <template #default>
        <ClientOnly>
          <UNavigationMenu
            :items="sidebarNavItems"
            orientation="vertical"
            color="neutral"
          />
          <template #fallback>
            <div class="space-y-2 p-2">
              <div class="h-4 w-20 animate-pulse rounded bg-elevated" />
              <div class="h-8 w-full animate-pulse rounded bg-elevated" />
              <div class="h-8 w-full animate-pulse rounded bg-elevated" />
            </div>
          </template>
        </ClientOnly>
      </template>

      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-rotate-ccw"
          label="Reiniciar poroteo"
          block
          class="justify-start"
          @click="
            () => {
              clearAll();
              closeSidebar();
            }
          "
        />
      </template>
    </UDashboardSidebar>

    <UDashboardPanel
      id="poroteo-main"
      class="max-lg:h-auto max-lg:min-h-0 lg:h-full lg:min-h-0"
      :ui="{
        root: 'max-lg:!min-h-0 max-lg:h-auto lg:h-full lg:min-h-0',
        body: 'max-lg:!overflow-visible lg:overflow-y-auto lg:min-h-0 p-4 sm:p-6 pb-36 sm:pb-40',
      }"
    >
      <template #header>
        <UDashboardNavbar
          title="Poroteo"
          :ui="{
            root: 'bg-default/80 backdrop-blur-md',
            title: 'text-base sm:text-lg font-bold tracking-tight',
          }"
        >
          <template #trailing>
            <UBadge color="neutral" variant="subtle" size="sm">
              {{ members.length }} {{ membersLabel.toLowerCase() }}
            </UBadge>
          </template>

          <template #right>
            <UInput
              v-model="title"
              placeholder="Título del poroteo..."
              icon="i-lucide-pencil"
              size="sm"
              class="w-32 sm:w-56 md:w-64"
              aria-label="Título del poroteo"
            />
            <template v-if="verComo === 'excel' && verPor !== 'hemiciclo'">
              <input
                ref="excelImportInput"
                type="file"
                accept=".csv,text/csv"
                class="hidden"
                @change="onExcelImportFile"
              />
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-upload"
                label="Importar"
                :ui="{ label: 'max-sm:hidden' }"
                aria-label="Importar CSV"
                @click="pickExcelImport"
              />
              <UDropdownMenu
                :items="excelCopyItems"
                :content="{ align: 'end' }"
              >
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-copy"
                  label="Copiar"
                  trailing-icon="i-lucide-chevron-down"
                  :ui="{ label: 'max-sm:hidden' }"
                  aria-label="Copiar"
                />
              </UDropdownMenu>
            </template>
            <UButton
              color="primary"
              size="sm"
              icon="i-lucide-share-2"
              label="Compartir / Exportar"
              :ui="{ label: 'max-sm:hidden' }"
              aria-label="Compartir / Exportar"
              @click="openShareModal"
            />
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <div class="flex flex-col gap-5">
          <p
            v-if="verPor !== 'hemiciclo' && verComo !== 'excel'"
            class="text-sm text-muted"
          >
            Clic en un asiento del hemiciclo para ciclar el voto, o usá la vista
            {{ verComo === "tabla" ? "tabla" : "grid" }} para asignar en bloque.
          </p>

          <AppDataSkeleton v-if="pending" variant="list" />

          <div v-else-if="verPor === 'hemiciclo'">
            <UCard :ui="{ body: 'p-3 sm:p-6' }">
              <HemicicloChart
                :members="hemicicloMembers"
                :group-colors="groupColors"
                group-by="tipoVoto"
                :seat-group-by="groupField"
                :group-order="[...POROTEO_VOTO_ORDER]"
                :group-label="groupLabel"
                :member-base-path="memberBasePath"
                seat-layout="auto"
                editable
                :clickable="false"
                @select="onSeatSelect"
              />
            </UCard>
          </div>

          <div v-else-if="verComo === 'excel'">
            <ClientOnly>
              <LazyPoroteoExcelGrid
                :members="members"
                :votes="votes"
                :group-field="groupField"
                @assign="onExcelAssign"
              />
              <template #fallback>
                <AppDataSkeleton variant="list" />
              </template>
            </ClientOnly>
          </div>

          <template v-else>
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-lg font-semibold">
                  {{ groupsSectionTitle }}
                </h2>
                <div
                  v-if="verComo === 'grid' && groups.length"
                  class="flex flex-wrap items-center gap-1"
                >
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-unfold-vertical"
                    label="Expandir todo"
                    :disabled="allGroupsExpanded"
                    @click="expandAllGroups"
                  />
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-fold-vertical"
                    label="Colapsar todo"
                    :disabled="noGroupsExpanded"
                    @click="collapseAllGroups"
                  />
                </div>
              </div>

              <div v-if="verComo === 'grid'" class="space-y-2">
                <UCard
                  v-for="group in groups"
                  :key="group.key"
                  :ui="{ body: 'p-3 space-y-2.5' }"
                >
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 text-left"
                    @click="toggleGroup(group.key)"
                  >
                    <span
                      class="size-3 shrink-0 rounded-full ring-2 ring-default"
                      :style="{ backgroundColor: group.color }"
                      aria-hidden="true"
                    />
                    <span class="min-w-0 flex-1 truncate font-medium">
                      {{ group.label }}
                    </span>
                    <UBadge variant="subtle" color="neutral" size="sm">
                      {{ group.members.length }}
                    </UBadge>
                    <UIcon
                      :name="
                        isGroupExpanded(group.key)
                          ? 'i-lucide-chevron-up'
                          : 'i-lucide-chevron-down'
                      "
                      class="size-4 shrink-0 text-muted"
                    />
                  </button>

                  <div class="flex flex-wrap gap-1">
                    <UButton
                      v-for="action in POROTEO_ACTIONS"
                      :key="action.tipo"
                      size="xs"
                      :color="action.color"
                      :variant="
                        group.counts[action.tipo] > 0 ? 'soft' : 'outline'
                      "
                      :aria-label="`Asignar ${group.label} a ${action.label}`"
                      :label="`${action.short} ${group.counts[action.tipo]}`"
                      @click.stop="assignGroup(group, action.tipo)"
                    />
                  </div>

                  <div
                    v-if="isGroupExpanded(group.key)"
                    class="grid grid-cols-3 gap-2 border-t border-default pt-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
                  >
                    <div
                      v-for="m in group.members"
                      :key="m.id"
                      class="relative flex min-w-0 flex-col items-center rounded-md pt-1 hover:bg-elevated"
                    >
                      <UDropdownMenu
                        :items="memberVotoMenuItems(m.id)"
                        :content="{
                          align: 'end',
                          side: 'bottom',
                          sideOffset: 4,
                        }"
                        size="sm"
                        :ui="{ content: 'min-w-40' }"
                      >
                        <button
                          type="button"
                          class="absolute right-0.5 top-0.5 z-10 cursor-pointer rounded-sm px-1.5 py-0 text-[0.6rem] font-semibold leading-4 shadow-sm"
                          :class="votoBadgeTextClass(voteOf(votes, m.id))"
                          :style="{
                            backgroundColor: groupColors[voteOf(votes, m.id)],
                          }"
                          :aria-label="`Cambiar voto de ${m.nombreCompleto}`"
                          @click.stop
                        >
                          {{ votoAction(voteOf(votes, m.id))?.short }}
                        </button>
                      </UDropdownMenu>

                      <button
                        type="button"
                        class="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-md p-1.5 pt-4"
                        :title="`${m.nombreCompleto} — ${poroteoLegendLabel(voteOf(votes, m.id))}`"
                        @click="
                          assignMember(
                            m.id,
                            cyclePoroteoVoto(voteOf(votes, m.id)),
                          )
                        "
                      >
                        <span
                          class="size-10 shrink-0 overflow-hidden rounded-full ring-2"
                          :style="{
                            boxShadow: `0 0 0 2px ${groupColors[voteOf(votes, m.id)]}`,
                          }"
                        >
                          <img
                            v-if="m.foto"
                            :src="m.foto"
                            :alt="m.nombreCompleto || ''"
                            class="size-full object-cover"
                            loading="lazy"
                          />
                          <span
                            v-else
                            class="flex size-full items-center justify-center bg-elevated text-xs font-bold"
                          >
                            {{
                              (m.apellido || m.nombreCompleto || "?").slice(
                                0,
                                2,
                              )
                            }}
                          </span>
                        </span>
                        <span class="w-full min-w-0 text-center">
                          <span
                            class="block truncate text-xs font-semibold leading-tight text-highlighted"
                          >
                            {{ m.apellido || m.nombreCompleto || "—" }}
                          </span>
                          <span
                            v-if="m.nombre"
                            class="mt-0.5 block truncate text-[0.65rem] leading-tight text-muted line-clamp-1"
                          >
                            {{ m.nombre }}
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                </UCard>
              </div>

              <DataTableCard v-else :show-periodo-badge="false">
                <UTable
                  v-model:sorting="sorting"
                  v-model:column-pinning="columnPinning"
                  :data="tableRows"
                  :columns="tableColumns"
                  :get-row-id="(row) => row.id"
                  :ui="{
                    base: 'w-full min-w-[48rem]',
                  }"
                  empty="No hay legisladores vigentes."
                >
                  <template #foto-cell="{ row }">
                    <span
                      class="inline-flex size-9 overflow-hidden rounded-full ring-2"
                      :style="{
                        boxShadow: `0 0 0 2px ${groupColors[row.original.voto]}`,
                      }"
                    >
                      <img
                        v-if="row.original.foto"
                        :src="row.original.foto"
                        :alt="row.original.nombreCompleto || ''"
                        class="size-full object-cover"
                        loading="lazy"
                      />
                      <span
                        v-else
                        class="flex size-full items-center justify-center bg-elevated text-xs font-bold"
                      >
                        {{
                          (
                            row.original.apellido ||
                            row.original.nombreCompleto ||
                            "?"
                          ).slice(0, 2)
                        }}
                      </span>
                    </span>
                  </template>
                  <template #nombreCompleto-cell="{ row }">
                    <NuxtLink
                      :to="`${memberBasePath}/${row.original.id}`"
                      class="font-medium hover:underline"
                      @click.stop
                    >
                      {{ row.original.nombreCompleto }}
                    </NuxtLink>
                  </template>
                  <template #grupo-cell="{ row }">
                    <span class="text-sm">{{ row.original.grupo }}</span>
                  </template>
                  <template #provincia-cell="{ row }">
                    <span class="text-sm">{{
                      row.original.provincia || "—"
                    }}</span>
                  </template>
                  <template #voto-cell="{ row }">
                    <USelect
                      :model-value="row.original.voto"
                      :items="votoSelectItems"
                      size="sm"
                      :color="votoSelectColor(row.original.voto)"
                      class="w-40"
                      @update:model-value="
                        (v: string) =>
                          assignMember(row.original.id, v as PoroteoVoto)
                      "
                    />
                  </template>
                </UTable>
              </DataTableCard>
            </div>
          </template>

          <ClientOnly>
            <Teleport to="body">
              <!-- Backdrop solo cuando está fijado por click (evita titilar con hover). -->
              <Transition
                enter-active-class="transition-opacity duration-150 ease-out"
                enter-from-class="opacity-0"
                leave-active-class="transition-opacity duration-100 ease-in"
                leave-to-class="opacity-0"
              >
                <div
                  v-if="dockExpanded && dockPinned"
                  class="fixed inset-0 z-[55] bg-black/40 backdrop-blur-[1px]"
                  aria-hidden="true"
                  @click="closeDock"
                />
              </Transition>

              <div
                ref="dockBarRef"
                class="fixed inset-x-0 bottom-0 z-[60] border-t border-default bg-default/95 backdrop-blur-md supports-[backdrop-filter]:bg-default/80"
              >
                <div
                  class="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2 sm:gap-4 sm:px-4 sm:py-3"
                >
                  <div
                    class="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2"
                  >
                    <div
                      v-for="action in dockLeftActions"
                      :key="action.tipo"
                      class="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-center text-white sm:px-3 sm:py-2"
                      :style="{ backgroundColor: groupColors[action.tipo] }"
                    >
                      <p
                        class="truncate text-[0.6rem] font-semibold uppercase tracking-wide opacity-90 sm:text-[0.65rem]"
                      >
                        {{ action.label }}
                      </p>
                      <p
                        class="text-lg font-bold tabular-nums leading-tight sm:text-xl"
                      >
                        {{ counts[action.tipo] }}
                      </p>
                    </div>
                  </div>

                  <!-- Zona continua mini + preview: el hover no se rompe al agrandar. -->
                  <div
                    ref="hemiZoneRef"
                    class="relative z-[70] -mt-5 shrink-0 sm:-mt-6"
                    @mouseenter="expandDock"
                    @mouseleave="onHemiZoneLeave"
                  >
                    <button
                      type="button"
                      class="relative block w-24 rounded-2xl bg-default p-1 shadow-lg ring-2 ring-default transition-transform duration-200 hover:scale-105 sm:w-28"
                      :aria-expanded="dockExpanded"
                      :aria-pressed="dockPinned"
                      aria-label="Ampliar hemiciclo"
                      @click.stop="toggleDockPin"
                    >
                      <HemicicloChart
                        :members="hemicicloMembers"
                        :group-colors="groupColors"
                        group-by="tipoVoto"
                        :seat-group-by="groupField"
                        :group-order="[...POROTEO_VOTO_ORDER]"
                        :group-label="groupLabel"
                        :member-base-path="memberBasePath"
                        seat-layout="auto"
                        editable
                        :clickable="false"
                        :show-photos="false"
                        :show-tooltip="false"
                        :show-legend="false"
                        @select="onSeatSelect"
                      />
                      <UIcon
                        v-if="dockPinned"
                        name="i-lucide-pin"
                        class="absolute -right-1 -top-1 size-3.5 text-primary sm:size-4"
                        aria-hidden="true"
                      />
                    </button>

                    <!--
                Preview = imagen final. Siempre montado: visible en el modal o
                offscreen para que Copiar/Descargar capturen el mismo nodo.
              -->
                    <div
                      :class="
                        dockPopupVisible
                          ? [
                              'absolute bottom-[calc(100%+0.75rem)] left-1/2 -translate-x-1/2',
                              designPanelOpen
                                ? 'w-[min(96vw,52rem)]'
                                : 'w-[min(92vw,40rem)]',
                              dockExpanded
                                ? 'poroteo-dock-enter'
                                : 'poroteo-dock-leave pointer-events-none',
                            ]
                          : 'pointer-events-none fixed -left-[9999px] top-0 w-[720px]'
                      "
                      :aria-hidden="!dockExpanded"
                      role="dialog"
                      :aria-label="
                        dockExpanded ? 'Vista previa de la imagen' : undefined
                      "
                      @click.stop
                    >
                      <PoroteoExportPreview
                        ref="dockPreviewRef"
                        v-model:design="exportDesign"
                        v-model:title="title"
                        v-model:design-open="designPanelOpen"
                        :members="hemicicloMembers"
                        :group-colors="groupColors"
                        :counts="counts"
                        :group-field="groupField"
                        :group-label="groupLabel"
                        :member-base-path="memberBasePath"
                        :members-label="membersLabel"
                        :interactive="dockPopupVisible"
                        :exporting="exporting"
                        :copying="copyingImage"
                        closable
                        @select="onSeatSelect"
                        @copy="copyImageToClipboard"
                        @download="exportPng"
                        @reset="resetExportDesign"
                        @close="closeDock"
                        @interact="dockPinned = true"
                      />
                    </div>
                  </div>

                  <div
                    class="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2"
                  >
                    <div
                      v-for="action in dockRightActions"
                      :key="action.tipo"
                      class="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-center text-white sm:px-3 sm:py-2"
                      :style="{ backgroundColor: groupColors[action.tipo] }"
                    >
                      <p
                        class="truncate text-[0.6rem] font-semibold uppercase tracking-wide opacity-90 sm:text-[0.65rem]"
                      >
                        {{ action.label }}
                      </p>
                      <p
                        class="text-lg font-bold tabular-nums leading-tight sm:text-xl"
                      >
                        {{ counts[action.tipo] }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Teleport>
          </ClientOnly>
        </div>
      </template>
    </UDashboardPanel>

    <UModal
      v-model:open="shareModalOpen"
      title="Compartir / Exportar"
      description="Elegí cómo querés compartir o exportar el poroteo."
      :ui="{
        overlay: 'z-[80]',
        content:
          shareTab === 'imagen' ? 'z-[80] sm:max-w-4xl' : 'z-[80] sm:max-w-xl',
      }"
    >
      <template #body>
        <div class="space-y-4">
          <UTabs
            v-model="shareTab"
            :items="shareTabItems"
            :content="false"
            variant="pill"
            color="neutral"
            size="sm"
            class="w-full"
          />

          <PoroteoExportPreview
            v-if="shareTab === 'imagen'"
            ref="modalPreviewRef"
            v-model:design="exportDesign"
            v-model:title="title"
            v-model:design-open="shareDesignOpen"
            :members="hemicicloMembers"
            :group-colors="groupColors"
            :counts="counts"
            :group-field="groupField"
            :group-label="groupLabel"
            :member-base-path="memberBasePath"
            :members-label="membersLabel"
            :exporting="exporting"
            :copying="copyingImage"
            panel-max-height-class="max-h-[60vh]"
            @select="onSeatSelect"
            @copy="copyImageToClipboard"
            @download="exportPng"
            @reset="resetExportDesign"
          />

          <div v-else-if="shareTab === 'link'" class="space-y-2">
            <p class="text-sm text-muted">
              Copia un link que abre el poroteo con los votos actuales.
            </p>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-link"
              :label="sharing ? 'Copiando link...' : 'Copiar link'"
              :disabled="sharing"
              block
              class="justify-start"
              @click="copyShareUrl"
            />
          </div>

          <template v-else>
            <div class="space-y-4">
              <div class="space-y-1.5">
                <p class="text-xs font-medium text-muted">
                  Tipo de exportación
                </p>
                <div class="flex flex-wrap gap-1.5">
                  <UButton
                    v-for="item in csvModeItems"
                    :key="item.value"
                    size="xs"
                    color="neutral"
                    :variant="
                      csvOptions.mode === item.value ? 'solid' : 'outline'
                    "
                    :label="item.label"
                    @click="
                      () => {
                        csvOptions.mode = item.value;
                      }
                    "
                  />
                </div>
              </div>

              <template v-if="csvOptions.mode === 'members'">
                <div class="space-y-1.5">
                  <p class="text-xs font-medium text-muted">Columnas</p>
                  <div class="flex flex-wrap gap-1.5">
                    <UButton
                      v-for="col in csvColumnItems"
                      :key="col.key"
                      size="xs"
                      color="neutral"
                      :variant="
                        csvOptions.columns.includes(col.key)
                          ? 'solid'
                          : 'outline'
                      "
                      :label="col.label"
                      @click="toggleCsvColumn(col.key)"
                    />
                  </div>
                </div>

                <div class="space-y-1.5">
                  <p class="text-xs font-medium text-muted">Filtrar por voto</p>
                  <div class="flex flex-wrap gap-1.5">
                    <UButton
                      v-for="action in POROTEO_ACTIONS"
                      :key="action.tipo"
                      size="xs"
                      :color="
                        csvOptions.votesFilter.includes(action.tipo)
                          ? action.color
                          : 'neutral'
                      "
                      :variant="
                        csvOptions.votesFilter.includes(action.tipo)
                          ? 'soft'
                          : 'outline'
                      "
                      :label="action.label"
                      @click="toggleCsvVoteFilter(action.tipo)"
                    />
                  </div>
                </div>
              </template>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div class="space-y-1.5">
                  <p class="text-xs font-medium text-muted">Separador</p>
                  <div class="flex flex-wrap gap-1.5">
                    <UButton
                      v-for="sep in csvDelimiterItems"
                      :key="sep.value"
                      size="xs"
                      color="neutral"
                      :variant="
                        csvOptions.delimiter === sep.value ? 'solid' : 'outline'
                      "
                      :label="sep.label"
                      @click="
                        () => {
                          csvOptions.delimiter = sep.value;
                        }
                      "
                    />
                  </div>
                </div>

                <div class="flex flex-col justify-center gap-2 pt-1">
                  <USwitch
                    v-model="csvOptions.includeHeader"
                    size="sm"
                    label="Incluir encabezados"
                  />
                  <USwitch
                    v-model="csvOptions.includeBom"
                    size="sm"
                    label="UTF-8 BOM (compatible con Excel)"
                  />
                </div>
              </div>

              <div class="space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs font-medium text-muted">
                    Vista previa ({{ csvPreview.rowCount }}
                    {{ csvPreview.rowCount === 1 ? "fila" : "filas" }})
                  </p>
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    label="Restablecer"
                    @click="resetCsvOptions"
                  />
                </div>
                <pre
                  class="max-h-36 overflow-x-auto rounded-lg bg-elevated/60 p-2.5 font-mono text-xs leading-relaxed text-toned ring-1 ring-default"
                  >{{
                    csvPreview.previewLines.join("\n") ||
                    "Sin filas con los filtros seleccionados."
                  }}</pre>
              </div>
            </div>
          </template>
        </div>
      </template>

      <template v-if="shareTab === 'csv'" #footer>
        <div class="flex w-full items-center justify-end gap-2">
          <UButton
            color="primary"
            variant="outline"
            icon="i-lucide-copy"
            :loading="copyingCsv"
            :disabled="csvPreview.rowCount === 0"
            label="Copiar CSV"
            @click="copyCsvToClipboard"
          />
          <UButton
            color="primary"
            icon="i-lucide-download"
            :disabled="csvPreview.rowCount === 0"
            label="Descargar .csv"
            @click="downloadCsv"
          />
        </div>
      </template>
    </UModal>
  </UDashboardGroup>
</template>

<style scoped>
.poroteo-dock-enter {
  animation: poroteo-dock-in 200ms ease-out both;
}

.poroteo-dock-leave {
  animation: poroteo-dock-out 180ms ease-in both;
}

@keyframes poroteo-dock-in {
  from {
    opacity: 0;
    transform: translateY(1.5rem);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes poroteo-dock-out {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(1.5rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .poroteo-dock-enter,
  .poroteo-dock-leave {
    animation-duration: 1ms;
  }
}
</style>
