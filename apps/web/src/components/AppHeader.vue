<script setup lang="ts">
import { computed } from 'vue'

type ThemeMode = 'system' | 'light' | 'dark'

interface Props {
  mode: ThemeMode
  resolvedTheme: 'light' | 'dark'
  status: string | null
}

interface Emits {
  'update:mode': [mode: ThemeMode]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const statusLabel = computed(() => (props.status === 'ok' ? 'Connected' : 'Offline'))
</script>

<template>
  <header class="panel mb-5 flex items-center justify-between gap-4 p-4">
    <div>
      <p class="eyebrow">M49 / BCP47 Explorer</p>
      <h1 class="text-balance text-2xl font-semibold leading-tight">
        Globalization Console
      </h1>
      <p class="text-sm text-[var(--muted)]">
        HATEOAS-driven locale traversal with API-owned realtime preview
      </p>
    </div>

    <div class="flex items-center gap-4">
      <span
        class="rounded-full border px-3 py-1 text-xs font-medium"
        :class="props.status === 'ok' ? 'border-emerald-500/50 text-emerald-500' : 'border-amber-500/50 text-amber-500'"
      >
        {{ statusLabel }}
      </span>

      <div class="flex rounded-full border border-[var(--line)] bg-[var(--surface-muted)] p-1">
        <button
          v-for="option in ['system', 'light', 'dark']"
          :key="option"
          class="rounded-full px-3 py-1 text-xs capitalize transition"
          :class="mode === option ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:text-[var(--text)]'"
          @click="emit('update:mode', option as ThemeMode)"
        >
          {{ option }}
        </button>
      </div>

      <span class="text-xs text-[var(--muted)]">Active: {{ props.resolvedTheme }}</span>
    </div>
  </header>
</template>
