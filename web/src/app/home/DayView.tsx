"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CareItem } from "@/lib/careItems";
import { addDays, formatDateTitle, todayIso } from "@/lib/dates";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/periods";
import { ApiError, fetchCareItems, fetchChecks, putCheck } from "./api";
import { GearIcon } from "./GearIcon";
import styles from "./DayView.module.css";

const REFRESH_MS = 60_000;
const BANNER_MS = 6_000;
const key = (careItemId: number, period: Period) => `${careItemId}:${period}`;

export default function DayView() {
  const [today, setToday] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [items, setItems] = useState<CareItem[] | null>(null);
  const [checks, setChecks] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<string | null>(null);
  const dateRef = useRef(date);

  const load = useCallback(async (forDate: string) => {
    try {
      const [loadedItems, loadedChecks] = await Promise.all([fetchCareItems(), fetchChecks(forDate)]);
      if (dateRef.current !== forDate) return; // the user moved to another day meanwhile
      setItems(loadedItems);
      setChecks(new Set(loadedChecks.map((c) => key(c.careItemId, c.period))));
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) setBanner("Connexion au serveur impossible");
    }
  }, []);

  useEffect(() => {
    dateRef.current = date;
    // Data fetching: state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(date);
  }, [date, load]);

  // Pick up changes made on another device, and roll over to the new day at midnight.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      const now = todayIso();
      if (now !== today) {
        setToday(now);
        if (dateRef.current === today) setDate(now);
        return;
      }
      load(dateRef.current);
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today, load]);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const readOnly = date > today;

  async function toggle(careItemId: number, period: Period) {
    if (readOnly) return;
    const k = key(careItemId, period);
    const done = !checks.has(k);
    const apply = (value: boolean) =>
      setChecks((current) => {
        const next = new Set(current);
        if (value) next.add(k);
        else next.delete(k);
        return next;
      });

    apply(done);
    try {
      await putCheck({ date, careItemId, period, done });
    } catch (error) {
      apply(!done);
      setBanner("Non enregistré — vérifiez la connexion");
      if (error instanceof ApiError && error.status === 404) load(date);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.nav}>
          <button
            className={styles.arrow}
            onClick={() => setDate(addDays(date, -1))}
            disabled={date <= today}
            aria-label="Jour précédent"
          >
            ◀
          </button>
          <h1 className={styles.title}>{formatDateTitle(date)}</h1>
          <button className={styles.arrow} onClick={() => setDate(addDays(date, 1))} aria-label="Jour suivant">
            ▶
          </button>
        </div>
        <button
          className={styles.today}
          onClick={() => setDate(today)}
          style={{ visibility: date === today ? "hidden" : "visible" }}
        >
          Aujourd&apos;hui
        </button>
        <Link href="/settings" className={styles.settings} aria-label="Paramètres">
          <GearIcon />
        </Link>
      </header>

      {banner && (
        <p className={styles.banner} role="alert">
          {banner}
        </p>
      )}

      {items === null ? null : items.length === 0 ? (
        <div className={styles.empty}>
          <p>Aucun soin pour l&apos;instant.</p>
          <Link href="/settings" className={styles.emptyLink}>
            Ajouter des soins
          </Link>
        </div>
      ) : (
        <table className={`${styles.table} ${readOnly ? styles.readOnly : ""}`}>
          <thead>
            <tr>
              <th className={styles.nameHead} />
              {PERIODS.map((period) => (
                <th key={period} className={styles.periodHead}>
                  {PERIOD_LABELS[period]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td className={styles.nameCell}>
                  <div className={styles.name}>{item.name}</div>
                  {item.details && <div className={styles.details}>{item.details}</div>}
                </td>
                {PERIODS.map((period) => {
                  if (!item.periods.includes(period)) return <td key={period} />;
                  const done = checks.has(key(item.id, period));
                  return (
                    <td key={period} className={styles.checkCell}>
                      <button
                        className={`${styles.check} ${done ? styles.done : ""}`}
                        onClick={() => toggle(item.id, period)}
                        disabled={readOnly}
                        aria-pressed={done}
                        aria-label={`${item.name} — ${PERIOD_LABELS[period]}`}
                      >
                        {done ? "✓" : ""}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
