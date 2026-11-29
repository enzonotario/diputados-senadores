<script setup lang="ts">
import type { HemicicloMember } from "@/components/HemicicloChart.vue";
import type { PoroteoVoto } from "@/utils/poroteo";
import type { PoroteoExportDesign } from "@/utils/poroteoExportDesign";

/**
 * Preview de la imagen del Poroteo: barra de acciones (zoom, copiar,
 * descargar, diseño) + panel de diseño + imagen con zoom/pan.
 * Se usa en el dock inferior y en el modal Compartir / Exportar.
 */
const props = withDefaults(
  defineProps<{
    members: HemicicloMember[];
    groupColors: Record<string, string>;
    counts: Record<PoroteoVoto, number>;
    groupField: "bloque" | "partido";
    groupLabel: (key: string) => string;
    memberBasePath: string;
    membersLabel: string;
    /** Muestra toolbar/diseño y habilita asientos clicables y zoom. */
    interactive?: boolean;
    /** Muestra el botón de cerrar en la toolbar. */
    closable?: boolean;
    exporting?: boolean;
    copying?: boolean;
    /** Controles de diseño con scroll interno acotado. */
    panelMaxHeightClass?: string;
  }>(),
  {
    interactive: true,
    closable: false,
    exporting: false,
    copying: false,
    panelMaxHeightClass: "max-h-[min(70vh,32rem)]",
  },
);

const design = defineModel<PoroteoExportDesign>("design", { required: true });
const title = defineModel<string>("title", { default: "" });
const designOpen = defineModel<boolean>("designOpen", { default: false });

const emit = defineEmits<{
  select: [member: { id: string }];
  copy: [];
  download: [];
  close: [];
  reset: [];
  /** Zoom > 1, drag o foco en el título (el dock se fija). */
  interact: [];
}>();

const imageRef = ref<{ root: HTMLElement | null } | null>(null);
const viewportRef = ref<HTMLElement | null>(null);
const enabled = computed(() => props.interactive);

const zoomApi = usePreviewZoom(viewportRef, {
  enabled,
  onInteract: () => emit("interact"),
});

const zoomed = computed(() => props.interactive && zoomApi.zoom.value > 1);

watch(
  () => props.interactive,
  (on) => {
    if (!on) zoomApi.reset();
  },
);

watch(designOpen, () => {
  nextTick(() => zoomApi.reclamp());
});

function toggleDesign() {
  designOpen.value = !designOpen.value;
}

function onKeydown(e: KeyboardEvent) {
  if (!props.interactive || !(e.ctrlKey || e.metaKey)) return;
  if (e.key === "+" || e.key === "=") {
    e.preventDefault();
    zoomApi.step(1);
  } else if (e.key === "-") {
    e.preventDefault();
    zoomApi.step(-1);
  } else if (e.key === "0") {
    e.preventDefault();
    zoomApi.reset();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
});

defineExpose({
  /** Nodo DOM de la imagen final (para capturar). */
  root: computed(() => imageRef.value?.root ?? null),
  zoom: zoomApi.zoom,
  dragging: zoomApi.dragging,
  reset: zoomApi.reset,
});
</script>

<template>
  <div>
    <div
      v-show="interactive"
      data-export-ignore
      class="mb-2 flex items-center justify-between gap-2 rounded-lg bg-default/95 px-2 py-1.5 shadow-sm ring-1 ring-default"
    >
      <p
        class="min-w-0 flex-1 truncate text-sm font-medium text-muted"
        title="Clic en un asiento para ciclar · Ctrl + rueda para zoom"
      >
        Clic en un asiento para ciclar · Ctrl + rueda para zoom
      </p>
      <div class="flex shrink-0 items-center gap-1">
        <div
          class="hidden items-center rounded-md bg-elevated/70 px-0.5 ring-1 ring-default sm:flex"
        >
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-zoom-out"
            aria-label="Alejar preview"
            :disabled="zoomApi.zoom.value <= zoomApi.minZoom"
            @click="zoomApi.step(-1)"
          />
          <button
            type="button"
            class="min-w-[2.75rem] px-1 text-center text-xs font-medium tabular-nums text-muted transition hover:text-default"
            title="Restablecer zoom (Ctrl+0)"
            @click="zoomApi.reset"
          >
            {{ zoomApi.zoomPct.value }}%
          </button>
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-zoom-in"
            aria-label="Acercar preview"
            :disabled="zoomApi.zoom.value >= zoomApi.maxZoom"
            @click="zoomApi.step(1)"
          />
        </div>
        <UButton
          color="primary"
          variant="outline"
          size="xs"
          icon="i-lucide-copy"
          :loading="copying"
          label="Copiar"
          @click="emit('copy')"
        />
        <UButton
          color="primary"
          size="xs"
          icon="i-lucide-download"
          :loading="exporting"
          label="Descargar"
          @click="emit('download')"
        />
        <UButton
          color="neutral"
          :variant="designOpen ? 'solid' : 'soft'"
          size="xs"
          icon="i-lucide-palette"
          label="Diseño"
          :aria-expanded="designOpen"
          @click="toggleDesign"
        />
        <UButton
          v-if="closable"
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-x"
          aria-label="Cerrar hemiciclo"
          @click="emit('close')"
        />
      </div>
    </div>

    <div class="flex flex-col gap-2 sm:flex-row-reverse sm:items-stretch">
      <aside
        v-if="designOpen && interactive"
        data-export-ignore
        class="w-full shrink-0 overflow-y-auto rounded-xl bg-default p-3 shadow-xl ring-1 ring-default sm:w-64"
        :class="panelMaxHeightClass"
      >
        <PoroteoExportDesignPanel
          v-model:design="design"
          v-model:title="title"
          @reset="emit('reset')"
        />
      </aside>

      <div
        ref="viewportRef"
        class="min-w-0 flex-1"
        :class="[
          zoomed
            ? 'overflow-hidden rounded-2xl shadow-2xl select-none touch-none'
            : '',
          zoomed
            ? zoomApi.dragging.value
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : '',
        ]"
        @wheel="zoomApi.onWheel"
        @pointerdown="zoomApi.onPointerDown"
        @pointermove="zoomApi.onPointerMove"
        @pointerup="zoomApi.endDrag"
        @pointercancel="zoomApi.endDrag"
        @click.capture="zoomApi.onClickCapture"
      >
        <!-- Sin will-change/translate3d: el navegador re-rasteriza al hacer zoom (nítido). -->
        <div :style="zoomApi.transformStyle.value">
          <PoroteoExportImage
            ref="imageRef"
            v-model:title="title"
            :design="design"
            :members="members"
            :group-colors="groupColors"
            :counts="counts"
            :group-field="groupField"
            :group-label="groupLabel"
            :member-base-path="memberBasePath"
            :members-label="membersLabel"
            :interactive="interactive"
            :capturing="exporting || copying"
            @select="(m) => emit('select', m)"
            @title-focus="emit('interact')"
          />
        </div>
      </div>
    </div>
  </div>
</template>
