"use client";
import { useState, FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "@/components/ui/button";
import { message, post } from "./session-action";
const labels = {
  username: "Username",
  email: "Email",
  password: "Password",
  password_confirm: "Confirm password",
  full_name: "Full name",
  registration_number: "Registration number",
  faculty: "Faculty",
  degree_programme: "Degree programme",
  academic_year: "Academic year",
  phone_number: "Phone number",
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
  const title = register ? "Create account" : "Sign in";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const { username, password, password_confirm, email, ...profile } =
      Object.fromEntries(new FormData(e.currentTarget));
    if (register && password !== password_confirm) {
      setFields({ password_confirm: "Passwords must match." });
      setError("Passwords must match.");
      return;
    }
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
          () => setBusy(false),
          (Number(r.headers.get("Retry-After")) || 60) * 1000,
        );
        return;
      }
    } catch {
      setError(message(503));
    }
    setBusy(false);
  }
  return (
    <main className={"panel " + (register ? "wide" : "")}>
      <Brand />
      <h2>{title}</h2>
      {changed && <p role="status">Password changed. Sign in again.</p>}
      {success && <p role="status">Account created. Sign in to continue.</p>}
      <form onSubmit={submit}>
        <div className={register ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
          {Object.entries(
            register
              ? labels
              : { username: "Email or username", password: "Password" },
          ).map(([key, label]) => {
            const secret = key.startsWith("password"),
              bad = !!fields[key];
            return (
              <div key={key} className="relative">
                <label htmlFor={key}>{label}</label>
                <input
                  id={key}
                  name={key}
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
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy} className="pill mt-6 w-full">
          {busy ? "Please wait…" : title}
        </Button>
      </form>
      <p>
        {register ? "Already registered?" : "New to ClubSync?"}{" "}
        <a className="underline" href={register ? "/login" : "/register"}>
          {register ? "Sign in" : "Create account"}
        </a>
      </p>
    </main>
  );
}
