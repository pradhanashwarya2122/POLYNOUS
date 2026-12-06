# POLYNOUS 2.0 Audit (Pass 1)

Date: 2026-12-06. Scope: repository discovery plus a first security, architecture and
hygiene sweep. Findings are verified against the source unless marked *(verify)*.
No code was changed in this pass.

## Architecture snapshot

- **Backend**: FastAPI (`backend/app/main.py`), ~22k lines of Python. 20 routers mounted
  under `app/routes/`. Agents (`app/agents/`), LangGraph-style orchestration
  (`app/graph/`), knowledge graph with Neo4j and a Postgres fallback
  (`app/knowledge_graph/`), PDF ingestion, Pinecone semantic search, SSE research
  streaming. SQLAlchemy models plus Alembic (3 migrations).
- **Auth**: JWT. Identity is mostly attached by a global middleware
  (`middleware/auth_middleware.py`) that sets `request.state.user_id`; only
  `settings_extended`, `auth`, `admin` and part of `system` use `Depends()` guards.
- **Frontend**: React + Vite + Tailwind, ~68 top-level components in a flat
  `src/components/` folder, plus a `react-bits` folder of 36 effect components.
- **Deploy**: Render (`render.yaml`), Railway (referenced in docs), Docker Compose,
  nginx for the frontend. One CI workflow (`backend/.github/workflows/security-scan.yml`),
  which GitHub will not run because it is not under the repo root `.github/`.
- **Tests**: no automated test suite. `backend/test*.py` are ad hoc scripts; the
  frontend has no test script.

## Findings

| ID | Pri | Area | File | Problem | Why it matters | Fix | Effort |
|----|-----|------|------|---------|----------------|-----|--------|
| S-01 (FIXED) | P0 | Auth | `routes/conversations.py` | All four endpoints are unauthenticated and unscoped: list returns every user's conversations, `GET/DELETE /{id}` act on any id, create hardcodes `user_id=1`. | Broken access control / IDOR (OWASP A01). Anyone can read or delete all conversations. | Require auth; filter by `user_id`; 404 on foreign ids. Confirm whether the frontend still uses it. | S |
| S-02 (FIXED) | P0 | Auth | `middleware/auth_middleware.py:10`, `routes/auth.py:25`, `routes/oauth.py:21` | `JWT_SECRET` falls back to three **different** hardcoded defaults. `utils/security.py:validate_env` exists but is never called at startup. | If the env var is missing, tokens are forgeable with a public string, and OAuth tokens fail to verify against the auth middleware. | One `settings` module; refuse to boot without a strong `JWT_SECRET` outside dev. | S |
| S-03 (FIXED) | P0 | Data | `backend/database_export.json`, `backend/test_export.json` | Tracked in git: a user table dump with emails and password hashes (2 rows) and a user settings export. | Personal data and hashes in a public repo history. | `git rm --cached`, add to `.gitignore`; consider history purge and rotating those test accounts. | S |
| S-04 | P1 | Auth | `middleware/auth_middleware.py:33` | Requests with no token become `user_id=0` "guest" and continue. Routers that rely on middleware (knowledge, memory, pdfs, research_stream, semantic_search, kg_actions, growth, etc.) must each check this themselves. | Easy to add an endpoint that silently serves guests; guest data is shared across all anonymous users. | Explicit `Depends(require_user)` / `Depends(optional_user)` per route; audit each of ~90 endpoints. | M |
| S-05 | P1 | Data | `routes/knowledge.py:92,120` | Graph queries include `OR user_id IS NULL`. | Rows written without an owner (guest/seed) leak into every user's graph. | Confirm intent (shared demo data?) and scope it explicitly. *(verify)* | S |
| S-06 (FIXED) | P1 | Secrets | `.env.production` (tracked) | Currently placeholder values only, but a tracked `.env.*` file invites a real secret being committed later. | Secret-leak risk. | Rename to `.env.production.example`, ignore `.env.production`. | S |
| S-07 | P1 | Secrets | `backend/free_keys.json`, `services/free_keys.py` | Pool of shared provider keys handed to users by fingerprint. File is untracked now. | Keys given to anonymous users can be extracted and abused; fingerprint limits are bypassable. | Server-side proxy with per-user quotas instead of handing out raw keys. *(verify flow)* | M |
| A-01 (FIXED) | P1 | CI | `backend/.github/workflows/` | Workflow is in the wrong directory, so no CI runs. | Nothing gates regressions. | Move to root `.github/workflows`; add lint + tests + build. | S |
| A-02 | P1 | Tests | repo-wide | No test suite for auth, access control, or core research/debate flows. | Can't safely refactor or prove fixes. | pytest + httpx for API (start with auth/IDOR), Vitest for frontend. | M |
| A-03 | P2 | Hygiene | repo root, `backend/` | Scratch/one-off files: `.txt` (a `less` help dump), `Dockerfile.txt` x2, `test*.py`, `fix_db.py`, `check_db.py`, `reset_pinecone.py`, `test_neo4jj.py`, `remove_claude.py`, local `*.db` files. | Noise; confuses new developers. | Delete or move to `scripts/` with a README. | S |
| A-04 | P2 | Frontend | `src/components/` | Duplicate generations of screens: `LandingPage` / `LandingPage2` / `PremiumHomepage`, `ResearchInterface` / `NeuralResearchEngine` / `ResearchEngineV2` (+Preview), `Sidebar` / `NeuralSidebar` / `NavDock`. Flat 68-file folder. | Dead code and unclear source of truth. | Trace `App.jsx` routes, delete unused, group by feature. | M |
| A-05 | P2 | Backend | `knowledge_graph/graph_manager.py` (1438 lines), `graph/orchestrator.py`, `routes/research_stream.py` | Very large modules mixing concerns. | Hard to test and review. | Split only where it enables tests; no rewrite. | M |
| A-06 | P2 | Backend | `main.py` | `print()` logging with emoji instead of structured logging. | No log levels; risk of logging sensitive values. | `logging` with JSON formatter. | S |
| A-07 | P2 | Ops | `.gitignore` | Ignores `package-lock.json` while a lockfile is used for installs. | Non-reproducible frontend builds. | Commit the lockfile. | S |
| A-08 | P3 | Deps | `requirements.txt`, `package.json` | Not yet checked for outdated or vulnerable versions. | Supply-chain risk. | `pip-audit`, `npm audit`, upgrade deliberately. | S |

## Not yet audited (Pass 2)

Per-endpoint review of the ~90 routes; SSRF in scraping/search sources; PDF upload
validation (`utils/pdf_security.py` exists); rate-limit coverage; CORS regex in
`cors_config.py`; DB indexes and migrations vs models; frontend accessibility,
bundle size and loading/error states; dependency vulnerabilities.

## Proposed order

1. **P0 security** (S-01, S-02, S-03) with regression tests for each, and CI (A-01).
2. **Auth model hardening** (S-04, S-05, S-06, S-07), endpoint by endpoint.
3. **Cleanup** (A-03, A-04, A-07) after confirming what `App.jsx` actually routes to.
4. **Pass 2 audit**, then frontend/UX and performance work with measurements.

Principle: improve the existing FastAPI + React stack. No new infrastructure without a
documented reason.
