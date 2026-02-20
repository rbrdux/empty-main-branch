# Globalization Frontend

Modern Vue 3 application + ASP.NET Core BFF for exploring an M49/BCP47 HATEOAS API and rendering API-owned localization previews.

## Stack

- `apps/web`: Vue 3, TypeScript, Vite, Tailwind v4
- `apps/bff`: ASP.NET Core (`net10.0`), HttpClient resilience, no-op cache abstraction (ready for opt-in cache provider)

## Run locally

1. Start BFF:

```powershell
cd apps\bff
dotnet run
```

2. Start frontend:

```powershell
cd apps\web
npm install
npm run dev
```

3. Open:

- Frontend: `http://localhost:5173`
- BFF health: `http://localhost:5180/api/health`

## Configure upstream API

Set your API base URL in:

- `apps/bff/appsettings.json`
- `apps/bff/appsettings.Development.json`

Property:

```json
{
  "UpstreamApi": {
    "BaseUrl": "https://localhost:7066"
  }
}
```
