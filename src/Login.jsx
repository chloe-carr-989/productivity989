import { useState } from "react";
import { api } from "./api";

const INPUT =
  "w-full text-base md:text-sm border border-gray-700 rounded px-3 py-2.5 md:py-2 bg-gray-800 text-gray-100 placeholder-gray-500";

export default function Login({ onSignedIn }) {
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const user = await api("auth", {
        method: "POST",
        body: { action: mode, username: form.get("username"), password: form.get("password") },
      });
      onSignedIn(user);
    } catch (err) {
      setError(err.message || "something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const signup = mode === "signup";
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-xs flex flex-col gap-3">
        <h1 className="text-lg font-medium text-gray-200 text-center mb-2">{signup ? "Create account" : "Sign in"}</h1>
        <input name="username" autoComplete="username" autoCapitalize="none" autoFocus placeholder="username" className={INPUT} required />
        <input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"}
          placeholder="password" minLength={signup ? 8 : undefined} className={INPUT} required />
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button type="submit" disabled={busy}
          className="rounded bg-gray-700 hover:bg-gray-600 text-gray-100 text-base md:text-sm py-2.5 md:py-2 disabled:opacity-50">
          {signup ? "create account" : "sign in"}
        </button>
        <button type="button" onClick={() => { setMode(signup ? "login" : "signup"); setError(""); }}
          className="text-sm text-gray-500 hover:text-gray-300 py-1">
          {signup ? "have an account? sign in" : "new here? create an account"}
        </button>
      </form>
    </div>
  );
}
