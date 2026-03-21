const express = require("express");

const {
  registerAgent,
  getAgent,
  updateAgent,
  getAgentEvents,
} = require("../controllers/agentController");

const router = express.Router();

router.post("/agents/register", registerAgent);
router.get("/agents/:agentId/events", getAgentEvents);
router.get("/agents/:agentId", getAgent);
router.put("/agents/:agentId", updateAgent);

module.exports = router;
