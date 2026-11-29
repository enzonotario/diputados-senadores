<script setup lang="ts">
import type { HemicicloMember } from "@/components/HemicicloChart.vue";
import { POROTEO_DEFAULT_TITLE, type PoroteoVoto } from "@/utils/poroteo";
import {
  buildPoroteoExportStyles,
  POROTEO_ACTIONS,
  type PoroteoExportDesign,
} from "@/utils/poroteoExportDesign";
import { POROTEO_VOTO_ORDER } from "@/utils/votoTipo";
import { chamberHasBoard } from "@/utils/poroteoExportDesign";

/** Imagen final del Poroteo (la que se copia/descarga). */
const props = defineProps<{
  design: PoroteoExportDesign;
  members: HemicicloMember[];
  groupColors: Record<string, string>;
  counts: Record<PoroteoVoto, number>;
  groupField: "bloque" | "partido";
  groupLabel: (key: string) => string;
  memberBasePath: string;
  membersLabel: string;
  /** Asientos clicables + título editable. */
  interactive?: boolean;
  /** Durante la captura se oculta el input del título. */
  capturing?: boolean;
}>();

const title = defineModel<string>("title", { default: "" });

const emit = defineEmits<{
  select: [member: { id: string }];
  "title-focus": [];
}>();

const root = ref<HTMLElement | null>(null);
defineExpose({ root });

const { chamberId } = useChamber();
const useBoard = computed(
  () => props.design.layout === "tablero" && chamberHasBoard(chamberId.value),
);
/** El tablero tiene fondo fijo (el de la pantalla real), ignora el color elegido. */
const styles = computed(() =>
  buildPoroteoExportStyles(
    useBoard.value
      ? {
          ...props.design,
          backgroundColor:
            chamberId.value === "diputados" ? "#2a3b4c" : "#000000",
        }
      : props.design,
  ),
);
const rootStyle = computed(() =>
  useBoard.value
    ? { ...styles.value.rootStyle, padding: "16px" }
    : styles.value.rootStyle,
);

function blurTarget(e: Event) {
  (e.target as HTMLInputElement).blur();
}
</script>

<template>
  <div ref="root" class="shadow-2xl" :style="rootStyle">
    <PoroteoExportBoardSenado
      v-if="useBoard && chamberId === 'senadores'"
      v-model:title="title"
      :design="design"
      :members="members"
      :counts="counts"
      :group-field="groupField"
      :interactive="interactive"
      :capturing="capturing"
      @select="(m) => emit('select', m)"
      @title-focus="emit('title-focus')"
    />

    <PoroteoExportBoardDiputados
      v-else-if="useBoard"
      v-model:title="title"
      :design="design"
      :members="members"
      :counts="counts"
      :group-field="groupField"
      :interactive="interactive"
      :capturing="capturing"
      @select="(m) => emit('select', m)"
      @title-focus="emit('title-focus')"
    />

    <input
      v-else-if="design.showTitle && interactive && !capturing"
      v-model="title"
      type="text"
      placeholder="Título de la ley"
      aria-label="Título del poroteo"
      title="Clic para editar el título"
      class="mx-auto mb-5 block w-full max-w-full cursor-text truncate rounded-full border-0 px-4 py-1.5 text-center text-lg font-bold tracking-tight outline-none transition placeholder:text-gray-400 hover:ring-2 hover:ring-primary/40 focus:ring-2 focus:ring-primary sm:mb-6 sm:text-xl"
      :style="styles.titleStyle"
      @focus="emit('title-focus')"
      @pointerdown.stop
      @keydown.enter="blurTarget"
      @keydown.escape.stop="blurTarget"
    />
    <p
      v-else-if="design.showTitle"
      class="mx-auto mb-5 max-w-full truncate rounded-full px-4 py-1.5 text-center text-lg font-bold tracking-tight sm:mb-6 sm:text-xl"
      :style="styles.titleStyle"
    >
      {{ title || POROTEO_DEFAULT_TITLE }}
    </p>

    <HemicicloChart
      v-if="!useBoard"
      :members="members"
      :group-colors="groupColors"
      group-by="tipoVoto"
      :seat-group-by="groupField"
      :group-order="[...POROTEO_VOTO_ORDER]"
      :group-label="groupLabel"
      :member-base-path="memberBasePath"
      seat-layout="auto"
      :editable="interactive"
      :clickable="false"
      :show-photos="design.showPhotos"
      :tint-photos="design.showVoteTint"
      :show-seat-apellidos="design.showSeatApellidos"
      :show-seat-nombres="design.showSeatApellidos && design.showSeatNombres"
      transparent-floor
      :show-legend="false"
      :forced-color-mode="styles.forcedColorMode"
      @select="(m) => emit('select', m)"
    />

    <div
      v-if="design.showCounters && !useBoard"
      class="mt-6 grid grid-cols-5 gap-2 sm:mt-8"
    >
      <div
        v-for="action in POROTEO_ACTIONS"
        :key="action.tipo"
        class="rounded-md px-1.5 py-2 text-center sm:px-2 sm:py-2.5"
        :class="action.tipo === 'indeciso' ? 'text-gray-900' : 'text-white'"
        :style="{ backgroundColor: groupColors[action.tipo] }"
      >
        <p
          class="truncate text-[0.55rem] font-semibold uppercase tracking-wide opacity-90 sm:text-[0.65rem]"
        >
          {{ action.label }}
        </p>
        <p class="text-base font-bold tabular-nums leading-tight sm:text-lg">
          {{ counts[action.tipo] }}
        </p>
      </div>
    </div>

    <p
      v-if="design.showFooter || useBoard"
      class="mt-5 text-center text-xs sm:mt-6"
      :style="{ color: styles.mutedColor }"
    >
      {{ membersLabel }} · argentinadatos.com
    </p>
  </div>
</template>
