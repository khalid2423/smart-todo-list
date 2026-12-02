import { useState } from "react";
import type { FormEvent } from "react";

type EditableTask = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "TODO" | "IN_PROGRESS" | "DONE";
};

function toRiyadhInput(value: string | null | undefined) {
  if (!value) return "";
  const shifted = new Date(new Date(value).getTime() + 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

type Props = {
  task?: EditableTask;
  accessToken: string;
  onCreated: () => void;
};

const fieldStyle =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900";

export default function TaskForm({ accessToken, onCreated, task }: Props) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get("title") ?? "").trim();
    const description = String(fields.get("description") ?? "").trim();
    const dueDate = String(fields.get("dueDate") ?? "");
    const priority = String(fields.get("priority") ?? "");
    const status = String(fields.get("status") ?? "");

    setError("");
    setMessage("");

    if (!title) {
      setError("اكتب عنوان المهمة.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(task ? `/tasks/${task.id}` : "/tasks", {
        method: task ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          ...(task ? { description: description || null } : description ? { description } : {}),
          ...(dueDate
            ? { dueDate: new Date(`${dueDate}+03:00`).toISOString() }
            : task ? { dueDate: null } : {}),
          ...(task ? { status } : {}),
          ...(priority ? { priority } : {}),
        }),
      });

      if (response.status === 401) {
        setError("انتهت صلاحية الجلسة. سجّل الدخول مرة ثانية.");
        return;
      }
      if (!response.ok) {
        setError("تعذّر حفظ المهمة. تحقق من البيانات وحاول مرة ثانية.");
        return;
      }

      if (!task) form.reset();
      setMessage(task ? "تم حفظ التعديلات." : "تمت إضافة المهمة.");
      onCreated();
    } catch {
      setError("تعذّر حفظ المهمة. حاول مرة ثانية.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <summary className="cursor-pointer font-semibold text-teal-800">{task ? "تعديل المهمة" : "إضافة مهمة"}</summary>
      <form className="mt-4 space-y-4" onSubmit={createTask}>
        <label className="block space-y-1">
          <span>عنوان المهمة</span>
          <input name="title" defaultValue={task?.title} className={fieldStyle} dir="auto" maxLength={200} required />
        </label>
        <label className="block space-y-1">
          <span>الوصف (اختياري)</span>
          <textarea name="description" defaultValue={task?.description ?? ""} className={fieldStyle} dir="auto" maxLength={2000} rows={2} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1">
            <span>موعد التسليم (بتوقيت الرياض)</span>
            <input name="dueDate" defaultValue={toRiyadhInput(task?.dueDate)} className={fieldStyle} type="datetime-local" />
          </label>
          <label className="block space-y-1">
            <span>الأولوية</span>
            <select name="priority" defaultValue={task?.priority ?? ""} className={fieldStyle}>
              {!task && <option value="">اقتراح تلقائي</option>}
              <option value="HIGH">عالية</option>
              <option value="MEDIUM">متوسطة</option>
              <option value="LOW">منخفضة</option>
            </select>
          </label>
        </div>
        {task && (
          <label className="block space-y-1">
            <span>الحالة</span>
            <select name="status" defaultValue={task.status} className={fieldStyle}>
              <option value="TODO">لم تبدأ</option>
              <option value="IN_PROGRESS">قيد التنفيذ</option>
              <option value="DONE">مكتملة</option>
            </select>
          </label>
        )}
        <button className="rounded-xl bg-teal-800 px-4 py-2 font-semibold text-white disabled:opacity-60"
          disabled={saving}>
          {saving ? "جارٍ الحفظ…" : "حفظ المهمة"}
        </button>
        {message && <p role="status" className="text-sm text-teal-800">{message}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </details>
  );
}
