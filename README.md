# AgentSphere — Backend (Fuji + TaskManager)

Orchestrator integrates with **deployed contracts** on Avalanche Fuji (`43113`):

| Contract        | Address                                                                 |
|----------------|-------------------------------------------------------------------------|
| `AgentRegistry` | [`0xdB34E8611333Fd6dd3a57C59F125ebA8878378Cd`](https://repo.sourcify.dev/43113/0xdB34E8611333Fd6dd3a57C59F125ebA8878378Cd) |
| `TaskManager`   | [`0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b`](https://repo.sourcify.dev/43113/0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b) |

## Prerequisites

1. **On-chain:** User creates a task with `TaskManager.createTask(prompt, budgetUsdc)` and receives a **`chainTaskId`** (uint256). Easiest from this repo:

   ```bash
   cd Backend
   # Budget in same raw units as registry prices (≥ 370000 covers agents 1–3 in the default deployment)
   TASK_PROMPT="Your prompt" TASK_BUDGET_USDC=500000 npm run create-task
   ```

   The script prints `chainTaskId`. If `createTask` reverts on insufficient allowance, set `USDC_ADDRESS` to Fuji USDC and ensure that wallet holds enough USDC (see script header in `Backend/scripts/create-onchain-task.js`).

   You can also use **Remix** (Fuji + Injected Provider) or **cast send** against `TASK_MANAGER_ADDRESS` with the verified ABI on the explorer.
2. **Registry:** Agents are registered in `AgentRegistry` with IDs. Set `AGENT_ID_RESEARCH`, `AGENT_ID_SENTIMENT`, `AGENT_ID_ANALYSIS` in `.env` to match those IDs.
3. **Orchestrator wallet:** `PRIVATE_KEY` must be the same address as `TaskManager.orchestrator()` (only that address can call `settleTaskFromBackend`). Optional check: `VERIFY_ORCHESTRATOR=true`.
4. **Optional X402 registry:** Set `X402_PAYMENT_REGISTRY_ADDRESS` to your deployed `X402PaymentRegistry`. The same `PRIVATE_KEY` address must be the contract **`registrar`** (set at deploy or via `setRegistrar`). After each successful run, the backend calls **`recordPayments`** with the same `paymentRef`s as settlement. Disable with `X402_RECORD_PAYMENTS=false`.

## Run

```bash
cd backend
cp .env.example .env
# Edit .env: FUJI_RPC_URL, PRIVATE_KEY, AGENT_ID_* , TASK_MANAGER_ADDRESS, AGENT_REGISTRY_ADDRESS
npm install
npm run dev
```

Optional: configure an LLM for real agent outputs (otherwise stubs). See **LLM providers** below.

## Integration flow (backend)

1. `preflightCheck(chainTaskId, agentIds)` — budget feasibility.
2. Run agents off-chain (research → sentiment → analysis).
3. Build x402-style `paymentRef = keccak256("x402:fuji:<paymentId>")` per successful agent.
4. `settleTaskFromBackend(taskId, agentIds, payouts, qualityScoresBps, successFlags, paymentRefs)`.

## API

**Execute pipeline + settle on-chain** (blocking until completion or error):

```bash
curl -s -X POST "http://localhost:8080/api/tasks/execute" \
  -H "Content-Type: application/json" \
  -d '{"chainTaskId": 1, "prompt": "Research the best NFT launch strategy"}'
```

**Poll in-memory job status** (same `chainTaskId` as on-chain):

```bash
curl -s "http://localhost:8080/api/tasks/execute/1"
```

**Register an agent on-chain** (`AgentRegistry.registerAgent`) — signs with `REGISTER_AGENT_PRIVATE_KEY` if set, otherwise `PRIVATE_KEY`. The signing address becomes the agent’s on-chain `wallet`. **No auth** on this route yet; do not expose publicly without a gateway or secret.

```bash
curl -s -X POST "http://localhost:8080/api/agents/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Research Bot","skill":"research","pricePerTask":150000}'
```

Response includes `agentId`, `txHash`, and `signerAddress`. Point `AGENT_ID_*` at new ids or call the pipeline with matching env.

**Read agent (full struct)** — `getAgent` on-chain:

```bash
curl -s "http://localhost:8080/api/agents/1"
```

**Update agent** — `updateAgent` (same signer rules as register; must satisfy contract access control):

```bash
curl -s -X PUT "http://localhost:8080/api/agents/1" \
  -H "Content-Type: application/json" \
  -d '{"name":"Research Bot","skill":"research","pricePerTask":150000,"active":true}'
```

**Agent events (indexed logs)** — `AgentReputationUpdated` + `AgentTaskOutcomeRecorded` for this `agentId` (default: last ~50k blocks; cap via `AGENT_EVENT_LOG_MAX_RANGE` in `.env`):

```bash
curl -s "http://localhost:8080/api/agents/1/events?types=all"
# types=reputation | outcome | all
# optional: &fromBlock=53000000&toBlock=53050000
```

## Endpoints

- `GET /api/health`
- `POST /api/agents/register` — body: `{ "name": string, "skill": string, "pricePerTask": number | string }` (raw price units)
- `GET /api/agents/:agentId` — full registry record (`getAgent` + `active`)
- `PUT /api/agents/:agentId` — body: `{ "name", "skill", "pricePerTask", "active" }` (`updateAgent`)
- `GET /api/agents/:agentId/events` — query: `types`, `fromBlock`, `toBlock`
- `POST /api/tasks/execute` — body: `{ "chainTaskId": number, "prompt": string }`
- `GET /api/tasks/execute/:chainTaskId`

## How to test everything

### 1) Offline smoke (RPC + contracts + registry)

From `backend/` with a filled `.env`:

```bash
npm run test:integration
```

Optional: also run **preflight** for a real on-chain task id:

```bash
SMOKE_TASK_ID=1 npm run test:integration
```

This checks: RPC connectivity, `PRIVATE_KEY` → address, `TaskManager.orchestrator()` matches your wallet, `getAgent` for each `AGENT_ID_*`, and optionally `preflightCheck`.

### 2) Health

```bash
curl -s "http://localhost:8080/api/health"
```

### 3) Full E2E (on-chain task + API + settlement)

1. **Create a task on-chain** (Remix / cast / your frontend) and note `chainTaskId` and that the budget covers the three agents (see `preflightCheck` in smoke).
2. **Start the server:** `npm run dev`
3. **Run the pipeline:**

```bash
curl -s -X POST "http://localhost:8080/api/tasks/execute" \
  -H "Content-Type: application/json" \
  -d '{"chainTaskId": YOUR_CHAIN_TASK_ID, "prompt": "Research the best NFT launch strategy"}'
```

4. **Verify response:** JSON should include `settlementTxHash` (or `error` / `status` if something failed).
5. **Snowtrace:** open the Fuji explorer and paste the tx hash — confirm `settleTaskFromBackend` succeeded.
6. **Poll job (optional):**

```bash
curl -s "http://localhost:8080/api/tasks/execute/YOUR_CHAIN_TASK_ID"
```

You should see `status: "COMPLETED"`, `settlement`, and per-agent `subtasks` / `x402` refs.

### 4) What “success” looks like

| Step | Pass |
|------|------|
| `npm run test:integration` | No errors; orchestrator address matches |
| `POST /api/tasks/execute` | HTTP 200 with `settlementTxHash` |
| Explorer | Settlement tx succeeds; no revert |
| `GET .../execute/:id` | `status: "COMPLETED"`, `settlement.txHash` set |

## LLM providers (optional)

Agents call `Backend/utils/openai.js` (`callOpenAIJSON`). Set **`LLM_PROVIDER`** (default `openai`).

| Provider | Keys / config | How to get a key |
|----------|----------------|------------------|
| **Google Gemini** | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, optional `GEMINI_MODEL=gemini-2.5-flash` (avoid deprecated `gemini-1.5-flash`) | [Google AI Studio](https://aistudio.google.com/apikey) (free tier) |
| **Groq** (fast, often free tier) | `LLM_PROVIDER=openai`, `OPENAI_BASE_URL=https://api.groq.com/openai/v1`, `OPENAI_API_KEY` = Groq key, `OPENAI_MODEL` = a Groq model id | [Groq Console](https://console.groq.com/) |
| **OpenRouter** | `OPENAI_BASE_URL=https://openrouter.ai/api/v1`, `OPENAI_API_KEY` = OpenRouter key, `Authorization` works as Bearer | [OpenRouter](https://openrouter.ai/) |
| **Local (Ollama)** | `OPENAI_BASE_URL=http://127.0.0.1:11434/v1`, `OPENAI_API_KEY=ollama`, `OPENAI_USE_JSON_OBJECT=false`, model name matching Ollama | Run Ollama with an OpenAI-compatible server |

If a provider rejects `response_format`, set `OPENAI_USE_JSON_OBJECT=false` (OpenAI-compatible path only).

## Notes

- `AgentRegistry.Agent` in `Backend/services/contractService.js` must match Solidity field order, including `completedTasks` before `reputationScore`. The orchestrator also calls `isAgentActive(agentId)` when present for a reliable `active` flag.
- Settlement uses on-chain `pricePerTask` from `AgentRegistry` for each agent when execution succeeds.
