const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AgentSphere MVP flow", function () {
    async function deployContracts() {
        const [deployer, creator, orchestrator, researchAgent, sentimentAgent] = await ethers.getSigners();

        const Registry = await ethers.getContractFactory("AgentRegistry");
        const registry = await Registry.connect(deployer).deploy();
        await registry.waitForDeployment();

        const TaskManager = await ethers.getContractFactory("TaskManager");
        const taskManager = await TaskManager.connect(deployer).deploy(await registry.getAddress());
        await taskManager.waitForDeployment();

        await registry.connect(deployer).setTaskManager(await taskManager.getAddress());
        await taskManager.connect(deployer).setOrchestrator(orchestrator.address);

        return { creator, orchestrator, researchAgent, sentimentAgent, registry, taskManager };
    }

    it("settles from backend with x402 payment refs and updates reputation", async function () {
        const { creator, orchestrator, researchAgent, sentimentAgent, registry, taskManager } = await deployContracts();

        await registry.connect(researchAgent).registerAgent("Research Agent", "research", 100_000);
        await registry.connect(sentimentAgent).registerAgent("Sentiment Agent", "sentiment", 200_000);

        await taskManager.connect(creator).createTask("Research NFT launch strategy", 400_000);

        await taskManager.connect(orchestrator).settleTaskFromBackend(
            1,
            [1, 2],
            [100_000, 200_000],
            [9000, 8000],
            [true, true],
            [ethers.id("x402:payment-1"), ethers.id("x402:payment-2")]
        );

        const task = await taskManager.tasks(1);
        expect(task.status).to.equal(1); // Completed

        const agentOne = await registry.getAgent(1);
        const agentTwo = await registry.getAgent(2);
        expect(agentOne.completedTasks).to.equal(1);
        expect(agentTwo.completedTasks).to.equal(1);
        expect(agentOne.reputationScore).to.equal(70); // 25 + 45 + 0
        expect(agentTwo.reputationScore).to.equal(65); // 25 + 40 + 0
    });

    it("only owner can set task manager in registry", async function () {
        const [deployer, other] = await ethers.getSigners();
        const Registry = await ethers.getContractFactory("AgentRegistry");
        const registry = await Registry.connect(deployer).deploy();
        await registry.waitForDeployment();

        await expect(registry.connect(other).setTaskManager(other.address)).to.be.reverted;
    });

    it("only orchestrator can settle task from backend", async function () {
        const { creator, orchestrator, researchAgent, registry, taskManager } = await deployContracts();

        await registry.connect(researchAgent).registerAgent("Research Agent", "research", 100_000);
        await taskManager.connect(creator).createTask("Analyze market", 200_000);

        await expect(
            taskManager.connect(creator).settleTaskFromBackend(
                1,
                [1],
                [100_000],
                [7000],
                [true],
                [ethers.id("x402:payment-3")]
            )
        ).to.be.revertedWith("Only orchestrator");

        await taskManager.connect(orchestrator).settleTaskFromBackend(
            1,
            [1],
            [100_000],
            [7000],
            [true],
            [ethers.id("x402:payment-3")]
        );
    });

    it("preflightCheck returns required cost and budget fit", async function () {
        const { creator, researchAgent, sentimentAgent, registry, taskManager } = await deployContracts();

        await registry.connect(researchAgent).registerAgent("Research Agent", "research", 150_000);
        await registry.connect(sentimentAgent).registerAgent("Sentiment Agent", "sentiment", 100_000);

        await taskManager.connect(creator).createTask("Need 2 agent pipeline", 200_000);

        const [requiredCost, fits] = await taskManager.preflightCheck(1, [1, 2]);
        expect(requiredCost).to.equal(250_000);
        expect(fits).to.equal(false);
    });

    it("reverts when successful payout is below registered agent price", async function () {
        const { creator, orchestrator, researchAgent, registry, taskManager } = await deployContracts();

        await registry.connect(researchAgent).registerAgent("Research Agent", "research", 150_000);

        await taskManager.connect(creator).createTask("Analyze market", 200_000);

        await expect(
            taskManager.connect(orchestrator).settleTaskFromBackend(
                1,
                [1],
                [100_000],
                [8000],
                [true],
                [ethers.id("x402:payment-4")]
            )
        ).to.be.revertedWith("Payout below agent price");
    });

    it("reverts successful settlement when x402 paymentRef is missing", async function () {
        const { creator, orchestrator, researchAgent, registry, taskManager } = await deployContracts();

        await registry.connect(researchAgent).registerAgent("Research Agent", "research", 100_000);
        await taskManager.connect(creator).createTask("Analyze market", 200_000);

        await expect(
            taskManager.connect(orchestrator).settleTaskFromBackend(
                1,
                [1],
                [100_000],
                [9000],
                [true],
                [ethers.ZeroHash]
            )
        ).to.be.revertedWith("Missing payment ref");
    });
});
