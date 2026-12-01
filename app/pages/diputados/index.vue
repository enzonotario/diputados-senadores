<script setup lang="ts">
import { useRouteQuery } from "@vueuse/router";
import type { Diputado, FilterConfig } from "@/lib/types-diputados";
import { getBloqueColores } from "@/lib/diputados-data";
import {
  encodeOgHemiciclo,
  groupsForOgHemiciclo,
} from "@/lib/hemiciclo-layout";
import {
  filterDiputados,
  formatDate,
  getUniqueValues,
  isDiputadoActivo,
} from "@/lib/utils";
import { sortableHeader } from "@/utils/sortableHeader";
import { groupDiputadosBy } from "@/utils/groupDiputadosBy";
import { bloquePath } from "@/utils/bloque";
import { groupMembersBySelectedProvincias } from "@/utils/groupMembersBySelectedProvincias";
import { withPeriodPresentismo } from "@/utils/presentismo";

const { sorting } = useTableSorting("presentismo", true);
const vista = useRouteQuery("vista", "lista");
const provinciaFilter = useMultiQuery("provincia");
const bloqueFilter = useMultiQuery("bloque");
const generoFilter = useMultiQuery("genero");
const searchQuery = useRouteQuery("q", "");
const { filterMembers, periodos } = usePeriodoFilter();

const vistaItems = [
  { label: "Lista", value: "lista" },
  { label: "Por bloques", value: "bloques" },
  { label: "Por provincias", value: "provincias" },
];

const { localFetch } = useLocalApi();

const { data, pending } = useAsyncData(
  "diputados-list",
  async () => {
    const res = await localFetch<{ members: Diputado[] }>("/api/members");
    return res.members || [];
  },
  { lazy: true },
);
const diputados = computed(() => (data.value as any as Diputado[]) || []);

const inPeriodo = computed(() => filterMembers(diputados.value));

const filters = computed<FilterConfig>(() => ({
  ...(provinciaFilter.value.length ? { provincia: provinciaFilter.value } : {}),
  ...(bloqueFilter.value.length ? { bloque: bloqueFilter.value } : {}),
  ...(generoFilter.value.length ? { genero: generoFilter.value } : {}),
  ...(searchQuery.value ? { search: searchQuery.value } : {}),
}));

const filtersForMap = computed<FilterConfig>(() => {
  const { provincia: _p, ...rest } = filters.value;
  return rest;
});

const displayed = computed(() =>
  withPeriodPresentismo(
    filterDiputados(inPeriodo.value, filters.value),
    periodos.value,
  ),
);

const displayedForMap = computed(() =>
  withPeriodPresentismo(
    filterDiputados(filterMembers(diputados.value), filtersForMap.value),
    periodos.value,
  ),
);

const groupsByBloque = computed(() =>
  groupDiputadosBy(displayed.value, "bloque"),
);
const groupsByProvinciaMap = computed(() =>
  groupDiputadosBy(displayedForMap.value, "provincia"),
);

const selectedProvinciaTitle = computed(() => {
  if (provinciaFilter.value.length === 1) {
    return `Diputados de ${provinciaFilter.value[0]}`;
  }
  if (provinciaFilter.value.length > 1) {
    return `Diputados (${provinciaFilter.value.length} provincias)`;
  }
  return "";
});

const displayedByProvincia = computed(() =>
  groupMembersBySelectedProvincias(displayed.value, provinciaFilter.value),
);

const provinciasMembersLayout = useProvinciasMembersLayout();

const bloqueColores = computed(() =>
  getBloqueColores(groupsByBloque.value.map((g) => g.key)),
);

useChamberSeo(() => {
  const activosAll = diputados.value.filter(isDiputadoActivo);
  const colores = getBloqueColores([
    ...new Set(activosAll.map((d) => d.bloque).filter(Boolean) as string[]),
  ]);
  const groups = groupsForOgHemiciclo(
    activosAll.map((d) => ({ group: d.bloque })),
    colores,
  );
  return {
    title: "Diputados",
    description:
      "Conocé a los diputados de la Cámara de Diputados de la Nación Argentina. Historial de votos, presentismo y con quién coinciden.",
    og: {
      kind: "list",
      summary: "miembros",
      eyebrow: "listado",
      badge: "Diputados",
      hemiciclo: encodeOgHemiciclo(groups),
    },
  };
});

const provincias = computed(() =>
  getUniqueValues(diputados.value, "provincia"),
);
const bloques = computed(() => getUniqueValues(diputados.value, "bloque"));
const generos = computed(() => getUniqueValues(diputados.value, "genero"));

