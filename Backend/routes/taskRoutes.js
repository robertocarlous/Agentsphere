const express = require("express");

const { executeChainTask, getChainTaskStatus } = require("../controllers/taskController");

const router = express.Router();

// On-chain task flow: user creates task on TaskManager, then backend executes + settles.
router.post("/tasks/execute", executeChainTask);
router.get("/tasks/execute/:chainTaskId", getChainTaskStatus);

module.exports = router;
