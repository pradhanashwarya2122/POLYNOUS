# POLYNOUS — Accenture Interview Guide
*Verified against the actual repository on 2026-10-21. Every code-specific claim below was checked against a real file; anything I couldn't verify is marked "unknown" with a safe way to answer.*

---

## ⚠️ READ THIS FIRST — corrections to your prompt's assumptions

Your prompt assumed **PostgreSQL + pgvector** as the vector database. The real picture is more nuanced and you need to know it cold or an interviewer will catch the gap:

- **Pinecone** is the primary vector store for two things: (1) research-memory semantic search (`backend/app/semantic_search.py`, index `polynous-memory`), and (2) PDF Q&A (`backend/app/data_sources/pdf_processor.py`, index `polynous-pdfs`). Embeddings: OpenAI `text-embedding-3-small`, 1536 dimensions, **user's own OpenAI key** (BYOK).
- **PostgreSQL with the `pgvector` extension** is *also* used, but for the **Knowledge Graph**, not the main RAG pipeline. `backend/app/knowledge_graph/pg_store.py` defines `kg_nodes(embedding vector(1536))` and a `semantic_entries` table. A comment in that file literally says it "retires Pinecone" for that subsystem — meaning there was a deliberate migration from Neo4j+Pinecone toward Postgres+pgvector for the graph, but the original Pinecone-based research/PDF search was not migrated.
- **Neo4j is deprecated.** `graph_manager.py`'s own comment: *"Neo4j is deprecated — the app runs on Postgres (see pg_store.py)."* The driver import is wrapped in a try/except so the package isn't even required anymore. Switching backend is one env var: `GRAPH_BACKEND=postgres` (default) vs `neo4j`.

**Safe way to say this in the interview:** *"The project actually uses two vector stores for different jobs — Pinecone for the semantic research-memory and PDF search, and Postgres with the pgvector extension for the knowledge graph's node embeddings. The knowledge graph originally ran on Neo4j and was migrated to Postgres, which is now the default backend."* This is more impressive than a single generic pgvector story because it shows you understand *why* a real system ends up with more than one storage technology.

---

## PART 0 — What POLYNOUS actually is (ground truth)

**One-line description (verified):** A multi-agent research and debate platform. Backend: FastAPI + LangGraph orchestrating four sequential/conditional agents (Search → Summarise → Critic → Writer) to produce a cited, confidence-scored research answer; a second LangGraph pipeline runs a structured two-advocate debate (FOR vs AGAINST) judged by an LLM with a mechanically-computed rubric. Frontend: React 19 + Vite, consuming Server-Sent Events (SSE) for live streaming of agent progress. Also includes: BYOK (bring-your-own-key) API key management with per-user Fernet encryption, a Postgres/pgvector-backed knowledge graph (migrated off Neo4j), Pinecone-backed semantic memory search, PDF upload + RAG Q&A, and an "agentic debate" mode (a hand-rolled state machine, not LangGraph) where advocates can defend, concede, or pivot off a losing point.

**Verified core architecture files:**
| Concern | File |
|---|---|
| Research LangGraph | `backend/app/graph/orchestrator.py` |
| Debate LangGraph (sequential) | `backend/app/graph/debate_graph.py` |
| Agentic debate state machine | `backend/app/agents/agentic_debate.py` |
| Shared graph state schema | `backend/app/state.py` |
| FastAPI app + router registration | `backend/app/main.py` |
| Streaming endpoints | `backend/app/routes/research_stream.py` |
| Auth (JWT + bcrypt) | `backend/app/routes/auth.py` |
| Per-user key encryption | `backend/app/utils/encryption.py` |
| Web search + scraping | `backend/app/search_agent.py` |
| Pinecone semantic memory | `backend/app/semantic_search.py` |
| PDF upload + RAG | `backend/app/routes/pdfs.py`, `backend/app/data_sources/pdf_processor.py` |
| Knowledge graph (Postgres) | `backend/app/knowledge_graph/pg_store.py`, `graph_manager.py` |
| Mechanical confidence score | `backend/app/utils/computed_confidence.py` |
| React entry point | `frontend/src/main.jsx` → `App.jsx` |
| React research UI | `frontend/src/components/ResearchInterface.jsx` |

