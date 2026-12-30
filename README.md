# PC Build Simulator

A 3D-first PC planning tool: explore a component catalog, assemble an illustrative PC, inspect compatibility and power estimates, and manage named private or public builds.

[Existing hosted demo](https://pc-builder-swart-one.vercel.app) (the local release branch may be ahead of this deployment).

## Quick start

Node.js 22.13+ (24 recommended), pnpm 10.4.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:3000. For the already-installed Windows release, use `npm run dev -- --hostname 127.0.0.1 --port 3193` (or `npm start -- --hostname 127.0.0.1 --port 3193` after building), and open http://127.0.0.1:3193. Choose **Start Building** and **Load example build** to try a compatible starter configuration without an account. Change the CPU, GPU, memory or case and watch the rules and 3D view update. Use Exploded view and Guided build to inspect the assembly. Create an account to name and save the build. Visit My builds to reopen, edit, export, publish or delete it. A public build can be reused as a private template by anyone.

## What is implemented

- Eight component classes with search, price sorting, per-component USD snapshot pricing and estimated monthly history.
- 3D camera controls, part inspection, RGB preview, exploded assembly, guided assembly and a WebGL fallback.
- Socket, DDR generation, socket cooler support, case dimensions, radiator fit, motherboard form factor, RAM/M.2/SATA/drive-bay counts and recommended PSU watts. Compatibility errors and incomplete selections are separate from warnings.
- Guest workspace, compatible example build, private/public saved builds, ownership-based edit and delete, downloadable JSON parts list and public-link copying.
- Local libSQL storage, optional hosted Turso, bcrypt password hashing, seven-day HttpOnly SameSite session cookies, per-email auth attempt limits plus per-host/IP limit and API ownership checks. Bearer authentication remains supported for explicit API clients.
- Automated compatibility and HTTP integration tests, TypeScript checks, production build, and a GitHub Actions CI workflow.

## Architecture

```mermaid
flowchart LR
  B[Next.js client / Zustand] --> C[Catalog & 3D scene]
  B --> R[Compatibility rules]
  B --> A[Same-origin Next.js API]
  A --> R
  A --> S[Session & validation]
  A --> D[(Local libSQL / Turso)]
  S --> D
```

The browser and server use the same compatibility engine; the API resolves submitted component IDs against the catalog and recomputes totals, rather than trusting client prices. Build IDs are random UUIDs; private builds are returned only to their owner.

## Configuration and deployment

The bundled Next.js API is the sole supported server for this release. The historical `backend/` Express implementation is retained for reference; do not deploy it alongside this app. Local data, including signing material, are written to the ignored `.data/pc-builder.sqlite`; `PC_BUILDER_DATA_DIR` selects a separate persistent directory. Back it up and restrict access.

To deploy on a serverless host, provision a persistent libSQL/Turso database and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in the host's secret settings. See `.env.example`. Vercel cannot silently fall back to local ephemeral storage. An optional `JWT_SECRET` must be a random secret of at least 32 bytes; never commit it. With HTTPS the session cookie is secure. Restrict origin and use host-level per-IP/bot/rate limits in addition to the built-in per-email and per-host/IP attempt limits. Verify backups and restore, and deploy only after checking the host's database and authentication flows. Existing localStorage sessions should sign in again.

## Release checks

```sh
pnpm test:rules
pnpm typecheck
pnpm build
# then, in a separate terminal (use a disposable local data directory)
pnpm start --port 3193
# PowerShell
$env:TEST_URL="http://localhost:3193"; pnpm test
# bash
TEST_URL=http://localhost:3193 pnpm test
```

For an optional real Chrome UI regression on Windows, install the isolated test driver with `npm install --prefix .data/browser-test --no-save --package-lock=false playwright-core`, set `CHROME_PATH` if Chrome is installed elsewhere, and run `node scripts/browser-smoke.mjs` against the disposable server.

The HTTP test creates disposable accounts and removes its saved builds. Do not run against real production data. It verifies all eight catalogs, password/session handling, CSRF, auth limits, canonical price calculations, public/private lifecycle, ownership and input boundaries. CI starts a temporary production server with a disposable data directory.

## Security audit

On December 30, 2026, the updated root lockfile returned zero known advisories for both production-only and full registry audit checks (compared with 117 in the prior lockfile). This is a point-in-time dependency check, not a penetration test or guarantee of future security. The historical backend package is not part of this release.

## Scope and limitations

- Catalog prices are **USD snapshots**, not live store quotes. The price histories are illustrative curves derived from reference trends, not verified transaction-by-transaction records. Check manufacturers and current retailer listings before buying.
- 3D models are illustrative. Physical clearance checks do not cover every connector, motherboard BIOS version, radiator/GPU combined installation, transient power or memory QVL.
- Relative component scores are not measured benchmarks. Power uses catalog CPU and GPU watts, 50 W base overhead, approximate RAM/drive watts, and a 25% allowance. No FPS or thermal simulation is claimed.
- Mock forum posting and anonymous reaction counts are removed from the supported release. Public showcase is genuine saved-build data.
- This portfolio release does not include email verification, password reset, admin moderation, or a live hardware retailer data pipeline. Any public production service should provision those capabilities and verify hosted security separately.
