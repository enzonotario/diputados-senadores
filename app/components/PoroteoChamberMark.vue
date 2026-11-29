<script setup lang="ts">
import type { ChamberConfig } from "@/lib/chamber";

/** Logo de la cámara (claro/oscuro) en una caja cuadrada. */
defineProps<{ chamber: ChamberConfig }>();
</script>

<template>
  <span class="relative block shrink-0">
    <img
      :src="chamber.logoSrc"
      :alt="chamber.membersLabel"
      class="absolute inset-0 size-full object-contain dark:hidden"
      width="64"
      height="64"
      decoding="async"
    />
    <img
      :src="chamber.logoSrcDark"
      :alt="chamber.membersLabel"
      class="absolute inset-0 hidden size-full object-contain dark:block"
      width="64"
      height="64"
      decoding="async"
    />
  </span>
</template>