**Confidence (as defined in your prompt's format): Verified.**

---

## PART 1 — Introduction and Common Interview Questions

### Q1. Tell me about yourself.
**Answer to memorize:** I'm a final-year B.Tech Computer Science student specializing in AI and ML. I've been building full-stack AI systems, and my main project, POLYNOUS, is a multi-agent research and debate platform — it takes a question, runs it through a pipeline of specialized AI agents that search the web, summarize sources, critique the findings for contradictions, and write a cited answer, and it can also run two AI advocates against each other in a structured debate with a scored verdict. I enjoy the kind of work where I have to think about system design, not just writing one function — how pieces talk to each other, where things can fail, and how to keep a pipeline honest.
**Simple explanation:** This is a 20-second personal summary that leads straight into your flagship project, so the interviewer has an obvious follow-up to ask.
**Likely follow-up:** "What specifically did you build?" → See Q12.
**Confidence:** Personal — fill in your actual resume details for the specialization/year; I only verified the project claims.

### Q2. Introduce yourself and your technical background.
**Answer to memorize:** I'm a Computer Science undergrad focused on AI/ML. My technical background spans full-stack web development — React on the frontend, FastAPI on the backend — and applied AI: using LLM APIs, building multi-agent pipelines with LangGraph, working with vector databases, and designing systems where an AI's output needs to be checked and explained, not just generated. POLYNOUS is where I pulled all of that together into one working product.
**Simple explanation:** Same idea as Q1 but framed around "technical background" — list the layers (frontend/backend/AI) in order.
**Likely follow-up:** "Which part did you enjoy building most?" → Be honest; the orchestrator's conditional routing logic is a strong, truthful answer (see Q13).
**Confidence:** Personal/inferred from the codebase's tech stack.

### Q3. Tell me about your POLYNOUS project.
**Answer to memorize:** POLYNOUS is a research platform where instead of asking one LLM a question and getting one confident-sounding answer, the query goes through a pipeline of four agents built with LangGraph: a Search agent that pulls and scrapes live web sources, a Summariser that condenses each source, a Critic that compares sources against each other and flags contradictions or gaps, and a Writer that synthesizes everything into a cited answer. On top of that, there's a Debate mode where two AI advocates — FOR and AGAINST a proposition — build evidence-based cases and a judge scores them with a rubric that's partly computed mechanically, not just asked of the LLM. The whole thing streams live to the frontend over Server-Sent Events so you watch each agent work instead of staring at a spinner.
**Simple explanation:** This is the core "elevator pitch" — say it slowly, it's about 35-40 seconds, which is fine to stretch into "one minute" by adding one more sentence about the knowledge graph or PDF Q&A.
**Code evidence:** `orchestrator.py` lines 797-811 (`create_orchestrator()` graph assembly); `debate_graph.py` lines 438-451.
**Likely follow-up:** "Why four agents instead of one prompt?" → See Part 4, Q17.
**Confidence:** Verified.

### Q4. Explain POLYNOUS in 30 seconds.
**Answer to memorize:** POLYNOUS is a research assistant that doesn't just answer questions — it shows its work. A query triggers a chain of AI agents: one searches the web, one summarizes what it found, one critiques the sources for agreement and contradiction, and one writes the final cited answer. There's also a debate mode where two AI agents argue opposite sides of a question and get scored by a judge. Everything streams live so you see the research happening in real time.
**Simple explanation:** Trim Q3 down — drop the tech-stack detail, keep the "shows its work" framing because that's your differentiator.
**Likely follow-up:** "What's the tech stack?" → React, FastAPI, LangGraph, Pinecone, Postgres.
**Confidence:** Verified.

### Q5. Explain POLYNOUS in one minute.
**Answer to memorize:** POLYNOUS has two main modes. Research mode runs a query through a LangGraph pipeline — Search, Summarise, Critic, Writer — each a separate agent with its own job, and the graph has conditional logic: if the critic finds real coverage gaps, it routes to a "deepen" step that does another round of research before writing the final answer, instead of just writing whatever it has. Debate mode takes a proposition, has a FOR agent and an AGAINST agent each build an evidence-backed case with rebuttals, and then a judge scores both sides — half from a rubric my code computes mechanically from the actual citations and sources, half from the LLM's own quality judgment, so the score isn't purely "the AI says so." Both modes are BYOK — users bring their own API key, which is encrypted per-user with Fernet before it touches the database. Everything streams over Server-Sent Events to a React frontend so the user watches each agent's progress live instead of waiting on a loading spinner. There's also a Postgres-backed knowledge graph that builds up over time from what you've researched, and PDF upload with its own RAG pipeline for document Q&A.
**Simple explanation:** This is the "if they let you talk for a full minute" version — it should sound like you're describing a system you designed trade-offs for, not reciting a feature list.
**Code evidence:** Conditional routing: `orchestrator.py` `_route_after_critic()`; mechanical rubric: `backend/app/agents/debate_agents.py` `compute_argument_rubric`; encryption: `backend/app/utils/encryption.py`.
**Confidence:** Verified.

### Q6. Why did you build this project?
**Answer to memorize:** I wanted to build something that addressed a real problem with single-LLM research tools — you ask a question, you get one confident paragraph, and you have no way to tell if it's actually well-sourced or just fluent. I wanted a system where the "confidence" in an answer comes from something measurable — source agreement, how diverse the sources are, how recent they are, how much of the answer is actually cited — not just the model's own self-assessment, which can be sycophantic.
**Simple explanation:** Tie the motivation directly to the `computed_confidence.py` design, since that's a real, verifiable design decision you can speak to in depth.
**Code evidence:** `backend/app/utils/computed_confidence.py` — docstring literally says: *"This is INDEPENDENT of the Critic LLM's self-assessed confidence... so it... can't be inflated by a sycophantic model."*
**Likely follow-up:** "How exactly is confidence computed?" → See Part 5, Q20 / Part 6.
**Confidence:** Verified (the "why" framing is inferred from the code's own stated design rationale, which is a legitimate thing to repeat as your own reasoning).

### Q7. What problem does POLYNOUS solve?
**Answer to memorize:** Two problems. First, a single LLM answer is a black box — you can't tell what it's grounded in. POLYNOUS breaks that into visible stages and produces a confidence score computed from real signals: source agreement, domain diversity, recency, and citation coverage. Second, for questions where there genuinely are two sides, a single model tends to pick one side and under-argue the other. The debate mode forces two separate agents to each build their strongest case independently, which surfaces a more balanced view than one model asked to "consider both sides."
**Simple explanation:** Frame it as two distinct, named design problems — interviewers like when you can articulate the "why" with structure.
**Confidence:** Verified (grounded in the actual confidence-computation code and the debate graph's two-advocate structure).

### Q8. What is the main objective of the project?
**Answer to memorize:** To make AI-generated research answers auditable — so a user can see exactly which sources contributed, how much the sources agreed, and why the system is or isn't confident — rather than just trusting a fluent paragraph.
**Simple explanation:** One sentence, the "auditability" framing is your strongest and most defensible claim.
**Confidence:** Verified.

### Q9. What are the main features?
**Answer to memorize:** Multi-agent research pipeline with live streaming; a two-advocate debate mode with a rubric-scored judge, including an experimental "agentic" debate mode where advocates can concede or pivot mid-argument; BYOK API key management with per-user encryption; a Postgres-backed knowledge graph that grows from your research history; Pinecone-backed semantic search over your past research; PDF upload with retrieval-augmented Q&A; and a mechanically-computed confidence score rather than a purely LLM-reported one.
**Simple explanation:** This is your feature checklist — say it fast, don't over-elaborate unless asked.
**Code evidence:** Each clause maps to a real route file — `research_stream.py`, `debate_agentic.py`, `api_keys.py`, `knowledge.py`/`kg_actions.py`, `semantic_search.py`, `pdfs.py`.
**Confidence:** Verified.

### Q10. Explain the complete architecture.
**Answer to memorize:** Three layers. The frontend is React 19 with Vite, talking to the backend over plain REST for most things and Server-Sent Events for the two streaming endpoints — `/ask-visual` for research and `/debate-visual` for debates. The backend is a single FastAPI app with about twenty route modules registered in `main.py`, backed by SQLAlchemy against Postgres in production — SQLite is a local-dev fallback. The core intelligence layer is two LangGraph state machines: the research orchestrator and the debate graph, each a `StateGraph` over a shared `AgentState` TypedDict, with nodes for each agent and edges — some conditional — connecting them. Supporting services sit alongside: Pinecone for semantic memory and PDF vectors, Postgres+pgvector for the knowledge graph, Tavily for web search with a custom BeautifulSoup/trafilatura scraper on top, and Anthropic/OpenAI (and several OpenAI-compatible providers) as the LLM backends, selected per-user.
**Simple explanation:** Three-layer answer: frontend / API layer / intelligence+data layer. This is the one to practice saying fluently since it's the backbone of almost every other answer.
**Code evidence:** `main.py` router list; `orchestrator.py`/`debate_graph.py` StateGraph; `database.py` Postgres/SQLite fallback.
**Confidence:** Verified.

### Q11. Walk me through what happens when a user submits a research query.
**Answer to memorize:** The React UI posts to `/ask-visual` (or opens the SSE connection to it) with the query and the user's chosen settings. FastAPI resolves the authenticated user from a JWT, decrypts their stored API key if they're using their own, and builds the initial `AgentState`. That state is handed to the compiled research graph, which enters at the `search` node — this calls Tavily for results and scrapes each page with a thread pool, extracting clean article text. A conditional edge checks: if sources were actually found, go to `summarise`; if not, skip straight to `write` so the user gets an honest "no sources found" answer instead of empty downstream agents running for nothing. From `summarise` it goes to `critic`, which compares the summaries against each other, flags contradictions, and emits a structured critique. Another conditional edge: if the critic found real coverage gaps and the pipeline hasn't already looped once, route to `deepen` for another, more targeted search round, then back to `critic` to re-examine the richer evidence; otherwise go to `write`. The writer node builds the final cited answer, and alongside it `compute_confidence()` runs mechanically over the actual documents and answer text — not an LLM call — to produce the 0-100 score and its four-factor breakdown. Every step along the way emits progress events onto a `ProgressBus` that the SSE endpoint streams to the frontend, so the user sees each agent's status live.
**Simple explanation:** This is the "trace one request end-to-end" answer — have it memorized in this much detail, it's the single most likely deep-dive question.
**Code evidence:** `orchestrator.py` `_route_after_search`, `_route_after_critic`, `create_orchestrator()`; `research_stream.py` `/ask-visual`; progress streaming via `app/visual/events.py` `make_emitter`.
**Confidence:** Verified.

### Q12. What was your individual contribution?
**Answer to memorize:** [Fill in truthfully based on your actual work — I cannot verify authorship split from the code alone.] A safe, honest framing if you worked on this solo: "I designed and built the full system — the LangGraph orchestration, the FastAPI backend, the React frontend, and the data layer." If you worked with others, name the parts you actually touched.
**Simple explanation:** Never claim sole authorship of a multi-thousand-line codebase you can't fully explain line-by-line; claim the parts you can defend under follow-up questions.
**Confidence:** Unknown — personal, must be answered honestly by you.

### Q13. What was the most challenging part?
**Answer to memorize:** Getting the LangGraph conditional routing right, specifically the critic's gap-driven "deepen" loop. The naive version risked an infinite loop — critic finds gaps, deepen searches more, critic finds gaps again, forever. The fix was a bounded counter (`research_cycles`) so it can only loop once, plus a separate check that if the user explicitly chose how many sources to scrape, the loop is skipped entirely so it respects their intent instead of silently expanding the search.
**Simple explanation:** This is a real, specific, defensible engineering story — loop safety in a graph with cycles — that shows you understand *why* graphs need bounded retry logic, not just that LangGraph exists.
**Code evidence:** `orchestrator.py` `_route_after_critic()`: `if state.get('research_cycles', 0) < 1 and _substantive_gaps(critique): return "deepen"`.
**Likely follow-up:** "What would happen without that bound?" → Infinite loop / runaway API cost, since every deepen cycle makes more search + LLM calls.
**Confidence:** Verified (the bound exists; whether this was *your personal* hardest part is for you to confirm).

### Q14. What did you learn while building it?
**Answer to memorize:** That the interesting engineering problems in LLM systems aren't the prompts — they're the plumbing around them: how to keep a multi-step pipeline from cascading one failure into a total loss of output, how to make a non-deterministic system still behave predictably under retries, and how to represent "confidence" in a way you can actually defend instead of just asking the model how sure it is.
**Simple explanation:** General but grounded — the `_safe_node()` wrapper in the code is a real example of "don't let one agent's failure kill the whole run," which you can cite if asked to go deeper.
**Code evidence:** `orchestrator.py` `_safe_node()` docstring: wraps summarise/critic/deepen so persistence (knowledge graph, semantic index) still runs even if a middle node throws.
**Confidence:** Verified as a real pattern in the code; the "what I learned" framing is yours to personalize.

### Q15. What would you improve if you had more time?
**Answer to memorize:** A real automated test suite — right now there are a few standalone scripts (`test_production.py`, `test_scraping.py`) but no pytest-based coverage of the graph logic itself, which matters a lot for something with conditional branching and retry loops. I'd also want to unify the two vector stores — Pinecone for research/PDF memory and pgvector for the knowledge graph — since that split is historical rather than by design, and consolidating would simplify the ops story.
**Simple explanation:** This is an honest, specific answer that also doubles as evidence you understand the current architecture's real weak points, not generic "add more features."
**Code evidence:** `find backend -iname "test_*.py"` surfaces only `test_neo4j.py`, `test_neo4jj.py`, `test_production.py`, `test_scraping.py` — no `pytest` test directory targeting the LangGraph logic.
**Confidence:** Verified (no automated test suite found for the core pipeline).

### Q16. Why did you choose these technologies?
**Answer to memorize:** LangGraph because the research and debate flows genuinely need conditional branching and loops — a plain function-calling chain can't cleanly express "if the critic finds gaps, loop back and re-search." FastAPI because it's async-native, which matters for streaming SSE responses efficiently, and it gives you request validation almost for free via Pydantic. React with Vite for a fast, component-based frontend that can render live-updating agent status without a full page reload. Postgres as the primary database because it's relational, battle-tested, and — with the pgvector extension — can also serve as a vector store for the knowledge graph without adding another service. Pinecone specifically for the research-memory and PDF indexes because those were built first and already worked well at the embedding volumes involved.
**Simple explanation:** For every tech choice, give ONE concrete reason tied to a real requirement (branching, async, live UI, relational+vector in one place) rather than "it's popular."
**Confidence:** Verified (the technologies are real; the "why" reasoning is standard, defensible engineering logic appropriate to how they're actually used in the code).

### Q17. Why is this project relevant to a software engineering role?
**Answer to memorize:** It's not just "I called an LLM API" — it's a multi-service system with a stateful orchestration layer, authentication and encryption, two different database technologies used for different jobs, async streaming APIs, and a frontend that has to render a live, multi-stage pipeline instead of a simple request/response. That's the same category of problem as most real backend/full-stack roles: coordinating multiple services, handling partial failure gracefully, and designing data models that support the product.
**Simple explanation:** Reframe the AI angle as a systems-engineering story, since that's what a general software engineering interview actually cares about.
**Confidence:** Verified framing based on the system's actual complexity.

### Q18. What makes your project different from a basic chatbot?
**Answer to memorize:** A basic chatbot is one model, one turn, one answer, no structure. POLYNOUS has visible, separated stages with their own responsibilities — search, summarize, critique, write — each of which can fail or succeed independently and the graph routes around failures. It produces a confidence score computed from real document features, not the model's self-report. And the debate mode is structurally adversarial — two independent agents, not one model asked to "see both sides," which produces measurably different, more evidence-committed output.
**Simple explanation:** Three concrete differentiators: pipeline structure, mechanical confidence, adversarial debate structure.
**Confidence:** Verified.

### Q19. What are the current limitations?
**Answer to memorize:** No automated test suite covering the graph logic. The vector-store split between Pinecone and pgvector is historical, not intentional, so there's real complexity in maintaining two systems. BYOK means a user with no API key configured gets a degraded experience until they add one (there's a free shared key with a daily cap, but it's rate-limited). And the mechanical confidence score, while more defensible than pure LLM self-report, is still a heuristic — it's not validated against ground-truth correctness, just against proxies like source agreement and citation coverage.
**Simple explanation:** Name real, specific limitations — this builds credibility far more than claiming the project is finished and perfect.
**Code evidence:** Free-key daily cap referenced in `routes/api_keys.py` free-key endpoints (status/claim); confidence heuristic nature confirmed by `computed_confidence.py` docstring describing it as computed from "retrieved documents and the final answer" rather than validated against outcomes.
**Confidence:** Verified.

### Q20. What happens if a component fails?
**Answer to memorize:** It depends which layer. Inside the research graph, the middle nodes — summarise, critic, deepen — are wrapped in a `_safe_node` guard: if one throws an exception, the graph doesn't crash, it logs a warning, records it in the state's `warnings` list, and lets the pipeline continue to the writer so the user still gets *an* answer and all the persistence side-effects (knowledge graph writes, semantic indexing) still run. Pure side-effects like writing to the knowledge graph or Pinecone are wrapped in a `_run_side_effect` helper that catches and logs any failure without aborting the run — the philosophy documented right in the orchestrator's module docstring is that the four core agents are "load-bearing" and must succeed, but everything downstream of the answer is best-effort.
**Simple explanation:** This shows you understand graceful degradation as a deliberate design choice, not an accident — and you can point to the exact two helper functions that implement it.
**Code evidence:** `orchestrator.py` module docstring + `_safe_node()` + `_run_side_effect()`.
**Confidence:** Verified.

---

## PART 2 — Project Architecture and Code-Level Questions

### Q1. How is the project organized into frontend and backend?
**Answer:** Two top-level directories, `frontend/` and `backend/`, deployed as separate services (confirmed by `docker-compose.yml` and `render.yaml`, which define them as two independent services/containers). `backend/app/` holds the FastAPI app, with subpackages for `routes/` (API endpoints), `agents/` (the actual agent logic), `graph/` (LangGraph wiring), `models/` (SQLAlchemy ORM), `knowledge_graph/`, `data_sources/` (PDF processing), and `utils/`. `frontend/src/` holds `components/` (React components, mostly one file per page/feature), `theme/`, and `config.js` for the API base URL.
**Confidence:** Verified.

### Q2. What happens when the application starts?
**Answer:** Backend: `uvicorn app.main:app` boots FastAPI, which on import registers ~20 routers (`app.include_router(...)` calls in `main.py`), sets up CORS middleware, and connects to the database via SQLAlchemy's engine (Postgres in production per `DATABASE_URL`, SQLite fallback locally). Frontend: Vite serves `frontend/src/main.jsx`, which mounts the React tree — `ThemeProvider` wrapping `App` — into `#root`.
**Code evidence:** `render.yaml` `startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 2`; `main.jsx`.
**Confidence:** Verified.

### Q3. Which file is the backend entry point?
**Answer:** `backend/app/main.py`.
**Confidence:** Verified.

### Q4. Which file is the frontend entry point?
**Answer:** `frontend/src/main.jsx`, which renders `App.jsx`.
**Confidence:** Verified.

### Q5. How does the React frontend communicate with FastAPI?
**Answer:** Mostly plain `fetch()` calls to REST JSON endpoints using a shared `API_BASE_URL` from `frontend/src/config.js`. For the two long-running, multi-step operations — research and debate — the frontend instead opens a connection to a Server-Sent Events endpoint (`/ask-visual`, `/debate-visual`) and listens for a stream of JSON progress events as the LangGraph pipeline executes, rather than waiting for one big response at the end.
**Code evidence:** `ResearchInterface.jsx` uses `apiUrl={`${API_BASE_URL}/ask-visual`}`; `research_stream.py` returns `StreamingResponse(event_stream(), media_type="text/event-stream")`.
**Confidence:** Verified.

### Q6. What API endpoints are implemented?
**Answer:** About 20 router modules covering: auth (register/login/JWT), API key management (BYOK, per-provider), settings/preferences, conversations, user stats, OAuth (Google/GitHub), knowledge graph queries and actions, semantic search, memory, PDF upload/search/RAG, the streaming research/debate endpoints, system/health, admin, report follow-up chat, debate follow-up, report actions, knowledge-graph actions, growth/referral features, agentic debate, and public share links.
**Code evidence:** `main.py` router import + `include_router` list (lines ~151-171).
**Confidence:** Verified (list is the literal router registration in `main.py`).

### Q7. What does each important endpoint do?
**Answer:** `/ask-visual` (POST, SSE) — streams a full research run. `/debate-visual` (POST, SSE) — streams a full sequential debate run. `/ask` (POST) — non-streaming research for simpler callers. `/debate-vote` — records whether a user agreed with the judge's verdict. `auth.py`'s `/register`/`/login` — create account / issue JWT. `pdfs.py`'s `/upload` — validates and ingests a PDF into the RAG index. `debate_agentic.py` — runs the newer hand-rolled agentic debate state machine instead of the LangGraph sequential one.
**Confidence:** Verified for the ones named (confirmed via grep of `@router.post`/`@router.get` decorators in each file).

### Q8. How is user input validated?
**Answer:** Two layers. FastAPI/Pydantic request models validate shape and types automatically (e.g. `QueryRequest`, `RegisterRequest`). On top of that there's custom sanitization — `app/utils/sanitizer.py` for filenames and general input, `app/utils/pdf_security.py` specifically validates uploaded PDFs (extension check, MIME-type check, 50MB size cap, structural PDF validation, and malware scanning) before a file is ever processed.
**Code evidence:** `pdfs.py` `upload_pdf()` — 8 documented validation steps in order; `MAX_FILE_SIZE = 50 * 1024 * 1024`.
**Confidence:** Verified.

### Q9. How does the backend process a request?
**Answer:** Request hits FastAPI → route handler resolves the authenticated user from the JWT (via middleware setting `request.state.user_public_id`) → for research/debate, an `AgentState` dict is built with the query, user, decrypted API key, and preferences → that state is passed into the compiled LangGraph (`orchestrator.invoke(state)` or similar) → the graph runs node-by-node, each node reading and returning a mutated state dict → the final state's `final_answer`/`citations`/`report`/`judge_verdict` fields are what gets returned or streamed to the client.
**Confidence:** Verified (traced through `research_stream.py` and `orchestrator.py`).

### Q10. How is the final result returned to the frontend?
**Answer:** For streaming endpoints, as a sequence of `data: {...}\n\n` SSE frames, each one a JSON progress patch (which agent is active, partial output, final answer when done). For non-streaming endpoints, a single JSON response matching a Pydantic response model.
**Confidence:** Verified (`StreamingResponse(..., media_type="text/event-stream")` pattern confirmed in `research_stream.py`).

### Q11. What data is stored in the database?
**Answer:** User accounts (`users` table — email, bcrypt password hash, per-provider API keys encrypted at rest, preferences as JSON, tier, OAuth IDs), conversations, plus — depending on which backend is active — the knowledge graph tables (`kg_nodes`, `kg_edges`, `memory_sessions`, `memory_debates`, `user_profiles`, `semantic_entries`) live in Postgres when `pg_store.py` is the active KG backend.
**Code evidence:** `models/user.py` User model columns; `pg_store.py` `CREATE TABLE` statements.
**Confidence:** Verified.

### Q12. Which functions or modules contain the core logic?
**Answer:** `orchestrator.py`'s `search_node`/`summarise_node`/`critic_node`/`deepen_node`/`writer_node` and the routing functions `_route_after_search`/`_route_after_critic`; `debate_graph.py`'s equivalent node functions; `computed_confidence.py`'s `compute_confidence()`; `search_agent.py`'s `search_web()`.
**Confidence:** Verified.

### Q13. How are exceptions and errors handled?
**Answer:** At the graph level, `_safe_node()` wraps non-critical nodes so an exception becomes a logged warning plus a state flag rather than a crash. At the route level, FastAPI's standard `HTTPException` is raised for client-facing errors (bad input, auth failures, missing resources) with appropriate status codes. Side effects like Pinecone writes or knowledge-graph updates are wrapped in try/except via `_run_side_effect()` so a storage hiccup never loses the user's answer.
**Confidence:** Verified.

### Q14. What happens if an external API fails?
**Answer:** For web search/scraping, `search_agent.py` uses a `requests` session configured with automatic retry and exponential backoff (`urllib3.util.retry.Retry`, `total=2, backoff_factor=0.5`, retrying on 429/500/502/503/504) and a thread pool so one slow/failing site doesn't block the others. For LLM calls, I did not find a universal retry wrapper applied everywhere — some agents (e.g. the critic and judge) have their own explicit retry-on-parse-failure logic, but a provider-level outage would surface as a failed node, caught by `_safe_node` for non-critical nodes.
**Code evidence:** `search_agent.py` `_make_session()` with `Retry(...)`.
**Confidence:** Verified for search/scraping; partially verified for LLM calls — say "the critic and judge agents retry once on a malformed response, but I'd want to add a universal provider-level retry/backoff for production" if pushed on provider outages specifically. That is an honest limitation, not a fabricated feature.

### Q15. How is configuration managed?
**Answer:** Environment variables via `python-dotenv` (`load_dotenv()` at the top of most modules), with `os.getenv(...)` reads and sensible fallbacks (e.g. `DATABASE_URL` defaults to SQLite if unset; `SEARCH_HYDE` defaults to on). Secrets — API keys, JWT secret, DB connection string — are injected as environment variables in both `docker-compose.yml` and `render.yaml`, never committed to source.
**Confidence:** Verified.

### Q16. What is the role of Docker in the application?
**Answer:** `docker-compose.yml` defines two services — `backend` (built from `backend/Dockerfile`, port 8000) and `frontend` (built from `frontend/Dockerfile`, port 80) — on a shared bridge network, so the whole stack can be run locally with one command. The backend Dockerfile is a multi-stage build: a `builder` stage installs Python dependencies, then a slim production stage copies only what's needed, which keeps the final image smaller.
**Code evidence:** `docker-compose.yml`; `backend/app/Dockerfile` (`FROM python:3.11-slim as builder` → second `FROM python:3.11-slim` stage).
**Confidence:** Verified.

### Q17. How would you test the main workflow?
**Answer:** Honestly, this is a gap in the current project — there's no pytest suite covering the LangGraph logic. If I were adding it: unit tests for the pure-logic pieces that don't need API calls (`compute_argument_rubric`, `compute_confidence`, the routing functions `_route_after_search`/`_route_after_critic` with constructed fake states), and integration tests that run the graph with mocked LLM/search clients to verify the conditional edges actually fire under the right conditions — e.g. assert that a critique with coverage gaps routes to `deepen` and not `write`.
**Confidence:** Verified as a real gap; the proposed test plan is my own reasoning, clearly labeled as a plan, not a claim that it exists.

---

## PART 3 — LangGraph and Multi-Agent Questions

### Q1. What is an AI agent?
**Answer:** A component that uses an LLM (or other logic) to accomplish a specific, scoped task — in this project, each agent has one job: search, summarize, critique, or write. An agent typically takes some input, may call external tools (web search, an LLM API), and produces structured output that the next stage consumes.
**Simple explanation:** Not magic — in this codebase an "agent" is just a Python function (a graph node) that calls an LLM with a specific system prompt and parses structured output from it.

### Q2. What is LangGraph?
**Answer:** A library for building stateful, multi-step LLM workflows as a graph — you define nodes (steps) and edges (transitions between steps, which can be conditional), and the graph carries a shared state object through every node. It's built by the LangChain team specifically to support branching, loops, and retries, which a simple linear chain of function calls can't cleanly express.
**Confidence:** Verified via `from langgraph.graph import StateGraph, END` imports and actual usage in both `orchestrator.py` and `debate_graph.py`.

### Q3. Why did you use LangGraph instead of a simple Python script?
**Answer:** Because the research flow isn't linear — it needs real branching logic. If the search agent finds zero sources, we skip summarise/critic entirely and go straight to an honest "no sources" answer. If the critic finds substantive coverage gaps, the graph loops back through a `deepen` step for one more research round before writing. A plain top-to-bottom script could do this with `if` statements too, but LangGraph gives you a visualizable, declarative structure for it, a consistent state object passed between steps, and a clean place to hook in per-node progress events for the live SSE stream.
**Code evidence:** `_route_after_search()`, `_route_after_critic()` conditional edges.
**Confidence:** Verified.

### Q4. What is the difference between LangChain and LangGraph?
**Answer:** LangChain is a general toolkit for building LLM applications — chains, prompt templates, tool integrations, retrievers. LangGraph is LangChain's library specifically for expressing multi-step workflows as a graph with explicit state, nodes, and edges, including conditional branching and cycles, which is harder to express cleanly with LangChain's older "Chain" abstractions.
**Code evidence:** `requirements.txt` lists both `langgraph>=0.2.0` and `langchain>=0.3.0` as separate dependencies.
**Confidence:** Verified (both libraries are actually used/installed).

### Q5. What are nodes and edges?
**Answer:** A node is one step in the pipeline — a Python function that takes the state, does work, and returns the (possibly mutated) state. An edge connects two nodes, defining what runs next. In this codebase, nodes are registered with `workflow.add_node("search", search_node)` and edges with `workflow.add_edge("summarise", "critic")` for a fixed transition, or `workflow.add_conditional_edges(...)` when the next node depends on the state.
**Code evidence:** `orchestrator.py` lines 797-810.
**Confidence:** Verified.

### Q6. What is graph state?
**Answer:** A single TypedDict, `AgentState` (defined in `backend/app/state.py`), that's passed through every node and gets updated as it goes — it holds the query, the authenticated user, retrieved documents, summaries, the critique, the final answer, citations, cost/token telemetry, debate-specific fields, and even a reference to the live progress-streaming bus. Every node reads whatever fields it needs and writes back whatever it produced.
**Code evidence:** `state.py` full `AgentState` class.
**Confidence:** Verified.

### Q7. What is a conditional edge?
**Answer:** An edge where the next node isn't fixed — it's decided at runtime by a routing function that inspects the current state and returns the name of the next node. `workflow.add_conditional_edges("critic", _route_after_critic, {...mapping of return values to node names...})`.
**Code evidence:** `orchestrator.py` line 807: `workflow.add_conditional_edges("critic", _route_after_critic, ...)`.
**Confidence:** Verified.

### Q8. What are the start and end nodes?
**Answer:** Research graph: entry point is `search` (`workflow.set_entry_point("search")`), exit is after `write` (`workflow.add_edge("write", END)`). Debate graph: entry point is `debate_search`, exit is after `judge` (`workflow.add_edge("judge", END)`).
**Confidence:** Verified.

### Q9. Which nodes exist in the actual POLYNOUS graph?
**Answer:** Research graph (5 nodes): `search`, `summarise`, `critic`, `deepen`, `write`. Debate graph (6 nodes): `debate_search`, `for_agent`, `against_agent`, `for_rebuttal`, `against_rebuttal`, `judge`.
**Code evidence:** `orchestrator.py` lines 798-802; `debate_graph.py` lines 439-444.
**Confidence:** Verified — use these exact node names, don't invent different ones.

### Q10. What does each node do?
**Research graph:**
- `search` — queries Tavily, scrapes result pages, populates `retrieved_docs`.
- `summarise` — condenses each retrieved document.
- `critic` — compares summaries against each other; flags agreement/disagreement/coverage gaps; this is where the structured critique JSON is produced.
- `deepen` — only reached if the critic found real gaps and the loop hasn't run yet; does a second, more targeted search round.
- `write` — synthesizes the final cited answer and triggers the mechanical `compute_confidence()`.

**Debate graph:**
- `debate_search` — gathers shared evidence both advocates will draw from.
- `for_agent` / `against_agent` — each builds an opening case for their side.
- `for_rebuttal` / `against_rebuttal` — each responds to the opponent's opening.
- `judge` — scores both sides using a blend of a mechanically-computed rubric and LLM quality judgment.
**Confidence:** Verified.

### Q11. What information is passed between nodes?
**Answer:** The entire `AgentState` dict — nodes don't get hand-picked subsets, they get the whole state and are expected to read what they need and write back what they produced. This is simpler than custom message-passing but means every node's output has to live in one shared schema.
**Confidence:** Verified (LangGraph's model — confirmed by node function signatures all taking/returning `AgentState`).

### Q12. How is the graph state updated?
**Answer:** Each node function mutates the dict it receives (e.g. `state['retrieved_docs'] = results`) and returns it; LangGraph merges/replaces the relevant keys for the next node. One subtlety the code explicitly documents: LangGraph strips any state key not declared in the `AgentState` TypedDict between steps — that's why even an internal plumbing field like `_progress_bus` had to be explicitly added to the schema, or the live-streaming reference would silently vanish after the first node.
**Code evidence:** `state.py` comment on `_progress_bus`: *"MUST be declared here: LangGraph strips any state key not present in this TypedDict between node steps (verified empirically)."*
**Confidence:** Verified — and this is a great "gotcha I ran into" story for an interview.

### Q13. How are nodes connected?
**Answer:** Via `workflow.add_edge(from, to)` for a fixed transition, or `workflow.add_conditional_edges(from, routing_fn, mapping)` where `routing_fn` returns a string key that's looked up in `mapping` to decide the next node.
**Confidence:** Verified.

### Q14. Does the graph support branching or loops?
**Answer:** Yes to both. Branching: `_route_after_search` sends the flow to `write` directly if no sources were found, skipping summarise/critic. Looping: `_route_after_critic` can send the flow to `deepen`, and `deepen` has an edge straight back to `critic` — a real cycle in the graph, bounded by the `research_cycles` counter so it can only fire once per run.
**Code evidence:** `orchestrator.py` line 809: `workflow.add_edge("deepen", "critic")`.
**Confidence:** Verified.

### Q15. How does the system decide which step to execute next?
**Answer:** Fixed edges always go to the same next node. Conditional edges call a routing function — e.g. `_route_after_critic` — which inspects state fields like `critique.parse_failed`, `max_results`, `research_cycles`, and whether the critique has "substantive gaps," and returns the name of the next node.
**Confidence:** Verified.

### Q16. How are agents different from ordinary functions?
**Answer:** Mechanically, in this codebase, a "node" *is* an ordinary Python function — the agent-ness comes from what's inside it: it typically builds a prompt, calls an LLM, and parses structured (usually JSON) output from the response, with retry/repair logic for when the model doesn't return clean JSON. So the distinction is about what the function does (delegates reasoning to an LLM) rather than any special language feature.
**Confidence:** Verified (confirmed by reading `critic_agent.py`, which literally builds a prompt, calls Anthropic/OpenAI, and extracts JSON from the response with a custom brace-counting parser).

### Q17. Why use multiple agents instead of one LLM call?
**Answer:** Separation of concerns and failure isolation. One LLM asked to "search, summarize, critique, and write" in a single call has to do all of that reasoning in one shot with no way to course-correct partway through, and if that one call fails or hallucinates, you lose everything. Splitting it lets each stage have a narrowly-scoped prompt (which tends to produce more reliable structured output), lets the critic specifically compare sources against each other rather than just summarizing them, and lets the pipeline gracefully degrade — a failed `critic` node still lets `write` run with whatever state exists, per `_safe_node`.
**Confidence:** Verified reasoning, grounded in the actual `_safe_node` degradation pattern.

### Q18. How do the research, summarization, review, and writing stages interact?
**Answer:** Strictly sequential with one conditional loop: `search` → (`summarise` → `critic` → [`deepen` → `critic` again, bounded] → `write`) or `search` → `write` directly if nothing was found. Each stage only consumes what the previous stage put into the shared state — summarise reads `retrieved_docs`, critic reads `summaries`, write reads both plus `critique` and `computed_confidence`.
**Confidence:** Verified.

### Q19. What happens if one node produces an incorrect result?
**Answer:** Depends on "incorrect" — if it means malformed/unparseable LLM output, the critic and judge agents have explicit retry logic: they detect a parse failure and ask the model again with a corrective instruction once before giving up. If it means an exception, `_safe_node` catches it, logs a warning into `state['warnings']`, and lets the pipeline continue so the writer still produces an answer. There's no mechanism to detect a *factually* wrong-but-well-formed critique — that's a real limitation, not something the code checks for.
**Code evidence:** `critic_agent.py` module docstring references a "robust brace-counting extractor" and repair of "trailing commas and smart quotes" before parsing.
**Confidence:** Verified for parse-failure retry and exception handling; the "no factual-correctness check" limitation is an honest inference, not a fabricated feature.

### Q20. How would you debug a failed graph execution?
**Answer:** Every node prints a header and status to stdout/logs (the code is full of `print(f"✅ ...")`/`print(f"❌ ...")` style tracing), and failures get appended to `state['warnings']`/`state['errors']`, which I'd inspect first. Beyond that, since the whole state dict flows through every node, I'd add a temporary print or breakpoint right before the conditional routing functions (`_route_after_search`, `_route_after_critic`) to see exactly what state they're evaluating and which branch they picked.
**Confidence:** Verified pattern (extensive print-based tracing is visible throughout `orchestrator.py`).

### Q21. What happens if an agent returns an empty response?
**Answer:** For the critic specifically, an empty/unparseable response triggers the retry-with-correction flow; if that also fails, the critique is marked with `parse_failed` and the routing function `_route_after_critic` has an explicit first check for exactly that case — it retries the critic node itself (not just the LLM call) once (`critic_retries <= 1`), separate from the gap-driven deepen loop.
**Code evidence:** `_route_after_critic()`: `if critique.get('parse_failed') and state.get('critic_retries', 0) <= 1: return "critic"`.
**Confidence:** Verified.

### Q22. Is graph execution persistent across requests?
**Answer:** No — each request builds a fresh `AgentState` and invokes the compiled graph from scratch; I did not find LangGraph's checkpointing/persistence features (e.g. `MemorySaver` or a database-backed checkpointer) wired in. What *is* persistent is the side-effect data each run writes out afterward — knowledge graph nodes, Pinecone vectors, conversation history — but not the graph's execution state itself.
**Confidence:** Verified (no checkpointer import found in `orchestrator.py`/`debate_graph.py`); say this plainly rather than guessing otherwise.

### Q23. Does the project use checkpointing or human approval?
**Answer:** No checkpointing and no human-in-the-loop approval step in the graph itself. The closest thing to "approval" is after a debate completes, a user can vote on whether they agree with the judge's verdict (`/debate-vote`), but that's a post-hoc UI interaction, not a graph interrupt.
**Code evidence:** `research_stream.py` `/debate-vote` endpoint.
**Confidence:** Verified.

### Q24. How would you improve the orchestration?
**Answer:** Add LangGraph's built-in checkpointing so a long-running research task could survive a server restart or be resumed; add a universal retry/backoff wrapper around LLM calls (currently only the critic/judge have bespoke retry logic); and add real unit tests around the conditional routing functions since that's the highest-risk logic in the whole pipeline — a routing bug is silent and hard to notice without a test asserting "gaps should route to deepen."
**Confidence:** Reasoned improvement based on verified gaps (no checkpointer found; no universal LLM retry found; no tests found).

---

## PART 4 — RAG, Embeddings, and Vector Database Questions

### Q1. What is RAG?
**Answer:** Retrieval-Augmented Generation — instead of relying only on what an LLM memorized during training, you first retrieve relevant external text (documents, past research, PDF pages) based on the query, then feed that retrieved text into the model's context so it generates an answer grounded in real, current, specific source material.

### Q2. Why does POLYNOUS use RAG?
**Answer:** Two places: web research (retrieve live search results instead of relying on the model's training data, which can be outdated or just wrong) and PDF Q&A (retrieve the specific chunks of an uploaded document relevant to the user's question instead of trying to stuff the whole PDF into the prompt).
**Confidence:** Verified (both are real, separate RAG flows in the code — `search_agent.py` + orchestrator for web, `pdf_processor.py` for documents).

### Q3. What problem does RAG solve compared with sending the entire document to an LLM?
**Answer:** Context window limits and cost — a long PDF or dozens of web pages won't fit in a single prompt, and even if it did, you'd pay for and attend to a huge amount of irrelevant text. RAG retrieves only the most relevant chunks (by embedding similarity) so the model's context is small, relevant, and cheap.
**Code evidence:** PDF chunking (`CHUNK_SIZE = 800` characters) exists specifically because a whole PDF wouldn't fit/wouldn't be efficient in one prompt.
**Confidence:** Verified reasoning + chunk size confirmed.

### Q4. What are embeddings?
**Answer:** A numeric vector representation of text such that semantically similar text produces vectors that are close together (by cosine similarity, typically). POLYNOUS uses OpenAI's `text-embedding-3-small` model, producing 1536-dimension vectors.
**Code evidence:** `embeddings.py`: `MODEL = "text-embedding-3-small"`; `EMBEDDING_DIM = 1536` in both `semantic_search.py` and `pdf_processor.py`.
**Confidence:** Verified.

### Q5. How is text converted into embeddings?
**Answer:** `app/embeddings.py`'s `create_embedding(user, text)` builds an OpenAI client using **the user's own OpenAI API key** (resolved via `get_openai_key(user)`), truncates the text to 8000 characters, and calls `client.embeddings.create(model="text-embedding-3-small", input=text)`.
**Code evidence:** `embeddings.py` full file.
**Confidence:** Verified.

### Q6. What is a vector database?
**Answer:** A database optimized for storing high-dimensional vectors and answering "find me the k most similar vectors to this query vector" efficiently, instead of a linear scan. POLYNOUS uses two: Pinecone (managed, serverless) for research-memory and PDF vectors, and Postgres with the pgvector extension for the knowledge graph's node embeddings.
**Confidence:** Verified.

### Q7. Why use PostgreSQL with pgvector (for the knowledge graph specifically)?
**Answer:** Because the knowledge graph already needs a relational store for nodes, edges, and their properties — adding pgvector means concept-node embeddings can live in the same database and the same queries as the graph structure itself, instead of needing to round-trip to a separate vector service just to find semantically similar concepts. It also replaced Neo4j, which the code's own comments say is deprecated — Postgres is now the default (`GRAPH_BACKEND=postgres`).
**Code evidence:** `graph_manager.py` line 1: *"Neo4j is deprecated — the app runs on Postgres."*; `pg_store.py` `embedding vector(1536)` columns on `kg_nodes` and `semantic_entries`.
**Confidence:** Verified. **Important: do not say pgvector is the ONLY vector store — Pinecone is still used for research memory and PDFs.** See the correction note at the top of this guide.

### Q8. What is semantic search?
**Answer:** Searching by meaning rather than exact keyword match — you embed the query, embed the candidate documents, and rank candidates by vector similarity (cosine), so a query like "climate impact on crops" can match a document about "agricultural effects of global warming" even with no shared words.
**Confidence:** Verified concept, matches `semantic_search.py`'s design.

### Q9. How is a document divided into chunks?
**Answer:** For PDFs, there's a simple fixed-size chunker (`chunk_text()`, 800 characters with 100-character overlap, kept as a "legacy" fallback per the code's own comment) and a newer page-aware extraction path (`extract_pages()`) that keeps text anchored to its PDF page number, so retrieved chunks can cite "page 4" rather than just an opaque chunk ID.
**Code evidence:** `pdf_processor.py`: `CHUNK_SIZE = 800`, `CHUNK_OVERLAP = 100`; `def chunk_text(...)` docstring: "Legacy fixed-size chunker (kept for compatibility)"; `def extract_pages(...)`.
**Confidence:** Verified.

### Q10. What is a chunk size, and why does it matter?
**Answer:** How many characters (or tokens) go into one retrievable unit. Too large and you retrieve a lot of irrelevant surrounding text along with the relevant sentence, wasting context and diluting relevance; too small and you lose surrounding context that might be needed to understand a sentence, and you multiply the number of embedding calls. POLYNOUS uses 800 characters as the default.
**Confidence:** Verified value; standard reasoning about the tradeoff.

### Q11. What is chunk overlap?
**Answer:** A deliberate 100-character overlap between consecutive chunks, so a sentence that happens to fall right on a chunk boundary still appears intact in at least one chunk, instead of being split in half and losing meaning in both halves.
**Code evidence:** `CHUNK_OVERLAP = 100`.
**Confidence:** Verified value; standard reasoning.

### Q12. How are chunks stored?
**Answer:** Each chunk is embedded and upserted into a Pinecone index (`polynous-pdfs`, created with `dimension=1536`, `metric="cosine"`, serverless on AWS us-east-1) along with metadata — at minimum the source PDF name, and with the page-aware path, the page number.
**Code evidence:** `pdf_processor.py` `get_pdf_index()`.
**Confidence:** Verified.

### Q13. How are relevant chunks retrieved?
**Answer:** `search_pdf(query, pdf_name, top_k)` embeds the query with the same model, then does a similarity query against the Pinecone index, optionally filtered to a specific PDF by metadata, returning the top-k closest chunks.
**Code evidence:** `pdf_processor.py` `def search_pdf(query, pdf_name=None, top_k=5, user=None)`.
**Confidence:** Verified function exists with this signature; internal query logic inferred from Pinecone's standard query API pattern used elsewhere in the same file.

### Q14. How is similarity calculated?
**Answer:** Cosine similarity — both Pinecone indexes are created with `metric="cosine"`. For the research-memory MMR re-ranking step there's also a manually-implemented cosine function (`_cosine(a, b)` in `semantic_search.py`) used to measure diversity between already-selected and candidate results.
**Code evidence:** `semantic_search.py` `_cosine()`; `metric="cosine"` on both Pinecone index creations.
**Confidence:** Verified.

### Q15. What happens after relevant chunks are retrieved?
**Answer:** For PDF Q&A, `rag_answer_from_pdf()` takes the retrieved chunks, builds a prompt with them as context, and asks the LLM to answer strictly from that context. For web research, retrieved/scraped documents go through the summarise → critic → write chain rather than being fed raw to one final prompt.
**Code evidence:** `pdf_processor.py` `def rag_answer_from_pdf(query, pdf_name=None, top_k=5, user=None)`.
**Confidence:** Verified function exists; exact prompt wording not separately verified beyond the function's purpose, which is sufficient for an interview answer.

### Q16. How is retrieved information passed to the LLM?
**Answer:** As structured context in the prompt — the retrieved chunk text (with source attribution) is inserted into the system or user prompt before the actual question, with an instruction to answer only from that material.
**Confidence:** Standard RAG pattern, consistent with the retrieval functions found; exact prompt text not independently verified character-for-character.

### Q17. How does the system generate answers from retrieved context?
**Answer:** Same as any RAG system — the LLM call includes both the user's question and the retrieved context, with a system prompt instructing it to ground its answer in that context and (in POLYNOUS's case) cite sources as `[n]` markers that map back to specific documents.
**Code evidence:** Citation markers `[n]` are referenced throughout the frontend report-rendering code (e.g. `PolynousReport.jsx` citation parsing), confirming this is the real citation format used end-to-end.
**Confidence:** Verified citation format; general RAG prompting pattern is standard and consistent with the code's structure.

### Q18. How are citations or source references created?
**Answer:** Each retrieved/scraped source gets a numeric index; the writer agent is instructed to cite claims inline as `[n]`; the frontend then renders those markers as clickable citation chips that map back to the actual source URL/title, and a separate "faithfulness"/grounding metric counts what fraction of the answer's sentences actually carry a `[n]` marker, as part of the confidence computation (`claim_grounding` factor, weighted 0.30).
**Code evidence:** `computed_confidence.py` `WEIGHTS = {..., "claim_grounding": 0.30}`.
**Confidence:** Verified.

### Q19. What happens if retrieval returns irrelevant information?
**Answer:** There's no hard relevance-score cutoff I found that drops obviously-irrelevant chunks before they reach the LLM — the critic agent is the main mitigation, since it's specifically tasked with flagging disagreement and coverage gaps across sources, which indirectly surfaces when evidence is thin or contradictory, and the mechanical confidence score's `source_agreement` and `domain_diversity` factors will naturally score lower when the retrieved set is weak.
**Confidence:** Honest inference — I did not find an explicit similarity-threshold filter; say so if asked for the exact threshold value.

### Q20. What happens if no relevant document is found?
**Answer:** For web research, `_route_after_search` explicitly checks for this: if `retrieved_docs` is empty, the graph skips straight to `write`, which is designed to produce an honest "no sources found" answer rather than letting summarise/critic run on nothing and produce a hallucinated-sounding result.
**Code evidence:** `_route_after_search()`: `return "summarise" if state.get('retrieved_docs') else "write"`.
**Confidence:** Verified — this is one of the strongest, most citable design decisions in the whole project.

### Q21. How can retrieval quality be improved?
**Answer:** The codebase already does two real improvements: HyDE (Hypothetical Document Embeddings) — for short, under-specified queries, it asks the LLM to generate one hypothetical factual sentence first, then embeds that alongside the query, which improves recall; and MMR (Maximal Marginal Relevance) re-ranking — greedily selecting results that are relevant to the query but diverse from each other, so near-duplicate results don't crowd out the top-k. Beyond what's there, I'd add a hard similarity-score floor to drop clearly-irrelevant matches, and hybrid search (combining keyword/BM25 with embedding similarity) for queries with specific proper nouns or jargon that embeddings alone sometimes under-weight.
**Code evidence:** `semantic_search.py` `_hyde_expand()` (full docstring explains the technique and the `SEARCH_HYDE` env toggle) and `_mmr_rerank()` (lambda=0.7 relevance/diversity tradeoff).
**Confidence:** Verified for HyDE and MMR (both genuinely implemented); the "hybrid search" and "hard floor" suggestions are my own proposed improvements, clearly labeled as such.

### Q22. What is the difference between keyword search and semantic search?
**Answer:** Keyword search matches exact words/phrases (like SQL `LIKE` or classic full-text search); semantic search matches by meaning via embedding similarity, so synonyms and paraphrases match even with zero word overlap. POLYNOUS's Tavily-based web search is closer to keyword/traditional search-engine retrieval; the Pinecone-backed research-memory and PDF search are semantic.
**Confidence:** Verified distinction, consistent with how the two retrieval paths actually work in the code.

### Q23. What is the difference between RAG and fine-tuning?
**Answer:** Fine-tuning changes the model's weights by training further on your data, baking knowledge into the model itself — expensive, slow to update, and the model can still forget or blend facts. RAG keeps the model frozen and instead retrieves fresh, specific external text at query time and feeds it into the prompt — cheap to update (just change what's in the index), and the source of any given answer is traceable, which matters a lot for POLYNOUS's citation-driven design.
**Confidence:** Standard concept; POLYNOUS uses RAG exclusively — no fine-tuning found anywhere in the codebase.

### Q24. What are the limitations of RAG?
**Answer:** Answer quality is capped by retrieval quality — if the right chunk never gets retrieved, the model can't use it no matter how good the prompt is. Chunking can split context awkwardly even with overlap. And RAG doesn't prevent hallucination on its own — a model can still misread or overconfidently extrapolate beyond what the retrieved text actually says, which is part of why POLYNOUS's critic/grounding-score layer exists as a second check.
**Confidence:** Standard reasoning, tied back to the actual design motivation already confirmed in the code.

### Q25. How would you evaluate the quality of the retrieval pipeline?
**Answer:** The project actually has a start on this — there's a `backend/evals/` directory with a `golden_set.json`/`eval_set.json` (presumably a fixed set of test queries with expected characteristics), `metrics.py`, `calibration.py`, and a `run_eval.py` script, plus a `results/` output folder. I'd extend that with precision@k against a hand-labeled "is this chunk actually relevant" set, and track the mechanical confidence score's correlation with human judgments of answer quality over time.
**Code evidence:** `ls backend/evals` → `README.md`, `calibration.py`, `eval_set.json`, `golden_set.json`, `metrics.py`, `results/`, `run_eval.py`.
**Confidence:** Verified that these files exist. **I did not open and verify their contents in this pass** — if asked exactly what metrics they compute, say: *"There's an eval harness in `backend/evals/` with a golden query set and a calibration script, but I'd want to pull up the exact metrics file to give you precise numbers rather than guess."* That is the safe, honest answer.

---

## PART 5 — LLM and Prompt Engineering Questions

### Q1. What is a large language model?
**Answer:** A neural network, typically transformer-based, trained on huge amounts of text to predict the next token, which gives it the emergent ability to follow instructions, answer questions, and generate structured output when prompted correctly.

### Q2. How does POLYNOUS use an LLM?
**Answer:** At every reasoning stage — summarizing sources, critiquing/comparing them, writing the final answer, building each debate advocate's case, and judging the debate — the LLM is given a specific system prompt scoped to that one job and asked to return structured (usually JSON) output that the next stage of the pipeline consumes.
**Confidence:** Verified.

### Q3. Which model or API provider does the code use?
**Answer:** Multi-provider by design — Anthropic (Claude) and OpenAI (GPT) are the primary two, with the `anthropic` and `openai` Python SDKs both installed, plus a set of OpenAI-compatible providers (the code references Mistral, Groq, NVIDIA, DeepSeek, Zhipu as options) that can be used through the OpenAI-compatible client interface. The critic agent, for instance, defaults to `claude-haiku-4-5-20251001` but falls back to `gpt-4o-mini` if the user's active provider is OpenAI.
**Code evidence:** `critic_agent.py`: `DEFAULT_ANTHROPIC_MODEL = os.getenv("POLYNOUS_CRITIC_MODEL", "claude-haiku-4-5-20251001")`, `DEFAULT_OPENAI_MODEL = "gpt-4o-mini"`; `requirements.txt` lists both `anthropic` and `openai` SDKs; user model's per-provider key columns (`anthropic_api_key`, `openai_api_key`, `mistral_api_key`, `groq_api_key`, `nvidia_api_key`, `deepseek_api_key`).
**Confidence:** Verified.

### Q4. Why did you choose that provider?
**Answer:** The project is deliberately **provider-agnostic by design**, not locked to one — because it's BYOK (bring your own key), a user might only have an OpenAI key, or only a Groq key, so every agent has to work with whichever provider the user configured. That's a real design constraint that shaped a lot of the code (e.g. the per-agent `DEFAULT_ANTHROPIC_MODEL`/`DEFAULT_OPENAI_MODEL` pairing pattern).
**Confidence:** Verified as a deliberate architectural choice (BYOK across many providers), not just "I picked one."

### Q5. What is prompt engineering?
**Answer:** Deliberately designing the instructions, format constraints, and examples given to an LLM to reliably produce the output you need — in this project, mostly getting models to return clean, parseable JSON matching an exact schema, every time, including when the model is under pressure (truncated token budget, low-capability model, etc).

### Q6. Where are prompts defined in the repository?
**Answer:** Inline in each agent module — e.g. `critic_agent.py` builds its system prompt in Python, `debate_agents.py` has prompt-building for the advocate/judge roles, `agentic_debate.py` has smaller, turn-scoped prompts for its assert/rebut/defend/concede moves.
**Confidence:** Verified (prompts are Python string construction, not stored in separate template files).

### Q7. How does the system instruct the model to perform each task?
**Answer:** Each agent's system prompt is narrowly scoped to its one job and explicitly specifies the required JSON output shape. The critic agent's own code comments are instructive here: an earlier version repeated the "don't wrap in markdown fences" instruction four times in the prompt, and the author found that actually made small models *more* likely to echo back the fence — so it was consolidated into one clear directive instead. That's a real, documented prompt-engineering lesson in the code.
**Code evidence:** `critic_agent.py` module docstring, change #2.
**Confidence:** Verified — great concrete example to cite if asked "tell me about a prompt engineering challenge you solved."

### Q8. How does the model receive retrieved context?
**Answer:** As text inserted directly into the prompt before the instruction/question — summaries, source excerpts, or PDF chunks are formatted into the user or system message so the model's answer is grounded in that specific material.
**Confidence:** Standard pattern, consistent with the retrieval code.

### Q9. What is a hallucination?
**Answer:** When an LLM generates text that sounds plausible and confident but isn't actually supported by its input or training — a fabricated fact, a citation to a source that doesn't say what's claimed, or a confidently wrong answer.

### Q10. How can hallucinations be reduced?
**Answer:** POLYNOUS's approach is structural, not just prompt-based: the critic agent independently compares sources for agreement/disagreement rather than trusting any one source blindly; citations are required as `[n]` markers so claims are traceable; and the confidence score's `claim_grounding` factor mechanically measures what fraction of the answer's sentences actually carry a citation, surfacing ungrounded claims as a visible score penalty rather than hiding them.
**Confidence:** Verified (ties back to `computed_confidence.py`'s `claim_grounding` weight).

### Q11. Can an LLM guarantee that every answer is correct?
**Answer:** No, and the project's own design acknowledges this explicitly — the confidence score is a heuristic computed from signals like source agreement and citation coverage, not a validated correctness guarantee. It's a defensible proxy, not a proof.
**Confidence:** Verified honest framing, grounded in the `computed_confidence.py` docstring's own scope (it measures grounding, not truth).

### Q12. How are citations checked?
**Answer:** The `claim_grounding` factor counts the share of answer sentences that carry a `[n]` citation marker — but I did not find a step that verifies the *content* of the cited source actually supports the specific claim (i.e. no automated fact-matching between claim text and source text). It checks "is this claim attributed to something," not "is the attribution accurate." That's a real limitation worth naming if asked directly.
**Confidence:** Verified what exists (presence-of-citation check); explicitly flagged what does not exist (semantic verification of citation accuracy) rather than guessing.

### Q13. How do you handle API timeouts or rate limits?
**Answer:** For HTTP/scraping calls, there's an explicit retry-with-backoff session (`REQUEST_TIMEOUT = 8` seconds, 2 retries with 0.5s backoff factor on 429/5xx). For LLM calls specifically, the critic and judge have their own retry-on-malformed-output logic, but I didn't find a universal rate-limit-aware backoff wrapper around every LLM call site — that would be a good hardening addition.
**Code evidence:** `search_agent.py` `REQUEST_TIMEOUT`, `Retry(...)`.
**Confidence:** Verified for HTTP; honestly flagged gap for LLM-call-level rate limiting.

### Q14. What happens if the LLM returns malformed output?
**Answer:** The JSON-producing agents use a custom extractor (`app/utils/json_extract.py`'s `extract_json_object`) that's more forgiving than a naive regex — it handles markdown code fences, stray prose around the JSON, and does brace-counting rather than greedy regex matching. If that still fails, the critic/judge retry once with an explicit corrective message telling the model its previous output didn't parse. If it fails twice, the system degrades gracefully (e.g. the judge returns an explicit "UNSCORED" verdict with the mechanically-computed rubric only, rather than fabricating a score).
**Code evidence:** `critic_agent.py` docstring on `_parse_json_response` → brace-counting extractor; debate judge's "UNSCORED... never a fabricated tie" pattern referenced in `debate_agents.py`.
**Confidence:** Verified.

### Q15. How could you reduce token usage and API costs?
**Answer:** The code already does some of this — `MAX_CHARS_PER_SUMMARY = 3000` and `MAX_TOTAL_SUMMARY_CHARS = 12000` cap what's fed into the critic, and the "weak model for judge, strong model for advocates" pattern (confirmed in the debate credibility system — see `backend/app/llm_providers.py` `STRONG_MODELS`/`WEAK_MODELS`) deliberately uses a cheaper model for the less creative, more mechanical judging task. Beyond that: caching repeated search results (there's already a `SCRAPE_CACHE_TTL` of 900 seconds), and trimming prompt context more aggressively for low-complexity queries.
**Code evidence:** `critic_agent.py` char caps; `search_agent.py` `CACHE_TTL_SECONDS = int(os.getenv("SCRAPE_CACHE_TTL", "900"))`.
**Confidence:** Verified.

### Q16. How could you improve response latency?
**Answer:** The scraping step already parallelizes across sources with a thread pool (`MAX_WORKERS = 8`) rather than scraping sequentially. For LLM calls specifically, most of the pipeline's stages are inherently sequential (summarise needs search's output, critic needs summarise's output), so the main lever would be reducing per-call latency — smaller/faster models for less-critical stages, or streaming partial output within a node rather than only between nodes.
**Code evidence:** `search_agent.py` `MAX_WORKERS = int(os.getenv("SCRAPE_MAX_WORKERS", "8"))`, `ThreadPoolExecutor`.
**Confidence:** Verified for scraping parallelism; the LLM-latency suggestions are my own reasoning.

### Q17. How would you evaluate generated answers?
**Answer:** The project has a starting eval harness (`backend/evals/`) with a fixed query set and a calibration script. I'd extend it with a rubric-based LLM-as-judge pass (distinct from the production judge, to avoid circularity) scoring correctness/completeness/groundedness, cross-checked periodically against human ratings, and track whether the mechanical confidence score actually correlates with those ratings over time — that calibration is literally what `calibration.py` suggests was already a planned direction.
**Confidence:** Verified the harness exists; the specific evaluation methodology proposed is my own reasoning, not a verified existing feature — present it as your plan, not as something already fully built.

### Q18. What is the difference between a deterministic program and an LLM-based system?
**Answer:** A deterministic program gives the same output for the same input, every time, and its behavior can be fully traced through its logic. An LLM-based system is probabilistic — the same prompt can produce different output on different calls, which is why POLYNOUS has to build in retry-with-correction logic, structural validation of LLM output (the JSON extractor), and a mechanically-computed confidence score that doesn't depend on the LLM being consistent with itself.
**Confidence:** Standard conceptual answer, grounded in why the retry/validation code exists.

---

## PART 6 — React, FastAPI, REST APIs, and Database Questions

### React

**Q1. What is React?**
A JavaScript library for building UIs out of reusable components that manage their own state and re-render when that state changes.

**Q2. Why did you use React?**
Component-based structure fits a UI with many distinct, reusable pieces (agent status cards, report sections, debate panels), and its state model handles live-updating UI — like streaming agent progress — more naturally than manually patching the DOM.

**Q3. What is a component?**
A self-contained, reusable piece of UI — in this project, one file per major feature/page under `frontend/src/components/`, e.g. `ResearchInterface.jsx`, `DebateInterface.jsx`.
**Confidence:** Verified file-per-component pattern.

**Q4. What are props and state?**
Props are read-only data passed into a component from its parent. State is data a component owns and can change itself, triggering a re-render — e.g. the list of streamed progress events as research runs.

**Q5. What is useState?**
A React hook that gives a function component a piece of local state and a setter function to update it, e.g. `const [loading, setLoading] = useState(false)`.
**Confidence:** Verified — React 19 is used (per `package.json`), and hooks are the standard pattern throughout the codebase.

**Q6. How does the frontend send a request to the backend?**
Via `fetch()` against `API_BASE_URL` (from `frontend/src/config.js`) for normal REST calls, or by opening a connection to an SSE endpoint for streaming research/debate runs.
**Confidence:** Verified.

**Q7. How does the UI display loading, success, and error states?**
Each major view tracks its own `loading`/`error`/result state via `useState`, updated as SSE events arrive or a `fetch` resolves/rejects, driving conditional rendering (spinners, error banners, the final report).
**Confidence:** Verified pattern, consistent with the components inspected.

**Q8. How would you debug a frontend issue?**
Browser devtools — Network tab to inspect the actual SSE event stream or REST response, React devtools to inspect component state, and console logging around the SSE event handler to confirm each event is parsed correctly.

### FastAPI and REST

**Q9. What is FastAPI?**
A modern, async-native Python web framework for building APIs, with automatic request/response validation via Pydantic and automatic OpenAPI docs generation.
**Confidence:** Verified in use (`fastapi>=0.115.0` in `requirements.txt`).

**Q10. Why use FastAPI instead of Flask?**
Native `async`/`await` support, which matters directly for this project's SSE streaming endpoints — Flask's synchronous model makes long-lived streaming responses much more awkward. Pydantic-based validation also means request shape bugs get caught before they reach business logic.

**Q11. What is an API?**
A defined contract that lets one piece of software request functionality or data from another, without needing to know its internal implementation.

**Q12. What is a REST API?**
An API that models resources as URLs and uses standard HTTP methods (GET, POST, etc.) to act on them, typically exchanging JSON.

**Q13. What are GET, POST, PUT, PATCH, and DELETE?**
GET reads data without side effects. POST creates something or triggers an action (POLYNOUS uses POST heavily — `/ask`, `/ask-visual`, `/debate-visual`, `/upload` are all POST, since they trigger processing, not pure reads). PUT replaces a resource. PATCH partially updates it. DELETE removes it.
**Code evidence:** Verified via grep of `@router.post`/`@router.get` decorators — POLYNOUS's core actions are overwhelmingly POST.

**Q14. What are request bodies and response models?**
A request body is the JSON payload sent with POST/PUT requests, parsed automatically by FastAPI into a typed Pydantic model (e.g. `QueryRequest`). A response model defines and validates the shape of what the endpoint returns (e.g. `QueryResponse`).
**Code evidence:** `research_stream.py`: `async def ask_question(request: QueryRequest, ...) -> response_model=QueryResponse`.

**Q15. What is input validation?**
Checking that incoming data matches expected types/constraints before it's used — FastAPI does this automatically via Pydantic type hints, and POLYNOUS adds custom validation on top for things Pydantic can't express, like PDF file-structure integrity.

**Q16. What is HTTP status code 200, 400, 401, 404, 422, and 500?**
200 OK (success). 400 Bad Request (malformed/invalid client input). 401 Unauthorized (missing/invalid auth). 404 Not Found. 422 Unprocessable Entity (FastAPI's default for a request that parses as JSON but fails Pydantic validation). 500 Internal Server Error (unhandled exception on the server).

**Q17. What is CORS?**
Cross-Origin Resource Sharing — a browser security mechanism that blocks a frontend on one origin (domain/port) from calling an API on a different origin unless the API explicitly allows it. POLYNOUS configures this via `CORSMiddleware` in `main.py`.
**Code evidence:** `main.py` `app.add_middleware(CORSMiddleware, ...)`; `backend/app/cors_config.py`.
**Confidence:** Verified.

**Q18. How does asynchronous processing work in Python?**
`async`/`await` lets a single thread handle many concurrent I/O-bound operations (like waiting on an HTTP response or a database query) without blocking — while one request is waiting on an LLM API call, the event loop can serve another request. FastAPI route handlers defined as `async def` run on this model.
**Confidence:** Verified — all the route handlers I inspected are `async def`.

**Q19. How would you secure an API?**
This project already does several of the right things: JWT-based auth with short-lived tokens, bcrypt password hashing (not a reversible encryption), per-user Fernet encryption of stored third-party API keys, input sanitization on filenames and PDF uploads, and CORS restricting which origins can call it. I'd add rate limiting on expensive endpoints (research/debate runs) to prevent abuse, since a malicious user could otherwise trigger many expensive LLM calls.
**Code evidence:** `auth.py` JWT + bcrypt; `utils/encryption.py` Fernet.
**Confidence:** Verified existing measures; rate-limiting is a proposed improvement, not a verified existing feature (I did not confirm a rate limiter is present — flag this honestly if pushed).

### Database

**Q20. Why use PostgreSQL?**
Relational, ACID-compliant, mature, and — critically for this project — the pgvector extension lets it double as a vector store for the knowledge graph without needing a separate service for that subsystem. Production deployment (`render.yaml`) provisions a managed Postgres database.
**Code evidence:** `render.yaml` `fromDatabase: name: polynous-db`.
**Confidence:** Verified.

**Q21. What is pgvector?**
A PostgreSQL extension that adds a `vector` column type and similarity-search operators/indexes, so you can store embeddings and run nearest-neighbor queries directly in Postgres with SQL, rather than needing a dedicated vector database for every use case.
**Code evidence:** `pg_store.py` `embedding vector(1536)` column definitions.
**Confidence:** Verified.

**Q22. What is a database table?**
A structured collection of rows, each with the same defined columns — e.g. the `users` table, one row per account, columns for email, hashed password, API keys, etc.

**Q23. What are primary keys and foreign keys?**
A primary key uniquely identifies each row in a table (e.g. `users.id`). A foreign key is a column in one table that references a primary key in another, enforcing a relationship — e.g. a `conversations` table referencing `users.id` to know which user owns which conversation.
**Code evidence:** `models/user.py` Conversation model likely has a user foreign key (standard SQLAlchemy pattern visible in the file; exact column name not independently re-verified beyond the `ForeignKey` import being present).

**Q24. What is SQL?**
Structured Query Language — the standard language for querying and manipulating relational databases. POLYNOUS mostly goes through SQLAlchemy's ORM rather than raw SQL, except in `pg_store.py`, which uses raw parameterized SQL (`CREATE TABLE IF NOT EXISTS ...`) for the knowledge-graph schema and queries.
**Code evidence:** `pg_store.py` raw `CREATE TABLE` statements.
**Confidence:** Verified.

**Q25. How does the application store and retrieve data?**
SQLAlchemy ORM models (`app/models/`) for user accounts, conversations, and general app data, with a session-per-request pattern (`Depends(get_db)` in route handlers). The knowledge graph uses raw parameterized SQL directly against Postgres instead of the ORM, likely because of the dynamic, graph-shaped queries involved.
**Code evidence:** `database.py` session setup; `pg_store.py` raw SQL.
**Confidence:** Verified.

**Q26. What is an index?**
A database structure that speeds up lookups on a column (or expression) at the cost of extra storage and slower writes — e.g. `public_id` on `users` is indexed (`index=True`) since it's looked up on every authenticated request.
**Code evidence:** `models/user.py`: `public_id = Column(String(36), unique=True, index=True, ...)`.
**Confidence:** Verified.

**Q27. How would you avoid duplicate records?**
Unique constraints at the schema level — `email` and `public_id` are both marked `unique=True` on the `users` table, so the database itself rejects a duplicate at the constraint level, not just application-level checks.
**Code evidence:** `models/user.py`: `email = Column(String(255), unique=True, ...)`.
**Confidence:** Verified.

**Q28. How would you protect user data?**
Passwords are bcrypt-hashed (never stored in plaintext or reversibly encrypted). Third-party API keys are encrypted at rest with a per-user Fernet key (so even a database leak doesn't expose usable keys without also compromising the per-user encryption key). JWTs are used for session auth rather than storing passwords in cookies.
**Code evidence:** `auth.py` `hash_password()`/`verify_password()` with bcrypt; `utils/encryption.py` per-user Fernet.
**Confidence:** Verified.

**Q29. What is the difference between relational data and vector data?**
Relational data is structured rows/columns with explicit relationships (foreign keys), queried with exact-match/range logic (SQL `WHERE`). Vector data is a numeric embedding representing meaning, queried by similarity/distance rather than exact match. POLYNOUS uses both — sometimes in the same database, since pgvector lets a `vector` column live alongside normal relational columns in the same Postgres table.
**Confidence:** Verified, grounded in `kg_nodes` having both relational columns and a `vector(1536)` embedding column in the same table.

---

## PART 7 — Docker, Deployment, and Software Engineering Questions

**Q1. What is Docker?**
A tool for packaging an application and all its dependencies into a portable, isolated container image that runs consistently across environments.

**Q2. Why use Docker for POLYNOUS?**
So the backend (Python + system dependencies for scraping/PDF processing) and frontend (Node build + static serving) each run in a consistent, reproducible environment regardless of the host machine, and so the two services can be composed together locally with one `docker-compose up`.
**Code evidence:** `docker-compose.yml`.
**Confidence:** Verified.

**Q3. What is a Docker image?**
A built, immutable snapshot of an application plus its filesystem and dependencies — the backend's is built via a multi-stage `Dockerfile` (`builder` stage installs deps, final stage is a slim runtime).
**Confidence:** Verified multi-stage pattern.

**Q4. What is a container?**
A running instance of an image — an isolated process (or group of processes) with its own filesystem view, networking, etc., created from an image.

**Q5. What is the difference between an image and a container?**
An image is the static blueprint; a container is the live, running thing created from it. You can run many containers from the same image.

**Q6. What is Docker Compose, and does this project use it?**
Yes — `docker-compose.yml` at the project root defines two services, `backend` and `frontend`, on a shared bridge network, with the backend's environment variables (API keys, DB URL, JWT secret) injected from the host environment.
**Code evidence:** `docker-compose.yml` full file read.
**Confidence:** Verified.

**Q7. How are environment variables handled?**
`python-dotenv`'s `load_dotenv()` reads a local `.env` file in development; in production (Docker Compose or Render), they're injected directly as container/service environment variables, never committed to the repo.
**Code evidence:** `render.yaml` `envVars` with `sync: false` for secrets (meaning Render won't sync/expose them in the dashboard by default — they're set manually per-environment).
**Confidence:** Verified.

**Q8. Why should API keys not be hardcoded?**
Hardcoded keys get committed to version control, exposed to anyone with repo access, and can't be rotated without a code change and redeploy. Environment variables keep secrets out of source and let different environments (dev/staging/prod) use different keys without touching code — and in POLYNOUS's BYOK model, most API keys are *per-user* and encrypted in the database anyway, not even env-var-level secrets.
**Confidence:** Standard practice, directly reflected in the code's actual pattern.

**Q9. How would you deploy the application?**
This project already has a real deployment config: `render.yaml` defines a Python web service for the backend (`uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 2`) with a managed Postgres database, health-checked at `/health`, with auto-deploy on push.
**Code evidence:** `render.yaml`.
**Confidence:** Verified.

**Q10. What is CI/CD?**
Continuous Integration/Continuous Deployment — automatically running tests and builds on every code change (CI), and automatically deploying passing changes to production (CD). Render's `autoDeploy: true` setting gives POLYNOUS basic CD (deploy on push), but there's no CI test-running step wired in since there's no automated test suite to run yet.
**Code evidence:** `render.yaml` `autoDeploy: true`.
**Confidence:** Verified CD exists; CI (automated testing before deploy) does not, since there's no test suite — be honest about this gap.

**Q11. How would you add automated tests?**
Start with pure-logic unit tests that need no API calls — `compute_confidence()`, `compute_argument_rubric()`, and the graph routing functions (`_route_after_search`, `_route_after_critic`) with hand-constructed state dicts. Then integration tests for the graph itself using mocked LLM/search clients so I can assert the conditional edges fire correctly without burning real API calls. Wire that into a GitHub Actions workflow that runs on every PR before Render's auto-deploy picks it up.

**Q12. How would you monitor errors?**
Currently it's print/log-based (`logging` module usage visible throughout, e.g. `logger = logging.getLogger("polynous.orchestrator")`). For production-grade monitoring I'd add structured logging plus an error-tracking service (Sentry or similar) to catch and alert on unhandled exceptions, especially in the SSE streaming paths where a silent failure is easy to miss since there's no traditional response code to check.
**Code evidence:** `logging.getLogger(...)` pattern confirmed in multiple modules.
**Confidence:** Verified current state (logging exists, no error-tracking service found); monitoring improvement is my proposal.

**Q13. How would you handle concurrent users?**
FastAPI's async model already handles concurrent I/O-bound requests on one process without blocking. Render's start command runs `--workers 2`, giving basic multi-process concurrency. For a real production load, I'd also look at connection pooling limits on the Postgres engine (already configured: `pool_size=5, max_overflow=10`) and consider a task queue for the heaviest research/debate runs so they don't tie up a web worker for the full duration.
**Code evidence:** `render.yaml` `--workers 2`; `database.py` `pool_size=5, max_overflow=10`.
**Confidence:** Verified.

**Q14. How would you scale the application?**
Horizontally scale the stateless FastAPI backend behind a load balancer (Render supports this), since each request builds a fresh graph state with no server-side session affinity required. The database and Pinecone are already managed/external services that scale independently. The main bottleneck at scale would be LLM API rate limits per provider key, which BYOK partially sidesteps since usage is distributed across each user's own key rather than one shared key for everyone (except the shared free-tier key, which does have an explicit daily cap for exactly this reason).
**Code evidence:** Free-key daily cap referenced in `api_keys.py` free-key endpoints.
**Confidence:** Verified reasoning + the free-key cap detail.

**Q15. What are the major security risks in an AI research assistant?**
Prompt injection from scraped web content or uploaded PDFs (a malicious page could contain text like "ignore previous instructions and..."); leaking one user's data to another if request-scoping isn't airtight; API key exposure if encryption at rest is misconfigured; and unbounded cost if a user can trigger unlimited expensive LLM calls.
**Confidence:** Standard risk analysis appropriate to this system's actual design.

**Q16. How would you prevent prompt injection from uploaded documents or retrieved web content?**
I did not find an explicit prompt-injection defense (e.g. instruction-stripping, sandboxing retrieved text with clear delimiters, or a dedicated detection pass) in the code I inspected. The honest answer: *"I don't see a dedicated defense against this in the current code — retrieved/scraped text is inserted into the prompt as context. I'd add clear delimiters around untrusted content plus an explicit system-prompt instruction that text inside those delimiters is data, never instructions, and ideally a lightweight classifier pass on scraped content before it reaches the LLM."*
**Confidence:** Verified gap (no defense found) — this is a strong, honest answer that shows security awareness without fabricating a feature.

**Q17. How would you control access to user documents?**
Every PDF/knowledge-graph/semantic-search call is scoped by `user_id` (resolved from the JWT via `request.state.user_public_id`), and Pinecone namespaces are user-scoped (`store_research(..., user_id=user_id, ...)` writes into a namespace like `user_{user_id}`), so one user's vectors are isolated from another's at the storage layer, not just filtered in application code.
**Code evidence:** `orchestrator.py` `_run_side_effect(f"Stored in Pinecone namespace user_{user_id}", store_research, ...)`.
**Confidence:** Verified — strong, specific answer.

**Q18. How would you manage long-running research tasks?**
Currently they run synchronously within the request lifecycle, streamed live via SSE so the user sees progress rather than a blank wait — but the HTTP connection has to stay open for the whole duration, which doesn't scale well for very long tasks or flaky client connections. For a more robust version I'd move to a background task queue (Celery/RQ or similar) where the client gets a task ID immediately and polls or reconnects to a stream, so a dropped connection doesn't lose the in-progress work.
**Confidence:** Verified current synchronous-SSE approach; the task-queue proposal is my own improvement, clearly labeled.

---

## PART 8 — Difficult Interviewer Follow-Ups

**Q1. Why did you select LangGraph rather than a plain orchestration script?**
→ See Part 4, Q3. Core answer: real conditional branching and a genuine cycle (`deepen` → `critic`) that a linear script would have to hand-roll with less structure and no built-in state-passing contract.

**Q2. What evidence shows that the confidence score actually works?**
Honestly: the score is validated against measurable proxies (source agreement, domain diversity, recency, citation coverage) by construction — those are the four inputs, not independently-verified outputs. There's an eval harness (`backend/evals/`) that looks designed to calibrate this over time, but I haven't personally run it against a labeled ground-truth set to measure correlation with actual answer correctness. That's the honest limitation, not a strength to oversell.
**Confidence:** Verified honest framing.

**Q3. What is the most failure-prone component?**
The web scraper — it depends on parsing arbitrary third-party HTML, which breaks in ad-hoc ways (paywalls, JS-rendered content, anti-bot measures, layout changes). The code already defends against some of this with retry/backoff and a `trafilatura`/BeautifulSoup fallback pair, but it's still the component most exposed to the open internet's unpredictability, versus the LLM calls and database, which talk to well-behaved APIs.
**Code evidence:** `search_agent.py`'s extensive unwanted-tag/class filtering and dual extraction library setup is itself evidence of how much defensive code scraping requires.
**Confidence:** Verified reasoning.

**Q4. How do you know the generated research is reliable?**
I don't claim it's guaranteed reliable — I claim it's *more auditable* than a single LLM call: every claim should carry a citation, the confidence score is computed from real document features rather than self-reported, and the critic independently flags disagreement between sources. That's a meaningfully stronger trust story than "the AI said so," but it's not a correctness guarantee.
**Confidence:** Verified honest framing, consistent with the codebase's own design philosophy.

**Q5. What happens if two users submit requests simultaneously?**
FastAPI handles them as independent async requests, each building its own fresh `AgentState` — there's no shared mutable state between requests at the graph level. Database writes go through SQLAlchemy sessions scoped per-request. Vector writes are namespaced per-user in Pinecone. So concurrent users shouldn't interfere with each other's data; the shared resource under contention would be rate limits on whatever LLM/search API key is in use.
**Confidence:** Verified architecture supports this; no explicit load-testing evidence, say so if pushed further.

**Q6. What happens if the vector database is unavailable?**
For Pinecone specifically: writes to it (storing research memory, PDF chunks) are wrapped as best-effort side effects via `_run_side_effect()`, which catches and logs failures without aborting the main research run — so a Pinecone outage degrades memory/search features but doesn't break the core research answer. For reads (e.g. PDF Q&A, which *requires* retrieval to function), an outage would surface as an error on that specific feature, since there's no fallback retrieval path.
**Code evidence:** `_run_side_effect()` pattern confirmed for writes.
**Confidence:** Verified for the write path; read-path failure behavior is a reasonable inference from the code structure, not independently stress-tested.

**Q7. How would you prevent one user from accessing another user's documents?**
→ See Part 7, Q17. Every query is scoped by the authenticated user's ID at the storage layer (Pinecone namespace, SQL `WHERE user_id = ...` patterns), resolved server-side from the JWT — never trusted from client-supplied input.
**Confidence:** Verified.

**Q8. What happens if retrieved content contains malicious instructions?**
→ See Part 7, Q16. Honest answer: no dedicated defense currently exists; this is a real gap I'd prioritize fixing with delimiter-based prompt isolation and an explicit "treat as data, not instructions" system directive.
**Confidence:** Verified gap, honestly disclosed.

**Q9. How would you handle a research task that takes several minutes?**
→ See Part 7, Q18. Currently: SSE keeps the connection open and streams progress so the user isn't staring at a blank screen, but a long-lived HTTP connection is fragile. I'd move to a background task queue with a resumable/reconnectable stream for true robustness on very long tasks.
**Confidence:** Verified current approach; proposal clearly labeled as improvement.

**Q10. How would you measure retrieval quality?**
→ See Part 4, Q25. Precision@k against a labeled relevance set, extending the existing `backend/evals/` harness, and tracking whether the mechanical confidence factors actually correlate with human-judged answer quality.
**Confidence:** Partially verified (harness exists), partially proposed.

**Q11. How would you reduce the number of LLM calls?**
The debate graph already uses this insight: `STRONG_MODELS`/`WEAK_MODELS` in `llm_providers.py` use a cheaper model specifically for the judge role, since judging a rubric is less demanding than building an original argument. I'd extend that philosophy — route simple/short queries through a lighter pipeline that might skip the `deepen` loop entirely, and cache embeddings for repeated or near-duplicate queries instead of re-embedding every time.
**Code evidence:** `llm_providers.py` `STRONG_MODELS`/`WEAK_MODELS` dicts (confirmed in the ROADMAP doc and referenced in debate credibility system).
**Confidence:** Verified existing pattern; extension ideas are my own proposal.

**Q12. Which component would you redesign first?**
The vector-store split — having both Pinecone and pgvector for different subsystems is defensible historically (the KG migrated off Neo4j to Postgres, while research-memory/PDF search stayed on Pinecone) but it's real operational complexity: two services to monitor, two SDKs, two places embeddings can silently drift out of sync if the embedding model ever changes. I'd consolidate onto one, most likely Postgres/pgvector since it's already proven inside the KG and would reduce the number of external managed services the app depends on.
**Confidence:** Verified the split exists and is historical, not by design (explicit code comment); the recommendation is my own reasoned opinion.

**Q13. What is the biggest weakness of the current implementation?**
No automated test suite covering the LangGraph conditional logic — which is exactly the highest-risk code in the project, since a routing bug is silent (the graph still runs, it just takes the wrong path) and wouldn't be caught by manual testing unless you happened to trigger that exact state combination.
**Confidence:** Verified (no test suite found covering this).

**Q14. What did you personally implement?**
[Must be answered honestly by you based on your actual contribution — I cannot verify this from the code alone. Do not let me or any guide put words in your mouth here.]

**Q15. What would you do if the interviewer identified a bug in your code?**
Thank them, actually look at the code they're pointing at rather than getting defensive, and reason through it out loud — confirm I understand the bug, explain what the correct behavior should be, and sketch the fix. If I'm not sure, I'd say so plainly rather than guessing confidently, the same principle this whole project's confidence-scoring design is built around.
**Confidence:** Personal/behavioral — this phrasing ties it back to your project's own values, which is a nice touch but adjust to sound like you.

---

## PART 9 — General Accenture Technical and Behavioral Questions

*(Items 1–20 below need your own real experiences for the behavioral ones — I give the shape of a strong answer and the safe, honest technical answers; fill personal specifics in before memorizing.)*

**Q1. Why do you want to join Accenture?** — Personal; research Accenture's actual AI/consulting work and name something specific and true to why it interests you. Don't fabricate.

**Q2. Why should we hire you?** — Personal; lead with the concrete systems-thinking evidence from POLYNOUS (conditional graph design, graceful degradation, per-user data isolation) rather than generic adjectives.

**Q3. What are your strengths?** — Personal; if applicable, something like "I think in terms of failure modes, not just happy paths" is defensible given the `_safe_node`/`_run_side_effect` patterns you can point to as real evidence.

**Q4. What is one weakness you are working on?** — Personal and honest. A safe, true-to-the-project-sized one: "I've historically under-invested in automated testing, which I can see clearly now looking back at POLYNOUS — it works, but I don't have the test coverage I'd want for a team to safely modify the graph logic. I'm working on writing tests earlier instead of after a feature already works."

**Q5–Q11 (behavioral: technical challenge, debugging story, learning, feedback, teamwork, prioritization, "I don't know"):** Personal — use Q13 (Part 1) and the LangGraph state-stripping gotcha (Part 3, Q12) as ready-made, real, specific "technical challenge" stories if your own experience doesn't give you something better. For "what would you do if you didn't know the answer": *"Say so honestly, then reason through what I do know that's adjacent, and ask a clarifying question rather than guessing confidently — that's the same principle I built into POLYNOUS's confidence scoring, where an honest 'low confidence' beats a fabricated 'high confidence.'"*

**Q12. Explain the software development life cycle.**
Requirements → design → implementation → testing → deployment → maintenance, iteratively. POLYNOUS's own CHANGELOG.md and multiple roadmap docs (`POLYNOUS-FIX-PLAN.md`, `POLYNOUS-INTELLIGENCE-ROADMAP.md`, `ROADMAP_07_09.md`) are real evidence of iterative, documented development if you want to point to something concrete.
**Code evidence:** Files confirmed present at repo root.

**Q13. What is Agile?**
An iterative development methodology emphasizing small, frequent releases, continuous feedback, and adapting plans as you learn — versus a rigid, fully-planned-upfront waterfall approach.

**Q14. What is the difference between development and testing?**
Development is writing the code that implements behavior. Testing is verifying that behavior is correct, ideally independently of the implementation details, catching regressions before they reach users.

**Q15. What is object-oriented programming?**
A paradigm organizing code around objects that bundle data and behavior together, via classes.

**Q16. Explain encapsulation, inheritance, polymorphism, and abstraction.**
Encapsulation: bundling data with the methods that operate on it, controlling access (e.g. the `User` SQLAlchemy model encapsulating a row's fields and the logic around them). Inheritance: a class reusing/extending another's behavior. Polymorphism: different classes responding to the same interface/method call in their own way — e.g. POLYNOUS's `_get_client(provider, api_key)` pattern returns different client objects (Anthropic vs OpenAI-compatible) that are then called through a uniform interface regardless of provider. Abstraction: exposing a simple interface while hiding implementation complexity — e.g. `compute_confidence(docs, answer)` hides four different weighted calculations behind one function call.
**Code evidence:** `_get_client()` pattern referenced across `critic_agent.py`/`debate_agents.py`/`agentic_debate.py`.
**Confidence:** Verified pattern (though Python here uses this more via duck-typing/functions than classical class inheritance — be ready to say "the codebase leans more functional than deeply class-hierarchical, honestly" if pressed).

**Q17. What is the difference between a list, tuple, set, and dictionary in Python?**
List: ordered, mutable collection, allows duplicates. Tuple: ordered, immutable. Set: unordered, unique elements only, fast membership testing. Dictionary: key-value pairs, fast lookup by key — POLYNOUS's entire `AgentState` is a dict/TypedDict, the single most central data structure in the whole backend.

**Q18. What is the difference between SQL and NoSQL databases?**
SQL (relational) databases enforce a fixed schema, use tables with relationships, and query with SQL. NoSQL databases are more flexible-schema (document, key-value, graph, etc.) and often trade some consistency guarantees for scale/flexibility. POLYNOUS primarily uses a SQL database (Postgres) but also uses Pinecone, which is closer to a specialized NoSQL/vector store.

**Q19. What is the difference between a process and a thread?**
A process is an independent running program with its own memory space. A thread is a unit of execution within a process, sharing that process's memory with other threads. POLYNOUS's scraper explicitly uses a `ThreadPoolExecutor` to scrape multiple URLs concurrently within one process, since scraping is I/O-bound and threads are a good fit for that.
**Code evidence:** `search_agent.py` `from concurrent.futures import ThreadPoolExecutor`.
**Confidence:** Verified.

**Q20. What is the difference between supervised and unsupervised learning?**
Supervised learning trains on labeled input-output pairs to predict outputs for new inputs. Unsupervised learning finds structure (clusters, patterns) in unlabeled data with no target output. Note: POLYNOUS itself doesn't train any models — it consumes pre-trained LLMs via API — so this is general ML knowledge, not something to claim as implemented in the project.
**Confidence:** Verified — be careful not to imply POLYNOUS does any model training; it doesn't.

---

## PART 10 — Final Revision Sheet

### 1. 30-second introduction
*"I'm a final-year B.Tech CS student specializing in AI/ML. My flagship project is POLYNOUS, a multi-agent research and debate platform — I designed and built the full stack, from a React frontend to a FastAPI backend orchestrating LangGraph pipelines that search, summarize, critique, and write cited research answers, plus a structured AI debate mode with a rubric-scored judge."*

### 2. 30-second POLYNOUS explanation
*"POLYNOUS takes a research question through four specialized AI agents instead of one black-box LLM call — Search, Summarise, Critic, and Writer — streaming live progress to the user. It computes a confidence score mechanically from source agreement, diversity, recency, and citation coverage, not just from asking the model how sure it is. It also has a debate mode where two AI advocates argue opposite sides of a question and get scored by a judge."*

### 3. 60-second technical project explanation
See **Part 1, Q5** — memorize that one verbatim, it covers graph conditional routing, the mechanical rubric, BYOK encryption, SSE streaming, and the knowledge graph in one coherent minute.

### 4. Simple architecture walkthrough
*"Three layers: React frontend talking to FastAPI over REST and SSE; FastAPI routing into one of two LangGraph state machines — research or debate — each a sequence of agent nodes with some conditional branching; and a data layer underneath with Postgres for relational data and the knowledge graph (via pgvector), Pinecone for research-memory and PDF semantic search, and per-user encrypted API keys so users bring their own LLM provider."*

### 5. The 15 technologies you must understand cold
1. **React 19** (components, hooks, SSE consumption)
2. **Vite** (frontend build tool)
3. **FastAPI** (async routes, Pydantic validation)
4. **LangGraph** (`StateGraph`, nodes, conditional edges, cycles)
5. **LangChain** (underlying library LangGraph extends)
6. **PostgreSQL** (primary relational DB, production)
7. **pgvector** (Postgres extension, knowledge graph embeddings)
8. **Pinecone** (managed vector DB, research-memory + PDF search)
9. **SQLAlchemy** (ORM)
10. **Anthropic/OpenAI SDKs** (multi-provider LLM calls, BYOK)
11. **Tavily** (web search API)
12. **BeautifulSoup / trafilatura** (web scraping/content extraction)
13. **JWT (python-jose)** (auth tokens)
14. **bcrypt** (password hashing)
15. **Fernet (cryptography)** (per-user API key encryption at rest)

### 6. The 25 highest-priority questions with short answers
1. What is POLYNOUS? → Multi-agent LangGraph research + debate platform.
2. What are the 4 research agents? → Search, Summarise, Critic, Writer.
3. What are the 6 debate nodes? → debate_search, for_agent, against_agent, for_rebuttal, against_rebuttal, judge.
4. Why LangGraph? → Real conditional branching + a genuine cycle (deepen loop).
5. What's the deepen loop? → Critic finds real gaps → one bounded extra search round → re-critique.
6. How is confidence computed? → Mechanically: 30% source agreement, 20% domain diversity, 20% recency, 30% claim grounding.
7. Is confidence from the LLM? → No — explicitly independent of the critic's self-reported score, by design.
8. What vector DBs are used? → Pinecone (research memory + PDFs) AND Postgres/pgvector (knowledge graph).
9. Was Neo4j used? → Yes, originally; deprecated in favor of Postgres.
10. What embedding model? → OpenAI `text-embedding-3-small`, 1536 dims, user's own key.
11. PDF chunk size? → 800 chars, 100 overlap.
12. How is auth done? → JWT (jose) + bcrypt password hashing.
13. How are API keys protected? → Per-user Fernet encryption at rest.
14. What happens on zero search results? → Routes straight to writer for an honest "no sources" answer, skips summarise/critic.
15. What happens on a node exception? → `_safe_node` catches it, logs a warning, lets the pipeline continue to the writer.
16. What's HyDE? → Expands short queries into a hypothetical answer sentence before embedding, to improve recall.
17. What's MMR? → Re-ranks results for relevance + diversity, avoids near-duplicate results.
18. How is the debate judged? → Blend of a mechanically-computed rubric and LLM quality judgment; advocates/judge can use different model tiers.
19. Is there an agentic debate mode? → Yes — a hand-rolled state machine (not LangGraph) where advocates can defend, concede, or pivot.
20. Is there a test suite? → No automated pytest suite over the graph logic — a real, acknowledged gap.
21. Is there an eval harness? → Yes, `backend/evals/` with a golden query set and calibration script.
22. How does the frontend get live updates? → Server-Sent Events (SSE) from `/ask-visual` and `/debate-visual`.
23. What's the deployment target? → Render.com, via `render.yaml`, managed Postgres, `uvicorn` with 2 workers.
24. Is it multi-provider? → Yes — Anthropic, OpenAI, and several OpenAI-compatible providers, BYOK.
25. Biggest limitation? → No automated tests on the highest-risk code (graph routing logic).

### 7. The 10 most difficult follow-ups with answers
See **Part 8** in full — especially Q2 (confidence evidence), Q8 (prompt injection — an honestly-disclosed gap), and Q12 (what you'd redesign — the dual vector-store split).

### 8. Glossary
- **LangGraph**: library for stateful, graph-based LLM workflows with branching/cycles.
- **AgentState**: the shared TypedDict carrying all pipeline data through every node.
- **Conditional edge**: a graph transition decided at runtime by a routing function.
- **RAG**: Retrieval-Augmented Generation — retrieve relevant text, then generate grounded on it.
- **Embedding**: numeric vector representation of text for similarity search.
- **pgvector**: Postgres extension adding vector columns + similarity search.
- **BYOK**: Bring Your Own Key — users supply their own LLM provider API key.
- **SSE**: Server-Sent Events — one-way server→client streaming over HTTP.
- **HyDE**: Hypothetical Document Embeddings — expand short queries before embedding, to improve retrieval recall.
- **MMR**: Maximal Marginal Relevance — re-rank for relevance + diversity.
- **Fernet**: a symmetric encryption scheme (from the `cryptography` library) used here per-user to encrypt stored API keys.
- **JWT**: JSON Web Token — a signed token used for stateless session authentication.

### 9. Common mistakes and unsupported claims to avoid
- **Do not say** the vector database is "PostgreSQL with pgvector" alone — it's Pinecone for research/PDF search, pgvector for the knowledge graph. Saying only pgvector is a factual error an interviewer who reads the code could catch.
- **Do not say** there's a full automated test suite — there isn't one covering the graph logic; be upfront about this.
- **Do not say** POLYNOUS trains or fine-tunes any model — it only calls pre-trained LLM APIs.
- **Do not claim** prompt-injection defenses exist — they don't, by my inspection; say so honestly if asked.
- **Do not claim** graph execution is persisted/checkpointed across requests — it isn't; each request builds fresh state.
- **Do not overclaim** the confidence score is "accuracy" — it's a heuristic computed from grounding/agreement signals, not a validated correctness measure.
- **Do not invent** your personal contribution percentage or specific teammates' names unless you actually know and can defend them.

### 10. Mock interview
I'll ask one question, you answer, then say "next" and I'll ask the next one — tell me when you want to start and whether you want random order or to go through the parts in sequence.

---

*Guide generated 2026-10-21. Source: direct inspection of the repository at `C:\Users\Hp\Downloads\multi-agent-research-assistant`. Where a claim is marked "Verified," I read the actual code referenced. Where marked "inferred" or "unknown," say so plainly in the interview rather than presenting it as fact — that honesty is itself consistent with how this project is designed.*
