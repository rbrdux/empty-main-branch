<script setup lang="ts">
import { computed, onMounted } from 'vue'
import AppHeader from './components/AppHeader.vue'
import NavigationPanel from './components/NavigationPanel.vue'
import PreviewPanel from './components/PreviewPanel.vue'
import WorldMapPanel from './components/WorldMapPanel.vue'
import { useLocaleExplorer } from './composables/useLocaleExplorer'
import { useTheme } from './composables/useTheme'
import type { LinkRef } from './types/world'

const {
  mode,
  resolvedTheme,
  setMode,
} = useTheme()

const {
  breadcrumbs,
  currentResource,
  childLinks,
  localizationLinks,
  selectedLocalization,
  selectedPreview,
  selectedRegionCode,
  health,
  loading,
  error,
  initialize,
  selectChild,
  jumpToRegion,
  goToBreadcrumb,
  loadLocalization,
  refreshPreview,
  navigateToAreaByMap,
} = useLocaleExplorer()

const worldRegions = computed(() => breadcrumbs.value[0]?.links.children ?? [])

async function handleMapRegionSelection(link: LinkRef) {
  await jumpToRegion(link)
}

async function handleMapAreaJump(payload: { areaCode: number; regionCode: string; subregionCode: string | null }) {
  await navigateToAreaByMap(payload.areaCode, payload.regionCode, payload.subregionCode)
}

onMounted(async () => {
  await initialize()
})
</script>

<template>
  <div class="min-h-screen bg-[var(--background)] text-[var(--text)]">
    <main class="mx-auto max-w-[1500px] p-4 lg:p-8">
      <AppHeader
        :mode="mode"
        :resolved-theme="resolvedTheme"
        :status="health?.status ?? null"
        @update:mode="setMode"
      />

      <p
        v-if="error"
        class="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-500"
      >
        {{ error }}
      </p>

      <p
        v-if="loading"
        class="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3 text-sm text-[var(--muted)]"
      >
        Loading API data...
      </p>

      <section class="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <WorldMapPanel
          :regions="worldRegions"
          :selected-region-code="selectedRegionCode"
          :current-resource="currentResource"
          :child-links="childLinks"
          :breadcrumbs="breadcrumbs"
          @select-region="handleMapRegionSelection"
          @select-child="selectChild"
          @jump-to-area="handleMapAreaJump"
        />

        <NavigationPanel
          :breadcrumbs="breadcrumbs"
          :child-links="childLinks"
          :localization-links="localizationLinks"
          @select-child="selectChild"
          @select-localization="loadLocalization"
          @select-breadcrumb="goToBreadcrumb"
        />
      </section>

      <section class="mt-5">
        <PreviewPanel
          :localization="selectedLocalization"
          :preview="selectedPreview"
          @refresh="refreshPreview"
        />
      </section>
    </main>
  </div>
</template>
