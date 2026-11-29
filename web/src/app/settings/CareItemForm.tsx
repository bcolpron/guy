"use client";

import { useState, type FormEvent } from "react";
import type { CareItemInput } from "@/lib/careItems";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/periods";
import { ApiError } from "../home/api";
import styles from "./settings.module.css";

type Props = {
  initial?: CareItemInput;
  onSave: (input: CareItemInput) => Promise<void>;
  onCancel: () => void;
};

export function CareItemForm({ initial, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [periods, setPeriods] = useState<Period[]>(initial?.periods ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function togglePeriod(period: Period) {
    setPeriods((current) =>
      current.includes(period) ? current.filter((p) => p !== period) : PERIODS.filter((p) => p === period || current.includes(p)),
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Le nom est requis");
    if (periods.length === 0) return setError("Choisissez au moins une période");

    setBusy(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), details: details.trim() || null, periods });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? "Données invalides" : "Action impossible — vérifiez la connexion");
      setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.label} htmlFor="care-name">
        Nom
      </label>
      <input
        id="care-name"
        className={styles.input}
        value={name}
        maxLength={100}
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />

      <label className={styles.label} htmlFor="care-details">
        Détails (facultatif)
      </label>
      <textarea
        id="care-details"
        className={styles.input}
        value={details}
        maxLength={500}
        rows={3}
        onChange={(e) => setDetails(e.target.value)}
      />

      <span className={styles.label}>Périodes</span>
      <div className={styles.periods}>
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            className={`${styles.period} ${periods.includes(period) ? styles.periodOn : ""}`}
            aria-pressed={periods.includes(period)}
            onClick={() => togglePeriod(period)}
          >
            {PERIOD_LABELS[period]}
          </button>
        ))}
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
          Annuler
        </button>
        <button type="submit" className={styles.primary} disabled={busy}>
          Enregistrer
        </button>
      </div>
    </form>
  );
}
