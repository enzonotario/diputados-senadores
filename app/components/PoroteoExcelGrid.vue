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
    };
  }),
);

const columnTypes = { select: new SelectTypePlugin() };

const columns = computed<ColumnRegular[]>(() => {
  const cols: ColumnRegular[] = [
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
  <div class="poroteo-excel h-full min-h-0 w-full">
    <Grid
      class="size-full"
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
