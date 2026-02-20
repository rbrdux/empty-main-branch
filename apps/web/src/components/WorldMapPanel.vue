<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { geoNaturalEarth1, geoOrthographic, geoPath, geoGraticule10 } from 'd3-geo'
import { feature } from 'topojson-client'
import countriesAtlas from 'world-atlas/countries-50m.json'
import worldCountries from 'world-countries'
import type { LinkRef, WorldResource } from '../types/world'

interface Props {
  regions: LinkRef[]
  selectedRegionCode: string | null
  currentResource: WorldResource | null
  childLinks: LinkRef[]
  breadcrumbs: WorldResource[]
}

interface Emits {
  'select-region': [link: LinkRef]
  'select-child': [link: LinkRef]
  'jump-to-area': [payload: { areaCode: number; regionCode: string; subregionCode: string | null }]
}

interface WorldCountry {
  ccn3?: string
  region?: string
  subregion?: string
  latlng?: [number, number]
  area?: number
}

interface StarPixel {
  x: number
  y: number
  r: number
  baseOpacity: number
  blinkBoost: number
  duration: number
  delay: number
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const currentKind = computed(() => props.currentResource?.kind?.toLowerCase() ?? '')

const regionCodeByName = new Map<string, string>([
  ['Africa', '002'],
  ['Oceania', '009'],
  ['Antarctic', '010'],
  ['Americas', '019'],
  ['Asia', '142'],
  ['Europe', '150'],
])

const regionCodeByCountryNumeric = new Map<number, string>()
const subregionCodeByCountryNumeric = new Map<number, string>()
const countryMetaByNumeric = new Map<number, { latlng?: [number, number]; area?: number }>()
const subregionCodeByName = new Map<string, string>([
  ['Australia and New Zealand', '053'],
  ['Caribbean', '029'],
  ['Central America', '013'],
  ['Central Asia', '143'],
  ['Central Europe', '155'],
  ['Eastern Africa', '014'],
  ['Eastern Asia', '030'],
  ['Eastern Europe', '151'],
  ['Melanesia', '054'],
  ['Micronesia', '057'],
  ['Middle Africa', '017'],
  ['North America', '021'],
  ['Northern Africa', '015'],
  ['Northern Europe', '154'],
  ['Polynesia', '061'],
  ['South America', '005'],
  ['South-Eastern Asia', '035'],
  ['Southeast Europe', '039'],
  ['Southern Africa', '018'],
  ['Southern Asia', '034'],
  ['Southern Europe', '039'],
  ['Western Africa', '011'],
  ['Western Asia', '145'],
  ['Western Europe', '155'],
])

for (const country of worldCountries as WorldCountry[]) {
  if (!country.ccn3 || !country.region) {
    continue
  }

  const numericCode = Number(country.ccn3)
  const regionCode = regionCodeByName.get(country.region)
  if (Number.isFinite(numericCode) && regionCode) {
    regionCodeByCountryNumeric.set(numericCode, regionCode)
  }

  const subregionCode = country.subregion ? subregionCodeByName.get(country.subregion) : null
  if (Number.isFinite(numericCode) && subregionCode) {
    subregionCodeByCountryNumeric.set(numericCode, subregionCode)
  }

  if (Number.isFinite(numericCode)) {
    countryMetaByNumeric.set(numericCode, {
      latlng: country.latlng,
      area: country.area,
    })
  }
}

const atlas = countriesAtlas as {
  objects: {
    countries: unknown
  }
}

const countryFeatures = (
  feature(atlas as never, atlas.objects.countries as never) as unknown as { features: Array<{ id?: string | number }> }
).features
const graticuleFeature = geoGraticule10()
const starPixels = buildStarPixels(48, 1120, 560)

const globeRotation = shallowRef(-20)
const globeTilt = shallowRef(-12)
const globeIsPointerDown = shallowRef(false)
const activePointerId = shallowRef<number | null>(null)
const lastPointerX = shallowRef(0)
const lastPointerY = shallowRef(0)
const lastGlobeInteractionAt = shallowRef(0)
const prefersReducedMotion = shallowRef(false)
const autoSpinResumeDelayMs = 1200
const autoSpinDegreesPerSecond = 12
let globeAnimationFrame: number | null = null
let globeMediaQuery: MediaQueryList | null = null
let handleMotionChange: ((event: MediaQueryListEvent) => void) | null = null
let modeTransitionTimeout: number | null = null
const mapModeTransitionPhase = shallowRef<'idle' | 'to-flat' | 'to-globe'>('idle')
const mapModeTransitionMs = 360

const regionFocusByCode = new Map<string, [number, number]>([
  ['002', [20, 5]],
  ['009', [150, -20]],
  ['010', [0, -85]],
  ['019', [-90, 10]],
  ['142', [95, 30]],
  ['150', [15, 50]],
])

const projection = geoNaturalEarth1().fitExtent(
  [
    [25, 25],
    [1095, 535],
  ],
  { type: 'FeatureCollection', features: countryFeatures } as never,
)
const pathBuilder = geoPath(projection)
const isGlobeMode = computed(() => currentKind.value === 'world' || currentKind.value === 'region')

const globeProjection = computed(() =>
  geoOrthographic()
    .translate([560, 280])
    .scale(245)
    .clipAngle(90)
    .precision(0.35)
    .rotate([globeRotation.value, globeTilt.value, 0]),
)

const globePathBuilder = computed(() => geoPath(globeProjection.value))

const globeSpherePath = computed(() =>
  globePathBuilder.value({ type: 'Sphere' } as never) ?? '',
)

const globeGraticulePath = computed(() =>
  globePathBuilder.value(graticuleFeature as never) ?? '',
)
const mapBackgroundFill = computed(() => (isGlobeMode.value ? 'url(#globeBackground)' : 'url(#waterGlow)'))
const showGlobeLayer = computed(() => isGlobeMode.value || mapModeTransitionPhase.value === 'to-flat')
const showFlatLayer = computed(() => !isGlobeMode.value || mapModeTransitionPhase.value === 'to-globe')
const globeLayerClass = computed(() => {
  if (mapModeTransitionPhase.value === 'to-flat') {
    return 'globe-layer-shell globe-layer-shell--to-flat'
  }
  if (mapModeTransitionPhase.value === 'to-globe') {
    return 'globe-layer-shell globe-layer-shell--from-flat'
  }
  return isGlobeMode.value ? 'globe-layer-shell globe-layer-shell--active' : 'globe-layer-shell globe-layer-shell--hidden'
})

const flatLayerClass = computed(() => {
  if (mapModeTransitionPhase.value === 'to-flat') {
    return 'flat-layer-shell flat-layer-shell--from-globe'
  }
  if (mapModeTransitionPhase.value === 'to-globe') {
    return 'flat-layer-shell flat-layer-shell--to-globe'
  }
  return !isGlobeMode.value ? 'flat-layer-shell flat-layer-shell--active' : 'flat-layer-shell flat-layer-shell--hidden'
})

const regionLinkByCode = computed(() => {
  const entries: Array<[string, LinkRef]> = []

  for (const region of props.regions) {
    const code = parseRegionCode(region.href)
    if (code) {
      entries.push([code, region])
    }
  }

  return new Map(entries)
})

const mapShapes = computed(() =>
  countryFeatures
    .map((shape) => {
      const numericCode = Number(shape.id)
      const regionCode = Number.isFinite(numericCode)
        ? regionCodeByCountryNumeric.get(numericCode) ?? null
        : null

      return {
        key: String(shape.id ?? Math.random()),
        d: pathBuilder(shape as never) ?? '',
        numericCode: Number.isFinite(numericCode) ? numericCode : null,
        bounds: pathBuilder.bounds(shape as never),
        regionCode,
        subregionCode: Number.isFinite(numericCode) ? subregionCodeByCountryNumeric.get(numericCode) ?? null : null,
        rawShape: shape,
      }
    })
    .filter((shape) => shape.d.length > 0),
)

const globeShapes = computed(() =>
  countryFeatures
    .map((shape) => {
      const numericCode = Number(shape.id)
      const regionCode = Number.isFinite(numericCode)
        ? regionCodeByCountryNumeric.get(numericCode) ?? null
        : null
      const d = globePathBuilder.value(shape as never) ?? ''

      return {
        key: String(shape.id ?? Math.random()),
        d,
        numericCode: Number.isFinite(numericCode) ? numericCode : null,
        regionCode,
        subregionCode: Number.isFinite(numericCode) ? subregionCodeByCountryNumeric.get(numericCode) ?? null : null,
      }
    })
    .filter((shape) => shape.d.length > 0),
)

const mapRegions = computed(() =>
  props.regions.map((region) => ({
    link: region,
    code: parseRegionCode(region.href),
  })),
)

const focusTransform = computed(() => {
  const viewportWidth = 1120
  const viewportHeight = 560
  const kind = props.currentResource?.kind?.toLowerCase()
  const padding = kind === 'countryorterritory' ? 16 : 35

  const targetCodes = getFocusTargetCountryCodes()
  if (targetCodes.size === 0) {
    return { scale: 1, tx: 0, ty: 0 }
  }

  let targetShapes = mapShapes.value
    .filter((shape) => shape.numericCode !== null && targetCodes.has(shape.numericCode))

  if (kind === 'region' && props.selectedRegionCode === '009' && targetShapes.length >= 3) {
    targetShapes = selectPrimaryFocusShapes(targetShapes)
  }

  if (kind === 'subregion' && targetShapes.length >= 3) {
    targetShapes = selectPrimaryFocusShapes(targetShapes)
  }

  const useDatelineAwareBounds =
    kind === 'countryorterritory' ||
    (kind === 'region' && props.selectedRegionCode === '009') ||
    (kind === 'subregion' && props.currentResource?.code === '053')

  let bounds = targetShapes.map((shape) => getShapeBoundsForFocus(shape, useDatelineAwareBounds))

  if (kind === 'region' && props.selectedRegionCode === '009' && bounds.length > 0) {
    const referenceX =
      getProjectedCountryCenter(36)?.[0] ??
      bounds.reduce((sum, item) => sum + (item[0][0] + item[1][0]) / 2, 0) / bounds.length
    bounds = bounds.map((item) => normalizeWrappedBoundsX(item, referenceX, 1120))
  }

  if (kind === 'subregion' && props.currentResource?.code === '053' && bounds.length > 0) {
    const australiaCenter = getProjectedCountryCenter(36)?.[0]
    const newZealandCenter = getProjectedCountryCenter(554)?.[0]
    const referenceX =
      australiaCenter ??
      newZealandCenter ??
      bounds.reduce((sum, item) => sum + (item[0][0] + item[1][0]) / 2, 0) / bounds.length
    bounds = bounds.map((item) => normalizeWrappedBoundsX(item, referenceX, 1120))
  }

  const fallbackAreaCenter =
    kind === 'countryorterritory' && selectedAreaCode.value !== null
      ? getProjectedCountryCenter(selectedAreaCode.value)
      : null

  if (bounds.length === 0 && fallbackAreaCenter) {
    const [cx, cy] = fallbackAreaCenter
    bounds = [[[cx - 120, cy - 100], [cx + 120, cy + 100]]]
  }

  if (bounds.length === 0) {
    return { scale: 1.02, tx: -12, ty: 0 }
  }

  const minX = Math.min(...bounds.map((item) => item[0][0]))
  const minY = Math.min(...bounds.map((item) => item[0][1]))
  const maxX = Math.max(...bounds.map((item) => item[1][0]))
  const maxY = Math.max(...bounds.map((item) => item[1][1]))

  const width = Math.max(maxX - minX, 1)
  const height = Math.max(maxY - minY, 1)
  let scale = clamp(
    Math.min((viewportWidth - padding * 2) / width, (viewportHeight - padding * 2) / height),
    1,
    12,
  )

  if (kind === 'countryorterritory') {
    scale = clamp(scale * 1.9, 1.6, 14)
  } else if (kind === 'subregion') {
    scale = clamp(scale * 1.15, 1.2, 11)
    if (props.currentResource?.code === '053') {
      scale = clamp(scale * 1.8, 3.2, 12)
    }
  } else if (kind === 'region' && props.selectedRegionCode === '009') {
    scale = clamp(scale * 1.35, 1.15, 7)
  }

  let centerX = (minX + maxX) / 2
  let centerY = (minY + maxY) / 2

  if (kind === 'region' && props.selectedRegionCode === '009') {
    centerX -= width * 0.18
  }

  if (kind === 'countryorterritory' && targetShapes.length === 1) {
    const countryCode = targetShapes[0]?.numericCode
    if (countryCode) {
      const projectedCenter = getProjectedCountryCenter(countryCode)
      if (projectedCenter) {
        centerX = projectedCenter[0]
        centerY = projectedCenter[1]
      }
    }
  }

  if (kind === 'countryorterritory' && targetShapes.length === 0 && fallbackAreaCenter) {
    centerX = fallbackAreaCenter[0]
    centerY = fallbackAreaCenter[1]
    scale = clamp(Math.max(scale, 2.6), 1.8, 6.5)
  }

  if (kind === 'subregion' && props.currentResource?.code === '053') {
    const australiaCenter = getProjectedCountryCenter(36)
    const newZealandCenter = getProjectedCountryCenter(554)
    if (australiaCenter && newZealandCenter) {
      centerX = (australiaCenter[0] + normalizeWrappedX(newZealandCenter[0], australiaCenter[0], 1120)) / 2
      centerY = (australiaCenter[1] + newZealandCenter[1]) / 2
    } else if (australiaCenter) {
      centerX = australiaCenter[0]
      centerY = australiaCenter[1]
    }
  }
  const tx = viewportWidth / 2 - centerX * scale
  const ty = viewportHeight / 2 - centerY * scale

  return {
    scale,
    tx,
    ty,
  }
})

const mapLayerTransform = computed(
  () =>
    `translate(${focusTransform.value.tx} ${focusTransform.value.ty}) scale(${focusTransform.value.scale})`,
)

const detailBlend = computed(() => clamp((focusTransform.value.scale - 1.8) / 2.2, 0, 1))
const solidOpacity = computed(() => detailBlend.value)
const fallbackCoreRadius = computed(() => clamp(4.8 / Math.max(focusTransform.value.scale, 1), 1.8, 4.8))
const fallbackPulseRadius = computed(() => clamp(10.5 / Math.max(focusTransform.value.scale, 1), 3.6, 10.5))
const selectedAreaCode = computed(() => {
  if (currentKind.value !== 'countryorterritory') {
    return null
  }

  const code = Number(props.currentResource?.code)
  return Number.isFinite(code) ? code : null
})

const selectedAreaShape = computed(() =>
  mapShapes.value.find((shape) => shape.numericCode !== null && shape.numericCode === selectedAreaCode.value) ?? null,
)
const selectedAreaCenter = computed(() => {
  if (selectedAreaCode.value === null) {
    return null
  }
  return getProjectedCountryCenter(selectedAreaCode.value)
})
const isAreaFocus = computed(() => selectedAreaCode.value !== null)

function parseRegionCode(href: string): string | null {
  const match = href.match(/\/regions\/(\d{3})$/)
  return match?.[1] ?? null
}

function selectFromRegionCode(regionCode: string | null) {
  if (!regionCode) {
    return
  }

  const region = regionLinkByCode.value.get(regionCode)
  if (region) {
    emit('select-region', region)
  }
}

function selectChildLink(link: LinkRef | null) {
  if (link) {
    emit('select-child', link)
  }
}

function handleShapeClick(shape: { numericCode: number | null; regionCode: string | null; subregionCode: string | null }) {
  const kind = currentKind.value

  if (shape.numericCode && shape.regionCode && (kind === 'subregion' || kind === 'countryorterritory')) {
    emit('jump-to-area', {
      areaCode: shape.numericCode,
      regionCode: shape.regionCode,
      subregionCode: shape.subregionCode,
    })
    return
  }

  if (kind === 'world') {
    selectFromRegionCode(shape.regionCode)
    return
  }

  if (kind === 'region') {
    const subregionLink = props.childLinks.find((link) => parseRegionCode(link.href) === shape.subregionCode)
    if (subregionLink) {
      selectChildLink(subregionLink)
      return
    }

    selectFromRegionCode(shape.regionCode)
    return
  }

  if (kind === 'subregion' || kind === 'countryorterritory') {
    selectFromRegionCode(shape.regionCode)
  }
}

function getShapeTone(regionCode: string | null) {
  if (!regionCode) {
    return 'muted'
  }

  if (props.selectedRegionCode === regionCode) {
    return 'selected'
  }

  return 'default'
}

function getDotPattern(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 'url(#dots-selected)'
  }

