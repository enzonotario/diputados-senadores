<script setup lang="ts">
const { isLegislative } = useChamber();
</script>

<template>
  <UApp>
    <div
      class="flex min-h-dvh flex-col bg-gray-50 dark:bg-gray-950 lg:h-dvh lg:overflow-hidden"
    >
      <UDashboardGroup
        class="!relative !inset-auto !h-auto !min-h-0 !overflow-visible shrink-0"
      >
        <GlobalSearch v-if="isLegislative" />
        <AppNavbar />
      </UDashboardGroup>

      <NuxtRouteAnnouncer />

      <main
        role="main"
        class="relative flex min-h-0 flex-1 flex-col max-lg:overflow-visible lg:overflow-hidden"
      >
        <slot />
      </main>
    </div>
  </UApp>
</template>
