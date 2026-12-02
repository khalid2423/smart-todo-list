import TaskForm from "./TaskForm";
import { useEffect, useState } from "react";

const labels = {
  LOW: "منخفضة",
  MEDIUM: "متوسطة",
  HIGH: "عالية",
  TODO: "لم تبدأ",
  IN_PROGRESS: "قيد التنفيذ",
  DONE: "مكتملة",
};

type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "TODO" | "IN_PROGRESS" | "DONE";
};

const dateFormat = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Riyadh",
});

export default function TaskBoard({ accessToken }: { accessToken: string }) {
  const [view, setView] = useState<"all" | "today">("all");
  const [revision, setRevision] = useState(0);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadTasks() {
      try {
        const response = await fetch(view === "today" ? "/tasks/today" : "/tasks", {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(response.status === 401
            ? "انتهت صلاحية الجلسة. سجّل الدخول مرة ثانية."
            : "تعذّر تحميل المهام.");
        }

        const data: { tasks: Task[] } = await response.json();
        if (!controller.signal.aborted) setTasks(data.tasks);
      } catch (problem) {
        if (!controller.signal.aborted) {
          setError(problem instanceof Error ? problem.message : "تعذّر تحميل المهام.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadTasks();
    return () => controller.abort();
  }, [accessToken, view, revision]);

  function reloadTasks() {
    setLoading(true);
    setError("");
    setRevision((current) => current + 1);
  }

  async function deleteTask(task: Task) {
    if (!window.confirm(`حذف مهمة «${task.title}»؟`)) return;

    setActionError("");
    setDeletingId(task.id);

    try {
      const response = await fetch(`/tasks/${task.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (response.status === 401) {
        setActionError("انتهت صلاحية الجلسة. سجّل الدخول مرة ثانية.");
        return;
      }
      if (!response.ok && response.status !== 404) {
        setActionError("تعذّر حذف المهمة.");
        return;
      }

      reloadTasks();
    } catch {
      setActionError("تعذّر حذف المهمة. حاول مرة ثانية.");
    } finally {
      setDeletingId(null);
    }
  }

  function changeView(next: "all" | "today") {
    if (next === view) return;
    setLoading(true);
    setError("");
    setView(next);
  }

  function tabStyle(selected: boolean) {
    return selected
      ? "rounded-xl bg-teal-800 px-4 py-2 font-semibold text-white"
      : "rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-800";
  }

  return (
    <div className="mt-6 space-y-4">
      <nav aria-label="عرض المهام" className="flex gap-2">
        <button className={tabStyle(view === "all")} aria-pressed={view === "all"}
          onClick={() => changeView("all")}>كل المهام</button>
        <button className={tabStyle(view === "today")} aria-pressed={view === "today"}
          onClick={() => changeView("today")}>اليوم</button>
      </nav>

      <TaskForm accessToken={accessToken} onCreated={() => {
        setView("all");
        setLoading(true);
        setError("");
        setRevision((current) => current + 1);
      }} />

      {actionError && <p role="alert" className="text-red-700">{actionError}</p>}

      {loading ? <p role="status">جارٍ تحميل المهام…</p>
        : error ? <p role="alert" className="text-red-700">{error}</p>
        : tasks.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-4 text-slate-600">
            {view === "today" ? "ما عندك مهام غير مكتملة موعدها اليوم." : "ما عندك مهام بعد."}
          </p>
        ) : (
          <ul className="space-y-3">
            {tasks.map((task) => (
              <li key={task.id} className="rounded-xl border border-slate-200 p-4">
                <h2 dir="auto" className="font-semibold text-slate-900">{task.title}</h2>
                {task.description && <p dir="auto" className="mt-1 text-slate-700">{task.description}</p>}
                <p className="mt-2 text-sm text-slate-600">
                  {labels[task.status]} · الأولوية {labels[task.priority]}
                </p>
                {task.dueDate && (
                  <time dateTime={task.dueDate} className="mt-1 block text-sm text-slate-600">
                    {dateFormat.format(new Date(task.dueDate))}
                  </time>
                )}
                <div className="mt-4 space-y-2">
                  <TaskForm task={task} accessToken={accessToken} onCreated={reloadTasks} />
                  <button type="button" disabled={deletingId !== null}
                    onClick={() => void deleteTask(task)}
                    className="text-sm font-semibold text-red-700 underline disabled:opacity-60">
                    {deletingId === task.id ? "جارٍ الحذف…" : "حذف المهمة"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