  if (tone === 'muted') {
    return 'url(#dots-muted)'
  }

  return 'url(#dots-default)'
}

function getGlobeDotPattern(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 'url(#globe-dots-selected)'
  }

  if (tone === 'muted') {
    return 'url(#globe-dots-muted)'
  }

  return 'url(#globe-dots-default)'
}

function getToneOpacity(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 1
  }

  if (tone === 'muted') {
    return 0.42
  }

  return 0.85
}

function getDotsLayerOpacity(tone: 'selected' | 'default' | 'muted') {
  if (currentKind.value !== 'world') {
    return 0
  }

  return 0.95 * getToneOpacity(tone)
}

function getGlobeDotsLayerOpacity(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 1
  }

  if (currentKind.value === 'world') {
    return 0.82 * getToneOpacity(tone)
  }

  return 0.62 * getToneOpacity(tone)
}

function getGlobeSolidLayerOpacity(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return currentKind.value === 'world' ? 0.26 : 0.32
  }

  if (currentKind.value === 'world') {
    return 0.07 * getToneOpacity(tone)
  }

  return 0.12 * getToneOpacity(tone)
}

function getGlobeDotsClass(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 'map-shape-dots map-shape-dots--globe map-shape-dots--selected'
  }

  return 'map-shape-dots map-shape-dots--globe'
}

