<script setup lang="ts">
import { h } from "vue";
import type { TableColumn } from "@nuxt/ui";
import UButton from "@nuxt/ui/components/Button.vue";
import type { Senador } from "@/lib/types";
import type { SenadoresGroup } from "@/utils/groupSenadoresBy";
import { averagePresentismo } from "@/utils/presentismo";
import { partidoPath } from "@/utils/partido";
import { sortableHeader } from "@/utils/sortableHeader";

export type SenadoresGroupedTableRow = SenadoresGroup & {
  count: number;
  presentismo: number | null;
  color?: string;
  donacionSi?: number;
  renunciaSi?: number;
  aportesSi?: number;
};

const props = withDefaults(
  defineProps<{
    groups: SenadoresGroup[];
    /** 'partido' | 'bloque' | 'provincia' — define columnas del grupo y de la tabla anidada */
    groupBy: "partido" | "bloque" | "provincia";
    accentColors?: Record<string, string>;
    groupTo?: (group: SenadoresGroup) => string | null | undefined;
    showPresentismo?: boolean;
    /** Columna de voto en la tabla anidada (detalle de acta). */
    showTipoVoto?: boolean;
    /** Columnas de mecanismos de dieta (agrupado + anidado). */
    showDieta?: boolean;
    /** Columna Viajes 12m en anidada (default on salvo con showDieta). */
    showViajes?: boolean;
    /** Texto resumen alineado a la izquierda de los botones expandir/colapsar. */
    summary?: string;
    emptyMessage?: string;
  }>(),
  {
    showPresentismo: true,
    showTipoVoto: false,
    showDieta: false,
    showViajes: undefined,
    emptyMessage: "No se encontraron grupos con los filtros aplicados.",
  },
);

function countDietaSi(senadores: Senador[]) {
  let donacion = 0;
  let renuncia = 0;
  let aportes = 0;
  for (const s of senadores) {
    const d = s.meta?.dieta;
    if (!d) continue;
    if (d.donacion) donacion += 1;
    if (d.renunciaAlAumento) renuncia += 1;
    if (d.aportesPartidarios) aportes += 1;
  }
  return { donacion, renuncia, aportes };
}

const showViajesCol = computed(() =>
  props.showViajes != null ? props.showViajes : !props.showDieta,
);

const rows = computed<SenadoresGroupedTableRow[]>(() =>
  props.groups.map((g) => {
    const dieta = props.showDieta ? countDietaSi(g.senadores) : null;
    return {
      ...g,
      count: g.senadores.length,
      presentismo: props.showPresentismo
        ? averagePresentismo(g.senadores)
        : null,
      color: props.accentColors?.[g.key],
      donacionSi: dieta?.donacion,
      renunciaSi: dieta?.renuncia,
      aportesSi: dieta?.aportes,
    };
  }),
);

const { sorting } = useTableSorting(
  props.showDieta ? "donacionSi" : "count",
  true,
  { syncQuery: false },
);
const expanded = ref<Record<string, boolean>>({});

watch(
  () => props.groupBy,
  () => {
    expanded.value = {};
  },
);

const expandedCount = computed(
  () => rows.value.filter((r) => Boolean(expanded.value[r.key])).length,
);
const allExpanded = computed(
  () => rows.value.length > 0 && expandedCount.value === rows.value.length,
);
const noneExpanded = computed(() => expandedCount.value === 0);

function expandAll() {
  const next: Record<string, boolean> = {};
  for (const r of rows.value) next[r.key] = true;
  expanded.value = next;
}

function collapseAll() {
  expanded.value = {};
}

const groupLabel = computed(() => {
  if (props.groupBy === "partido") return "Partido";
  if (props.groupBy === "bloque") return "Bloque";
  return "Provincia";
});

