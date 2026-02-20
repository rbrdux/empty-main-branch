<script setup lang="ts">
import type { LinkRef, WorldResource } from '../types/world'

interface Props {
  breadcrumbs: WorldResource[]
  childLinks: LinkRef[]
  localizationLinks: LinkRef[]
}

interface Emits {
  'select-child': [link: LinkRef]
  'select-localization': [link: LinkRef]
  'select-breadcrumb': [index: number]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
</script>

<template>
  <section class="panel h-full p-4">
    <h2 class="mb-3 text-lg font-semibold">Hierarchy</h2>

    <nav class="mb-4 flex flex-wrap gap-2">
      <button
        v-for="(node, index) in props.breadcrumbs"
        :key="`${node.kind}-${node.code}-${index}`"
        class="rounded-full border border-[var(--line)] px-3 py-1 text-xs transition hover:border-[var(--accent)]/60"
        @click="emit('select-breadcrumb', index)"
      >
        {{ node.name ?? node.language ?? 'Unknown' }}
      </button>
    </nav>

    <div class="grid gap-5">
      <article>
        <p class="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">Children</p>
        <div class="grid gap-2">
          <button
            v-for="child in props.childLinks"
            :key="child.href"
            class="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] px-3 py-2 text-left text-sm transition hover:border-[var(--accent)]/70 hover:bg-[var(--surface)]"
            @click="emit('select-child', child)"
          >
            {{ child.title }}
          </button>
          <p v-if="props.childLinks.length === 0" class="text-sm text-[var(--muted)]">No children at this node.</p>
        </div>
      </article>

      <article>
        <p class="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">Localizations</p>
        <div class="grid gap-2">
          <button
            v-for="locale in props.localizationLinks"
            :key="locale.href"
            class="rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] px-3 py-2 text-left text-sm transition hover:border-[var(--accent)]/70 hover:bg-[var(--surface)]"
            @click="emit('select-localization', locale)"
          >
            {{ locale.title }}
          </button>
          <p v-if="props.localizationLinks.length === 0" class="text-sm text-[var(--muted)]">
            Pick a country/territory to discover locale options.
          </p>
        </div>
      </article>
    </div>
  </section>
</template>