function getGlobeOutlineClass(tone: 'selected' | 'default' | 'muted') {
  if (tone === 'selected') {
    return 'globe-shape-outline globe-shape-outline--selected'
  }
  if (tone === 'muted') {
    return 'globe-shape-outline globe-shape-outline--muted'
  }
  return 'globe-shape-outline'
}

function getGlobeDotsStyle(tone: 'selected' | 'default' | 'muted') {
  return { opacity: `${getGlobeDotsLayerOpacity(tone)}` }
}

function getSolidLayerOpacity(numericCode: number | null, tone: 'selected' | 'default' | 'muted') {
  if (isAreaFocus.value) {
    if (numericCode === selectedAreaCode.value) {
      return 1
    }

    return 0.12
  }

  if (currentKind.value === 'world') {
    return 0
  }

  return getToneOpacity(tone)
}

function getStrokeClass(numericCode: number | null, tone: 'selected' | 'default' | 'muted') {
  if (isAreaFocus.value && numericCode === selectedAreaCode.value) {
    return 'map-shape-stroke map-shape-stroke--active-area'
  }

  if (tone === 'muted') {
    return 'map-shape-stroke map-shape-stroke--muted'
  }

  return 'map-shape-stroke'
}

function getFocusTargetCountryCodes(): Set<number> {
  const kind = props.currentResource?.kind?.toLowerCase()
  const selectedCode = props.currentResource?.code

  if (kind === 'countryorterritory' && selectedCode) {
    const parsed = Number(selectedCode)
    if (Number.isFinite(parsed)) {
      return new Set([parsed])
    }
  }

  if (kind === 'subregion') {
    if (props.currentResource?.code === '053') {
      const preferred = [36, 554].filter((code) =>
        mapShapes.value.some((shape) => shape.numericCode === code),
      )

      if (preferred.length > 0) {
        return new Set(preferred)
      }
    }

    const areaCodes = props.childLinks
      .map((link) => parseAreaCode(link.href))
      .filter((value): value is number => value !== null)

    if (areaCodes.length > 0) {
      return new Set(areaCodes)
    }
  }

  const regionCode = props.selectedRegionCode
  if (regionCode) {
    const countryCodes = mapShapes.value
      .filter((shape) => shape.regionCode === regionCode && shape.numericCode !== null)
      .map((shape) => shape.numericCode as number)

    return new Set(countryCodes)
  }

  return new Set<number>()
}

