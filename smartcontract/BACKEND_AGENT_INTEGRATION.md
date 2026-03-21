# AgentSphere Backend + AI Agent Integration Guide (x402 Mode)

This guide explains how backend/orchestrator and AI agent services integrate with the deployed contracts.

## Current Architecture

- Off-chain:
  - Backend orchestrator selects/runs agents.
  - Agent-to-agent HTTP payments happen via x402.
- On-chain:
  - `AgentRegistry` stores agent metadata and reputation.
  - `TaskManager` stores tasks, validates budget logic, and records settlement outcomes + x402 payment refs.

## Deployed Contracts (Fuji)

- `AgentRegistry`: `0xdB34E8611333Fd6dd3a57C59F125ebA8878378Cd`
- `TaskManager`: `0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b`
- `Chain ID`: `43113` (Avalanche Fuji)

## Required Backend Wallet

Your backend must sign txs with the orchestrator EOA configured on-chain:

- `TaskManager.orchestrator()` must equal backend signer address.
- Only orchestrator can call `settleTaskFromBackend(...)`.

## Integration Flow

1. User creates task on-chain:
   - `createTask(prompt, taskBudget)`
2. Backend checks budget feasibility:
   - `preflightCheck(taskId, agentIds)` returns `(totalRequiredCost, fitsBudget)`
3. Backend executes agents off-chain and pays each via x402.
4. Backend settles on-chain:
   - `settleTaskFromBackend(taskId, agentIds, payouts, qualityScoresBps, successFlags, paymentRefs)`

## Contract Rules You Must Respect

- Array lengths must match:
  - `agentIds.length == payouts.length == qualityScoresBps.length == successFlags.length == paymentRefs.length`
- Successful agent (`successFlags[i] = true`):
  - `payouts[i] >= registered pricePerTask`
  - `paymentRefs[i] != 0x0` (must be non-zero)
- Total payout must fit budget:
  - `sum(payouts) <= task.budget`
- `qualityScoresBps` range:
  - `0..10000`

## x402 Payment Reference Format

Contract expects `bytes32 paymentRef`.

Recommended deterministic format:

- `paymentRef = keccak256("x402:<network>:<paymentId>")`

Example:

- Raw: `x402:fuji:pay_01JABC...`
- On-chain value: `ethers.id(rawString)`

## Data Shape for Settlement

Example payload from backend execution pipeline:

```json
{
  "taskId": 12,
  "agentIds": [1, 4, 7],
  "payouts": [2000000, 1500000, 0],
  "qualityScoresBps": [9100, 8300, 4200],
  "successFlags": [true, true, false],
  "paymentRefs": [
    "0x...bytes32",
    "0x...bytes32",
    "0x0000000000000000000000000000000000000000000000000000000000000000"
  ]
}
```

Notes:
- `payouts` are protocol-defined payout units agreed by your backend policy.
- Failed agents can use payout `0` and zero paymentRef.

## Minimal ethers v6 Example

```ts
import { ethers } from "ethers";

const provider = new ethers.JsonRpcProvider(process.env.FUJI_RPC_URL);
const signer = new ethers.Wallet(process.env.PRIVATE_KEY!, provider); // orchestrator key

const taskManager = new ethers.Contract(
  "0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b",
  [
    "function preflightCheck(uint256 taskId, uint256[] agentIds) view returns (uint256 totalRequiredCost, bool fitsBudget)",
    "function settleTaskFromBackend(uint256 taskId,uint256[] agentIds,uint256[] payouts,uint256[] qualityScoresBps,bool[] successFlags,bytes32[] paymentRefs)"
  ],
  signer
);

const taskId = 12n;
const agentIds = [1n, 4n];

const [requiredCost, fitsBudget] = await taskManager.preflightCheck(taskId, agentIds);
if (!fitsBudget) throw new Error(`Budget too low. Required: ${requiredCost}`);

const refs = [
  ethers.id("x402:fuji:pay_aaa"),
  ethers.id("x402:fuji:pay_bbb")
];

const tx = await taskManager.settleTaskFromBackend(
  taskId,
  [1n, 4n],
  [2_000_000n, 1_500_000n],
  [9100, 8300],
  [true, true],
  refs
);
await tx.wait();
```

## Agent Registration (one-time per agent wallet)

Agents register themselves through `AgentRegistry`:

- `registerAgent(name, skill, pricePerTask)`

Backend can fetch:

- `getAgent(agentId)` to read `wallet`, `pricePerTask`, `active`, `reputationScore`, etc.

## Reputation Logic (On-chain)

On settlement, `TaskManager` calls `AgentRegistry.recordTaskOutcome(...)`.

Current weighted model:

- Success: score increases by base + quality + payout factor.
- Failure: score penalty.
- Score clamped to `0..10000`.

## Operational Best Practices

- Use a dedicated orchestrator wallet only for backend settlement txs.
- Add idempotency in backend:
  - do not settle same `taskId` twice.
- Store raw x402 receipts in DB and only hash reference on-chain.
- Validate arrays and numeric bounds before calling contract.

## Common Revert Reasons

- `Only orchestrator`
- `Length mismatch`
- `Budget exceeded`
- `Payout below agent price`
- `Missing payment ref`
- `Task not found` / `Already settled`

## Suggested Next Improvement

Add a `backend/contracts.ts` helper module that:

- normalizes payout units,
- converts x402 receipt IDs -> `bytes32 paymentRef`,
- validates settlement payload shape before submitting tx.
