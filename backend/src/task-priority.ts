const dayMs = 24 * 60 * 60 * 1000;

export function suggestTaskPriority(
  title: string,
  description?: string,
  dueDate?: Date,
  now = new Date(),
): "HIGH" | "MEDIUM" | "LOW" {
  const text = `${title} ${description ?? ""}`;
  const urgent = /\b(?:urgent|asap)\b/i.test(text) || text.includes("عاجل");

  if (urgent) {
    return "HIGH";
  }

  if (!dueDate) {
    return "MEDIUM";
  }

  const timeLeft = dueDate.getTime() - now.getTime();

  if (timeLeft <= dayMs) {
    return "HIGH";
  }

  return timeLeft <= 3 * dayMs ? "MEDIUM" : "LOW";
}