function parseAreaCode(href: string): number | null {
  const match = href.match(/\/areas\/(\d{3})$/)
  if (!match) {
    return null
  }

  const value = Number(match[1])
  return Number.isFinite(value) ? value : null
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getProjectedCountryCenter(countryCode: number): [number, number] | null {
  const meta = countryMetaByNumeric.get(countryCode)
  const latlng = meta?.latlng
  if (!latlng || latlng.length !== 2) {
    return null
  }

  const projected = projection([latlng[1], latlng[0]])
  if (!projected) {
    return null
  }

  return [projected[0], projected[1]]
}

function getShapeBoundsForFocus(
  shape: {
    bounds: [[number, number], [number, number]]
    numericCode: number | null
    rawShape: unknown
  },
  useDatelineAwareBounds: boolean,
): [[number, number], [number, number]] {
  if (!useDatelineAwareBounds) {
    return shape.bounds
  }

  const countryCode = shape.numericCode
  if (!countryCode) {
    return shape.bounds
  }

  const geometry = (shape.rawShape as { geometry?: unknown }).geometry as
    | { coordinates?: unknown[] }
    | undefined

  if (!geometry?.coordinates) {
    return shape.bounds
  }

  const projectedCenter = getProjectedCountryCenter(countryCode)
  const referenceX = projectedCenter?.[0] ?? (shape.bounds[0][0] + shape.bounds[1][0]) / 2
  const wrapWidth = 1120

  const coordinates = extractLonLatPairs(geometry.coordinates)
  if (coordinates.length === 0) {
    return shape.bounds
  }

  const projectedPoints = coordinates
    .map((pair) => projection(pair))
    .filter((point): point is [number, number] => Array.isArray(point) && point.length === 2)
    .map(([x, y]) => [normalizeWrappedX(x, referenceX, wrapWidth), y] as [number, number])

  if (projectedPoints.length === 0) {
    return shape.bounds
  }

  const xs = projectedPoints.map((point) => point[0])
  const ys = projectedPoints.map((point) => point[1])

  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ]
}

