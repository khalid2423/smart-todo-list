import TaskBoard from "./TaskBoard";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

const inputStyle =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 focus:border-teal-700 focus:outline-2 focus:outline-teal-700";
const buttonStyle =
  "w-full rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white hover:bg-teal-900 disabled:opacity-60";

async function refreshSession(signal: AbortSignal): Promise<string | null> {
  const response = await fetch("/auth/refresh", { method: "POST", signal });

  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Session refresh failed");

  const data = await response.json();
  if (typeof data.accessToken !== "string") {
    throw new Error("Missing access token");
  }

  return data.accessToken;
}

export default function App() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    void refreshSession(controller.signal)
      .then((token) => {
        if (!controller.signal.aborted) setAccessToken(token);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("تعذّر استعادة الجلسة. تقدر تحاول تسجيل الدخول.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!accessToken) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void refreshSession(controller.signal)
        .then((token) => {
          if (!controller.signal.aborted) {
            setAccessToken((current) => current === accessToken ? token : current);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setError("تعذّر تجديد الجلسة.");
          }
        });
    }, 14 * 60 * 1000);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const checkingCode = step === "code";
      const response = await fetch(
        checkingCode ? "/auth/verify-otp" : "/auth/request-otp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(checkingCode ? { email, code } : { email }),
        },
      );

      if (!response.ok) {
        if (response.status === 429) {
          setError("انتظر قليلًا ثم حاول مرة ثانية.");
        } else if (checkingCode && response.status === 401) {
          setError("الرمز غير صحيح أو انتهت صلاحيته.");
        } else {
          setError("تعذّر إكمال الطلب. تحقق من البيانات وحاول مرة ثانية.");
        }
        return;
      }

      if (checkingCode) {
        const data = await response.json();
        if (typeof data.accessToken !== "string") {
          throw new Error("Missing access token");
        }
        setAccessToken(data.accessToken);
        setCode("");
      } else {
        setStep("code");
      }
    } catch {
      setError("تعذّر الاتصال بالخادم. حاول مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setError("");
    setBusy(true);

    try {
      const response = await fetch("/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");

      setAccessToken(null);
      setStep("email");
    } catch {
      setError("تعذّر تسجيل الخروج. حاول مرة ثانية.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main lang="ar" dir="rtl" className="grid min-h-screen place-items-center bg-slate-100 p-5">
      <section className={`w-full ${accessToken ? "max-w-2xl" : "max-w-md"} rounded-3xl border border-slate-200 bg-white p-8 shadow-sm`}>
        <p className="font-semibold text-teal-800">Smart To-Do</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          {accessToken ? "مهامي" : step === "email" ? "تسجيل الدخول" : "تحقّق من بريدك"}
        </h1>

        {restoring ? (
          <p role="status" className="mt-6 text-slate-600">جارٍ استعادة الجلسة…</p>
        ) : accessToken ? (
          <>
            <TaskBoard accessToken={accessToken} />
            <button className="mt-6 text-sm font-semibold text-teal-800 underline"
              disabled={busy} onClick={logout}>
              تسجيل الخروج
            </button>
          </>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            {step === "email" ? (
              <label className="block space-y-2 font-medium text-slate-800">
                <span>البريد الإلكتروني</span>
                <input
                  className={inputStyle}
                  dir="ltr"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
            ) : (
              <label className="block space-y-2 font-medium text-slate-800">
                <span>الرمز المرسل إلى <bdi>{email}</bdi></span>
                <input
                  className={inputStyle}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ""))}
                  required
                />
              </label>
            )}

            <button className={buttonStyle} disabled={busy}>
              {busy ? "جارٍ التنفيذ…" : step === "email" ? "أرسل رمز التحقق" : "تحقّق وسجّل الدخول"}
            </button>

            {step === "code" && (
              <button
                className="text-sm font-semibold text-teal-800 underline"
                type="button"
                disabled={busy}
                onClick={() => {
                  setCode("");
                  setError("");
                  setStep("email");
                }}
              >
                الرجوع إلى البريد وإعادة الإرسال
              </button>
            )}
          </form>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      </section>
    </main>
  );
}
