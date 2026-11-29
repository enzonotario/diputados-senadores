<script setup lang="ts">
import {
  chamberHasBoard,
  EXPORT_BG_PRESETS,
  type PoroteoExportDesign,
} from "@/utils/poroteoExportDesign";

/** Controles de diseño de la imagen del Poroteo. */
const design = defineModel<PoroteoExportDesign>("design", { required: true });
const title = defineModel<string>("title", { default: "" });

const emit = defineEmits<{ reset: [] }>();

const { chamberId } = useChamber();
const hasBoard = computed(() => chamberHasBoard(chamberId.value));
const isBoard = computed(
  () => hasBoard.value && design.value.layout === "tablero",
);
const layoutItems = [
  { label: "Tablero", value: "tablero" },
  { label: "Clásico", value: "clasico" },
] as const;

function patch<K extends keyof PoroteoExportDesign>(
  key: K,
  value: PoroteoExportDesign[K],
) {
  const next = { ...design.value, [key]: value };
  if (key === "showSeatApellidos" && !value) next.showSeatNombres = false;
  design.value = next;
}

function onColorInput(e: Event) {
  patch("backgroundColor", (e.target as HTMLInputElement).value);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-semibold">Diseño</p>
      <UButton
        color="neutral"
        variant="ghost"
        size="xs"
        label="Restablecer"
        @click="emit('reset')"
      />
    </div>

    <div v-if="hasBoard" class="flex flex-col gap-1.5">
      <p class="text-xs font-medium text-muted">Estilo</p>
      <div class="flex gap-1.5">
        <UButton
          v-for="item in layoutItems"
          :key="item.value"
          size="xs"
          color="neutral"
          :variant="design.layout === item.value ? 'solid' : 'outline'"
          :label="item.label"
          @click="patch('layout', item.value)"
        />
      </div>
    </div>

    <div v-if="!isBoard" class="flex flex-col gap-1.5">
      <p class="text-xs font-medium text-muted">Fondo</p>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="preset in EXPORT_BG_PRESETS"
          :key="preset.value"
          type="button"
          class="size-7 rounded-md ring-1 ring-default transition"
          :class="
            design.backgroundColor.toLowerCase() === preset.value
              ? 'ring-2 ring-primary ring-offset-1 ring-offset-default'
              : ''
          "
          :style="{ backgroundColor: preset.value }"
          :title="preset.label"
          :aria-label="`Fondo ${preset.label}`"
          @click="patch('backgroundColor', preset.value)"
        />
        <label
          class="relative size-7 cursor-pointer overflow-hidden rounded-md ring-1 ring-default"
          title="Color personalizado"
        >
          <span class="sr-only">Color de fondo</span>
          <input
            :value="design.backgroundColor"
            type="color"
            class="absolute inset-0 size-full cursor-pointer border-0 p-0"
            @input="onColorInput"
          />
        </label>
      </div>
    </div>

    <div class="flex flex-col gap-2 border-t border-default pt-2">
      <USwitch
        :model-value="design.showTitle"
        size="sm"
        label="Título"
        @update:model-value="(v: boolean) => patch('showTitle', v)"
      />
      <UInput
        v-if="design.showTitle"
        v-model="title"
        size="xs"
        placeholder="Ej. Ley de Tierras — capítulo X"
        aria-label="Título del poroteo"
      />
      <template v-if="isBoard">
        <USwitch
          :model-value="design.boardPhotos"
          size="sm"
          label="Fotos de legisladores"
          @update:model-value="(v: boolean) => patch('boardPhotos', v)"
        />
        <USwitch
          :model-value="design.showVoteTint"
          size="sm"
          label="Tinte de voto sobre fotos"
          :disabled="!design.boardPhotos"
          @update:model-value="(v: boolean) => patch('showVoteTint', v)"
        />
      </template>
      <template v-else>
        <USwitch
          :model-value="design.showPhotos"
          size="sm"
          label="Fotos"
          @update:model-value="(v: boolean) => patch('showPhotos', v)"
        />
        <USwitch
          :model-value="design.showVoteTint"
          size="sm"
          label="Tinte de voto sobre fotos"
          :disabled="!design.showPhotos"
          @update:model-value="(v: boolean) => patch('showVoteTint', v)"
        />
        <USwitch
          :model-value="design.showSeatApellidos"
          size="sm"
          label="Apellidos"
          @update:model-value="(v: boolean) => patch('showSeatApellidos', v)"
        />
        <USwitch
          :model-value="design.showSeatNombres"
          size="sm"
          label="Nombres"
          :disabled="!design.showSeatApellidos"
          @update:model-value="(v: boolean) => patch('showSeatNombres', v)"
        />
        <USwitch
          :model-value="design.showCounters"
          size="sm"
          label="Contadores"
          @update:model-value="(v: boolean) => patch('showCounters', v)"
        />
      </template>
      <USwitch
        v-if="!isBoard"
        :model-value="design.showFooter"
        size="sm"
        label="Pie de página"
        @update:model-value="(v: boolean) => patch('showFooter', v)"
      />
    </div>
  </div>
</template>
