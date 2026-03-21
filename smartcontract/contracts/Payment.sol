// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract Payment is Ownable {
    using SafeERC20 for IERC20;

    address public taskManager;
    IERC20 public immutable usdcToken;
    mapping(uint256 => uint256) public taskEscrowBalance;

    modifier onlyTaskManager() {
        require(msg.sender == taskManager, "Only TaskManager");
        _;
    }

    event TaskManagerSet(address indexed taskManagerAddress);
    event Deposited(uint256 indexed taskId, address indexed payer, uint256 amount);
    event AgentPaid(uint256 indexed taskId, address indexed agentWallet, uint256 amount);
    event Refunded(uint256 indexed taskId, address indexed recipient, uint256 amount);

    constructor(address usdcAddress) Ownable(msg.sender) {
        require(usdcAddress != address(0), "Invalid USDC address");
        usdcToken = IERC20(usdcAddress);
    }

    function setTaskManager(address taskManagerAddress) external onlyOwner {
        require(taskManager == address(0), "TaskManager already set");
        require(taskManagerAddress != address(0), "Invalid address");
        taskManager = taskManagerAddress;
        emit TaskManagerSet(taskManagerAddress);
    }

    function depositForTask(
        uint256 taskId,
        address payer,
        uint256 amount
    ) external onlyTaskManager {
        require(payer != address(0), "Invalid payer");
        require(amount > 0, "No funds sent");

        usdcToken.safeTransferFrom(payer, address(this), amount);
        taskEscrowBalance[taskId] += amount;
        emit Deposited(taskId, payer, amount);
    }

    function payAgent(
        uint256 taskId,
        address payable agentWallet,
        uint256 amount
    ) external onlyTaskManager {
        require(agentWallet != address(0), "Invalid wallet");
        require(amount > 0, "Amount must be > 0");
        require(taskEscrowBalance[taskId] >= amount, "Insufficient task escrow");

        taskEscrowBalance[taskId] -= amount;

        usdcToken.safeTransfer(agentWallet, amount);

        emit AgentPaid(taskId, agentWallet, amount);
    }

    function refundRemainder(
        uint256 taskId,
        address payable recipient,
        uint256 amount
    ) external onlyTaskManager {
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be > 0");
        require(taskEscrowBalance[taskId] >= amount, "Insufficient task escrow");

        taskEscrowBalance[taskId] -= amount;

        usdcToken.safeTransfer(recipient, amount);

        emit Refunded(taskId, recipient, amount);
    }
}
