"use client";

import { useState, type FormEvent } from "react";
import type { CareItemInput } from "@/lib/careItems";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/periods";
import type { FollowUp } from "@/lib/steps";
import { ApiError } from "../home/api";
import styles from "./settings.module.css";

const MAX_FOLLOW_UPS = 5;

type Props = {
  initial?: CareItemInput;
  onSave: (input: CareItemInput) => Promise<void>;
  onCancel: () => void;
};

export function CareItemForm({ initial, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [periods, setPeriods] = useState<Period[]>(initial?.periods ?? []);
  const [followUps, setFollowUps] = useState<FollowUp[]>(initial?.followUps ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function togglePeriod(period: Period) {
    if (periods.includes(period)) {
      setPeriods(periods.filter((p) => p !== period));
      // A follow-up only applies to periods of the care itself.
      setFollowUps(followUps.map((f) => ({ ...f, periods: f.periods.filter((p) => p !== period) })));
    } else {
      setPeriods(PERIODS.filter((p) => p === period || periods.includes(p)));
    }
  }

  function updateFollowUp(index: number, change: Partial<FollowUp>) {
    setFollowUps(followUps.map((f, i) => (i === index ? { ...f, ...change } : f)));
  }

  function moveFollowUp(index: number, delta: -1 | 1) {
    const next = [...followUps];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setFollowUps(next);
  }

  function toggleFollowUpPeriod(index: number, period: Period) {
    const current = followUps[index].periods;
    updateFollowUp(index, {
      periods: current.includes(period)
        ? current.filter((p) => p !== period)
        : PERIODS.filter((p) => p === period || current.includes(p)),
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Le nom est requis");
    if (periods.length === 0) return setError("Choisissez au moins une période");
    if (followUps.some((f) => !f.text.trim())) return setError("Chaque suivi doit avoir un texte");
    if (followUps.some((f) => f.periods.length === 0)) {
      return setError("Chaque suivi doit avoir au moins une période");
    }

    setBusy(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        details: details.trim() || null,
        periods,
        followUps: followUps.map((f) => ({ text: f.text.trim(), periods: f.periods })),
      });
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

      <span className={styles.label}>Suivis (facultatif)</span>
      <p className={styles.hint}>Étapes à faire après le soin : la case devient verte quand tout est fait.</p>
      {followUps.map((followUp, index) => (
        <div key={index} className={styles.followUp}>
          <div className={styles.followUpRow}>
            <input
              className={`${styles.input} ${styles.followUpText}`}
              value={followUp.text}
              maxLength={100}
              placeholder="ex. rincer"
              aria-label={`Suivi ${index + 1}`}
              onChange={(e) => updateFollowUp(index, { text: e.target.value })}
            />
            <button
              type="button"
              className={styles.icon}
              onClick={() => moveFollowUp(index, -1)}
              disabled={index === 0}
              aria-label="Monter le suivi"
            >
              ↑
            </button>
            <button
              type="button"
              className={styles.icon}
              onClick={() => moveFollowUp(index, 1)}
              disabled={index === followUps.length - 1}
              aria-label="Descendre le suivi"
            >
              ↓
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setFollowUps(followUps.filter((_, i) => i !== index))}
            >
              Retirer
            </button>
          </div>
          <div className={styles.periods}>
            {periods.map((period) => (
              <button
                key={period}
                type="button"
                className={`${styles.period} ${followUp.periods.includes(period) ? styles.periodOn : ""}`}
                aria-pressed={followUp.periods.includes(period)}
                onClick={() => toggleFollowUpPeriod(index, period)}
              >
                {PERIOD_LABELS[period]}
              </button>
            ))}
          </div>
        </div>
      ))}
      {followUps.length < MAX_FOLLOW_UPS && (
        <button
          type="button"
          className={styles.addFollowUp}
          onClick={() => setFollowUps([...followUps, { text: "", periods }])}
          disabled={periods.length === 0}
        >
          + Ajouter un suivi
        </button>
      )}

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
