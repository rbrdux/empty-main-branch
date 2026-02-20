import { computed, ref, shallowRef } from 'vue'
import { followHref, getHealth, getLocalization, getPreview, getWorld } from '../services/api'
import type { LinkRef, PreviewResource, WorldResource } from '../types/world'

export function useLocaleExplorer() {
  const breadcrumbs = ref<WorldResource[]>([])
  const selectedLocalization = shallowRef<WorldResource | null>(null)
  const selectedPreview = shallowRef<PreviewResource | null>(null)
  const health = shallowRef<{ status: string; timestamp: string } | null>(null)

  const loading = shallowRef(false)
  const error = shallowRef<string | null>(null)

  const currentResource = computed(() => breadcrumbs.value[breadcrumbs.value.length - 1] ?? null)

  const childLinks = computed(() => currentResource.value?.links.children ?? [])
  const localizationLinks = computed(() => currentResource.value?.links.localizations ?? [])

  const selectedRegionCode = computed(() => {
    const firstRegion = breadcrumbs.value.find((item) => item.kind?.toLowerCase() === 'region')
    return firstRegion?.code ?? null
  })

  async function initialize() {
    loading.value = true
    error.value = null

    try {
      const [world, apiHealth] = await Promise.all([getWorld(), getHealth()])
      breadcrumbs.value = [world]
      health.value = apiHealth
      selectedLocalization.value = null
      selectedPreview.value = null
    } catch (exception) {
      error.value = toErrorMessage(exception)
    } finally {
      loading.value = false
    }
  }

  async function selectChild(link: LinkRef) {
    await executeNavigation(async () => {
      const resource = await followHref(link.href)
      breadcrumbs.value = [...breadcrumbs.value, resource]
      selectedLocalization.value = null
      selectedPreview.value = null
    })
  }

  async function jumpToRegion(link: LinkRef) {
    await executeNavigation(async () => {
      if (breadcrumbs.value.length === 0) {
        const world = await getWorld()
        breadcrumbs.value = [world]
      }

      const root = breadcrumbs.value[0]
      if (!root) {
        throw new Error('Root resource not loaded.')
      }

      const region = await followHref(link.href)
      breadcrumbs.value = [root, region]
      selectedLocalization.value = null
      selectedPreview.value = null
    })
  }

  function goToBreadcrumb(index: number) {
    breadcrumbs.value = breadcrumbs.value.slice(0, index + 1)
    selectedLocalization.value = null
    selectedPreview.value = null
  }

  async function loadLocalization(link: LinkRef) {
    await executeNavigation(async () => {
      const localization = await getLocalization(link.href)
      selectedLocalization.value = localization

      const previewHref = localization.links.preview?.href
      selectedPreview.value = previewHref ? await getPreview(previewHref) : null
    })
  }

  async function refreshPreview() {
    const previewHref = selectedLocalization.value?.links.preview?.href
    if (!previewHref) {
      return
    }

    await executeNavigation(async () => {
      selectedPreview.value = await getPreview(previewHref)
    })
  }

  async function navigateToAreaByMap(areaCode: number, regionCode: string, subregionCode: string | null) {
    await executeNavigation(async () => {
      if (breadcrumbs.value.length === 0) {
        const world = await getWorld()
        breadcrumbs.value = [world]
      }

      const root = breadcrumbs.value[0]
      if (!root) {
        throw new Error('Root resource not loaded.')
      }

      const regionLink = (root.links.children ?? []).find(
        (link) => parseRegionCode(link.href) === regionCode,
      )

      if (!regionLink) {
        throw new Error('Unable to resolve region from map selection.')
      }

      const regionResource = await followHref(regionLink.href)
      breadcrumbs.value = [root, regionResource]
      selectedLocalization.value = null
      selectedPreview.value = null

      let subregionResource: WorldResource | null = null

      if (subregionCode) {
        const subregionLink = (regionResource.links.children ?? []).find(
          (link) => parseRegionCode(link.href) === subregionCode,
        )

        if (subregionLink) {
          subregionResource = await followHref(subregionLink.href)
        }
      }

      if (!subregionResource) {
        const subregionLinks = regionResource.links.children ?? []
        for (const link of subregionLinks) {
          const candidate = await followHref(link.href)
          const hasArea = (candidate.links.children ?? []).some(
            (childLink) => parseAreaCode(childLink.href) === areaCode,
          )

          if (hasArea) {
            subregionResource = candidate
            break
          }
        }
      }

      if (!subregionResource) {
        return
      }

      breadcrumbs.value = [root, regionResource, subregionResource]

      const areaLink = (subregionResource.links.children ?? []).find(
        (link) => parseAreaCode(link.href) === areaCode,
      )

      if (!areaLink) {
        return
      }

      const areaResource = await followHref(areaLink.href)
      breadcrumbs.value = [root, regionResource, subregionResource, areaResource]
      selectedLocalization.value = null
      selectedPreview.value = null
    })
  }

  async function executeNavigation(action: () => Promise<void>) {
    loading.value = true
    error.value = null

    try {
      await action()
    } catch (exception) {
      error.value = toErrorMessage(exception)
    } finally {
      loading.value = false
    }
  }

  return {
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
  }
}

function toErrorMessage(exception: unknown): string {
  if (exception instanceof Error) {
    return exception.message
  }

  return 'Unexpected error while communicating with API.'
}

function parseRegionCode(href: string): string | null {
  const match = href.match(/\/regions\/(\d{3})$/)
  return match?.[1] ?? null
}

function parseAreaCode(href: string): number | null {
  const match = href.match(/\/areas\/(\d{3})$/)
  if (!match) {
    return null
  }

  const code = Number(match[1])
  return Number.isFinite(code) ? code : null
}
