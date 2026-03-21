export type ExecuteTaskPayload = {
  chainTaskId: number;
  prompt: string;
};

export type AgentChatResponse = {
  reply: string;
  intent?: string;
  data?: unknown;
  transactionRequest?: { action: "deposit" | "withdraw"; amount_usdm: number };
};

export type BackendTaskRecord = {
  chainTaskId: string;
  status: string;
  error?: string | null;
  settlement?: { txHash?: string; blockNumber?: number } | null;
  x402Registry?: { txHash?: string; blockNumber?: number; error?: string } | null;
  subtasks?: Record<
    string,
    {
      status: string;
      output?: unknown;
      error?: string | null;
      x402?: { paymentRef?: string };
    }
  >;
};

export type ExecuteTaskResponse = {
  chainTaskId: string;
  status: string;
  settlementTxHash?: string;
  x402RegistryTxHash?: string | null;
  x402RegistryError?: string | null;
  task?: BackendTaskRecord;
  error?: string;
};

export async function executeTask(payload: ExecuteTaskPayload): Promise<ExecuteTaskResponse> {
  const res = await fetch(`/api/tasks/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let details = "";
    try {
      const payload = await res.json();
      details = payload?.error ? `: ${payload.error}` : "";
    } catch {
      // ignore parse failure
    }
    throw new Error(`Execute failed (${res.status})${details}`);
  }
  return res.json();
}

export async function getTaskStatus(chainTaskId: number | string): Promise<BackendTaskRecord> {
  const res = await fetch(`/api/tasks/execute/${chainTaskId}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    let details = "";
    try {
      const payload = await res.json();
      details = payload?.error ? `: ${payload.error}` : "";
    } catch {
      // ignore parse failure
    }
    throw new Error(`Fetch task failed (${res.status})${details}`);
  }
  return res.json();
}

export async function agentChat(payload: {
  message: string;
  wallet_address?: string;
  conversation_id?: string;
}): Promise<AgentChatResponse> {
  const res = await fetch(`/api/agent/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let details = "";
    try {
      const body = await res.json();
      const msg = body?.error || "Chat failed";
      const extra = body?.details ? ` (${body.details})` : "";
      details = `: ${msg}${extra}`;
    } catch {
      // ignore parse failure
    }
    throw new Error(`Chat failed (${res.status})${details}`);
  }
  return res.json();
}
