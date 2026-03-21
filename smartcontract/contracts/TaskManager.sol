// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./AgentRegistry.sol";

contract TaskManager is Ownable, ReentrancyGuard {
    enum TaskStatus {
        Created,
        Completed,
        Cancelled
    }

    struct Task {
        uint256 id;
        address creator;
        string prompt;
        TaskStatus status;
        uint256 budget;
        bool settled;
    }

    uint256 public taskCount;
    AgentRegistry public immutable agentRegistry;
    address public orchestrator;

    mapping(uint256 => Task) public tasks;
    mapping(uint256 => uint256[]) private taskCompletedAgents;

    event TaskCreated(
        uint256 indexed taskId,
        address indexed creator,
        string prompt,
        uint256 budget
    );
    event TaskCompletedAgentRecorded(uint256 indexed taskId, uint256 indexed agentId);
    event ExternalPaymentRecorded(
        uint256 indexed taskId,
        uint256 indexed agentId,
        uint256 amount,
        bytes32 paymentRef
    );
    event TaskSettled(
        uint256 indexed taskId,
        uint256 paidOut,
        uint256 refunded
    );
    event TaskCancelled(uint256 indexed taskId, uint256 refundedAmount);
    event OrchestratorUpdated(address indexed orchestratorAddress);

    modifier onlyOrchestrator() {
        require(msg.sender == orchestrator, "Only orchestrator");
        _;
    }

    constructor(address registryAddress) Ownable(msg.sender) {
        require(registryAddress != address(0), "Invalid registry");
        agentRegistry = AgentRegistry(registryAddress);
    }

    function setOrchestrator(address orchestratorAddress) external onlyOwner {
        require(orchestratorAddress != address(0), "Invalid orchestrator");
        orchestrator = orchestratorAddress;
        emit OrchestratorUpdated(orchestratorAddress);
    }

    function createTask(string calldata prompt, uint256 budgetUsdc) external returns (uint256 taskId) {
        require(bytes(prompt).length > 0, "Prompt required");
        require(budgetUsdc > 0, "Budget required");

        taskId = ++taskCount;
        tasks[taskId] = Task({
            id: taskId,
            creator: msg.sender,
            prompt: prompt,
            status: TaskStatus.Created,
            budget: budgetUsdc,
            settled: false
        });

        emit TaskCreated(taskId, msg.sender, prompt, budgetUsdc);
    }

    function settleTaskFromBackend(
        uint256 taskId,
        uint256[] calldata agentIds,
        uint256[] calldata payouts,
        uint256[] calldata qualityScoresBps,
        bool[] calldata successFlags,
        bytes32[] calldata paymentRefs
    ) external onlyOrchestrator nonReentrant {
        Task storage task = tasks[taskId];
        require(task.id != 0, "Task not found");
        require(task.status == TaskStatus.Created, "Task not open");
        require(!task.settled, "Already settled");
        require(agentIds.length == payouts.length, "Length mismatch");
        require(agentIds.length == qualityScoresBps.length, "Length mismatch");
        require(agentIds.length == successFlags.length, "Length mismatch");
        require(agentIds.length == paymentRefs.length, "Length mismatch");
        require(agentIds.length > 0, "No agents provided");

        uint256 paidOut = 0;
        for (uint256 i = 0; i < agentIds.length; i++) {
            paidOut += _processAgentOutcome(
                taskId,
                agentIds[i],
                payouts[i],
                qualityScoresBps[i],
                successFlags[i],
                paymentRefs[i]
            );
            require(paidOut <= task.budget, "Budget exceeded");
        }

        task.status = TaskStatus.Completed;
        task.settled = true;
        emit TaskSettled(taskId, paidOut, 0);
    }

    function preflightCheck(
        uint256 taskId,
        uint256[] calldata agentIds
    ) external view returns (uint256 totalRequiredCost, bool fitsBudget) {
        Task memory task = tasks[taskId];
        require(task.id != 0, "Task not found");
        require(!task.settled, "Task already settled");

        for (uint256 i = 0; i < agentIds.length; i++) {
            AgentRegistry.Agent memory agent = agentRegistry.getAgent(agentIds[i]);
            require(agent.active, "Agent inactive");
            totalRequiredCost += agent.pricePerTask;
        }

        fitsBudget = totalRequiredCost <= task.budget;
    }

    function _processAgentOutcome(
        uint256 taskId,
        uint256 agentId,
        uint256 payout,
        uint256 qualityScoreBps,
        bool successful,
        bytes32 paymentRef
    ) internal returns (uint256 paidAmount) {
        AgentRegistry.Agent memory agent = agentRegistry.getAgent(agentId);
        require(agent.active, "Agent inactive");
        require(qualityScoreBps <= 10000, "Quality out of range");
        if (successful) {
            require(payout >= agent.pricePerTask, "Payout below agent price");
            require(paymentRef != bytes32(0), "Missing payment ref");
        }

        if (payout > 0) {
            paidAmount = payout;
            emit ExternalPaymentRecorded(taskId, agentId, payout, paymentRef);
        }

        agentRegistry.recordTaskOutcome(agentId, payout, qualityScoreBps, successful);
        if (successful) {
            taskCompletedAgents[taskId].push(agentId);
            emit TaskCompletedAgentRecorded(taskId, agentId);
        }
    }

    function getCompletedAgents(uint256 taskId) external view returns (uint256[] memory) {
        return taskCompletedAgents[taskId];
    }

    function cancelTask(uint256 taskId) external nonReentrant {
        Task storage task = tasks[taskId];
        require(task.id != 0, "Task not found");
        require(msg.sender == task.creator, "Only task creator");
        require(task.status == TaskStatus.Created, "Task cannot be cancelled");
        require(!task.settled, "Already settled");

        task.status = TaskStatus.Cancelled;
        task.settled = true;
        emit TaskCancelled(taskId, 0);
    }
}