function normalizeWrappedX(x: number, referenceX: number, wrapWidth: number): number {
  let normalized = x
  while (normalized - referenceX > wrapWidth / 2) {
    normalized -= wrapWidth
  }

  while (referenceX - normalized > wrapWidth / 2) {
    normalized += wrapWidth
  }

  return normalized
}

function normalizeWrappedBoundsX(
  bounds: [[number, number], [number, number]],
  referenceX: number,
  wrapWidth: number,
): [[number, number], [number, number]] {
  const minX = normalizeWrappedX(bounds[0][0], referenceX, wrapWidth)
  const maxX = normalizeWrappedX(bounds[1][0], referenceX, wrapWidth)

  return [
    [Math.min(minX, maxX), bounds[0][1]],
    [Math.max(minX, maxX), bounds[1][1]],
  ]
}

function extractLonLatPairs(input: unknown): [number, number][] {
  if (!Array.isArray(input)) {
    return []
  }

  if (
    input.length >= 2 &&
    typeof input[0] === 'number' &&
    typeof input[1] === 'number'
  ) {
    return [[input[0], input[1]]]
  }

  return input.flatMap((item) => extractLonLatPairs(item))
}

function selectPrimaryFocusShapes<T extends { bounds: [[number, number], [number, number]] }>(shapes: T[]): T[] {
  const enriched = shapes.map((shape) => {
    const width = Math.max(shape.bounds[1][0] - shape.bounds[0][0], 0.01)
    const height = Math.max(shape.bounds[1][1] - shape.bounds[0][1], 0.01)
    const area = width * height
    return { shape, area }
  })

  const sorted = [...enriched].sort((a, b) => b.area - a.area)
  const totalArea = sorted.reduce((sum, item) => sum + item.area, 0)
  const biggestArea = sorted[0]?.area ?? 0

  const selected: T[] = []
  let accumulatedArea = 0

  for (const item of sorted) {
    const share = totalArea > 0 ? item.area / totalArea : 0
    const relativeToBiggest = biggestArea > 0 ? item.area / biggestArea : 0

    const shouldKeep =
      selected.length < 2 ||
      accumulatedArea < totalArea * 0.9 ||
      (share > 0.05 && relativeToBiggest > 0.08)

    if (shouldKeep) {
      selected.push(item.shape)
      accumulatedArea += item.area
    }
  }

  const majorOnly = selected.length > 0 ? selected : shapes
  return removeGeometricOutliers(majorOnly)
}

function removeGeometricOutliers<T extends { bounds: [[number, number], [number, number]] }>(shapes: T[]): T[] {
  const centers = shapes.map((shape) => ({
    shape,
    x: (shape.bounds[0][0] + shape.bounds[1][0]) / 2,
    y: (shape.bounds[0][1] + shape.bounds[1][1]) / 2,
  }))

  const sortedX = centers.map((item) => item.x).sort((a, b) => a - b)
  const sortedY = centers.map((item) => item.y).sort((a, b) => a - b)
  const medianX = sortedX[Math.floor(sortedX.length / 2)] ?? 0
  const medianY = sortedY[Math.floor(sortedY.length / 2)] ?? 0

  const distances = centers
    .map((item) => Math.hypot(item.x - medianX, item.y - medianY))
    .sort((a, b) => a - b)

  const p75 = distances[Math.floor(distances.length * 0.75)] ?? 0
  const p90 = distances[Math.floor(distances.length * 0.9)] ?? p75
  const threshold = Math.max(p75 * 2.25, p90 * 1.1)

  const filtered = centers
    .filter((item) => Math.hypot(item.x - medianX, item.y - medianY) <= threshold)
    .map((item) => item.shape)

  return filtered.length >= Math.ceil(shapes.length * 0.6) ? filtered : shapes
}

function buildStarPixels(count: number, width: number, height: number): StarPixel[] {
  const random = createSeededRandom(42690)
  const pixels: StarPixel[] = []

  for (let i = 0; i < count; i += 1) {
    pixels.push({
      x: Math.round(random() * width * 10) / 10,
      y: Math.round(random() * height * 10) / 10,
      r: random() < 0.28 ? 1.1 : 0.75,
      baseOpacity: 0.08 + random() * 0.24,
      blinkBoost: 0.1 + random() * 0.26,
      duration: 2.2 + random() * 5.8,
      delay: -random() * 7,
    })
  }

  return pixels
}

function createSeededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0xffffffff
  }
}

function canAutoSpinGlobe() {
  return (
    isGlobeMode.value &&
    !prefersReducedMotion.value &&
    !globeIsPointerDown.value &&
    Date.now() - lastGlobeInteractionAt.value >= autoSpinResumeDelayMs
  )
}

function markGlobeInteraction() {
  lastGlobeInteractionAt.value = Date.now()
}

function handleGlobePointerDownEvent(event: PointerEvent) {
  if (!isGlobeMode.value) {
    return
  }

  globeIsPointerDown.value = true
  activePointerId.value = event.pointerId
  lastPointerX.value = event.clientX
  lastPointerY.value = event.clientY
  const target = event.currentTarget as Element | null
  if (target && 'setPointerCapture' in target) {
    ;(target as Element & { setPointerCapture: (id: number) => void }).setPointerCapture(event.pointerId)
  }
  markGlobeInteraction()
}