const groupColumns = computed(() => {
  const cols: TableColumn<SenadoresGroupedTableRow>[] = [
    {
      id: "expand",
      enableSorting: false,
      meta: {
        class: {
          th: "w-10 px-2",
          td: "w-10 px-2",
        },
      },
      cell: ({ row }) =>
        h(UButton, {
          color: "neutral",
          variant: "ghost",
          icon: "i-lucide-chevron-down",
          square: true,
          "aria-label": row.getIsExpanded() ? "Contraer" : "Expandir",
          ui: {
            leadingIcon: [
              "transition-transform",
              row.getIsExpanded() ? "duration-200 rotate-180" : "",
            ],
          },
          onClick: (e: Event) => {
            e.stopPropagation();
            row.toggleExpanded();
          },
        }),
    },
  ];

  if (props.groupBy === "partido") {
    cols.push({
      id: "color",
      accessorKey: "color",
      header: "",
      enableSorting: false,
      meta: {
        class: {
          th: "w-10 px-2",
          td: "w-10 px-2",
        },
      },
    });
  }

  cols.push(
    {
      id: "label",
      accessorKey: "label",
      header: sortableHeader(groupLabel.value),
      meta: {
        class: {
          th: "min-w-48",
          td: "min-w-48",
        },
      },
    },
    {
      id: "count",
      accessorKey: "count",
      header: sortableHeader("Senadores"),
      meta: {
        class: {
          th: "text-right whitespace-nowrap",
          td: "text-right tabular-nums whitespace-nowrap",
        },
      },
    },
  );

  if (props.showPresentismo) {
    cols.push({
      id: "presentismo",
      accessorKey: "presentismo",
      header: sortableHeader("Asistencia"),
      meta: {
        class: {
          th: "whitespace-nowrap",
          td: "whitespace-nowrap",
        },
      },
    });
  }

  if (props.showDieta) {
    const dietaMeta = {
      class: {
        th: "text-right whitespace-nowrap",
        td: "text-right tabular-nums whitespace-nowrap",
      },
    };
    cols.push(
      {
        id: "donacionSi",
        accessorKey: "donacionSi",
        header: sortableHeader("Donación"),
        meta: dietaMeta,
      },
      {
        id: "renunciaSi",
        accessorKey: "renunciaSi",
        header: sortableHeader("Renuncia"),
        meta: dietaMeta,
      },
      {
        id: "aportesSi",
        accessorKey: "aportesSi",
        header: sortableHeader("Aportes"),
        meta: dietaMeta,
      },
    );
  }

  return cols;
});

const nestedColumns = computed(() => {
  const cols: any[] = [
    {
      id: "foto",
      accessorKey: "foto",
      header: "",
      enableSorting: false,
      meta: {
        class: {
          th: "w-12 px-2",
          td: "w-12 px-2",
        },
      },
    },
    {
      id: "nombreCompleto",
      accessorKey: "nombreCompleto",
      header: sortableHeader("Nombre"),
    },
  ];

  if (props.groupBy === "partido") {
    cols.push({
      id: "provincia",
      accessorKey: "provincia",
      header: sortableHeader("Provincia"),
    });
  } else {
    cols.push({
      id: "partido",
      accessorKey: "partido",
      header: sortableHeader("Partido"),
    });
  }

  if (props.showTipoVoto) {
    cols.push({
      id: "tipoVoto",
      accessorKey: "tipoVoto",
      header: sortableHeader("Voto"),
    });
  }

  if (props.showDieta) {
    const center = {
      class: {
        th: "text-center whitespace-nowrap",
        td: "text-center",
      },
    };
    cols.push(
      {
        id: "donacion",
        accessorFn: (row: Senador) =>
          row.meta?.dieta ? (row.meta.dieta.donacion ? 1 : 0) : -1,
        header: sortableHeader("Donación"),
        meta: center,
      },
      {
        id: "renunciaAlAumento",
        accessorFn: (row: Senador) =>
          row.meta?.dieta ? (row.meta.dieta.renunciaAlAumento ? 1 : 0) : -1,
        header: sortableHeader("Renuncia"),
        meta: center,
      },
      {
        id: "aportesPartidarios",
        accessorFn: (row: Senador) =>
          row.meta?.dieta ? (row.meta.dieta.aportesPartidarios ? 1 : 0) : -1,
        header: sortableHeader("Aportes"),
        meta: center,
      },
    );
  }

  if (showViajesCol.value) {
    cols.push({
      id: "viajesUltimos12Meses",
      accessorKey: "viajesUltimos12Meses",
      header: sortableHeader("Viajes 12m"),
      meta: {
        class: {
          th: "text-right whitespace-nowrap",
          td: "text-right tabular-nums whitespace-nowrap",
        },
      },
    });
  }

  if (props.showPresentismo) {
    cols.push({
      id: "presentismo",
      accessorKey: "estadisticas.presentismo",
      header: sortableHeader("Asistencia"),
    });
  }

  return cols;
});

