"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, formatDateTitle, todayIso } from "@/lib/dates";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/periods";
import { ApiError, fetchCareItems, fetchChecks, putCheck } from "./api";
import { checkKey, pendingKey, toDayData, visibleDayData, type DayData, type PendingToggles } from "./dayState";
import { MenuIcon } from "./MenuIcon";
import styles from "./DayView.module.css";

// Day navigation (◀ ▶ "Aujourd'hui") is hidden for now; it may come back soon.
const DATE_NAVIGATION = false;
const REFRESH_MS = 60_000;
const RETRY_MS = 5_000;
const BANNER_MS = 6_000;

export default function DayView() {
  const [today, setToday] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<DayData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const dateRef = useRef(date);
  const pending = useRef<PendingToggles>(new Map());

  const load = useCallback(async (forDate: string) => {
    try {
      const [items, checks] = await Promise.all([fetchCareItems(), fetchChecks(forDate)]);
      if (dateRef.current !== forDate) return; // the user moved to another day meanwhile
      setData(toDayData(forDate, items, checks, pending.current));
      setLoadFailed(false);
    } catch (error) {
      if (dateRef.current !== forDate) return;
      if (!(error instanceof ApiError && error.status === 401)) setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    dateRef.current = date;
    load(date);
  }, [date, load]);

  // A failed load is retried quickly (e.g. Wi-Fi still reconnecting when the iPad wakes up).
  useEffect(() => {
    if (!loadFailed) return;
    const timer = setTimeout(() => load(dateRef.current), RETRY_MS);
    return () => clearTimeout(timer);
  }, [loadFailed, load]);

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

  // Only today can be ticked; past and future days are read-only.
  const readOnly = date !== today;
  // Only data loaded for the displayed date is shown: never yesterday's ticks under today's title.
  const view = visibleDayData(data, date);

  async function toggle(careItemId: number, period: Period) {
    if (readOnly || !view) return;
    const key = checkKey(careItemId, period);
    const pKey = pendingKey(date, careItemId, period);
    const done = !view.checks.has(key);
    const apply = (value: boolean) =>
      setData((current) => {
        if (!current || current.date !== date) return current;
        const checks = new Set(current.checks);
        if (value) checks.add(key);
        else checks.delete(key);
        return { ...current, checks };
      });

    pending.current.set(pKey, done);
    apply(done);
    try {
      await putCheck({ date, careItemId, period, done });
      pending.current.delete(pKey);
    } catch (error) {
      pending.current.delete(pKey);
      apply(!done);
      setBanner("Non enregistré — vérifiez la connexion");
      if (error instanceof ApiError && error.status === 404) load(date);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/settings" className={styles.menu} aria-label="Paramètres">
          <MenuIcon />
        </Link>
        <div className={styles.nav}>
          {DATE_NAVIGATION && (
            <button
              className={styles.arrow}
              onClick={() => setDate(addDays(date, -1))}
              aria-label="Jour précédent"
            >
              {/* U+FE0E: text (not emoji) presentation */}
              {"◀︎"}
            </button>
          )}
          <h1 className={styles.title}>{formatDateTitle(date)}</h1>
          {DATE_NAVIGATION && (
            <button className={styles.arrow} onClick={() => setDate(addDays(date, 1))} aria-label="Jour suivant">
              {"▶︎"}
            </button>
          )}
        </div>
        {DATE_NAVIGATION && (
          <button
            className={styles.today}
            onClick={() => setDate(today)}
            style={{ visibility: date === today ? "hidden" : "visible" }}
          >
            Aujourd&apos;hui
          </button>
        )}
      </header>

      {banner && (
        <p className={styles.banner} role="alert">
          {banner}
        </p>
      )}

      {!view ? (
        loadFailed && (
          <p className={styles.banner} role="alert">
            Connexion au serveur impossible — nouvel essai en cours…
          </p>
        )
      ) : view.items.length === 0 ? (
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
            {view.items.map((item) => (
              <tr key={item.id}>
                <td className={styles.nameCell}>
                  <div className={styles.name}>{item.name}</div>
                  {item.details && <div className={styles.details}>{item.details}</div>}
                </td>
                {PERIODS.map((period) => {
                  if (!item.periods.includes(period)) return <td key={period} />;
                  const done = view.checks.has(checkKey(item.id, period));
                  return (
                    <td key={period}>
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
