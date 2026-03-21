const hre = require("hardhat");

async function main() {
    const [deployer] = await hre.ethers.getSigners();
    const orchestratorAddress = process.env.ORCHESTRATOR_ADDRESS || deployer.address;

    const agentRegistryFactory = await hre.ethers.getContractFactory("AgentRegistry");
    const agentRegistry = await agentRegistryFactory.deploy();
    await agentRegistry.waitForDeployment();

    const taskManagerFactory = await hre.ethers.getContractFactory("TaskManager");
    const taskManager = await taskManagerFactory.deploy(await agentRegistry.getAddress());
    await taskManager.waitForDeployment();

    await agentRegistry.setTaskManager(await taskManager.getAddress());
    await taskManager.setOrchestrator(orchestratorAddress);

    console.log("AgentRegistry:", await agentRegistry.getAddress());
    console.log("TaskManager:", await taskManager.getAddress());
    console.log("Orchestrator:", orchestratorAddress);
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