function onGroupSelect(
  _e: Event,
  row: { original: SenadoresGroupedTableRow; toggleExpanded: () => void },
) {
  row.toggleExpanded();
}

function onSenadorSelect(_e: Event, row: { original: Senador }) {
  navigateTo(`/senadores/${row.original.id}`);
}

function hrefForGroup(group: SenadoresGroupedTableRow) {
  return props.groupTo?.(group) ?? null;
}

function dietaBoolBadge(value: boolean | null | undefined) {
  if (value == null) return { label: "—", color: "neutral" as const };
  return value
    ? { label: "Sí", color: "success" as const }
    : { label: "No", color: "neutral" as const };
}
</script>

<template>
  <div class="min-w-0 space-y-2">
    <div
      v-if="summary || rows.length"
      class="flex flex-wrap items-center justify-between gap-2"
    >
      <p v-if="summary" class="text-sm text-muted">{{ summary }}</p>
      <div v-if="rows.length" class="ml-auto flex flex-wrap items-center gap-1">
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-unfold-vertical"
          label="Expandir todo"
          :disabled="allExpanded"
          @click="expandAll"
        />
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-fold-vertical"
          label="Colapsar todo"
          :disabled="noneExpanded"
          @click="collapseAll"
        />
      </div>
    </div>

    <DataTableCard :scrollable="false">
      <!--
      Sin scrollport de alto fijo: el sticky va al viewport (bajo el navbar).
      El containing block es .group-expanded-section, así que al salir del
      contenido del grupo deja de pegarse — sin JS ni bottom calculado.
    -->
      <div class="grouped-expandable-table min-w-0">
        <UTable
          v-model:sorting="sorting"
          v-model:expanded="expanded"
          :data="rows"
          :columns="groupColumns"
          :get-row-id="(row) => row.key"
          :ui="{
            root: 'overflow-visible',
            base: 'w-full min-w-[40rem]',
            tr: 'cursor-pointer',
          }"
          :empty="emptyMessage"
          :on-select="onGroupSelect"
        >
          <template v-if="groupBy === 'partido'" #color-cell="{ row }">
            <span
              class="inline-block size-3.5 rounded-full ring-2 ring-default"
              :style="{
                backgroundColor:
                  (row.original as SenadoresGroupedTableRow).color || '#6b7280',
              }"
              aria-hidden="true"
            />
          </template>

          <template #label-cell="{ row }">
            <NuxtLink
              v-if="hrefForGroup(row.original as SenadoresGroupedTableRow)"
              :to="hrefForGroup(row.original as SenadoresGroupedTableRow)!"
              class="font-medium hover:underline block truncate"
              @click.stop
            >
              {{ (row.original as SenadoresGroupedTableRow).label }}
            </NuxtLink>
            <span v-else class="font-medium block truncate">
              {{ (row.original as SenadoresGroupedTableRow).label }}
            </span>
          </template>

          <template #count-cell="{ row }">
            {{ (row.original as SenadoresGroupedTableRow).count }}
          </template>

          <template v-if="showDieta" #donacionSi-cell="{ row }">
            {{ (row.original as SenadoresGroupedTableRow).donacionSi ?? 0 }}
          </template>
          <template v-if="showDieta" #renunciaSi-cell="{ row }">
            {{ (row.original as SenadoresGroupedTableRow).renunciaSi ?? 0 }}
          </template>
          <template v-if="showDieta" #aportesSi-cell="{ row }">
            {{ (row.original as SenadoresGroupedTableRow).aportesSi ?? 0 }}
          </template>

          <template #presentismo-cell="{ row }">
            <div
              v-if="
                (row.original as SenadoresGroupedTableRow).presentismo != null
              "
              class="flex items-center gap-3 min-w-40 max-w-56"
            >
              <UProgress
                :model-value="
                  (row.original as SenadoresGroupedTableRow).presentismo!
                "
                size="sm"
                class="flex-1"
                :color="
                  ((row.original as SenadoresGroupedTableRow).presentismo ||
                    0) > 80
                    ? 'success'
                    : 'error'
                "
              />
              <span class="text-sm tabular-nums w-12 text-right shrink-0">
                {{ (row.original as SenadoresGroupedTableRow).presentismo }}%
              </span>
            </div>
            <span v-else class="text-muted">—</span>
          </template>

          <template #expanded="{ row }">
            <div class="group-expanded-section pb-2">
              <div
                class="sticky top-[calc(var(--ui-header-height)_-_0.20rem)] z-10 flex items-center justify-between gap-3 flex-wrap py-3 -mx-1 px-3 sm:px-4 bg-gray-50/95 dark:bg-gray-950/95 backdrop-blur supports-[backdrop-filter]:bg-gray-50/80 dark:supports-[backdrop-filter]:bg-gray-950/80 border-b border-default"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-chevron-up"
                    square
                    aria-label="Contraer"
                    @click.stop="row.toggleExpanded()"
                  />
                  <span
                    v-if="
                      groupBy === 'partido' &&
                      (row.original as SenadoresGroupedTableRow).color
                    "
                    class="inline-block size-3.5 rounded-full ring-2 ring-default shrink-0"
                    :style="{
                      backgroundColor: (
                        row.original as SenadoresGroupedTableRow
                      ).color,
                    }"
                    aria-hidden="true"
                  />
                  <NuxtLink
                    v-if="
                      hrefForGroup(row.original as SenadoresGroupedTableRow)
                    "
                    :to="
                      hrefForGroup(row.original as SenadoresGroupedTableRow)!
                    "
                    class="text-lg font-bold hover:underline truncate"
                    @click.stop
                  >
                    {{ (row.original as SenadoresGroupedTableRow).label }}
                  </NuxtLink>
                  <h3 v-else class="text-lg font-bold truncate">
                    {{ (row.original as SenadoresGroupedTableRow).label }}
                  </h3>
                </div>

                <div
                  class="flex items-center gap-3 shrink-0 flex-wrap justify-end"
                >
                  <div
                    v-if="
                      (row.original as SenadoresGroupedTableRow).presentismo !=
                      null
                    "
                    class="flex items-center gap-2 min-w-36 max-w-48"
                  >
                    <UProgress
                      :model-value="
                        (row.original as SenadoresGroupedTableRow).presentismo!
                      "
                      size="sm"
                      class="flex-1"
                      :color="
                        ((row.original as SenadoresGroupedTableRow)
                          .presentismo || 0) > 80
                          ? 'success'
                          : 'error'
                      "
                    />
                    <span class="text-sm tabular-nums w-12 text-right shrink-0">
                      {{
                        (row.original as SenadoresGroupedTableRow).presentismo
                      }}%
                    </span>
                  </div>
                  <UBadge variant="subtle" color="neutral">
                    {{ (row.original as SenadoresGroupedTableRow).count }}
                    {{
                      (row.original as SenadoresGroupedTableRow).count === 1
                        ? "senador"
                        : "senadores"
                    }}
                  </UBadge>
                </div>
              </div>

              <div class="pt-3 min-w-0">
                <UTable
                  :data="(row.original as SenadoresGroupedTableRow).senadores"
                  :columns="nestedColumns"
                  :ui="{
                    root: 'rounded-lg ring ring-default bg-default overflow-x-auto max-w-full min-w-0',
                    tr: 'cursor-pointer hover:bg-elevated/50',
                  }"
                  empty="Sin senadores en este grupo."
                  :on-select="onSenadorSelect"
                >
                  <template #foto-cell="{ row: nested }">
                    <SenadorTableAvatar
                      :src="(nested.original as Senador).foto"
                      :alt="(nested.original as Senador).nombreCompleto"
                    />
                  </template>
                  <template #nombreCompleto-cell="{ row: nested }">
                    <NuxtLink
                      :to="`/senadores/${(nested.original as Senador).id}`"
                      class="hover:underline"
                      @click.stop
                    >
                      {{ (nested.original as Senador).nombreCompleto }}
                    </NuxtLink>
                  </template>
                  <template #partido-cell="{ row: nested }">
                    <NuxtLink
                      v-if="partidoPath((nested.original as Senador).partido)"
                      :to="partidoPath((nested.original as Senador).partido)!"
                      class="inline-flex"
                      @click.stop
                    >
                      <UBadge
                        variant="outline"
                        color="neutral"
                        class="w-[max-content] max-w-32 whitespace-break-spaces hover:bg-elevated"
                      >
                        {{ (nested.original as Senador).partido }}
                      </UBadge>
                    </NuxtLink>
                    <UBadge
                      v-else
                      variant="outline"
                      color="neutral"
                      class="w-[max-content] max-w-32 whitespace-break-spaces"
                    >
                      {{ (nested.original as Senador).partido || "—" }}
                    </UBadge>
                  </template>
                  <template
                    v-if="showTipoVoto"
                    #tipoVoto-cell="{ row: nested }"
                  >
                    <TipoVotoLabel
                      :tipo="(nested.original as Senador).tipoVoto"
                    />
                  </template>
                  <template v-if="showDieta" #donacion-cell="{ row: nested }">
                    <UBadge
                      :color="
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta?.donacion,
                        ).color
                      "
                      variant="soft"
                    >
                      {{
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta?.donacion,
                        ).label
                      }}
                    </UBadge>
                  </template>
                  <template
                    v-if="showDieta"
                    #renunciaAlAumento-cell="{ row: nested }"
                  >
                    <UBadge
                      :color="
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta
                            ?.renunciaAlAumento,
                        ).color
                      "
                      variant="soft"
                    >
                      {{
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta
                            ?.renunciaAlAumento,
                        ).label
                      }}
                    </UBadge>
                  </template>
                  <template
                    v-if="showDieta"
                    #aportesPartidarios-cell="{ row: nested }"
                  >
                    <UBadge
                      :color="
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta
                            ?.aportesPartidarios,
                        ).color
                      "
                      variant="soft"
                    >
                      {{
                        dietaBoolBadge(
                          (nested.original as Senador).meta?.dieta
                            ?.aportesPartidarios,
                        ).label
                      }}
                    </UBadge>
                  </template>
                  <template
                    v-if="showViajesCol"
                    #viajesUltimos12Meses-cell="{ row: nested }"
                  >
                    <NuxtLink
                      :to="`/senadores/${(nested.original as Senador).id}/viajes`"
                      class="tabular-nums hover:underline"
                      title="Viajes 12m"
                      @click.stop
                    >
                      {{
                        (nested.original as Senador).viajesUltimos12Meses ?? 0
                      }}
                    </NuxtLink>
                  </template>
                  <template
                    v-if="showPresentismo"
                    #presentismo-cell="{ row: nested }"
                  >
                    <UBadge
                      :color="
                        ((nested.original as Senador).estadisticas
                          ?.presentismo || 0) > 80
                          ? 'success'
                          : 'error'
                      "
                      variant="soft"
                    >
                      {{
                        (nested.original as Senador).estadisticas
                          ?.presentismo ?? 0
                      }}%
                    </UBadge>
                  </template>
                </UTable>
              </div>
            </div>
          </template>
        </UTable>
      </div>
    </DataTableCard>
  </div>
</template>

<style scoped>
/*
 * Ocultamos la fila resumen al expandir: el sticky vive dentro de
 * #expanded (.group-expanded-section) y se acota a ese bloque.
 */
.grouped-expandable-table :deep(tbody > tr[data-expanded="true"]) {
  display: none;
}
</style>
