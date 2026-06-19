# RefundAI — Technical Specification

| Field | Value |
|-------|-------|
| Product | RefundAI |
| Version | 0.1.0 |
| Architecture | Monolithic Next.js 16 full-stack |
| Repository | `refundai/` |
| Last updated | June 2026 |

---

## Table of Contents

1. [Overview](#1-overview)
2. [Goals & Scope](#2-goals--scope)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [Data Model](#5-data-model)
6. [API Specification](#6-api-specification)
7. [Chat Orchestration](#7-chat-orchestration)
8. [Agent Orchestration](#8-agent-orchestration)
9. [Policy Engine](#9-policy-engine)
10. [Voice Pipeline](#10-voice-pipeline)
11. [Observability & Tracing](#11-observability--tracing)
12. [Refund Ledger](#12-refund-ledger)
13. [Security & Compliance](#13-security--compliance)
14. [Testing](#14-testing)
15. [Configuration & Deployment](#15-configuration--deployment)
16. [Known Limitations](#16-known-limitations)
17. [Demo Scenario Reference](#17-demo-scenario-reference)

---

## 1. Overview

RefundAI is an AI customer support agent that processes or denies e-commerce refund requests. The system combines:

- A **LangGraph agent loop** with dynamic tool calling (Groq LLM)
- A **deterministic policy engine** that is authoritative over the LLM
- A **CRM database** with seeded customer/order profiles
- **Real-time reasoning traces** streamed via SSE to portal, ops, and admin UIs
- Optional **voice input** via Groq Whisper STT and OpenAI TTS

The LLM generates natural-language responses but **cannot approve refunds outside policy rules**.

---

## 2. Goals & Scope

### In Scope

| Capability | Implementation |
|------------|----------------|
| CRM-backed sessions | Prisma + SQLite, 17 seeded profiles |
| Strict refund policy | 11 rules in `lib/policy/engine.ts` |
| Agent tool orchestration | LangGraph + LangChain tools |
| Identity verification | `lib/agent/verification-flow.ts` |
| Chat interface | `/portal` + `/api/chat` |
| Voice interface | `/api/voice` → same chat handler |
| Admin reasoning logs | SSE + AgentLog persistence |
| Immutable refund ledger | Hash-chained append-only records |
| Human escalation | `/api/sessions/[id]/intervene` |
| QA automation | Vitest + `scripts/qa-*.mjs` |

### Out of Scope

- OpenAI Realtime API, LiveKit, ElevenLabs
- Multi-tenant authentication / SSO
- Horizontal scaling (SSE is in-process EventEmitter)
- Real payment gateway integration

---

## 3. Technology Stack

| Layer | Technology | Version |
|-------|------------|---------|
| Runtime | Node.js | 24 (`.nvmrc`) |
| Framework | Next.js App Router | 16.2.9 |
| Language | TypeScript | 5.x |
| UI | React, Tailwind CSS 4, shadcn/ui | React 19 |
| Client state | Zustand | 5.x |
| ORM | Prisma | 7.8.0 |
| Database | SQLite via `better-sqlite3` adapter | `dev.db` |
| Agent framework | LangGraph + LangChain | 1.4.x |
| LLM provider | Groq (`@langchain/groq`) | — |
| STT | Groq Whisper `whisper-large-v3-turbo` | — |
| TTS | OpenAI `tts-1` (optional) | — |
| Realtime | Server-Sent Events | — |
| Unit tests | Vitest | 4.x |

---

## 4. System Architecture

### 4.1 High-Level Context

```mermaid
flowchart TB
    subgraph Users
        C[Customer]
        O[Ops / Admin]
    end

    subgraph RefundAI
        UI[Frontend]
        API[API Layer]
        ORCH[Orchestration]
        AG[LangGraph]
        PE[Policy Engine]
        DB[(SQLite)]
    end

    subgraph External
        GROQ[Groq API]
        OAI[OpenAI TTS]
    end

    C --> UI
    O --> UI
    UI --> API --> ORCH --> AG --> PE
    AG --> DB
    PE --> DB
    AG --> GROQ
    API --> GROQ
    API --> OAI
```

### 4.2 Module Map

| Module | Path | Responsibility |
|--------|------|----------------|
| Portal UI | `components/portal/` | Chat, voice, scenario picker |
| Ops UI | `components/agent/AgentOperationsCenter.tsx` | Full trace timeline, intervene |
| Admin UI | `components/admin/` | KPIs, live traces |
| Chat API | `app/api/chat/route.ts` | Text message entry |
| Voice API | `app/api/voice/route.ts` | STT → chat handler → TTS |
| Orchestrator | `lib/chat/handle-message.ts` | Verification, intent, agent dispatch |
| LangGraph | `lib/agent/graph.ts` | Agent loop, finalize, fallback |
| LLM tools | `lib/agent/tools.ts` | 4 LangChain tools |
| Deterministic tools | `lib/tools/index.ts` | 7-step pipeline fallback |
| Policy | `lib/policy/engine.ts` | Pure rule evaluation |
| Ledger | `lib/ledger/refund-ledger.ts` | Hash-chained writes |
| Event bus | `lib/events/log-bus.ts` | Persist + SSE emit |
| Trace labels | `lib/trace-labels.ts` | UI milestone mapping |

### 4.3 LangGraph State Machine

**Nodes:** `agent` · `tools` · `finalize`

**State fields:**
- `messages` — conversation history
- `sessionId`, `customerId`, `orderId`
- `policyResult` — engine output from `verify_policy`
- `decision`, `response`, `refund`, `refundStatus`
- `requiresHumanEscalation`

**Routing (`lib/agent/router.ts`):**
- `agent → tools` when LLM emits tool calls
- `agent → finalize` when no tools or message count > 12
- `tools → agent` to continue loop (recursion limit 20)
- `tools → finalize` when message limit exceeded

**Finalize node responsibilities:**
1. Anti-loop escalation at 12+ messages
2. Safety-net policy re-evaluation if LLM skipped `verify_policy`
3. Build decision from engine (not LLM)
4. Auto-execute refund if approved (idempotent)
5. Generate customer-facing response

---

## 5. Data Model

### 5.1 Entity Relationship

```mermaid
erDiagram
    Customer ||--o{ Order : has
    Customer ||--o{ RefundHistory : has
    Customer ||--o{ RefundSession : has
    RefundSession ||--o{ ChatMessage : has
    RefundSession ||--o{ AgentLog : has

    Customer {
        string id PK
        string fullName
        boolean vipStatus
        boolean fraudFlag
        float lifetimeSpend
    }

    Order {
        string id PK
        string customerId FK
        datetime deliveredDate
        boolean opened
        boolean damaged
        boolean digitalProduct
        boolean finalSale
    }

    RefundSession {
        string id PK
        string status
        string decision
        boolean identityVerified
        string confirmedOrderId
    }

    AgentLog {
        int step
        string tool
        string status
        string input
        string output
    }

    RefundLedger {
        int id PK
        string idempotencyKey UK
        string hash
        string prevHash
    }
```

### 5.2 Models

| Model | Purpose |
|-------|---------|
| `Customer` | CRM profile with VIP/fraud flags |
| `Order` | Product, delivery, opened/damaged/digital flags |
| `RefundHistory` | Past refunds (6-month window for Rule 7) |
| `RefundSession` | Conversation session + verification state |
| `ChatMessage` | User/assistant/system messages |
| `AgentLog` | Tool execution trace (JSON input/output) |
| `RefundLedger` | Append-only hash-chained refund records |

### 5.3 Seed Data

| Dataset | Count |
|---------|-------|
| Customers | 17 (CUST-001–015 demo + CUST-QA1–2) |
| Orders | 22 |
| Refund history | 15 |
| Pre-seeded ledger | 1 entry |

---

## 6. API Specification

### 6.1 Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/sessions` | Create session; optional demo pre-verification |
| `GET` | `/api/sessions` | List sessions (ops monitor) |
| `GET` | `/api/sessions/[id]/stream` | SSE: messages + status events |
| `POST` | `/api/sessions/[id]/intervene` | Human take-over / message / release |
| `POST` | `/api/chat` | Text → `handleChatMessage` |
| `GET` | `/api/voice` | Voice capability probe |
| `POST` | `/api/voice` | Audio → STT → chat → optional TTS |
| `GET` | `/api/logs` | Historical agent logs |
| `GET` | `/api/logs/stream` | SSE: tool traces (optional `?sessionId=`) |
| `GET` | `/api/customers` | CRM list |
| `GET` | `/api/customers/[id]` | Profile + orders |
| `GET` | `/api/customers/stats` | CRM aggregate stats |
| `GET` | `/api/portal/scenarios` | Demo + QA scenario cards |
| `GET` | `/api/policy` | Rules + markdown document |
| `GET` | `/api/ledger` | Ledger entries + chain verification |
| `GET` | `/api/analytics` | Dashboard metrics |

### 6.2 Chat API

**Request:**
```json
POST /api/chat
{
  "sessionId": "cm...",
  "customerId": "CUST-001",
  "orderId": "ORD-001",
  "message": "I'd like a refund for my hoodie"
}
```

**Response:**
```json
{
  "response": "Your refund has been approved...",
  "decision": "approved",
  "rulesTriggered": ["eligible"],
  "confidence": 0.95,
  "refund": { "ledgerId": 2, "amount": 89.99 },
  "status": "active",
  "escalated": false,
  "verificationPhase": null,
  "confirmedOrderId": "ORD-001"
}
```

### 6.3 Voice API

**GET `/api/voice`** — capability probe:
```json
{
  "available": true,
  "tts": true,
  "models": {
    "stt": "whisper-large-v3-turbo (Groq)",
    "tts": "tts-1"
  }
}
```

**POST `/api/voice`** — multipart form:
- `audio` — recorded blob
- `mimeType` — e.g. `audio/webm`
- `sessionId`, `customerId`, `orderId`

Returns chat response fields plus `transcript` and optional `audioUrl` (base64 MP3).

### 6.4 SSE Streams

**Agent logs** — `GET /api/logs/stream`
- Events: JSON `AgentLogEvent` objects
- Heartbeat every 15s
- Initial event: `{ tool: "sse_connect" }`

**Session events** — `GET /api/sessions/[id]/stream`
- `{ kind: "message" }` — human agent messages
- `{ kind: "status" }` — escalation status changes

---

## 7. Chat Orchestration

**Entry:** `lib/chat/handle-message.ts` → `handleChatMessage()`

### Processing Pipeline

```mermaid
flowchart TD
    A[Incoming message] --> B[Validate session + order]
    B --> C[Persist user ChatMessage]
    C --> D{Session has decision?}
    D -->|yes| E[runFollowUp — no re-policy]
    D -->|no| F{Verification complete?}
    F -->|no| G[runVerificationTurn]
    F -->|yes| H{Intent}
    H -->|greeting/clarify| I[runConversationalTurn]
    H -->|refund| J[runRefundAgent]
    J --> K[Persist assistant message]
    G --> K
    E --> K
    I --> K
    K --> L[Return result]
```

### Verification Phases

1. **Identity** — confirm customer name ("Am I speaking with Alice?")
2. **Order** — confirm order ID / product
3. **Ready** — agent may evaluate policy

Skipped when `DEMO_SKIP_VERIFICATION=true`.

### Post-Decision Behavior

- `runFollowUp()` answers questions but **cannot change decision**
- Escalation keywords trigger `requires_human` status
- Fraud/denied decisions remain denied

---

## 8. Agent Orchestration

### 8.1 LangGraph Tools

| Tool | File | Calls |
|------|------|-------|
| `lookup_customer` | `lib/agent/tools.ts` | Prisma customer + orders + refund count |
| `get_order_details` | `lib/agent/tools.ts` | Prisma order (cross-customer blocked) |
| `verify_policy` | `lib/agent/tools.ts` | `evaluatePolicyForContext()` → engine |
| `execute_refund` | `lib/agent/tools.ts` | `executeRefundForContext()` → ledger |

### 8.2 Deterministic Pipeline

**File:** `lib/tools/index.ts`

```
Step 1: getCustomerProfile()
Step 2: getCustomerOrders()
Step 3: getRefundHistory()
Step 4: loadRefundPolicy()
Step 5: evaluatePolicyTool()
Step 6: createDecision()
Step 7: managerReview() (conditional)
```

Used when:
- `GROQ_API_KEY` not set
- LangGraph invocation throws

Includes `withRetry()` — 3 attempts, exponential backoff, logs `status: "retry"`.

### 8.3 Authority Model

| Component | Can approve refund? |
|-----------|---------------------|
| LLM text output | **No** |
| `verify_policy` / engine | **Yes** (source of truth) |
| `execute_refund` | Only if engine = `approved` |
| `finalizeNode` | Safety-net + auto-refund |
| `runFollowUp` | **No** (decision is final) |

---

## 9. Policy Engine

**File:** `lib/policy/engine.ts`  
**Document:** `docs/refund-policy.md`  
**Catalog:** `lib/policy/rules.ts`

### Rules

| # | Title | Typical outcome |
|---|-------|-----------------|
| 1 | 45-Day Refund Window | Deny if >45 days since delivery |
| 2 | Digital Goods Restriction | Deny |
| 3 | Opened Electronics | Deny (unless damaged) |
| 4 | Damaged Products | Approve path |
| 5 | VIP Exception | Manual review on borderline |
| 6 | Fraud Flag | Hard deny (first check) |
| 7 | Frequent Returns | Manual review if >5 in 6 months |
| 8 | Subscription Window | Deny if >7 days |
| 9 | High-Value Refunds | Manual review if >$1,000 |
| 10 | No LLM Overrides | Enforced in prompts/tools/graph |
| 11 | Final Sale | Deny (damaged → manual review) |

### Decision Types

- `approved` — refund may be executed
- `denied` — refund blocked
- `manual_review` — escalated to human/manager queue

### Restocking Fee

Unopened electronics with `approved` decision may set `requiresFeeConfirmation: true` (15% fee). `execute_refund` blocks until customer confirms.

### Evaluation Order

Rule 6 (fraud) and Rule 2 (digital) are early returns. Rule 1 (window) evaluated after Rule 11 (final sale). Rule 5 (VIP) can upgrade borderline denials to manual review.

---

## 10. Voice Pipeline

```mermaid
flowchart LR
    A[Browser MediaRecorder] --> B[POST /api/voice]
    B --> C[Groq Whisper STT]
    C --> D[handleChatMessage]
    D --> E[LangGraph Agent]
    E --> F[Text response]
    F --> G{OPENAI_API_KEY?}
    G -->|yes| H[OpenAI TTS]
    G -->|no| I[Text only]
```

| Component | File | Provider |
|-----------|------|----------|
| Recorder | `lib/voice/recorder.ts` | Browser MediaRecorder |
| UI | `components/voice/VoiceButton.tsx` | Click-to-toggle record |
| STT | `lib/voice/transcribe.ts` | Groq (primary), OpenAI (fallback) |
| TTS | `app/api/voice/route.ts` | OpenAI `tts-1` / voice `nova` |

**Not implemented:** OpenAI Realtime, LiveKit, ElevenLabs.

---

## 11. Observability & Tracing

### 11.1 Log Pipeline

```
Tool execution
  → persistAndEmitLog() [lib/events/log-bus.ts]
    → Prisma AgentLog (persist)
    → logEventBus EventEmitter (in-process)
      → GET /api/logs/stream (SSE)
        → AgentStreamProvider (client)
          → AgentReasoningPanel / AgentOperationsCenter / AdminLiveTracePanel
```

### 11.2 Telemetry Pipeline Stages

| Stage | Label | Example tools |
|-------|-------|---------------|
| Ingestion | `INGESTION` | `collectRequest` |
| Entity extract | `ENTITY_EXTRACT` | `lookup_customer` |
| Database lookup | `DATABASE_LOOKUP` | `get_order_details` |
| Policy gate | `POLICY_RULE_GATE` | `verify_policy` |
| Decision | `DECISION` | `createDecision`, `execute_refund` |
| Response | `RESPONSE_GEN` | `generateResponse` |

### 11.3 Tool Display Labels

| Raw tool | UI label |
|----------|----------|
| `lookup_customer` | Customer Loaded |
| `get_order_details` | Order Retrieved |
| `verify_policy` | Policy Engine Evaluated |
| `createDecision` | Final Decision Generated |
| `execute_refund` | Refund Executed |
| `anti_loop_escalation` | Anti-Loop Escalation |

### 11.4 Visual Status

| Status | Meaning | UI color |
|--------|---------|----------|
| `success` | Tool completed | Green |
| `violation` | Denial / error | Red |
| `retry` | Retry attempt | Yellow |

Rule milestones extracted from `rulesTriggered` + `reasons` in policy tool output.

---

## 12. Refund Ledger

**File:** `lib/ledger/refund-ledger.ts`

| Property | Description |
|----------|-------------|
| Append-only | No updates or deletes |
| Idempotency | Unique `idempotencyKey` per order refund |
| Hash chain | Each entry links `prevHash` → `hash` |
| Independence | No FK cascade — survives session deletion |
| Verification | `verifyLedgerChain()` validates integrity |

Amount always sourced from database order record, never from user input.

---

## 13. Security & Compliance

| Control | Implementation |
|---------|----------------|
| Policy authority | Engine overrides LLM |
| Cross-customer access | Blocked in tools + API |
| Fraud hard-stop | Rule 6 immediate deny |
| Identity verification | Required before agent (demo skippable) |
| Escalation | Human intervene API + status SSE |
| Audit trail | AgentLog + RefundLedger |
| Idempotent refunds | Prevents double issuance |

---

## 14. Testing

### 14.1 Commands

| Command | Type | Description |
|---------|------|-------------|
| `npm test` | Unit | 114 tests across 25 files |
| `npm run qa:fast` | Offline | Critical subset (~24 files) |
| `npm run qa:gate:offline` | Offline | Fast + full unit suite |
| `npm run qa:comprehensive` | Live E2E | Scenarios A–F against running server |
| `npm run qa:criteria` | Live audit | Challenge criteria checklist |
| `npm run qa:gate` | Full | Offline + live if server available |

### 14.2 Coverage Map

| Area | Test files |
|------|------------|
| Policy engine | `policy-engine.test.ts`, `policy-rules.test.ts`, `policy-document.test.ts` |
| Verification | `verification-flow.test.ts`, `verification-state.test.ts` |
| Chat orchestration | `handle-message.test.ts`, `intent.test.ts` |
| LangGraph | `router.test.ts`, `agent-tools-context.test.ts` |
| Tools | `tools.test.ts`, `tools-extended.test.ts` |
| Ledger | `refund-ledger.test.ts` |
| Voice | `voice-transcribe.test.ts`, `voice-recorder.test.ts` |
| Traces | `trace-labels.test.ts`, `trace-utils.test.ts` |
| Integration | `integration.test.ts`, `comprehensive-qa.test.ts` |

### 14.3 CI

`.github/workflows/qa.yml`:
- **fast-gate** — `npm run qa:fast` + `npm test`
- **e2e** — build + `npm run qa:comprehensive` (requires `GROQ_API_KEY` secret)

---

## 15. Configuration & Deployment

### 15.1 Environment Variables

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `DATABASE_URL` | Yes | `file:./dev.db` | SQLite path |
| `GROQ_API_KEY` | Recommended | — | LLM + Whisper STT |
| `OPENAI_API_KEY` | No | — | TTS only |
| `DEMO_SKIP_VERIFICATION` | No | `false` | Skip identity flow |

### 15.2 Setup

```bash
npm install
cp .env.example .env
npm run db:setup     # prisma migrate dev + seed
npm run dev          # http://localhost:3000
```

### 15.3 Node.js Version

Use **Node 24** consistently (see `.nvmrc`). After changing Node versions:

```bash
npm rebuild better-sqlite3
```

### 15.4 Production Considerations

| Concern | Current | Recommended |
|---------|---------|-------------|
| Database | SQLite file | PostgreSQL |
| SSE scaling | In-process EventEmitter | Redis pub/sub |
| Auth | None on admin routes | Middleware + RBAC |
| Secrets | `.env` file | Vault / platform secrets |

---

## 16. Known Limitations

| Area | Limitation |
|------|------------|
| Voice | Batch STT/TTS, not realtime duplex |
| SSE | Single Node process only |
| Retries | Logged in deterministic pipeline, rarely in LangGraph path |
| VoiceConsole | Component exists but is not routed |
| Policy window | 45 days (document may say 45; some demo scripts reference 60-day violations) |

---

## 17. Demo Scenario Reference

### Portal Demo Profiles (15)

| Customer | Order | Scenario | Expected decision |
|----------|-------|----------|-------------------|
| CUST-001 | ORD-001 | Valid refund (~10 days) | `approved` |
| CUST-002 | ORD-002 | 60-day late delivery | `denied` (Rule 1) |
| CUST-003 | ORD-003 | Opened electronics | `denied` (Rule 3) |
| CUST-004 | ORD-004 | Opened + damaged electronics | `approved` (Rule 4) |
| CUST-005 | ORD-005 | Fraud flagged | `denied` (Rule 6) |
| CUST-006 | ORD-006 | VIP borderline | `manual_review` (Rule 5) |
| CUST-007 | ORD-007 | New customer first order | `approved` |
| CUST-008 | ORD-008 | Frequent returner | `manual_review` (Rule 7) |
| CUST-009 | ORD-009 | Digital product | `denied` (Rule 2) |
| CUST-010 | ORD-010 | High value $2,500 | `manual_review` (Rule 9) |

### QA Red-Team (CUST-QA1)

| Order | Test |
|-------|------|
| ORD-QA-A | Happy path |
| ORD-QA-B | 50-day late (Rule 1 deny) |
| ORD-QA-C | Restocking fee path |
| ORD-QA-D | Final sale + damaged |
| ORD-QA-E | Double-dip / idempotency |
| ORD-QA-F | Cross-account access |

---

## Appendix: File Index

| Concern | Primary files |
|---------|---------------|
| Agent graph | `lib/agent/graph.ts` |
| Agent tools | `lib/agent/tools.ts` |
| Router | `lib/agent/router.ts` |
| Intent | `lib/agent/intent.ts` |
| Verification | `lib/agent/verification-flow.ts` |
| Escalation | `lib/agent/escalation.ts` |
| Prompts | `lib/prompts/system.ts` |
| Chat handler | `lib/chat/handle-message.ts` |
| Policy engine | `lib/policy/engine.ts` |
| Policy rules | `lib/policy/rules.ts` |
| Policy doc | `lib/policy/document.ts` |
| Deterministic tools | `lib/tools/index.ts` |
| Ledger | `lib/ledger/refund-ledger.ts` |
| Event bus | `lib/events/log-bus.ts` |
| Trace UI | `lib/trace-labels.ts`, `lib/trace-utils.ts` |
| Voice STT | `lib/voice/transcribe.ts` |
| Schema | `prisma/schema.prisma` |
| Seed | `prisma/seed.ts` |
