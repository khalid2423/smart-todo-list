import { taskRouter } from "./tasks";
import { authRouter } from "./auth";
import express from "express";
import { prisma } from "./db";

const app = express();
const port = 3000;

app.use("/auth", authRouter);
app.use("/tasks", taskRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/health/db", async (_req, res) => {
  try {
    await prisma.user.count();
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Database health check failed", error);
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

const frontendDist = process.env.FRONTEND_DIST;

if (frontendDist) {
  app.use(express.static(frontendDist));
}

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
