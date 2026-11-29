<script setup lang="ts">
import Grid from "@revolist/vue3-datagrid";
import SelectTypePlugin from "@revolist/revogrid-column-select";
import type {
  BeforeRangeSaveDataDetails,
  BeforeSaveDataDetails,
  ColumnRegular,
} from "@revolist/revogrid";
import {
  parsePoroteoVoto,
  poroteoGroupColors,
  voteOf,
  type PoroteoMember,
  type PoroteoVoto,
  type PoroteoVotes,
} from "@/utils/poroteo";
import { POROTEO_ACTIONS } from "@/utils/poroteoExportDesign";

/**
 * Vista "Excel" del Poroteo (RevoGrid): selección de rangos, copiar/pegar
 * desde/hacia Excel o Sheets, autofill, orden y filtros por columna.
 */
const props = defineProps<{
  members: PoroteoMember[];
  votes: PoroteoVotes;
  groupField: "bloque" | "partido";
}>();

const emit = defineEmits<{
  assign: [changes: Array<{ id: string; tipo: PoroteoVoto }>];
}>();

type Row = {
  id: string;
  nombre: string;
  grupo: string;
  provincia: string;
  banca: number | null;
  votoTipo: PoroteoVoto;
  voto: string;
  /** Solo para mostrar: `foto` queda vacío para que copiar/exportar no la incluya. */
  foto: string;
  fotoUrl: string;
  iniciales: string;
  /** Columna de selección (vacía: no se copia). */
  sel: string;
  seleccionado: boolean;
};

const colorMode = useColorMode();
const theme = computed(() =>
  colorMode.value === "dark" ? "darkCompact" : "compact",
);

const colors = poroteoGroupColors();
const labelByTipo = Object.fromEntries(
  POROTEO_ACTIONS.map((a) => [a.tipo, a.label]),
) as Record<PoroteoVoto, string>;
const votoLabels = POROTEO_ACTIONS.map((a) => ({ label: a.label }));

const hasBanca = computed(() =>
  props.members.some(
    (m) => m.banca != null && Number.isFinite(Number(m.banca)),
  ),
);

const groupLabel = computed(() =>
  props.groupField === "bloque" ? "Bloque" : "Partido",
);

/** Filas tildadas para cambiar el voto en bloque. */
const selected = ref<Set<string>>(new Set());
const gridRef = ref<{ $el?: HTMLElement } | null>(null);

// Si cambian los miembros (otra cámara/filtro externo), descartamos ids ajenos.
watch(
  () => props.members,
  (list) => {
    const ids = new Set(list.map((m) => m.id));
    const next = new Set([...selected.value].filter((id) => ids.has(id)));
    if (next.size !== selected.value.size) selected.value = next;
  },
);

/** Última fila tildada/destildada (ancla para Shift + clic). */
let anchorId: string | null = null;

async function toggleRow(id: string, shift = false) {
  const on = !selected.value.has(id);
  const next = new Set(selected.value);
  if (shift && anchorId && anchorId !== id) {
    // Rango entre ancla y fila actual, en el orden visible (filtros/orden del grid).
    const ids = await visibleIds();
    const a = ids.indexOf(anchorId);
    const b = ids.indexOf(id);
    if (a !== -1 && b !== -1) {
      const [from, to] = a < b ? [a, b] : [b, a];
      for (const rid of ids.slice(from, to + 1)) {
        if (on) next.add(rid);
        else next.delete(rid);
      }
      selected.value = next;
      anchorId = id;
      return;
    }
  }
  if (on) next.add(id);
  else next.delete(id);
  selected.value = next;
  anchorId = id;
}

/** Ids de las filas visibles (respeta filtros del grid). */
async function visibleIds(): Promise<string[]> {
  const el = gridRef.value?.$el as
    (HTMLElement & { getVisibleSource?: () => Promise<Row[]> }) | undefined;
  const rows = await el?.getVisibleSource?.();
  return rows?.length ? rows.map((r) => r.id) : props.members.map((m) => m.id);
}

async function toggleAllVisible() {
  const ids = await visibleIds();
  const allOn = ids.length > 0 && ids.every((id) => selected.value.has(id));
  const next = new Set(selected.value);
  for (const id of ids) {
    if (allOn) next.delete(id);
    else next.add(id);
  }
  selected.value = next;
}

function clearSelection() {
  selected.value = new Set();
  anchorId = null;
}

