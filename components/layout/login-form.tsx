"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";

function destination(next: string | null) {
  return next?.startsWith("/") && !/^\/[/\\]|[\t\r\n]/.test(next) ? next : "/";
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "success">("idle");
  const locked = useRef(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setError("");
    setState("pending");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), password: data.get("password") }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.ok !== true) {
        setError(response.status === 401 ? "Invalid email or password." : "Unable to sign in. Please try again.");
      } else {
        setState("success");
        router.replace(destination(searchParams.get("next")));
        router.refresh();
        return;
      }
    } catch {
      setError("Unable to sign in. Check your connection and try again.");
    }
    locked.current = false;
    setState("idle");
  }

  return (
    <form onSubmit={onSubmit} data-state={state}>
      <label htmlFor="email">Email</label>
      <div className="login-field">
        <Mail />
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <label htmlFor="password">Password</label>
      <div className="login-field">
        <LockKeyhole />
        <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required />
        <button type="button" onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? "Hide password" : "Show password"}>
          {showPassword ? <EyeOff /> : <Eye />}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <button type="submit" disabled={state !== "idle"} aria-live="polite">
        {state === "idle" && <>Sign in <ArrowRight /></>}
        {state === "pending" && <><LoaderCircle className="motion-safe:animate-spin" /> Signing in…</>}
        {state === "success" && <><Check /> Signed in</>}
      </button>
    </form>
  );
}
