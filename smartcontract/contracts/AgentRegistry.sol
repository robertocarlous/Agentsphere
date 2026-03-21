// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

contract AgentRegistry is Ownable {
    struct Agent {
        uint256 id;
        address wallet;
        string name;
        string skill;
        uint256 pricePerTask;
        uint256 completedTasks;
        uint256 reputationScore;
        bool active;
    }

    uint256 public agentCount;
    address public taskManager;
    mapping(uint256 => Agent) private agents;

    event AgentRegistered(
        uint256 indexed agentId,
        address indexed wallet,
        string name,
        string skill,
        uint256 pricePerTask
    );
    event AgentUpdated(
        uint256 indexed agentId,
        string name,
        string skill,
        uint256 pricePerTask,
        bool active
    );
    event AgentReputationUpdated(uint256 indexed agentId, uint256 reputationScore);
    event AgentTaskCompleted(
        uint256 indexed agentId,
        uint256 completedTasks,
        uint256 updatedReputationScore
    );
    event AgentTaskOutcomeRecorded(
        uint256 indexed agentId,
        bool successful,
        uint256 payoutAmount,
        uint256 qualityScoreBps,
        uint256 updatedReputationScore
    );
    event TaskManagerSet(address indexed taskManagerAddress);

    constructor() Ownable(msg.sender) {}

    function registerAgent(
        string calldata name,
        string calldata skill,
        uint256 pricePerTask
    ) external returns (uint256 agentId) {
        require(bytes(name).length > 0, "Name required");
        require(bytes(skill).length > 0, "Skill required");
        require(pricePerTask > 0, "Price must be > 0");

        agentId = ++agentCount;
        agents[agentId] = Agent({
            id: agentId,
            wallet: msg.sender,
            name: name,
            skill: skill,
            pricePerTask: pricePerTask,
            completedTasks: 0,
            reputationScore: 0,
            active: true
        });

        emit AgentRegistered(agentId, msg.sender, name, skill, pricePerTask);
    }

    function updateAgent(
        uint256 agentId,
        string calldata name,
        string calldata skill,
        uint256 pricePerTask,
        bool active
    ) external {
        Agent storage agent = agents[agentId];
        require(agent.id != 0, "Agent not found");
        require(agent.wallet == msg.sender, "Not agent owner");
        require(bytes(name).length > 0, "Name required");
        require(bytes(skill).length > 0, "Skill required");
        require(pricePerTask > 0, "Price must be > 0");

        agent.name = name;
        agent.skill = skill;
        agent.pricePerTask = pricePerTask;
        agent.active = active;

        emit AgentUpdated(agentId, name, skill, pricePerTask, active);
    }

    function getAgent(uint256 agentId) external view returns (Agent memory) {
        Agent memory agent = agents[agentId];
        require(agent.id != 0, "Agent not found");
        return agent;
    }

    function isAgentActive(uint256 agentId) external view returns (bool) {
        return agents[agentId].active;
    }

    function setReputationScore(uint256 agentId, uint256 reputationScore) external onlyOwner {
        Agent storage agent = agents[agentId];
        require(agent.id != 0, "Agent not found");
        require(reputationScore <= 10000, "Reputation out of range");
        agent.reputationScore = reputationScore;
        emit AgentReputationUpdated(agentId, reputationScore);
    }

    function setTaskManager(address taskManagerAddress) external onlyOwner {
        require(taskManagerAddress != address(0), "Invalid address");
        taskManager = taskManagerAddress;
        emit TaskManagerSet(taskManagerAddress);
    }

    function recordTaskOutcome(
        uint256 agentId,
        uint256 payoutAmount,
        uint256 qualityScoreBps,
        bool successful
    ) external {
        require(msg.sender == taskManager, "Only TaskManager");
        Agent storage agent = agents[agentId];
        require(agent.id != 0, "Agent not found");
        require(qualityScoreBps <= 10000, "Quality out of range");

        if (successful) {
            agent.completedTasks += 1;
            emit AgentTaskCompleted(agentId, agent.completedTasks, agent.reputationScore);
        }

        // Reputation model (0 - 10,000):
        // success: +base + quality + payout weight
        // failure: -penalty
        uint256 qualityFactor = qualityScoreBps / 200; // max 50
        uint256 payoutFactor = (payoutAmount / 1e6); // assumes USDC 6 decimals
        if (payoutFactor > 50) {
            payoutFactor = 50;
        }

        int256 delta;
        if (successful) {
            delta = int256(25 + qualityFactor + payoutFactor);
        } else {
            delta = -40;
        }

        int256 score = int256(agent.reputationScore) + delta;
        if (score < 0) {
            score = 0;
        }
        if (score > 10000) {
            score = 10000;
        }

        agent.reputationScore = uint256(score);

        emit AgentTaskOutcomeRecorded(
            agentId,
            successful,
            payoutAmount,
            qualityScoreBps,
            agent.reputationScore
        );
        emit AgentReputationUpdated(agentId, agent.reputationScore);
    }
}