function assignSelected(tipo: PoroteoVoto) {
  const changes = [...selected.value].map((id) => ({ id, tipo }));
  if (changes.length) emit("assign", changes);
}

const selectedCount = computed(() => selected.value.size);
const headerChecked = computed(
  () =>
    props.members.length > 0 && selected.value.size === props.members.length,
);

const source = computed<Row[]>(() =>
  props.members.map((m) => {
    const tipo = voteOf(props.votes, m.id);
    return {
      id: m.id,
      nombre: m.nombreCompleto || m.apellido || m.id,
      grupo:
        (props.groupField === "bloque" ? m.bloque : m.partido)?.trim() || "—",
      provincia: m.provincia?.trim() || "—",
      banca: m.banca ?? null,
      votoTipo: tipo,
      voto: labelByTipo[tipo],
      foto: "",
      fotoUrl: m.foto || "",
      iniciales: (m.apellido || m.nombreCompleto || "?").slice(0, 2),
      sel: "",
      seleccionado: selected.value.has(m.id),
    };
  }),
);

/** Avatar con aro del color del voto (solo visual, no se copia ni exporta). */
function fotoCell(h: (...args: any[]) => unknown, { model }: { model: Row }) {
  const ring = colors[model.votoTipo] ?? "#9ca3af";
  const box = {
    width: "28px",
    minWidth: "28px",
    maxWidth: "none",
    height: "28px",
    flexShrink: "0",
    borderRadius: "9999px",
    boxShadow: `0 0 0 2px ${ring}`,
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--ui-bg-elevated, #e5e7eb)",
    fontSize: "10px",
    fontWeight: "700",
  };
  return h(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
      },
    },
    model.fotoUrl
      ? h("img", {
          src: model.fotoUrl,
          alt: "",
          loading: "lazy",
          draggable: false,
          style: { ...box, objectFit: "cover" },
        })
      : h("span", { style: box }, model.iniciales),
  );
}

/**
 * Casilla "falsa" (div): sin estado nativo que se desincronice cuando la grilla
 * recicla filas al ordenar/filtrar. El estado vive solo en `selected`.
 */
function checkBox(
  h: (...args: any[]) => unknown,
  state: "on" | "off" | "mixed",
  label: string,
  handlers: {
    onClick: (e: MouseEvent) => void;
    onMouseDown?: (e: MouseEvent) => void;
  },
) {
  const active = state !== "off";
  return h(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
      },
    },
    h(
      "div",
      {
        role: "checkbox",
        "aria-checked": state === "mixed" ? "mixed" : String(state === "on"),
        "aria-label": label,
        title: label,
        style: {
          width: "16px",
          height: "16px",
          boxSizing: "border-box",
          borderRadius: "4px",
          border: active
            ? "1px solid var(--ui-primary, #2563eb)"
            : "1.5px solid #6b7280",
          background: active ? "var(--ui-primary, #2563eb)" : "transparent",
          color: "#ffffff",
          fontSize: "12px",
          fontWeight: "700",
          lineHeight: "1",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          userSelect: "none",
        },
        ...handlers,
      },
      state === "on" ? "✓" : state === "mixed" ? "–" : "",
    ),
  );
}

function selCell(h: (...args: any[]) => unknown, { model }: { model: Row }) {
  return checkBox(
    h,
    model.seleccionado ? "on" : "off",
    `Seleccionar ${model.nombre}`,
    {
      onClick: (e: MouseEvent) => {
        e.stopPropagation();
        void toggleRow(model.id, e.shiftKey);
      },
      onMouseDown: (e: MouseEvent) => {
        e.stopPropagation();
        // Evita que Shift + clic seleccione texto del grid.
        if (e.shiftKey) e.preventDefault();
      },
    },
  );
}

function selHeader(h: (...args: any[]) => unknown) {
  return checkBox(
    h,
    headerChecked.value ? "on" : selectedCount.value > 0 ? "mixed" : "off",
    "Seleccionar todas las filas visibles",
    {
      onClick: (e: MouseEvent) => {
        e.stopPropagation();
        void toggleAllVisible();
      },
    },
  );
}

const columnTypes = { select: new SelectTypePlugin() };

