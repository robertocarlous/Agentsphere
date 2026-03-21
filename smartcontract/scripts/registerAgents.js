const hre = require("hardhat");

async function main() {
    const registryAddress = process.env.REGISTRY_ADDRESS;
    if (!registryAddress) {
        throw new Error("Missing REGISTRY_ADDRESS");
    }
    const registry = await hre.ethers.getContractAt("AgentRegistry", registryAddress);

    const actions = [
        { name: "Research Agent", skill: "research", price: 150_000 },
        { name: "Sentiment Agent", skill: "sentiment", price: 100_000 },
        { name: "Analysis Agent", skill: "analysis", price: 120_000 },
    ];

    for (const a of actions) {
        const tx = await registry.registerAgent(a.name, a.skill, a.price);
        await tx.wait();
        const id = await registry.agentCount();
        console.log(`${a.name} -> agentId: ${id.toString()}`);
    }
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
