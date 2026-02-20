export interface LinkRef {
  href: string
  title: string
}

export interface WorldLinks {
  self?: LinkRef
  parent?: LinkRef
  children?: LinkRef[]
  localizations?: LinkRef[]
  preview?: LinkRef
  localization?: LinkRef
  region?: LinkRef
}

export interface WorldResource {
  code?: string
  name?: string
  kind?: string
  language?: string
  englishName?: string
  nativeName?: string
  isRightToLeft?: boolean
  links: WorldLinks
  [key: string]: unknown
}

export interface NumberPreview {
  numberSampleValue?: number
  number?: string
  currencySampleValue?: number
  currency?: string
  [key: string]: unknown
}

export interface DateTimePreview {
  utcTimestamp?: string
  localTimestamp?: string
  timeZoneId?: string
  utcOffset?: string
  shortDate?: string
  longDate?: string
  shortTime?: string
  longTime?: string
  fullDateTime?: string
  monthDay?: string
  yearMonth?: string
  sortableDateTime?: string
  universalSortable?: string
  rfC1123?: string
  [key: string]: unknown
}

export interface PreviewResource {
  language?: string
  numberFormat?: NumberPreview
  dateTimeFormat?: DateTimePreview
  links?: WorldLinks
  [key: string]: unknown
}
