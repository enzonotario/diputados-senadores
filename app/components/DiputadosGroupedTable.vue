<script setup lang="ts">
import { h } from "vue";
import type { TableColumn } from "@nuxt/ui";
import UButton from "@nuxt/ui/components/Button.vue";
import type { Diputado } from "@/lib/types-diputados";
import type { DiputadosGroup } from "@/utils/groupDiputadosBy";
import { averagePresentismo } from "@/utils/presentismo";
import { bloquePath } from "@/utils/bloque";
import { sortableHeader } from "@/utils/sortableHeader";

export type DiputadosGroupedTableRow = DiputadosGroup & {
  count: number;
  presentismo: number | null;
  color?: string;
};

const props = withDefaults(
  defineProps<{
    groups: DiputadosGroup[];
    /** 'bloque' | 'provincia' — define columnas del grupo y de la tabla anidada */
    groupBy: "bloque" | "provincia";
    accentColors?: Record<string, string>;
    groupTo?: (group: DiputadosGroup) => string | null | undefined;
    showPresentismo?: boolean;
    /** Columna de voto en la tabla anidada (detalle de acta). */
    showTipoVoto?: boolean;
    /** Columna Viajes 12m en anidada. */
    showViajes?: boolean;
    /** Texto resumen alineado a la izquierda de los botones expandir/colapsar. */
    summary?: string;
    emptyMessage?: string;
  }>(),
  {
    showPresentismo: true,
    showTipoVoto: false,
    showViajes: true,
    emptyMessage: "No se encontraron grupos con los filtros aplicados.",
  },
);

const rows = computed<DiputadosGroupedTableRow[]>(() =>
  props.groups.map((g) => ({
    ...g,
    count: g.diputados.length,
    presentismo: props.showPresentismo ? averagePresentismo(g.diputados) : null,
    color: props.accentColors?.[g.key],
  })),
);

const { sorting } = useTableSorting("count", true, { syncQuery: false });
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

const groupLabel = computed(() =>
  props.groupBy === "bloque" ? "Bloque" : "Provincia",
);

