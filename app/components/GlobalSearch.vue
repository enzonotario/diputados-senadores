<script setup lang="ts">
import { getChamberConfig } from "@/lib/chamber";

type SearchItem = {
  id: string;
  label: string;
  suffix?: string;
  description?: string;
  /** Resultado del acta (para badge en el palette). */
  resultado?: string;
  proyecto?: string;
  to?: string;
  target?: string;
  icon?: string;
  avatar?: { src: string };
};

const { chamberId, otherChamber, otherChamberUrl } = useChamber();
// Solo se renderiza en sitios legislativos (ver layouts/default.vue).
const chamber = computed(() => getChamberConfig(chamberId.value));
const { localFetch } = useLocalApi();

const open = ref(false);
const searchTerm = ref("");
const loading = ref(false);

const members = ref<SearchItem[]>([]);
const groups = ref<SearchItem[]>([]);
const comisiones = ref<SearchItem[]>([]);
const actas = ref<SearchItem[]>([]);
let loadedFor: string | null = null;

async function loadCatalog() {
  const id = chamber.value.id;
  if (loadedFor === id) return;

  loading.value = true;
  try {
    const catalog = await localFetch<{
      members: SearchItem[];
      groups: SearchItem[];
      comisiones?: SearchItem[];
      actas: SearchItem[];
    }>("/api/search-catalog");

    members.value = catalog.members || [];
    groups.value = catalog.groups || [];
    comisiones.value = catalog.comisiones || [];
    actas.value = catalog.actas || [];
    loadedFor = id;
  } finally {
    loading.value = false;
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    // Opina CSAT (z-index alto) tapa la paleta si queda abierto.
    if (import.meta.client) {
      (window as Window & { Opina?: { hide?: () => void } }).Opina?.hide?.();
    }
    void loadCatalog();
  }
});

watch(
  () => chamber.value.id,
  () => {
    loadedFor = null;
    members.value = [];
    groups.value = [];
    comisiones.value = [];
    actas.value = [];
  },
);

const pageItems = computed<SearchItem[]>(() => {
  const items: SearchItem[] = [
    {
      id: "page-home",
      label: "Inicio",
      suffix: "Página",
      description: `Resumen y hemiciclo de ${chamber.value.membersLabel}`,
      icon: "i-lucide-house",
      to: "/",
    },
    {
      id: "page-actas",
      label: "Votaciones",
      suffix: "Página",
      description: "Actas y votaciones nominales",
      icon: "i-lucide-file-text",
      to: "/actas",
    },
    {
      id: "page-poroteo",
      label: "Poroteo",
      suffix: "Página",
      description: "Simulador de votación y conteo de votos",
      icon: "i-lucide-pie-chart",
      to: "/poroteo",
    },
    {
      id: "page-members",
      label: chamber.value.membersLabel,
      suffix: "Página",
      description: `Listado de ${chamber.value.membersLabel.toLowerCase()}`,
      icon: "i-lucide-users",
      to: chamber.value.membersPath,
    },
    {
      id: "page-groups",
      label: chamber.value.groupsLabel,
      suffix: "Página",
      description: `Listado por ${chamber.value.groupsLabel.toLowerCase()}`,
      icon: "i-lucide-shapes",
      to: chamber.value.groupsPath,
    },
  ];

  if (chamber.value.id === "senadores") {
    items.push({
      id: "page-viajes",
      label: "Viajes",
      suffix: "Página",
      description: "Viajes nacionales e internacionales de senadores",
      icon: "i-lucide-plane",
      to: "/senadores/viajes",
    });
    items.push({
      id: "page-dietas",
      label: "Dietas",
      suffix: "Página",
      description: "Donación, renuncia al aumento y aportes partidarios",
      icon: "i-lucide-wallet",
      to: "/senadores/dietas",
    });
    items.push({
      id: "page-gasto",
      label: "Gasto",
      suffix: "Página",
      description:
        "Gasto estimado por escala salarial (bloques, despachos y dietas)",
      icon: "i-lucide-banknote",
      to: "/senadores/gasto",
    });
    items.push({
      id: "page-comisiones",
      label: "Comisiones",
      suffix: "Página",
      description: "Comisiones del Senado e integrantes",
      icon: "i-lucide-users-round",
      to: "/senadores/comisiones",
    });
  } else if (chamber.value.id === "diputados") {
    items.push({
      id: "page-viajes",
      label: "Viajes",
      suffix: "Página",
      description: "Viajes nacionales de diputados (HCDN)",
      icon: "i-lucide-plane",
      to: "/diputados/viajes",
    });
    items.push({
      id: "page-misiones",
      label: "Misiones oficiales",
      suffix: "Página",
      description: "Misiones oficiales al exterior (HCDN)",
      icon: "i-lucide-globe",
      to: "/diputados/misiones",
    });
    items.push({
      id: "page-comisiones",
      label: "Comisiones",
      suffix: "Página",
      description: "Comisiones de Diputados e integrantes",
      icon: "i-lucide-users-round",
      to: "/diputados/comisiones",
    });
  }

  items.push({
    id: "page-other-chamber",
    label: otherChamber.value.membersLabel,
    suffix: "Otra cámara",
    icon: "i-lucide-external-link",
    to: otherChamberUrl.value,
    target: "_blank",
  });

  return items;
});
const paletteGroups = computed(() => {
  const term = searchTerm.value.trim();
  const showAllActas = term.length >= 2;

  const result: { id: string; label: string; items: SearchItem[] }[] = [
    {
      id: "pages",
      label: "Páginas",
      items: pageItems.value,
    },
  ];

  if (members.value.length) {
    result.push({
      id: "members",
      label: chamber.value.membersLabel,
      items: members.value,
    });
  }

  if (groups.value.length) {
    result.push({
      id: "groups",
      label: chamber.value.groupsLabel,
      items: groups.value,
    });
  }

  if (comisiones.value.length) {
    result.push({
      id: "comisiones",
      label: "Comisiones",
      items: comisiones.value,
    });
  }

  if (actas.value.length) {
    result.push({
      id: "actas",
      label: showAllActas ? "Votaciones" : "Votaciones recientes",
      items: showAllActas ? actas.value : actas.value.slice(0, 24),
    });
  }

  return result;
});

const itemCount = computed(() =>
  paletteGroups.value.reduce((n, g) => n + g.items.length, 0),
);

const placeholder = computed(
  () =>
    `Buscar ${chamber.value.membersLabel.toLowerCase()}, ${chamber.value.groupsLabel.toLowerCase()}, acta…`,
);
</script>

<template>
  <UDashboardSearch
    v-model:open="open"
    v-model:search-term="searchTerm"
    :groups="paletteGroups"
    :loading="loading"
    :color-mode="false"
    :placeholder="placeholder"
    :fuse="{
      fuseOptions: {
        keys: ['label', 'suffix', 'description', 'resultado', 'proyecto'],
        threshold: 0.28,
        ignoreLocation: true,
      },
      resultLimit: 96,
    }"
    :virtualize="itemCount > 48"
  >
    <template #item-description="{ item }">
      <div
        v-if="(item as SearchItem).resultado"
        class="flex items-center gap-1.5 min-w-0"
      >
        <ResultadoBadge :resultado="(item as SearchItem).resultado" size="sm" />
        <span v-if="(item as SearchItem).proyecto" class="truncate text-muted">
          {{ (item as SearchItem).proyecto }}
        </span>
      </div>
      <span v-else-if="(item as SearchItem).description">
        {{ (item as SearchItem).description }}
      </span>
    </template>
  </UDashboardSearch>
</template>