const provinciaItems = computed(() =>
  provincias.value.map((p) => ({ label: p, value: p })),
);
const bloqueItems = computed(() =>
  bloques.value.map((b) => ({ label: b, value: b })),
);
const generoItems = computed(() =>
  generos.value.map((g) => ({ label: g, value: g })),
);

const hasActiveFilters = computed(
  () =>
    provinciaFilter.value.length > 0 ||
    bloqueFilter.value.length > 0 ||
    generoFilter.value.length > 0 ||
    !!searchQuery.value,
);

const resultsSummary = computed(() => {
  const n = displayed.value.length;
  const total = inPeriodo.value.length;
  const bloques = groupsByBloque.value.length;
  const provincias = new Set(
    displayed.value.map((d) => d.provincia).filter(Boolean),
  ).size;
  const diputadosLabel = n === 1 ? "1 diputado" : `${n} diputados`;
  const head =
    hasActiveFilters.value && n !== total
      ? `Mostrando ${diputadosLabel} de ${total}`
      : `Mostrando ${diputadosLabel}`;
  const bloquesLabel = bloques === 1 ? "1 bloque" : `${bloques} bloques`;
  const provinciasLabel =
    provincias === 1 ? "1 provincia" : `${provincias} provincias`;
  return `${head} · ${bloquesLabel} · ${provinciasLabel}`;
});

const emptyMessage = computed(
  () => "No se encontraron diputados con los filtros aplicados.",
);

function clearFilters() {
  provinciaFilter.value = [];
  bloqueFilter.value = [];
  generoFilter.value = [];
  searchQuery.value = "";
}

const tableColumns = [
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
  {
    id: "provincia",
    accessorKey: "provincia",
    header: sortableHeader("Provincia"),
  },
  { id: "bloque", accessorKey: "bloque", header: sortableHeader("Bloque") },
  {
    id: "banca",
    accessorKey: "banca",
    header: sortableHeader("Banca"),
    meta: {
      class: {
        th: "text-right whitespace-nowrap",
        td: "text-right tabular-nums whitespace-nowrap",
      },
    },
  },
  {
    id: "inicio",
    accessorKey: "periodoMandato.inicio",
    header: sortableHeader("Inicio Mandato"),
  },
  {
    id: "fin",
    accessorKey: "periodoMandato.fin",
    header: sortableHeader("Fin Mandato"),
  },
  {
    id: "viajesUltimos12Meses",
    accessorKey: "viajesUltimos12Meses",
    header: sortableHeader("Viajes 12m"),
    meta: {
      class: {
        th: "text-right whitespace-nowrap",
        td: "text-right tabular-nums whitespace-nowrap",
      },
    },
  },
  {
    id: "presentismo",
    accessorKey: "estadisticas.presentismo",
    header: sortableHeader("Asistencia"),
  },
];

const provinciaTableColumns = tableColumns.filter(
  (col) => col.id !== "provincia",
);

function onRowSelect(_e: Event, row: { original: Diputado }) {
  navigateTo(`/diputados/${row.original.id}`);
}
</script>