const columns = computed<ColumnRegular[]>(() => {
  const cols: ColumnRegular[] = [
    {
      prop: "sel",
      name: "",
      size: 44,
      readonly: true,
      sortable: false,
      filter: false,
      pin: "colPinStart",
      cellTemplate: selCell,
      columnTemplate: selHeader,
    } as unknown as ColumnRegular,
    {
      prop: "foto",
      name: "",
      size: 52,
      readonly: true,
      sortable: false,
      filter: false,
      pin: "colPinStart",
      cellTemplate: fotoCell,
    } as unknown as ColumnRegular,
    {
      prop: "nombre",
      name: "Nombre",
      size: 240,
      readonly: true,
      sortable: true,
      filter: "string",
      pin: "colPinStart",
    },
    {
      prop: "grupo",
      name: groupLabel.value,
      size: 220,
      readonly: true,
      sortable: true,
      filter: "string",
    },
    {
      prop: "provincia",
      name: "Provincia",
      size: 190,
      readonly: true,
      sortable: true,
      filter: "string",
    },
  ];
  if (hasBanca.value) {
    cols.push({
      prop: "banca",
      name: "Banca",
      size: 90,
      readonly: true,
      sortable: true,
    });
  }
  cols.push({
    prop: "voto",
    name: "Voto",
    size: 160,
    sortable: true,
    filter: "string",
    columnType: "select",
    labelKey: "label",
    valueKey: "label",
    source: votoLabels,
    cellProperties: ({ model }: { model: Row }) => ({
      style: {
        backgroundColor: colors[model.votoTipo] ?? "transparent",
        color: model.votoTipo === "indeciso" ? "#111827" : "#ffffff",
        fontWeight: "600",
      },
    }),
  } as unknown as ColumnRegular);
  return cols;
});

/** Edición de una celda (editor o dropdown). */
function onBeforeEdit(e: CustomEvent<BeforeSaveDataDetails>) {
  // El estado vive en `votes`: la grilla se re-renderiza desde `source`.
  e.preventDefault();
  const d = e.detail;
  if (d.prop !== "voto") return;
  const tipo = parsePoroteoVoto(d.val);
  const id = (d.model as Row | undefined)?.id;
  if (tipo && id) emit("assign", [{ id, tipo }]);
}

/** Pegado de rangos y autofill. */
function onBeforeRangeEdit(e: CustomEvent<BeforeRangeSaveDataDetails>) {
  e.preventDefault();
  const { data, models } = e.detail;
  const changes: Array<{ id: string; tipo: PoroteoVoto }> = [];
  for (const [rowIndex, row] of Object.entries(data)) {
    const id = (models[Number(rowIndex)] as Row | undefined)?.id;
    if (!id || !row || !("voto" in row)) continue;
    const tipo = parsePoroteoVoto((row as Record<string, unknown>).voto);
    if (tipo) changes.push({ id, tipo });
  }
  if (changes.length) emit("assign", changes);
}
</script>

<template>
  <div class="poroteo-excel flex h-full min-h-0 w-full flex-col">
    <!-- Barra de selección: espacio reservado para que la grilla no "salte". -->
    <div
      class="flex h-11 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-default bg-elevated/60 px-2"
    >
      <span
        class="mr-1 whitespace-nowrap text-xs font-medium tabular-nums"
        :class="selectedCount === 0 ? 'text-muted' : ''"
      >
        {{
          selectedCount === 0
            ? "Seleccioná filas para cambiar su voto"
            : `${selectedCount} ${selectedCount === 1 ? "seleccionado" : "seleccionados"}`
        }}
      </span>
      <UButton
        v-for="a in POROTEO_ACTIONS"
        :key="a.tipo"
        size="xs"
        variant="solid"
        :label="a.label"
        :disabled="selectedCount === 0"
        class="shrink-0 text-white"
        :style="{
          backgroundColor: colors[a.tipo],
          color: a.tipo === 'indeciso' ? '#111827' : '#ffffff',
        }"
        @click="assignSelected(a.tipo)"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-x"
        label="Quitar selección"
        :disabled="selectedCount === 0"
        class="ml-auto shrink-0"
        @click="clearSelection"
      />
    </div>
    <Grid
      ref="gridRef"
      class="min-h-0 w-full flex-1"
      :source="source"
      :columns="columns"
      :column-types="columnTypes"
      :theme="theme"
      :row-size="36"
      :hide-attribution="false"
      range
      resize
      stretch="last"
      filter
      row-headers
      exporting
      @beforeedit="onBeforeEdit"
      @beforerangeedit="onBeforeRangeEdit"
    />
  </div>
</template>

<style>
/* RevoGrid trae min-height: 300px: si el contenedor es más bajo se desborda. */
.poroteo-excel revo-grid {
  min-height: 0;
}
</style>
