# Financitapp

Dashboard personal de finanzas: gastos, cuentas compartidas, freelance e inversiones (Balanz, Nexo, Binance).

- Roadmap y decisiones: [PLAN.md](PLAN.md)
- Reglas de taste / anti-slop: [docs/taste-rules.md](docs/taste-rules.md)
- Proveedores de datos: [docs/data-providers.md](docs/data-providers.md)

## Stack

React + TypeScript + Vite (SPA) servida desde un Cloudflare Worker con static assets. API en `worker/`, motor de cálculo puro en `src/domain/`, migraciones de Supabase en `supabase/migrations/`.

## Comandos

```sh
npm run dev        # Vite + runtime de Workers local
npm run build      # typecheck + build de producción
npm test           # tests del motor de cálculo
npm run lint       # Biome
npm run deploy     # build + wrangler deploy (el deploy normal es automático en cada push a main)
```

## Flujo

Push directo a `main` → Cloudflare Workers Builds compila y despliega en https://financitapp.facundoscuderi00.workers.dev
