"use client";
import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "../brand";
import { Button } from "@/components/ui/button";
import { post } from "../session-action";
import {
  requestCode,
  verifyCode,
  resetToken,
  resetPassword,
  inbox,
  unavailable,
} from "@/lib/recovery";

function useCooldown() {
  const [seconds, set] = useState(0);
  const [deadline, setDeadline] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      set(left);
      if (!left) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  function start(duration: number) {
    set(duration);
    setDeadline(Date.now() + duration * 1000);
  }
  return [seconds, start] as const;
}
const labels = {
  email: "Email",
  otp: "Six-digit code",
  new_password: "New password",
  new_password_confirm: "Confirm new password",
};
export default function Recovery() {
  const [email, setEmail] = useState("");
  const [stage, step] = useState<"email" | "code" | "password">("email");
  const [grant, setGrant] = useState<{ token: string; expires: number } | null>(
    null,
  );
  const verified = stage === "password";
  const reset = stage !== "email";
  const [show, toggle] = useState(false);
  const [busy, pending] = useState(false);
  const [notice, announce] = useState("");
  const [error, alertUser] = useState("");
  const [fields, mark] = useState<Record<string, string>>({});
  const [sendWait, delaySend] = useCooldown();
  const [resetWait, delayReset] = useCooldown();
  const [verifyWait, delayVerify] = useCooldown();
  const change = useCallback(() => {
    step("email");
    setGrant(null);
    toggle(false);
    mark({});
    announce("");
    alertUser("");
  }, []);
  const expire = useCallback(() => {
    change();
    alertUser("Verification expired. Request another code.");
  }, [change]);
  useEffect(() => {
    if (!grant) return;
    const timer = setTimeout(expire, Math.max(0, grant.expires - Date.now()));
    function checkExpiry() {
      if (grant && Date.now() >= grant.expires) expire();
    }
    window.addEventListener("pageshow", checkExpiry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", checkExpiry);
    };
  }, [grant, expire]);
  function highlight(errors: Record<string, string>) {
    if (errors.email) change();
    mark(errors);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus(),
    );
  }
  async function run(
    action: "existing" | "verify-otp" | "forgot-password" | "reset-password",
    form?: HTMLFormElement,
  ) {
    const verifying = action === "verify-otp";
    const saving = action === "reset-password";
    if (
      busy ||
      (saving
        ? resetWait
        : verifying
          ? verifyWait
          : action === "forgot-password" && sendWait)
    )
      return;
    alertUser("");
    mark({});
    announce("");
    if (saving && (!grant || Date.now() >= grant.expires)) return expire();
    const result = (
      verifying ? verifyCode : saving ? resetPassword : requestCode
    ).safeParse({
      reset_token: grant?.token,
      email,
      ...(form ? Object.fromEntries(new FormData(form)) : {}),
    });
    if (!result.success)
      return highlight(
        Object.fromEntries(
          result.error.issues.map((i) => [i.path[0], i.message]),
        ),
      );
    setEmail(result.data.email);
    if (action === "existing") {
      step("code");
      return;
    }
    pending(true);
    try {
      const r = await post(action, result.data);
      if (r.status === 200) {
        if (verifying) {
          const result = resetToken.safeParse((await r.json()).reset_token);
          if (!result.success) return alertUser(unavailable);
          setGrant({ token: result.data, expires: Date.now() + 300000 });
          step("password");
          announce("Code verified. Set your new password within five minutes.");
          requestAnimationFrame(() =>
            document.getElementById("new_password")?.focus(),
          );
          return;
        }
        if (saving) {
          form?.reset();
          setEmail("");
          step("email");
          setGrant(null);
          location.replace("/login?changed=1");
          return;
        }
        step("code");
        delaySend(60);
        announce(inbox + " Check your spam folder too.");
        const code = document.getElementById("otp") as HTMLInputElement | null;
        if (code) code.value = "";
        requestAnimationFrame(() => document.getElementById("otp")?.focus());
      } else if (r.status === 429) {
        const retry = r.headers.get("Retry-After") ?? "60";
        const seconds = /^\d+$/.test(retry)
          ? Number(retry)
          : Math.ceil((Date.parse(retry) - Date.now()) / 1000);
        (saving ? delayReset : verifying ? delayVerify : delaySend)(
          Math.max(1, seconds || 60),
        );
        alertUser("Too many requests. Please wait...");
      } else if (r.status === 400) {
        const data = await r.json();
        if (data.fields?.reset_token) return expire();
        highlight(data.fields ?? {});
        alertUser("Check the highlighted fields.");
      } else
        alertUser(
          r.status === 403 ? "Reload the page and try again." : unavailable,
        );
    } catch {
      alertUser(unavailable);
    } finally {
      pending(false);
    }
  }
  const wait = stage === "code" ? verifyWait : reset ? resetWait : sendWait;
  return (
    <main className="panel">
      <Brand />
      <h2>
        {verified
          ? "Reset password"
          : reset
            ? "Verify email"
            : "Forgot password?"}
      </h2>
      <p role="status">{notice}</p>
      {reset ? (
        <>
          <p>
            {email}{" "}
            <button
              type="button"
              className="underline"
              disabled={busy}
              onClick={change}
            >
              Change email
            </button>
          </p>
          {!verified && (
            <p className="text-sm">
              Codes expire in 10 minutes. Five wrong guesses invalidate a code.
            </p>
          )}
        </>
      ) : (
        <p>Enter your account email to get a six-digit code.</p>
      )}
      <form
        key={stage}
        method="post"
        noValidate
        className="grid gap-4 my-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            verified
              ? "reset-password"
              : reset
                ? "verify-otp"
                : "forgot-password",
            e.currentTarget,
          );
        }}
      >
        {Object.entries(labels)
          .filter(([key]) =>
            verified
              ? key.startsWith("new_")
              : reset
                ? key === "otp"
                : key === "email",
          )
          .map(([key, label]) => {
            const secret = key.startsWith("new_");
            const code = key === "otp";
            return (
              <div key={key} className="relative min-w-0">
                <label htmlFor={key}>{label}</label>
                <input
                  required
                  id={key}
                  name={key}
                  readOnly={busy}
                  aria-invalid={!!fields[key]}
                  aria-describedby={fields[key] ? key + "-error" : undefined}
                  type={
                    secret && !show
                      ? "password"
                      : key === "email"
                        ? "email"
                        : "text"
                  }
                  autoComplete={
                    secret ? "new-password" : code ? "one-time-code" : "email"
                  }
                  inputMode={code ? "numeric" : undefined}
                  pattern={code ? "[0-9]{6}" : undefined}
                  maxLength={secret ? 128 : undefined}
                  {...(key === "email"
                    ? {
                        value: email,
                        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                          setEmail(e.target.value),
                      }
                    : {})}
                />
                {key === "new_password" && (
                  <button
                    type="button"
                    className="eye"
                    aria-label={show ? "Hide passwords" : "Show passwords"}
                    onClick={() => toggle(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                )}
                {fields[key] && (
                  <small id={key + "-error"}>{fields[key]}</small>
                )}
              </div>
            );
          })}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy || !!wait} className="pill w-full">
          {busy
            ? "Please wait…"
            : verified
              ? "Reset password"
              : reset
                ? "Verify code"
                : "Send code"}
          {wait > 0 && " (" + wait + "s)"}
        </Button>
      </form>
      {verified ? null : reset ? (
        <button
          disabled={busy || !!sendWait}
          className="underline disabled:opacity-60"
          onClick={() => run("forgot-password")}
        >
          Resend code{sendWait > 0 && " (" + sendWait + "s)"}
        </button>
      ) : (
        <button
          className="underline"
          disabled={busy}
          onClick={() => run("existing")}
        >
          I already have a code
        </button>
      )}
      {!verified && (
        <p className="text-sm my-4">
          Up to five sends per account per hour. The timer is a guide. Delivery
          may still be limited.
        </p>
      )}
      <a className="underline" href="/login">
        Back to sign in
      </a>
    </main>
  );
}