function handleGlobePointerMove(event: PointerEvent) {
  if (!isGlobeMode.value || !globeIsPointerDown.value) {
    return
  }
  if (activePointerId.value !== null && event.pointerId !== activePointerId.value) {
    return
  }

  const dx = event.clientX - lastPointerX.value
  const dy = event.clientY - lastPointerY.value
  lastPointerX.value = event.clientX
  lastPointerY.value = event.clientY

  globeRotation.value = normalizeDegrees(globeRotation.value + dx * 0.24)
  globeTilt.value = clamp(globeTilt.value + dy * 0.12, -55, 55)
  markGlobeInteraction()
}

function handleGlobePointerUp(event?: PointerEvent) {
  if (event && activePointerId.value !== null && event.pointerId !== activePointerId.value) {
    return
  }
  globeIsPointerDown.value = false
  activePointerId.value = null
  markGlobeInteraction()
}

function animateGlobe() {
  if (globeAnimationFrame === null) {
    return
  }

  if (canAutoSpinGlobe()) {
    globeRotation.value = normalizeDegrees(globeRotation.value + (autoSpinDegreesPerSecond / 60))
  }

  globeAnimationFrame = window.requestAnimationFrame(animateGlobe)
}

function normalizeDegrees(value: number) {
  let normalized = value
  while (normalized > 180) {
    normalized -= 360
  }
  while (normalized <= -180) {
    normalized += 360
  }
  return normalized
}

watch(
  () => isGlobeMode.value,
  (isGlobe, wasGlobe) => {
    if (isGlobe === wasGlobe) {
      return
    }

    if (modeTransitionTimeout !== null) {
      window.clearTimeout(modeTransitionTimeout)
    }

    mapModeTransitionPhase.value = isGlobe ? 'to-globe' : 'to-flat'

    modeTransitionTimeout = window.setTimeout(() => {
      mapModeTransitionPhase.value = 'idle'
      modeTransitionTimeout = null
    }, mapModeTransitionMs)
  },
)

watch(
  () => props.selectedRegionCode,
  (regionCode) => {
    if (!regionCode) {
      return
    }

    const target = regionFocusByCode.get(regionCode)
    if (!target) {
      return
    }

    const [lon, lat] = target
    globeRotation.value = normalizeDegrees(-lon)
    globeTilt.value = clamp(-lat, -40, 40)
    markGlobeInteraction()
  },
  { immediate: true },
)

watch(
  () => currentKind.value,
  (kind) => {
    if (kind === 'world') {
      globeTilt.value = -12
      markGlobeInteraction()
    }
  },
)

onMounted(() => {
  globeMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  prefersReducedMotion.value = globeMediaQuery.matches
  handleMotionChange = (event: MediaQueryListEvent) => {
    prefersReducedMotion.value = event.matches
  }
  globeMediaQuery.addEventListener('change', handleMotionChange)

  globeAnimationFrame = window.requestAnimationFrame(animateGlobe)
})

onBeforeUnmount(() => {
  if (globeAnimationFrame !== null) {
    window.cancelAnimationFrame(globeAnimationFrame)
    globeAnimationFrame = null
  }
  if (globeMediaQuery && handleMotionChange) {
    globeMediaQuery.removeEventListener('change', handleMotionChange)
  }
  if (modeTransitionTimeout !== null) {
    window.clearTimeout(modeTransitionTimeout)
    modeTransitionTimeout = null
  }
})

</script>

