import { computed, onMounted, shallowRef, watch } from 'vue'

type ThemeMode = 'system' | 'light' | 'dark'
type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'globalization-theme-mode'

export function useTheme() {
  const mode = shallowRef<ThemeMode>('system')
  const systemTheme = shallowRef<ResolvedTheme>('light')

  function applyTheme(value: ResolvedTheme) {
    document.documentElement.setAttribute('data-theme', value)
  }

  function setMode(nextMode: ThemeMode) {
    mode.value = nextMode
    localStorage.setItem(STORAGE_KEY, nextMode)
  }

  const resolvedTheme = computed<ResolvedTheme>(() =>
    mode.value === 'system' ? systemTheme.value : mode.value,
  )

  onMounted(() => {
    const savedMode = localStorage.getItem(STORAGE_KEY) as ThemeMode | null
    if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') {
      mode.value = savedMode
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    systemTheme.value = media.matches ? 'dark' : 'light'
    applyTheme(resolvedTheme.value)

    const listener = (event: MediaQueryListEvent) => {
      systemTheme.value = event.matches ? 'dark' : 'light'
    }

    media.addEventListener('change', listener)
  })

  watch(resolvedTheme, applyTheme, { immediate: true })

  return {
    mode,
    resolvedTheme,
    setMode,
  }
}
