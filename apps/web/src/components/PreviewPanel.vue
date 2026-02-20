<script setup lang="ts">
import { computed } from 'vue'
import type { PreviewResource, WorldResource } from '../types/world'

interface Props {
  localization: WorldResource | null
  preview: PreviewResource | null
}

interface Emits {
  refresh: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const topFields = computed(() => {
  if (!props.localization) {
    return []
  }

  return [
    { label: 'Language', value: props.localization.language ?? '-' },
    { label: 'English Name', value: props.localization.englishName ?? '-' },
    { label: 'Native Name', value: props.localization.nativeName ?? '-' },
    { label: 'Direction', value: props.localization.isRightToLeft ? 'RTL' : 'LTR' },
  ]
})
</script>

<template>
  <section class="panel h-full p-4">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="text-lg font-semibold">Realtime Preview</h2>
      <button
        class="rounded-full border border-[var(--line)] px-3 py-1 text-xs transition hover:border-[var(--accent)]/60"
        :disabled="!props.localization?.links.preview?.href"
        @click="emit('refresh')"
      >
        Refresh preview
      </button>
    </div>

    <div v-if="!props.localization" class="rounded-xl border border-dashed border-[var(--line)] p-6 text-sm text-[var(--muted)]">
      Select a localization to load API-driven preview values.
    </div>

    <div v-else class="grid gap-4">
      <div class="grid gap-2 md:grid-cols-2">
        <article v-for="item in topFields" :key="item.label" class="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
          <p class="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">{{ item.label }}</p>
          <p class="mt-1 text-sm">{{ item.value }}</p>
        </article>
      </div>

      <article class="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
        <h3 class="mb-2 text-sm font-semibold">Date + Time</h3>
        <div v-if="props.preview?.dateTimeFormat" class="grid gap-2 text-sm md:grid-cols-2">
          <p><span class="text-[var(--muted)]">Short Date:</span> {{ props.preview.dateTimeFormat.shortDate }}</p>
          <p><span class="text-[var(--muted)]">Long Date:</span> {{ props.preview.dateTimeFormat.longDate }}</p>
          <p><span class="text-[var(--muted)]">Short Time:</span> {{ props.preview.dateTimeFormat.shortTime }}</p>
          <p><span class="text-[var(--muted)]">Long Time:</span> {{ props.preview.dateTimeFormat.longTime }}</p>
          <p><span class="text-[var(--muted)]">Timezone:</span> {{ props.preview.dateTimeFormat.timeZoneId }}</p>
          <p><span class="text-[var(--muted)]">Offset:</span> {{ props.preview.dateTimeFormat.utcOffset }}</p>
        </div>
      </article>

      <article class="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
        <h3 class="mb-2 text-sm font-semibold">Numbers</h3>
        <div v-if="props.preview?.numberFormat" class="grid gap-2 text-sm md:grid-cols-2">
          <p><span class="text-[var(--muted)]">Number:</span> {{ props.preview.numberFormat.number }}</p>
          <p><span class="text-[var(--muted)]">Currency:</span> {{ props.preview.numberFormat.currency }}</p>
          <p><span class="text-[var(--muted)]">Sample Value:</span> {{ props.preview.numberFormat.numberSampleValue }}</p>
          <p><span class="text-[var(--muted)]">Currency Value:</span> {{ props.preview.numberFormat.currencySampleValue }}</p>
        </div>
      </article>
    </div>
  </section>
</template>