<template>
  <section class="panel h-full p-4">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="text-lg font-semibold">World Surface</h2>
      <p class="text-xs text-[var(--muted)]">Map and hierarchy stay synchronized</p>
    </div>

    <div class="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
      <svg
        viewBox="0 0 1120 560"
        :class="['h-[460px] w-full', isGlobeMode ? (globeIsPointerDown ? 'globe-grabbing' : 'globe-grab') : '']"
        @pointerdown="handleGlobePointerDownEvent"
        @pointermove="handleGlobePointerMove"
        @pointerup="handleGlobePointerUp"
        @pointercancel="handleGlobePointerUp"
        @lostpointercapture="handleGlobePointerUp"
      >
        <defs>
          <radialGradient id="globeBackground" cx="52%" cy="42%" r="72%">
            <stop offset="0%" stop-color="#0a1a46" stop-opacity="0.1" />
            <stop offset="42%" stop-color="#030a1d" stop-opacity="0.86" />
            <stop offset="100%" stop-color="#000106" stop-opacity="1" />
          </radialGradient>
          <linearGradient id="waterGlow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--accent-soft)" stop-opacity="0.25" />
            <stop offset="100%" stop-color="var(--accent-soft)" stop-opacity="0.03" />
          </linearGradient>
          <filter id="area-focus-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.2" result="blurred" />
            <feMerge>
              <feMergeNode in="blurred" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <pattern id="dots-default" patternUnits="userSpaceOnUse" width="10" height="10">
            <rect width="10" height="10" fill="transparent" />
            <circle cx="4" cy="4" r="2.1" class="dot-pattern dot-pattern--default" />
          </pattern>

          <pattern id="dots-selected" patternUnits="userSpaceOnUse" width="10" height="10">
            <rect width="10" height="10" fill="transparent" />
            <circle cx="4" cy="4" r="2.2" class="dot-pattern dot-pattern--selected" />
          </pattern>

          <pattern id="dots-muted" patternUnits="userSpaceOnUse" width="10" height="10">
            <rect width="10" height="10" fill="transparent" />
            <circle cx="4" cy="4" r="1.9" class="dot-pattern dot-pattern--muted" />
          </pattern>

          <pattern id="globe-dots-default" patternUnits="userSpaceOnUse" width="7" height="7">
            <rect width="7" height="7" fill="transparent" />
            <circle cx="3.5" cy="3.5" r="1.18" class="dot-pattern dot-pattern--globe-default" />
          </pattern>

          <pattern id="globe-dots-selected" patternUnits="userSpaceOnUse" width="7" height="7">
            <rect width="7" height="7" fill="transparent" />
            <circle cx="3.5" cy="3.5" r="1.34" class="dot-pattern dot-pattern--globe-selected" />
          </pattern>

          <pattern id="globe-dots-muted" patternUnits="userSpaceOnUse" width="7" height="7">
            <rect width="7" height="7" fill="transparent" />
            <circle cx="3.5" cy="3.5" r="1.05" class="dot-pattern dot-pattern--globe-muted" />
          </pattern>

        </defs>

        <rect x="0" y="0" width="1120" height="560" :fill="mapBackgroundFill" />

        <g v-if="isGlobeMode" class="starfield">
          <circle
            v-for="(star, index) in starPixels"
            :key="`star-${index}`"
            :cx="star.x"
            :cy="star.y"
            :r="star.r"
            class="starfield-star"
            :style="{
              '--star-min-opacity': `${star.baseOpacity}`,
              '--star-max-opacity': `${Math.min(0.58, star.baseOpacity + star.blinkBoost)}`,
              animationDuration: `${star.duration}s`,
              animationDelay: `${star.delay}s`,
            }"
          />
        </g>

        <g v-if="showGlobeLayer" :class="globeLayerClass">
          <path :d="globeSpherePath" class="globe-sphere" />
          <path :d="globeGraticulePath" class="globe-graticule" />

          <g v-for="shape in globeShapes" :key="shape.key">
            <path
              :d="shape.d"
              :class="getStrokeClass(shape.numericCode, getShapeTone(shape.regionCode))"
            />
            <path
              :d="shape.d"
              :class="getGlobeOutlineClass(getShapeTone(shape.regionCode))"
            />
            <path
              :d="shape.d"
              :class="getGlobeDotsClass(getShapeTone(shape.regionCode))"
              :fill="getGlobeDotPattern(getShapeTone(shape.regionCode))"
              :style="getGlobeDotsStyle(getShapeTone(shape.regionCode))"
              @click="handleShapeClick(shape)"
            />
            <path
              :d="shape.d"
              class="map-shape-solid"
              :class="`map-shape-solid--${getShapeTone(shape.regionCode)}`"
              :style="{ opacity: getGlobeSolidLayerOpacity(getShapeTone(shape.regionCode)) }"
              @click="handleShapeClick(shape)"
            />
          </g>
        </g>

        <g v-if="showFlatLayer" :class="flatLayerClass">
          <g class="map-layer" :transform="mapLayerTransform">
          <g v-for="shape in mapShapes" :key="shape.key">
            <path
              :d="shape.d"
              :class="getStrokeClass(shape.numericCode, getShapeTone(shape.regionCode))"
            />

            <path
              :d="shape.d"
              class="map-shape-dots"
              :fill="getDotPattern(getShapeTone(shape.regionCode))"
              :style="{ opacity: getDotsLayerOpacity(getShapeTone(shape.regionCode)) }"
              @click="handleShapeClick(shape)"
            />

            <path
              :d="shape.d"
              class="map-shape-solid"
              :class="[
                `map-shape-solid--${getShapeTone(shape.regionCode)}`,
                isAreaFocus && shape.numericCode === selectedAreaCode ? 'map-shape-solid--active-area' : '',
              ]"
              :style="{ opacity: getSolidLayerOpacity(shape.numericCode, getShapeTone(shape.regionCode)) }"
              @click="handleShapeClick(shape)"
            />
          </g>

          <g v-if="selectedAreaShape">
            <path
              :d="selectedAreaShape.d"
              class="area-focus-fill"
              :style="{ opacity: clamp(0.55 + solidOpacity * 0.4, 0.55, 0.95) }"
            />
            <path
              :d="selectedAreaShape.d"
              class="area-focus-outline"
              filter="url(#area-focus-glow)"
            />
          </g>
          <g v-else-if="isAreaFocus && selectedAreaCenter">
            <circle
              :cx="selectedAreaCenter[0]"
              :cy="selectedAreaCenter[1]"
              :r="fallbackCoreRadius"
              class="area-fallback-core"
            />
            <circle
              :cx="selectedAreaCenter[0]"
              :cy="selectedAreaCenter[1]"
              :r="fallbackPulseRadius"
              class="area-fallback-pulse"
            />
          </g>
          </g>
        </g>
      </svg>
    </div>

    <div class="mt-3 grid gap-2 md:grid-cols-3">
      <button
        v-for="region in mapRegions"
        :key="region.link.href"
        class="rounded-xl border px-3 py-2 text-left text-sm transition hover:-translate-y-0.5"
        :class="
          region.code === props.selectedRegionCode
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]/70'
        "
        @click="emit('select-region', region.link)"
      >
        {{ region.link.title }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.map-shape-stroke {
  fill: none;
  stroke: color-mix(in srgb, var(--line) 45%, transparent);
  stroke-width: 0.45;
  vector-effect: non-scaling-stroke;
  transition: stroke-opacity 260ms ease;
}

.map-shape-stroke--muted {
  stroke-opacity: 0.45;
}

.map-shape-stroke--active-area {
  stroke: color-mix(in srgb, #8df3ff 75%, #ffffff);
  stroke-width: 1.2;
  stroke-opacity: 1;
}

.map-shape-dots,
.map-shape-solid {
  cursor: pointer;
  transition: opacity 280ms ease;
  vector-effect: non-scaling-stroke;
}

.map-shape-dots--globe {
  transform-origin: center;
}

.map-layer {
  transform-origin: 0 0;
  transition: transform 420ms cubic-bezier(0.2, 0.8, 0.2, 1);
  will-change: transform;
}

.globe-layer-shell,
.flat-layer-shell {
  transform-origin: 560px 280px;
}

.globe-layer-shell--active,
.flat-layer-shell--active {
  opacity: 1;
}

.globe-layer-shell--hidden,
.flat-layer-shell--hidden {
  opacity: 0;
  pointer-events: none;
}

.globe-layer-shell--to-flat {
  animation: globe-to-flat 360ms cubic-bezier(0.2, 0.78, 0.16, 1) forwards;
}

.flat-layer-shell--from-globe {
  animation: flat-from-globe 360ms cubic-bezier(0.2, 0.78, 0.16, 1) forwards;
}

.flat-layer-shell--to-globe {
  animation: flat-to-globe 360ms cubic-bezier(0.2, 0.78, 0.16, 1) forwards;
}

.globe-layer-shell--from-flat {
  animation: globe-from-flat 360ms cubic-bezier(0.2, 0.78, 0.16, 1) forwards;
}

.globe-sphere {
  fill: color-mix(in srgb, #07184e 42%, #020817);
  stroke: color-mix(in srgb, #c3edff 78%, #9dd6ff);
  stroke-width: 1.05;
  opacity: 0.95;
}

.globe-graticule {
  fill: none;
  stroke: color-mix(in srgb, #c9e9ff 20%, transparent);
  stroke-width: 0.44;
  opacity: 0.42;
  pointer-events: none;
}

.starfield {
  pointer-events: none;
}

.starfield-star {
  fill: #dff4ff;
  opacity: var(--star-min-opacity);
  animation-name: star-twinkle;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

.globe-grab {
  cursor: grab;
}

.globe-grabbing {
  cursor: grabbing;
}

@keyframes star-twinkle {
  0%,
  100% {
    opacity: var(--star-min-opacity);
  }
  42% {
    opacity: var(--star-max-opacity);
  }
  68% {
    opacity: calc((var(--star-min-opacity) + var(--star-max-opacity)) * 0.55);
  }
}

.dot-pattern--default {
  fill: color-mix(in srgb, var(--accent) 36%, var(--surface));
}

.dot-pattern--selected {
  fill: var(--accent);
}

.dot-pattern--muted {
  fill: color-mix(in srgb, var(--line) 55%, transparent);
}

.dot-pattern--globe-default {
  fill: #e0f3ff;
}

.dot-pattern--globe-selected {
  fill: #ffffff;
}

.dot-pattern--globe-muted {
  fill: color-mix(in srgb, #c5e8ff 45%, transparent);
}

.map-shape-dots--selected {
  opacity: 1;
  filter: drop-shadow(0 0 1px #ffffff) drop-shadow(0 0 6px #d8f2ff);
}

.globe-shape-outline {
  fill: none;
  stroke: color-mix(in srgb, #e8f7ff 28%, transparent);
  stroke-width: 0.45;
  opacity: 0.3;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
  transition: opacity 220ms ease, stroke 220ms ease;
}

.globe-shape-outline--muted {
  opacity: 0.16;
}

.globe-shape-outline--selected {
  stroke: color-mix(in srgb, #ffffff 84%, #d5eeff);
  stroke-width: 0.82;
  opacity: 0.95;
  filter: drop-shadow(0 0 3px #d4eeff);
}

@keyframes globe-to-flat {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(22px) scale(1.24);
  }
}

@keyframes flat-from-globe {
  0% {
    opacity: 0;
    transform: translateY(-24px) scale(0.78);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes flat-to-globe {
  0% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(18px) scale(0.82);
  }
}

@keyframes globe-from-flat {
  0% {
    opacity: 0;
    transform: translateY(-20px) scale(1.2);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.map-shape-solid--default {
  fill: color-mix(in srgb, var(--accent) 32%, var(--surface));
}

.map-shape-solid--selected {
  fill: color-mix(in srgb, var(--accent) 62%, white);
}

.map-shape-solid--muted {
  fill: color-mix(in srgb, var(--line) 38%, transparent);
}

.map-shape-solid--active-area {
  fill: color-mix(in srgb, #35d9ff 72%, #e8f9ff);
}

.area-focus-fill {
  fill: color-mix(in srgb, #2fd8ff 78%, #f0fbff);
  pointer-events: none;
  transition: opacity 260ms ease;
}

.area-focus-outline {
  fill: none;
  stroke: color-mix(in srgb, #8bf0ff 88%, #ffffff);
  stroke-width: 1.8;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
  opacity: 1;
}

.area-fallback-core {
  fill: color-mix(in srgb, #dff6ff 88%, #ffffff);
  stroke: color-mix(in srgb, #84e8ff 82%, #ffffff);
  stroke-width: 1.4;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}

.area-fallback-pulse {
  fill: none;
  stroke: color-mix(in srgb, #8defff 85%, #ffffff);
  stroke-width: 1.2;
  vector-effect: non-scaling-stroke;
  opacity: 0.35;
  pointer-events: none;
  animation: area-fallback-pulse 1.9s ease-out infinite;
}

@keyframes area-fallback-pulse {
  0% {
    opacity: 0.42;
  }
  100% {
    opacity: 0;
  }
}
</style>
