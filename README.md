# RefundAI — AI Customer Support Agent

Production-quality AI refund compliance agent for e-commerce. Customers request refunds via chat or voice; a LangGraph agent enforces a strict refund policy using CRM data, deterministic rule evaluation, and live reasoning traces.

> **Documentation:** [Technical Specification](./docs/TECHNICAL_SPEC.md) · [Refund Policy](./docs/refund-policy.md)

## Features

- **LangGraph agent** — `agent ↔ tools ↔ finalize` loop with Groq function-calling
- **Deterministic policy engine** — LLM cannot override rules (11 rules, 45-day window)
- **Identity verification** — confirm customer → order → product before policy evaluation
- **Real-time SSE traces** — LangSmith-style pipeline on `/portal`, `/ops`, and `/admin`
- **Customer portal** — CRM scenario picker, chat, click-to-talk voice
- **17 seeded CRM profiles** (15 demo + 2 QA red-team)
- **Immutable refund ledger** — hash-chained, idempotent refund issuance
- **Quality gate** — 114+ unit tests + live E2E comprehensive suite

## Architecture

### System Overview

```mermaid
flowchart TB
    subgraph Users
        C[Customer]
        O[Ops / Admin]
    end

    subgraph RefundAI["RefundAI (Next.js 16 Monolith)"]
        UI[Frontend UI<br/>portal · ops · admin]
        API[API Routes]
        ORCH[handleChatMessage]
        AG[LangGraph Agent]
        PE[Policy Engine]
        DB[(SQLite + Prisma)]
        SSE[SSE Log Stream]
    end

    subgraph External
        GROQ[Groq API<br/>LLM + Whisper STT]
        OAI[OpenAI API<br/>TTS optional]
    end

    C -->|Chat / Voice| UI
    O -->|Traces / CRM| UI
    UI --> API
    API --> ORCH
    ORCH --> AG
    AG --> PE
    AG --> DB
    PE --> DB
    AG --> GROQ
    API --> GROQ
    API --> OAI
    AG --> SSE
    SSE --> UI
```

### Request Flow

```mermaid
sequenceDiagram
    participant U as Customer
    participant UI as Portal
    participant API as /api/chat or /api/voice
    participant H as handleChatMessage
    participant A as LangGraph Agent
    participant P as Policy Engine
    participant DB as SQLite
    participant SSE as /api/logs/stream

    U->>UI: Text or voice
    alt Voice
        UI->>API: POST audio
        API->>API: Groq Whisper STT
    end
    API->>H: message
    H->>DB: Save user message

    alt Not verified
        H->>H: Verification flow
    else Refund intent
        H->>A: runRefundAgent()
        loop agent ↔ tools
            A->>DB: lookup_customer, get_order_details
            A->>P: verify_policy
        end
        A->>DB: execute_refund (if approved)
        A->>SSE: Tool traces
    end

    H->>DB: Save assistant message
    API-->>UI: response + decision
    SSE-->>UI: Live reasoning panel
```

### LangGraph Agent Loop

```mermaid
stateDiagram-v2
    [*] --> agent: START
    agent --> tools: tool_calls
    agent --> finalize: no tools / limit
    tools --> agent: continue
    tools --> finalize: limit exceeded

    state finalize {
        [*] --> SafetyNetPolicy
        SafetyNetPolicy --> BuildDecision
        BuildDecision --> AutoRefund
        AutoRefund --> GenerateResponse
    }

    finalize --> [*]: END
```

**Tools:** `lookup_customer` · `get_order_details` · `verify_policy` · `execute_refund`

**Fallback:** deterministic pipeline in `lib/tools/index.ts` when LLM unavailable or graph errors.

### Layered Stack