const groupColumns = computed(() => {
  const cols: TableColumn<DiputadosGroupedTableRow>[] = [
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

  if (props.groupBy === "bloque") {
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
      header: sortableHeader("Diputados"),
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

  if (props.groupBy === "bloque") {
    cols.push({
      id: "provincia",
      accessorKey: "provincia",
      header: sortableHeader("Provincia"),
    });
  } else {
    cols.push({
      id: "bloque",
      accessorKey: "bloque",
      header: sortableHeader("Bloque"),
    });
  }

  if (props.showTipoVoto) {
    cols.push({
      id: "tipoVoto",
      accessorKey: "tipoVoto",
      header: sortableHeader("Voto"),
    });
  }

  if (props.showViajes) {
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
  row: { original: DiputadosGroupedTableRow; toggleExpanded: () => void },
) {
  row.toggleExpanded();
}

function onDiputadoSelect(_e: Event, row: { original: Diputado }) {
  navigateTo(`/diputados/${row.original.id}`);
}

function hrefForGroup(group: DiputadosGroupedTableRow) {
  return props.groupTo?.(group) ?? null;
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
      (Sticky en el tr resumen no sirve: su padre es el tbody entero.)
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
          <template v-if="groupBy === 'bloque'" #color-cell="{ row }">
            <span
              class="inline-block size-3.5 rounded-full ring-2 ring-default"
              :style="{
                backgroundColor:
                  (row.original as DiputadosGroupedTableRow).color || '#6b7280',
              }"
              aria-hidden="true"
            />
          </template>

          <template #label-cell="{ row }">
            <NuxtLink
              v-if="hrefForGroup(row.original as DiputadosGroupedTableRow)"
              :to="hrefForGroup(row.original as DiputadosGroupedTableRow)!"
              class="font-medium hover:underline block truncate"
              @click.stop
            >
              {{ (row.original as DiputadosGroupedTableRow).label }}
            </NuxtLink>
            <span v-else class="font-medium block truncate">
              {{ (row.original as DiputadosGroupedTableRow).label }}
            </span>
          </template>

          <template #count-cell="{ row }">
            {{ (row.original as DiputadosGroupedTableRow).count }}
          </template>

          <template #presentismo-cell="{ row }">
            <div
              v-if="
                (row.original as DiputadosGroupedTableRow).presentismo != null
              "
              class="flex items-center gap-3 min-w-40 max-w-56"
            >
              <UProgress
                :model-value="
                  (row.original as DiputadosGroupedTableRow).presentismo!
                "
                size="sm"
                class="flex-1"
                :color="
                  ((row.original as DiputadosGroupedTableRow).presentismo ||
                    0) > 80
                    ? 'success'
                    : 'error'
                "
              />
              <span class="text-sm tabular-nums w-12 text-right shrink-0">
                {{ (row.original as DiputadosGroupedTableRow).presentismo }}%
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
                      groupBy === 'bloque' &&
                      (row.original as DiputadosGroupedTableRow).color
                    "
                    class="inline-block size-3.5 rounded-full ring-2 ring-default shrink-0"
                    :style="{
                      backgroundColor: (
                        row.original as DiputadosGroupedTableRow
                      ).color,
                    }"
                    aria-hidden="true"
                  />
                  <NuxtLink
                    v-if="
                      hrefForGroup(row.original as DiputadosGroupedTableRow)
                    "
                    :to="
                      hrefForGroup(row.original as DiputadosGroupedTableRow)!
                    "
                    class="text-lg font-bold hover:underline truncate"
                    @click.stop
                  >
                    {{ (row.original as DiputadosGroupedTableRow).label }}
                  </NuxtLink>
                  <h3 v-else class="text-lg font-bold truncate">
                    {{ (row.original as DiputadosGroupedTableRow).label }}
                  </h3>
                </div>

                <div
                  class="flex items-center gap-3 shrink-0 flex-wrap justify-end"
                >
                  <div
                    v-if="
                      (row.original as DiputadosGroupedTableRow).presentismo !=
                      null
                    "
                    class="flex items-center gap-2 min-w-36 max-w-48"
                  >
                    <UProgress
                      :model-value="
                        (row.original as DiputadosGroupedTableRow).presentismo!
                      "
                      size="sm"
                      class="flex-1"
                      :color="
                        ((row.original as DiputadosGroupedTableRow)
                          .presentismo || 0) > 80
                          ? 'success'
                          : 'error'
                      "
                    />
                    <span class="text-sm tabular-nums w-12 text-right shrink-0">
                      {{
                        (row.original as DiputadosGroupedTableRow).presentismo
                      }}%
                    </span>
                  </div>
                  <UBadge variant="subtle" color="neutral">
                    {{ (row.original as DiputadosGroupedTableRow).count }}
                    {{
                      (row.original as DiputadosGroupedTableRow).count === 1
                        ? "diputado"
                        : "diputados"
                    }}
                  </UBadge>
                </div>
              </div>

              <div class="pt-3 min-w-0">
                <UTable
                  :data="(row.original as DiputadosGroupedTableRow).diputados"
                  :columns="nestedColumns"
                  :ui="{
                    root: 'rounded-lg ring ring-default bg-default overflow-x-auto max-w-full min-w-0',
                    tr: 'cursor-pointer hover:bg-elevated/50',
                  }"
                  empty="Sin diputados en este grupo."
                  :on-select="onDiputadoSelect"
                >
                  <template #foto-cell="{ row: nested }">
                    <DiputadoTableAvatar
                      :src="(nested.original as Diputado).foto"
                      :alt="(nested.original as Diputado).nombreCompleto"
                    />
                  </template>
                  <template #nombreCompleto-cell="{ row: nested }">
                    <NuxtLink
                      :to="`/diputados/${(nested.original as Diputado).id}`"
                      class="hover:underline"
                      @click.stop
                    >
                      {{ (nested.original as Diputado).nombreCompleto }}
                    </NuxtLink>
                  </template>
                  <template #bloque-cell="{ row: nested }">
                    <NuxtLink
                      v-if="bloquePath((nested.original as Diputado).bloque)"
                      :to="bloquePath((nested.original as Diputado).bloque)!"
                      class="inline-flex"
                      @click.stop
                    >
                      <UBadge
                        variant="outline"
                        color="neutral"
                        class="w-[max-content] max-w-32 whitespace-break-spaces hover:bg-elevated"
                      >
                        {{ (nested.original as Diputado).bloque }}
                      </UBadge>
                    </NuxtLink>
                    <UBadge
                      v-else
                      variant="outline"
                      color="neutral"
                      class="w-[max-content] max-w-32 whitespace-break-spaces"
                    >
                      {{ (nested.original as Diputado).bloque || "—" }}
                    </UBadge>
                  </template>
                  <template
                    v-if="showTipoVoto"
                    #tipoVoto-cell="{ row: nested }"
                  >
                    <TipoVotoLabel
                      :tipo="(nested.original as Diputado).tipoVoto"
                    />
                  </template>
                  <template
                    v-if="showViajes"
                    #viajesUltimos12Meses-cell="{ row: nested }"
                  >
                    <NuxtLink
                      :to="`/diputados/${(nested.original as Diputado).id}/viajes`"
                      class="tabular-nums hover:underline"
                      title="Viajes 12m"
                      @click.stop
                    >
                      {{
                        (nested.original as Diputado).viajesUltimos12Meses ?? 0
                      }}
                    </NuxtLink>
                  </template>
                  <template
                    v-if="showPresentismo"
                    #presentismo-cell="{ row: nested }"
                  >
                    <UBadge
                      :color="
                        ((nested.original as Diputado).estadisticas
                          ?.presentismo || 0) > 80
                          ? 'success'
                          : 'error'
                      "
                      variant="soft"
                    >
                      {{
                        (nested.original as Diputado).estadisticas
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
