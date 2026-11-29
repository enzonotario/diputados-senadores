<script setup lang="ts">
import { CHAMBERS, type ChamberId } from "@/lib/chamber";

/** Selector de cámara (estilo selector de proyecto) para el Poroteo. */
const { chamberId, chamberHomeUrl } = useChamber();

const open = ref(false);

const options = (Object.keys(CHAMBERS) as ChamberId[]).map((id) => ({
  id,
  chamber: CHAMBERS[id],
  label: `Poroteo de ${CHAMBERS[id].membersLabel}`,
}));

const current = computed(
  () => options.find((o) => o.id === chamberId.value) ?? options[0]!,
);

async function select(id: ChamberId) {
  open.value = false;
  if (id === chamberId.value) return;
  await navigateTo(chamberHomeUrl(id, "/poroteo"), { external: true });
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :content="{ align: 'start', collisionPadding: 8 }"
  >
    <button
      type="button"
      class="group flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-elevated"
      aria-label="Cambiar de cámara"
    >
      <PoroteoChamberMark :chamber="current.chamber" class="size-7" />
      <span
        class="min-w-0 flex-1 truncate text-left text-sm font-semibold text-highlighted"
      >
        {{ current.label }}
      </span>
      <UIcon
        name="i-lucide-chevrons-up-down"
        class="size-4 shrink-0 text-dimmed"
      />
    </button>

    <template #content>
      <div class="w-72 space-y-0.5 p-2">
        <button
          v-for="o in options"
          :key="o.id"
          type="button"
          class="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-elevated"
          :class="o.id === chamberId ? 'bg-elevated' : ''"
          @click="select(o.id)"
        >
          <PoroteoChamberMark :chamber="o.chamber" class="size-8" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium text-highlighted">
              {{ o.label }}
            </span>
            <span class="block truncate text-[11px] text-muted">
              {{ o.chamber.siteHost }}
            </span>
          </span>
          <UIcon
            v-if="o.id === chamberId"
            name="i-lucide-check"
            class="size-4 shrink-0 text-primary"
          />
        </button>
      </div>
    </template>
  </UPopover>
</template>
