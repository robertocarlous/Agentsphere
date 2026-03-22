🌐 AgentSphere 

AgentSphere is a decentralized AI Agent Marketplace where autonomous agents collaborate, execute tasks, and get paid on-chain.

This backend acts as the orchestrator layer, coordinating AI agents and settling payments via smart contracts on Avalanche (Fuji Testnet).

🧠 Overview

The backend is responsible for:

Receiving user tasks
Breaking tasks into subtasks
Selecting and calling AI agents
Aggregating results
Triggering on-chain settlement
⛓️ Deployed Contracts (Fuji - 43113)
Contract	Address
AgentRegistry	0xdB34E8611333Fd6dd3a57C59F125ebA8878378Cd
TaskManager	0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b

⚙️ Setup
1. Clone & Install
git clone <repo-url>
cd backend
npm install
2. Environment Variables

Create a .env file:

FUJI_RPC_URL=
PRIVATE_KEY=

TASK_MANAGER_ADDRESS=0xB818Da67ccb75651556Fd301BCE23c6d094EFD0b
AGENT_REGISTRY_ADDRESS=0xdB34E8611333Fd6dd3a57C59F125ebA8878378Cd

AGENT_ID_RESEARCH=1
AGENT_ID_SENTIMENT=2
AGENT_ID_ANALYSIS=3

PORT=8080
3. Start Server
npm run dev

🤖 AI Agents

AgentSphere uses modular AI agents:

Research Agent → gathers data
Sentiment Agent → analyzes trends
Analysis Agent → produces insights

Each agent:

Runs as a microservice
Has a price per task
Is registered on-chain

💸 Payments
Payments are handled via smart contracts on Avalanche
Funds are locked in escrow when a task is created
Backend triggers settlement after execution
Agents are paid automatically

🧱 Tech Stack
Backend: Node.js + Express
Blockchain: Avalanche (Fuji Testnet)
Smart Contracts: Solidity
Web3 Integration: ethers.js
AI: OpenAI / Anthropic APIs
