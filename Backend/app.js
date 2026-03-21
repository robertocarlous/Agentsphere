const express = require("express");
const cors = require("cors");

const taskRoutes = require("./routes/taskRoutes");
const agentRoutes = require("./routes/agentRoutes");
const { healthRouter } = require("./routes/healthRoutes");
const { errorHandler } = require("./utils/errorHandler");

function createServer() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", healthRouter);
  app.use("/api", agentRoutes);
  app.use("/api", taskRoutes);

  app.use(errorHandler);

  return app;
}

module.exports = { createServer };

