"use client";
import { useEffect, useRef, useState, FormEvent } from "react";
import { profileLabels, limits } from "@/lib/users";
import Script from "next/script";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "@/components/ui/button";
import { message, post } from "./session-action";
type GoogleIdentity = {
  initialize(options: {
    client_id: string;
    callback: (result: { credential: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: Record<string, string>): void;
};

let initializedId = "";
let receive: ((credential: string) => void) | undefined;
function GoogleButton({
  register,
  disabled,
  onCredential,
}: {
  register: boolean;
  disabled: boolean;
  onCredential: (credential: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [clientId, configure] = useState("");
  const [ready, rendered] = useState(false);
  useEffect(() => {
    const accept = (value: string) => {
      if (!disabled && value) void onCredential(value);
    };
    receive = accept;
    return () => {
      if (receive === accept) receive = undefined;
    };
  }, [onCredential, disabled]);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/session/google", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((data) => configure(data.client_id?.trim() || ""))
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);

  if (failed)
    return (
      <p role="status">
        Google sign-in is unavailable. You can still use the form below.
      </p>
    );
  if (!clientId) return null;
  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        onError={() => fail(true)}
        onReady={() => {
          const id = (
            window as Window & { google?: { accounts: { id: GoogleIdentity } } }
          ).google?.accounts.id;
          if (!id || !container.current) return fail(true);
          try {
            if (initializedId !== clientId) {
              id.initialize({
                client_id: clientId,
                callback: ({ credential }) => receive?.(credential),
              });
              initializedId = clientId;
            }
            container.current.replaceChildren();
            id.renderButton(container.current, {
              type: "standard",
              locale: "en",
              theme: "outline",
              size: "large",
              shape: "pill",
              text: "continue_with",
            });
            rendered(container.current.childElementCount > 0);
          } catch {
            fail(true);
          }
        }}
      />
      <div inert={disabled} ref={container} className="flex justify-center" />
      {ready && (
        <div className="authDivider">
          {register ? "or register with email" : "or sign in with email"}
        </div>
      )}
    </>
  );
}

const labels = {
  username: "Username",
  email: "Email",
  password: "Password",
  password_confirm: "Confirm password",
  ...profileLabels,
};
export default function Form({
  changed = false,
  register = false,
  success = false,
  destination = "/dashboard",
}) {
  const [busy, setBusy] = useState(false),
    [show, toggle] = useState(false),
    [error, setError] = useState(""),
    [fields, setFields] = useState<Record<string, string>>({});
  const [google, setGoogle] = useState<{
    expires: number;
    credential: string;
    email: string;
    full_name: string;
  } | null>(null);
  const locked = useRef(false);

  const [retryAt, waitUntil] = useState(0);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(
      () => waitUntil(0),
      Math.max(0, retryAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [retryAt]);
  function resetGoogle(reason = "") {
    setGoogle(null);
    setFields({});
    setError(reason);
    setConflict(false);
    toggle(false);
  }
  useEffect(() => {
    if (!google) return;
    const timer = setTimeout(
      () => resetGoogle("Google sign-in expired. Continue with Google again."),
      Math.max(0, google.expires - Date.now()),
    );
    function leave() {
      resetGoogle();
    }
    window.addEventListener("pagehide", leave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
    };
  }, [google]);
  async function signInWithGoogle(
    credential: string,
    profile?: Record<string, unknown>,
  ) {
    if (locked.current || retryAt) return;
    if (google && Date.now() >= google.expires)
      return resetGoogle("Google sign-in expired. Continue with Google again.");
    setConflict(false);
    locked.current = true;
    setBusy(true);
    setError("");
    setFields({});
    try {
      const r = await post("google", { credential, profile });
      if (r.status === 200) {
        resetGoogle();
        return location.replace(destination);
      }
      const data = await r.json();
      if (r.status === 202) {
        if (profile) return resetGoogle("Please continue with Google again.");
        setGoogle({
          expires: Date.now() + 5 * 60 * 1000,
          credential,
          email: data.email,
          full_name: data.full_name,
        });
        requestAnimationFrame(() =>
          document.getElementById("full_name")?.focus(),
        );
        return;
      }
      if (r.status === 401)
        return resetGoogle(
          "Google sign-in expired or was rejected. Continue with Google again.",
        );
      if (r.status === 429)
        waitUntil(
          Date.now() + 1000 * (Number(r.headers.get("Retry-After")) || 60),
        );
      if (r.status === 409) {
        setConflict(true);
        setError(
          "This email or registration number is already in use. Sign in using your original method.",
        );
      } else
        setError(
          r.status === 400
            ? "Check your student details."
            : r.status === 403
              ? "Reload the page and try again."
              : message(r.status),
        );
      if (profile && (r.status === 400 || r.status === 409)) {
        setFields(data.fields || {});
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLInputElement>('input[aria-invalid="true"]')
            ?.focus(),
        );
      }
    } catch {
      setError(message(503));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const title = google
    ? "Complete your student profile"
    : register
      ? "Create account"
      : "Sign in";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || locked.current) return;
    const { username, password, password_confirm, email, ...profile } =
      Object.fromEntries(new FormData(e.currentTarget));
    if (google)
      return signInWithGoogle(google.credential, {
        ...profile,
        academic_year: Number(profile.academic_year),
      });
    setConflict(false);
    if (register && password !== password_confirm) {
      setFields({ password_confirm: "Passwords must match." });
      setError("Passwords must match.");
      return;
    }
    locked.current = true;
    setBusy(true);
    setError("");
    setFields({});
    try {
      const r = await post(
        register ? "register" : "login",
        register
          ? {
              username,
              email,
              password,
              password_confirm,
              profile: {
                ...profile,
                academic_year: Number(profile.academic_year),
              },
            }
          : { username, password },
      );
      if (r.ok)
        return location.replace(register ? "/login?registered=1" : destination);
      setFields((await r.json()).fields || {});
      setError(
        [400, 401, 409, 422].includes(r.status)
          ? register
            ? "Check your registration details."
            : "Incorrect email, username or password."
          : message(r.status),
      );
      if (r.status === 429) {
        setTimeout(
          () => {
            locked.current = false;
            setBusy(false);
          },
          (Number(r.headers.get("Retry-After")) || 60) * 1000,
        );
        return;
      }
    } catch {
      setError(message(503));
    }
    locked.current = false;
    setBusy(false);
  }
  return (
    <main className={"panel " + (register || google ? "wide" : "")}>
      <Brand />
      <h2>{title}</h2>
      {google ? (
        <p>
          Continue as {google.email} ·{" "}
          <button
            type="button"
            disabled={busy}
            className="underline"
            onClick={() => resetGoogle()}
          >
            Cancel
          </button>
        </p>
      ) : (
        <GoogleButton
          register={register}
          disabled={busy || !!retryAt}
          onCredential={signInWithGoogle}
        />
      )}
      {!google && changed && (
        <p role="status">Password changed. Sign in with your new password.</p>
      )}
      {!google && success && (
        <p role="status">Account created. Sign in to continue.</p>
      )}
      <form method="post" key={google ? "google" : "local"} onSubmit={submit}>
        <div
          className={
            register || google ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"
          }
        >
          {Object.entries(
            google
              ? profileLabels
              : register
                ? labels
                : { username: "Email or username", password: "Password" },
          ).map(([key, label]) => {
            const secret = key.startsWith("password"),
              bad = !!fields[key];
            return (
              <div key={key} className="relative">
                <label htmlFor={key}>{label}</label>
                {!register && secret && (
                  <a
                    className="float-right text-sm underline"
                    href="/forgot-password"
                  >
                    Forgot password?
                  </a>
                )}
                <input
                  id={key}
                  name={key}
                  defaultValue={
                    key === "full_name" ? google?.full_name : undefined
                  }
                  required
                  aria-invalid={bad}
                  aria-describedby={bad ? key + "-error" : undefined}
                  autoComplete={
                    secret
                      ? register
                        ? "new-password"
                        : "current-password"
                      : key === "phone_number"
                        ? "tel"
                        : key === "full_name"
                          ? "name"
                          : key
                  }
                  type={
                    secret && !show
                      ? "password"
                      : key === "email"
                        ? "email"
                        : key === "academic_year"
                          ? "number"
                          : key === "phone_number"
                            ? "tel"
                            : "text"
                  }
                  maxLength={
                    google ? limits[key as keyof typeof limits] : undefined
                  }
                  min={1}
                />
                {key === "password" && (
                  <button
                    className="eye"
                    type="button"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => toggle(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                )}
                {bad && <small id={key + "-error"}>{fields[key]}</small>}
              </div>
            );
          })}
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            {conflict && (
              <a className="underline" href="/login">
                Back to sign in
              </a>
            )}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy || !!(google && retryAt)}
          className="pill mt-6 w-full"
        >
          {busy ? "Please wait…" : google ? "Finish registration" : title}
        </Button>
      </form>
      {!google && (
        <p>
          {register ? "Already registered?" : "New to ClubSync?"}{" "}
          <a className="underline" href={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create account"}
          </a>
        </p>
      )}
    </main>
  );
}
