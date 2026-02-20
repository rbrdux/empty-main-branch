# M49/BCP47 Frontend Design

Date: 2026-02-19

## Goal

Build a modern localization playground where users can traverse M49 hierarchy and BCP47 localizations through HATEOAS links, then view realtime formatting preview returned by API.

## Key decisions

- Frontend: Vue 3 + Vite + TypeScript + Tailwind v4.
- BFF: ASP.NET Core on latest .NET LTS target (`net10.0` in this repo).
- BFF behavior: mirror upstream link-driven interface and avoid path hardcoding.
- Preview ownership: API remains source of truth for rendered examples.
- Caching: disabled by default, but logic depends on cache abstraction (`IApiCache`) for future in-memory/distributed implementations.
- UX: balanced map + navigation panel; both stay synchronized via shared selection state.
- Theme: system preference by default, with persistent light/dark override.

## Data flow

1. Web requests `/api/world` from BFF.
2. User traverses links via `/api/follow?href=...`.
3. On localizations, web calls `/api/localization?href=...`.
4. Web follows localization `links.preview.href` through `/api/preview?href=...`.
5. UI renders preview payload without reformatting on client.

## Error strategy

- Upstream failures become normalized `application/problem+json` responses.
- BFF returns explicit status/title/detail/traceId.
- Frontend shows error banner and retains current state for recovery.

## Testing baseline

- `dotnet build` in `apps/bff`.
- `npm run build` in `apps/web`.

Future additions:

- Contract tests for response normalization.
- E2E traversal test (World -> Region -> Subregion -> Area -> Localization -> Preview).
- Map geometry pipeline with M49-to-feature mapping dataset.