```mermaid
flowchart TB
    subgraph Presentation
        P1["/portal — chat, voice, reasoning panel"]
        P2["/ops — full trace timeline, human intervene"]
        P3["/admin — KPIs + live traces"]
    end

    subgraph API
        A1["/api/chat · /api/voice"]
        A2["/api/sessions · /api/logs/stream"]
        A3["/api/customers · /api/policy · /api/ledger"]
    end

    subgraph Orchestration
        H[handleChatMessage]
        V[verification-flow]
        G[LangGraph graph.ts]
    end

    subgraph Domain
        T[agent/tools.ts]
        E[policy/engine.ts]
        L[ledger/refund-ledger.ts]
    end

    subgraph Data
        PR[Prisma ORM]
        SQ[(SQLite)]
    end

    Presentation --> API --> Orchestration --> Domain --> Data
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Zustand |
| Backend | Next.js API Routes, LangGraph, LangChain tools |
| LLM | **Groq** (`GROQ_API_KEY`) — chat, intent, agent loop |
| Database | SQLite + Prisma 7 (`better-sqlite3` adapter) |
| Realtime | Server-Sent Events (SSE) |
| Voice | Groq Whisper STT; optional OpenAI TTS (not Realtime/LiveKit) |
| Tests | Vitest (114+ tests) + live E2E QA scripts |

## Quick Start

### Prerequisites

- **Node.js 24** recommended (see `.nvmrc`) — use one Node version consistently
- **Groq API key** ([console.groq.com](https://console.groq.com))
- OpenAI key optional (TTS playback only)

### Setup

```bash
npm install
cp .env.example .env   # set GROQ_API_KEY
npm run db:setup
npm run dev
```

Open [http://localhost:3000/portal](http://localhost:3000/portal)

> If `db:seed` fails with `ERR_DLOPEN_FAILED`, run `npm rebuild better-sqlite3` using the same Node version as your terminal.

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | SQLite (`file:./dev.db`) |
| `GROQ_API_KEY` | Recommended | Agent, intent, Whisper STT |
| `OPENAI_API_KEY` | No | Optional TTS voice replies |
| `DEMO_SKIP_VERIFICATION` | No | Skip verification for local demos only |

## Routes

| Route | Purpose |
|-------|---------|
| `/portal` | Customer chat + voice + session reasoning panel |
| `/ops` | Full agent operations — live traces, human intervene |
| `/admin` | Analytics KPIs + live reasoning traces |
| `/crm` | Customer profiles and order browser |
| `/policy` | Policy rules catalog and official document |
| `/ledger` | Immutable hash-chained refund ledger |
| `/analytics` | Admin analytics dashboard |

## Demo Scenarios

Use the CRM scenario picker in the portal (15 profiles). Each session runs **identity → order → confirm** before the agent evaluates policy (unless demo mode is enabled).

| Scenario | Customer | Expected |
|----------|----------|----------|
| Valid refund | CUST-001 | Approved |
| Late delivery (60d) | CUST-002 | Denied (Rule 1) |
| Opened electronics | CUST-003 | Denied (Rule 3) |
| Fraud flagged | CUST-005 | Denied (Rule 6) |
| VIP borderline | CUST-006 | Manual review (Rule 5) |

QA red-team orders (`CUST-QA1`): `ORD-QA-A` through `ORD-QA-F` — see `npm run qa:comprehensive`.

## Project Structure

```
app/
  portal/              Customer portal
  ops/                 Agent operations center
  admin/               Analytics + live traces
  api/chat             Chat + verification + agent
  api/voice            STT → chat handler → optional TTS
  api/logs/stream      SSE traces
components/
  portal/              CustomerPortal, PortalScenarioPicker
  agent/               AgentReasoningPanel, AgentOperationsCenter
  admin/               AdminDashboard, AdminLiveTracePanel
  voice/               VoiceButton
lib/
  agent/               LangGraph graph, tools, verification, intent
  policy/              Deterministic engine (authoritative)
  chat/                handleChatMessage orchestration
  tools/               Deterministic tool pipeline (fallback)
  ledger/              Hash-chained refund ledger
  events/              log-bus (SSE emitter)
  voice/               Transcription helpers
docs/
  refund-policy.md     Official policy (synced with engine)
  TECHNICAL_SPEC.md    Full technical specification
prisma/seed.ts         17 customers, 22 orders
scripts/               QA gate, comprehensive E2E
__tests__/             25 Vitest files (114+ tests)
```

## Design Decisions

### Deterministic Policy Engine
The LLM explains outcomes but **never decides** eligibility. `lib/policy/engine.ts` is authoritative — Rule 10 enforced in prompts, tools, and graph finalize node.

### Verification Before Agent
Portal sessions require identity and order confirmation so policy evaluation runs on the correct CRM context.

### SSE over WebSocket
One-way log streaming works natively with Next.js App Router; sufficient for admin observability.

### Voice: STT → Agent → TTS
Voice is not a separate agent path. `/api/voice` transcribes audio then calls the same `handleChatMessage()` as text chat.

## Testing & Quality Gate

```bash
npm test                  # Full suite — 114+ unit tests
npm run qa:fast           # Policy, agent, voice, trace subset
npm run qa:gate:offline   # Offline CI-safe gate
npm run qa:comprehensive  # Live E2E (server + GROQ_API_KEY)
```

See [Technical Specification — Testing](./docs/TECHNICAL_SPEC.md#14-testing) for full coverage map.

### Demo mode (optional)

Set `DEMO_SKIP_VERIFICATION=true` in `.env` to skip identity/order confirmation for faster portal and voice demos.

### Pre-demo checklist

1. `npm run db:seed`
2. `npm run qa:gate:offline`
3. `npm run dev` → open `/portal` → demo CUST-001 then CUST-005

## Loom Walkthrough Guide

1. **Live demo — approved:** CUST-001 → refund request → show reasoning panel
2. **Live demo — denied:** CUST-005 or CUST-002 → show rule failure → ask for exception (policy holds)
3. **Voice (optional):** Click mic → speak → click again to send
4. **Code tour:** `lib/agent/graph.ts` → `lib/agent/tools.ts` → `lib/policy/engine.ts` → `prisma/seed.ts`
5. **Reasoning logs:** `/ops` full trace timeline with tool names and rule milestones

## Future Improvements

- [ ] OpenAI Realtime / LiveKit duplex voice
- [ ] PostgreSQL for production
- [ ] Auth middleware for admin routes
- [ ] Redis pub/sub for multi-instance SSE

## License

MIT
