# CIU EcoPulse — Agent & Contributor Rules

CIU Inter-University Hackathon 2026 — Cyprus International University.
A 100% browser-based interactive PWA simulation in `Project/`
(Vite + React + TypeScript strict + Tailwind CSS + Zustand + Recharts + qrcode.react + lucide-react + Vitest).
Zero backend, zero API keys. Runs locally with `npm install && npm run dev` inside `Project/`.

## Non-negotiable global rules

1. **100% English only.** Every UI string, button, chart axis, error message, venue/room name and doc is natural English. Zero Turkish strings. Always write "Faculty Canteens" (never "Fakülte Kantinleri") and use TRY for currency.
2. **[SIMULATED] transparency.** Every modeled tariff (7.00 TRY/kWh), CO2 factor (0.45 kg/kWh), price and impact figure displays a crisp `[SIMULATED]` badge.
3. **Zero PII, zero GPS, privacy first.** Anonymous IDs only (`anon_...`), no geolocation, and private dorm rooms are strictly blocked from peer reporting.
4. **Type safety and accessibility.** TypeScript `strict: true`, zero `any`, WCAG 2.1 AA contrast (>= 4.5:1), responsive mobile and desktop layout.

## File ownership (strict)

Touch only the files you own. Anything else goes through the owner.

| Owner | Branch | Files |
| --- | --- | --- |
| Erdem | `feat/frontend` | `Project/src/components/*`, `Project/src/App.tsx`, `Project/src/index.css`, `Project/public/manifest.json` |
| Kemal | `feat/sim-engine` | `Project/src/sim/engine.ts`, `Project/src/sim/useSimStore.ts`, `Project/src/sim/__tests__/*` |
| Arda | `feat/data-ai-docs` | `Project/src/sim/config.ts`, `Project/src/sim/mockAi.ts`, `Project/README.txt`, `docs/*` |

**NEVER modify `Project/src/sim/types.ts` after Phase 0.** It is the locked contract shared by all three branches.

## Commands (run inside `Project/`)

- `npm run dev` — local dev server
- `npm run build` — typecheck + production build
- `npm test` — Vitest (`vitest run`)
- `npm run lint` — Oxlint (`no-explicit-any` is an error)
