export type TimelineItem = {
  step: string;
  status: "success" | "running" | "pending";
  detail: string;
};

export const timeline: TimelineItem[] = [
  {
    step: "Task created on-chain",
    status: "success",
    detail: "Task #12 confirmed on Fuji",
  },
  {
    step: "Preflight budget validation",
    status: "success",
    detail: "Required 3.5 units, budget 5 units",
  },
  {
    step: "Research agent execution",
    status: "success",
    detail: "x402 ref: 0x91...ee4",
  },
  {
    step: "Sentiment agent execution",
    status: "running",
    detail: "Processing market sentiment sources",
  },
  {
    step: "Task settlement",
    status: "pending",
    detail: "Awaiting final result bundle",
  },
];

export const agents = [
  { id: 1, name: "Research Agent", skill: "research", reputation: 1240, price: 2 },
  { id: 2, name: "Sentiment Agent", skill: "sentiment", reputation: 1105, price: 1.5 },
  { id: 3, name: "Analysis Agent", skill: "analysis", reputation: 1082, price: 1.2 },
  { id: 4, name: "Ops Agent", skill: "operations", reputation: 962, price: 1 },
];