<template>
  <div class="page-container space-y-6">
    <h1 class="text-3xl font-bold">Diputados de Argentina</h1>

    <FilterPeriodo
      :timeline-members="diputados"
      members-label="diputados"
      timeline-mode="members"
    />

    <div class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-medium text-toned">Filtros</h2>
        <UButton
          v-if="hasActiveFilters"
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-x"
          label="Limpiar"
          @click="clearFilters"
        />
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <FilterSelect
          v-model="provinciaFilter"
          label="Provincia"
          placeholder="Todas las provincias"
          :items="provinciaItems"
        />
        <FilterSelect
          v-model="bloqueFilter"
          label="Bloque"
          placeholder="Todos los bloques"
          :items="bloqueItems"
        />
        <FilterSelect
          v-model="generoFilter"
          label="Género"
          placeholder="Todos los géneros"
          :items="generoItems"
        />
      </div>
      <div class="w-full sm:max-w-sm">
        <FilterSearch
          v-model="searchQuery"
          placeholder="Nombre, provincia o bloque..."
        />
      </div>
    </div>

    <div class="space-y-3">
      <SegmentedTabs v-model="vista" :items="vistaItems" :center="false" />

      <AppDataSkeleton v-if="pending" variant="list" />

      <template v-else>
        <div v-if="vista === 'lista'" class="space-y-2">
          <p class="text-sm text-muted">{{ resultsSummary }}</p>
          <DataTableCard>
            <UTable
              v-model:sorting="sorting"
              :data="displayed"
              :columns="tableColumns"
              :ui="{ tr: 'cursor-pointer hover:bg-elevated/50' }"
              :empty="emptyMessage"
              :on-select="onRowSelect"
            >
              <template #foto-cell="{ row }">
                <DiputadoTableAvatar
                  :src="(row.original as Diputado).foto"
                  :alt="(row.original as Diputado).nombreCompleto"
                />
              </template>
              <template #nombreCompleto-cell="{ row }">
                <NuxtLink
                  :to="`/diputados/${(row.original as Diputado).id}`"
                  class="hover:underline"
                  @click.stop
                >
                  {{ (row.original as Diputado).nombreCompleto }}
                </NuxtLink>
              </template>
              <template #bloque-cell="{ row }">
                <NuxtLink
                  v-if="bloquePath((row.original as Diputado).bloque)"
                  :to="bloquePath((row.original as Diputado).bloque)!"
                  class="inline-flex"
                  @click.stop
                >
                  <UBadge
                    variant="outline"
                    color="neutral"
                    class="w-[max-content] max-w-32 whitespace-break-spaces hover:bg-elevated"
                  >
                    {{ (row.original as Diputado).bloque }}
                  </UBadge>
                </NuxtLink>
                <UBadge
                  v-else
                  variant="outline"
                  color="neutral"
                  class="w-[max-content] max-w-32 whitespace-break-spaces"
                >
                  {{ (row.original as Diputado).bloque || "—" }}
                </UBadge>
              </template>
              <template #banca-cell="{ row }">
                <span class="tabular-nums text-muted">
                  {{
                    (row.original as Diputado).banca != null
                      ? (row.original as Diputado).banca
                      : "—"
                  }}
                </span>
              </template>
              <template #inicio-cell="{ row }">
                <span>{{
                  formatDate((row.original as Diputado).periodoMandato?.inicio)
                }}</span>
              </template>
              <template #fin-cell="{ row }">
                <span>{{
                  formatDate((row.original as Diputado).periodoMandato?.fin)
                }}</span>
              </template>
              <template #viajesUltimos12Meses-cell="{ row }">
                <NuxtLink
                  :to="`/diputados/${(row.original as Diputado).id}/viajes`"
                  class="tabular-nums hover:underline"
                  title="Viajes 12m"
                  @click.stop
                >
                  {{ (row.original as Diputado).viajesUltimos12Meses ?? 0 }}
                </NuxtLink>
              </template>
              <template #presentismo-cell="{ row }">
                <UBadge
                  :color="
                    ((row.original as Diputado).estadisticas?.presentismo ||
                      0) > 80
                      ? 'success'
                      : 'error'
                  "
                  variant="soft"
                >
                  {{
                    (row.original as Diputado).estadisticas?.presentismo ?? 0
                  }}%
                </UBadge>
              </template>
            </UTable>
          </DataTableCard>
        </div>

        <DiputadosGroupedTable
          v-else-if="vista === 'bloques'"
          group-by="bloque"
          :groups="groupsByBloque"
          :accent-colors="bloqueColores"
          :group-to="(g) => bloquePath(g.key)"
          :summary="resultsSummary"
          show-presentismo
          :empty-message="emptyMessage"
        />

        <div v-else-if="vista === 'provincias'" class="space-y-2">
          <p class="text-sm text-muted">{{ resultsSummary }}</p>
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
            <div
              class="w-full sm:w-[min(42%,28rem)] sm:shrink-0 sm:sticky sm:top-[calc(var(--ui-header-height)+1rem)] sm:self-start"
            >
              <AnalisisProvinciasChoroplethMap
                :data="
                  groupsByProvinciaMap.map((g) => ({
                    name: g.key,
                    value: g.diputados.length,
                    label: g.label,
                  }))
                "
                :catalog="provincias"
                :selected="provinciaFilter"
                members-label="diputados"
                @select="(names) => (provinciaFilter = names)"
              />
            </div>

            <div class="min-w-0 flex-1">
              <DiputadosGroupedTable
                v-if="!provinciaFilter.length"
                group-by="provincia"
                :groups="groupsByProvinciaMap"
                show-presentismo
                :empty-message="emptyMessage"
              />
              <template v-else>
                <div
                  class="mb-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div class="min-w-0 space-y-0.5">
                    <h2 class="text-lg font-semibold">
                      {{ selectedProvinciaTitle }}
                    </h2>
                    <p
                      v-if="provinciaFilter.length === 1"
                      class="text-sm text-muted"
                    >
                      {{ displayed.length }}
                      {{ displayed.length === 1 ? "diputado" : "diputados" }}
                    </p>
                  </div>
                  <ClientOnly>
                    <UFieldGroup size="sm">
                      <UButton
                        color="neutral"
                        :variant="
                          provinciasMembersLayout === 'tabla'
                            ? 'solid'
                            : 'outline'
                        "
                        icon="i-lucide-table"
                        label="Tabla"
                        @click="
                          () => {
                            provinciasMembersLayout = 'tabla';
                          }
                        "
                      />
                      <UButton
                        color="neutral"
                        :variant="
                          provinciasMembersLayout === 'grid'
                            ? 'solid'
                            : 'outline'
                        "
                        icon="i-lucide-layout-grid"
                        label="Grid"
                        @click="
                          () => {
                            provinciasMembersLayout = 'grid';
                          }
                        "
                      />
                    </UFieldGroup>
                    <template #fallback>
                      <div
                        class="h-8 w-36 animate-pulse rounded-md bg-elevated"
                      />
                    </template>
                  </ClientOnly>
                </div>

                <div class="space-y-8">
                  <section
                    v-for="group in displayedByProvincia"
                    :key="group.key"
                    class="space-y-3"
                  >
                    <div
                      v-if="provinciaFilter.length > 1"
                      class="flex flex-wrap items-center justify-between gap-3"
                    >
                      <h3 class="text-base font-semibold">{{ group.label }}</h3>
                      <UBadge variant="subtle" color="neutral">
                        {{ group.members.length }}
                        {{
                          group.members.length === 1 ? "diputado" : "diputados"
                        }}
                      </UBadge>
                    </div>

                    <DataTableCard v-if="provinciasMembersLayout === 'tabla'">
                      <UTable
                        v-model:sorting="sorting"
                        :data="group.members"
                        :columns="provinciaTableColumns"
                        :ui="{ tr: 'cursor-pointer hover:bg-elevated/50' }"
                        :empty="emptyMessage"
                        :on-select="onRowSelect"
                      >
                        <template #foto-cell="{ row }">
                          <DiputadoTableAvatar
                            :src="(row.original as Diputado).foto"
                            :alt="(row.original as Diputado).nombreCompleto"
                          />
                        </template>
                        <template #nombreCompleto-cell="{ row }">
                          <NuxtLink
                            :to="`/diputados/${(row.original as Diputado).id}`"
                            class="hover:underline"
                            @click.stop
                          >
                            {{ (row.original as Diputado).nombreCompleto }}
                          </NuxtLink>
                        </template>
                        <template #bloque-cell="{ row }">
                          <NuxtLink
                            v-if="bloquePath((row.original as Diputado).bloque)"
                            :to="bloquePath((row.original as Diputado).bloque)!"
                            class="inline-flex"
                            @click.stop
                          >
                            <UBadge
                              variant="outline"
                              color="neutral"
                              class="w-[max-content] max-w-32 whitespace-break-spaces hover:bg-elevated"
                            >
                              {{ (row.original as Diputado).bloque }}
                            </UBadge>
                          </NuxtLink>
                          <UBadge
                            v-else
                            variant="outline"
                            color="neutral"
                            class="w-[max-content] max-w-32 whitespace-break-spaces"
                          >
                            {{ (row.original as Diputado).bloque || "—" }}
                          </UBadge>
                        </template>
                        <template #inicio-cell="{ row }">
                          <span>{{
                            formatDate(
                              (row.original as Diputado).periodoMandato?.inicio,
                            )
                          }}</span>
                        </template>
                        <template #fin-cell="{ row }">
                          <span>{{
                            formatDate(
                              (row.original as Diputado).periodoMandato?.fin,
                            )
                          }}</span>
                        </template>
                        <template #viajesUltimos12Meses-cell="{ row }">
                          <NuxtLink
                            :to="`/diputados/${(row.original as Diputado).id}/viajes`"
                            class="tabular-nums hover:underline"
                            title="Viajes 12m"
                            @click.stop
                          >
                            {{
                              (row.original as Diputado).viajesUltimos12Meses ??
                              0
                            }}
                          </NuxtLink>
                        </template>
                        <template #presentismo-cell="{ row }">
                          <UBadge
                            :color="
                              ((row.original as Diputado).estadisticas
                                ?.presentismo || 0) > 80
                                ? 'success'
                                : 'error'
                            "
                            variant="soft"
                          >
                            {{
                              (row.original as Diputado).estadisticas
                                ?.presentismo ?? 0
                            }}%
                          </UBadge>
                        </template>
                      </UTable>
                    </DataTableCard>

                    <UCard v-else>
                      <DiputadoAvatarGrid
                        :diputados="group.members"
                        grid-class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 justify-items-center"
                      />
                    </UCard>
                  </section>
                </div>
              </template>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
