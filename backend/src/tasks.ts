import { suggestTaskPriority } from "./task-priority";
import { Router } from "express";
import { prisma } from "./db";
import { verifyAccessToken } from "./session";

export const taskRouter = Router();

taskRouter.use((req, res, next) => {
  const credentials = req.get("Authorization")?.match(/^Bearer (\S+)$/i);

  if (!credentials) {
    return res.status(401).json({ error: "Sign in to access your tasks." });
  }

  try {
    res.locals.userId = verifyAccessToken(credentials[1]);
  } catch {
    return res.status(401).json({ error: "Invalid or expired access token." });
  }

  next();
});

taskRouter.get("/", async (_req, res) => {
  const tasks = await prisma.task.findMany({
    where: { userId: res.locals.userId },
    orderBy: { createdAt: "desc" },
  });

  return res.json({ tasks });
});

import { json } from "express";
import { z } from "zod";

const createTaskBody = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  dueDate: z.string().datetime({ offset: true }).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
});

taskRouter.post("/", json({ limit: "8kb" }), async (req, res) => {
  const input = createTaskBody.safeParse(req.body);

  if (!input.success) {
    return res.status(400).json({ error: "Invalid task details." });
  }

  const { dueDate, ...fields } = input.data;
  const task = await prisma.task.create({
    data: {
      ...fields,
      priority: fields.priority ?? suggestTaskPriority(
        fields.title,
        fields.description,
        dueDate ? new Date(dueDate) : undefined,
      ),
      userId: res.locals.userId,
      ...(dueDate ? { dueDate: new Date(dueDate) } : {}),
    },
  });

  return res.status(201).json({ task });
});

const taskIdSchema = z.string().uuid();

const updateTaskBody = createTaskBody.extend({
  description: z.string().trim().max(2000).nullable().optional(),
  dueDate: z.string().datetime({ offset: true }).nullable().optional(),
}).partial().strict();

taskRouter.patch("/:id", json({ limit: "8kb" }), async (req, res) => {
  const id = taskIdSchema.safeParse(req.params.id);
  const input = updateTaskBody.safeParse(req.body);

  if (!id.success || !input.success || Object.keys(input.data).length === 0) {
    return res.status(400).json({ error: "Invalid task update." });
  }

  const { dueDate, ...fields } = input.data;
  const data = {
    ...fields,
    ...(dueDate !== undefined
      ? { dueDate: dueDate === null ? null : new Date(dueDate) }
      : {}),
  };

  const [task] = await prisma.task.updateManyAndReturn({
    where: { id: id.data, userId: res.locals.userId },
    data,
  });

  if (!task) {
    return res.status(404).json({ error: "Task not found." });
  }

  return res.json({ task });
});

taskRouter.delete("/:id", async (req, res) => {
  const id = taskIdSchema.safeParse(req.params.id);

  if (!id.success) {
    return res.status(400).json({ error: "Invalid task ID." });
  }

  const deleted = await prisma.task.deleteMany({
    where: { id: id.data, userId: res.locals.userId },
  });

  if (deleted.count === 0) {
    return res.status(404).json({ error: "Task not found." });
  }

  return res.status(204).end();
});

const riyadhOffsetMs = 3 * 60 * 60 * 1000;
const oneDayMs = 24 * 60 * 60 * 1000;

taskRouter.get("/today", async (_req, res) => {
  const riyadhNow = new Date(Date.now() + riyadhOffsetMs);
  const midnight = Date.UTC(
    riyadhNow.getUTCFullYear(),
    riyadhNow.getUTCMonth(),
    riyadhNow.getUTCDate(),
  );
  const start = new Date(midnight - riyadhOffsetMs);
  const end = new Date(start.getTime() + oneDayMs);

  const tasks = await prisma.task.findMany({
    where: {
      userId: res.locals.userId,
      status: { not: "DONE" },
      dueDate: { gte: start, lt: end },
    },
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { id: "asc" }],
  });

  return res.json({ tasks });
});
