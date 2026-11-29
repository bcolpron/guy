"use client";

import { useState, type FormEvent } from "react";
import styles from "./login.module.css";

export default function LoginPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (response.ok) {
        location.replace("/");
        return;
      }
      setError(response.status === 401 ? "Code incorrect" : "Le serveur n'est pas configuré");
    } catch {
      setError("Impossible de joindre le serveur");
    }
    setBusy(false);
  }

  return (
    <main className={styles.page}>
      <form className={styles.form} onSubmit={submit}>
        <h1 className={styles.title}>Mes soins</h1>
        <label className={styles.label} htmlFor="code">
          Code d&apos;accès
        </label>
        <input
          id="code"
          className={styles.input}
          type="password"
          autoComplete="current-password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.button} type="submit" disabled={busy || !code}>
          Entrer
        </button>
      </form>
    </main>
  );
}
