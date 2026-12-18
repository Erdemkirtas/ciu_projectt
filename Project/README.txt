CIU ECOPULSE — CLOSED-LOOP CAMPUS SUSTAINABILITY PWA SIMULATION
CIU Inter-University Hackathon 2026 | Cyprus International University

========================================================================
1. OVERVIEW & TRANSPARENCY
========================================================================
CIU EcoPulse is a 100% browser-based interactive Progressive Web App (PWA)
simulation connecting campus electricity conservation to ISO-certified
campus dining rewards across Cyprus International University.

- Zero backend and zero setup. The only network call is the optional
  campus map (MapTiler tiles, key built in); without a connection it
  falls back to an offline sketch and everything else keeps working.
- 100% English interface using TRY currency.
- [SIMULATED] transparency: Every modeled electricity tariff
  (7.00 TRY/kWh), CO2 factor (0.45 kg CO2/kWh), AI vision scan, and
  financial impact figure displays an explicit [SIMULATED] badge.
- Privacy-first by design: Anonymous user hashes only (anon_8f3a1c92,
  anon_4b9e2d17), zero GPS or geolocation tracking, and private dorm
  rooms (such as Soli Dormitory Private Room 302) are strictly blocked
  from peer reporting.
- Financial sustainability: A 50% max escrow payout ratio guarantees
  positive university net surplus on every kilowatt-hour saved.

========================================================================
2. ONE-COMMAND RUN & TEST
========================================================================
All commands are executed inside the Project/ directory:

  1) Start local development server (1-command run):
       cd Project
       npm install && npm run dev

  2) Run unit test suite (Vitest):
       cd Project
       npm test

  3) Run typecheck, lint, and production build:
       cd Project
       npx tsc --noEmit
       npm run lint
       npm run build

========================================================================
3. 60-SECOND JURY DEMO WALKTHROUGH
========================================================================
[0:00 - 0:12] A->B Break-Time Constraint (Quick Mode):
  - Start as Student A (anon_8f3a1c92, 500 CIU) at 13:35 simulated time.
  - Lower the Break Slider from 15 minutes to 3 minutes.
  - Observe Quick Mode (< 5 min): photo upload is skipped, points scale
    to 0.75x, distant venues such as Lake View (6m walk)
    lock, and the student is routed directly to Faculty Canteens (1m).

[0:12 - 0:26] AI Vision Waste Report & Smart BMS Soft Shutdown:
  - Restore break time to 15 minutes and select Science & Technology
    Complex, Lab 3 (FAC-ST-LAB3, RED, 5.2 kW vs 0.7 kW baseline).
  - Run the simulated AI Vision scan (500 ms -> 94% confidence, detects
    Split AC, Ceiling Projector, Overhead LEDs, 3.2 kWh [SIMULATED]).
  - Submit report -> Smart BMS soft-shutdown banner triggers; switch to
    Old Faculty Wing (FAC-OLD-101) to show Staff Fallback, and check
    Soli Private Room 302 (DRM-SOL-R302) to show the Privacy Block.

[0:26 - 0:42] Dining QR Redemption & Anti-Replay Cashier Check:
  - Open Lake View during its 13:30-14:00 Green Rescue
    window (or Faculty Canteens) to mint a single-use 900s QR voucher
    (Instant Discount 250-1200 CIU at 20 CIU/TRY, 20% cap; or switch
    to Student B with 6,500 CIU for Full Meal at the same 20 CIU/TRY).
  - Confirm once in Cashier Simulator (ledger debit + merchant
    settlement), then scan again to demonstrate QR replay protection.

[0:42 - 0:52] Monthly Dormitory Pool & Financial Escrow:
  - Switch to Admin View and review the 5 CIU dorm readings (Bufavento,
    Hilarion, Kantara [108 kWh OVER_LIMIT], Soli, and Empty Annex Block
    [18 kWh DISQUALIFIED_BELOW_MIN_KWH]).
  - Approve & Distribute the 10,000 CIU reward pool + 6,000 CIU best
    dorm bonus, and inspect the [SIMULATED] University Net Surplus KPI.

[0:52 - 1:00] Live Campus RAG Assistant:
  - Ask the assistant: "Which block is wasting the most right now?" or
    "Can I afford a full meal?" to see live Zustand ledger and zone
    telemetry answered locally with supporting [SIMULATED] metrics.

========================================================================
4. AI & OPEN-SOURCE TOOLS USED
========================================================================
AI Development & Agentic Tooling:
  - Gemini
  - Claude Code
  - Codex
  - Google Antigravity

Open-Source Frameworks & Libraries:
  - React 19
  - Vite 8
  - TypeScript 7 (strict mode)
  - Tailwind CSS 4
  - Zustand 5
  - Recharts 3
  - qrcode.react 4
  - lucide-react
  - Vitest 5
  - Oxlint

========================================================================
5. TEAM MEMBERS & EXPLICIT ROLES
========================================================================
  - Arda Üstünyazgan — Systems Architecture, CIU Campus Data,
                       Simulated AI & QA
  - Erdem             — Repository Owner, Frontend PWA & UX
  - Kemal             — Simulation Engine, Ledger & Unit Tests
