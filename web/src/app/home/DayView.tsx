"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, formatDateTitle, todayIso } from "@/lib/dates";
import type { CareItem } from "@/lib/careItems";
import { PERIOD_LABELS, PERIODS, type Period } from "@/lib/periods";
import { followUpsFor, nextSteps, stepCount } from "@/lib/steps";
import { ApiError, fetchCareItems, fetchChecks, putCheck } from "./api";
import { checkKey, pendingKey, toDayData, visibleDayData, type DayData } from "./dayState";
import { createFlusher, deviceStorage, loadSnapshot, outbox, queueStep, saveSnapshot } from "./offlineStore";
import { MenuIcon } from "./MenuIcon";
import styles from "./DayView.module.css";

// Day navigation (◀ ▶ "Aujourd'hui") is hidden for now; it may come back soon.
const DATE_NAVIGATION = false;
const REFRESH_MS = 60_000;
const RETRY_MS = 5_000;
const OFFLINE_RETRY_MS = 15_000;
const BANNER_MS = 6_000;
const REJECTED = "Un changement n'a pas pu être enregistré";

export default function DayView() {
  const [today, setToday] = useState(todayIso);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<DayData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const dateRef = useRef(date);
  // Taps are queued in the device's storage, then sent; without a connection they stay queued
  // (and shown) until the server is reachable again.
  const storage = useMemo(() => deviceStorage(), []);
  const flush = useMemo(() => createFlusher(storage, putCheck), [storage]);

  const load = useCallback(
    async (forDate: string) => {
      try {
        // Send queued taps first, so the data fetched below already includes them.
        if (outbox(storage).size > 0) {
          const result = await flush(todayIso());
          if (result.rejected > 0) setBanner(REJECTED);
        }
        const [items, checks] = await Promise.all([fetchCareItems(), fetchChecks(forDate)]);
        if (dateRef.current !== forDate) return; // the user moved to another day meanwhile
        saveSnapshot(storage, { date: forDate, items, checks });
        setData(toDayData(forDate, items, checks, outbox(storage)));
        setLoadFailed(false);
        setOffline(false);
      } catch (error) {
        if (dateRef.current !== forDate || (error instanceof ApiError && error.status === 401)) return;
        // Offline: the last data received, plus the taps made since.
        const snapshot = loadSnapshot(storage);
        if (snapshot) {
          const checks = snapshot.date === forDate ? snapshot.checks : [];
          setData(toDayData(forDate, snapshot.items, checks, outbox(storage)));
          setOffline(true);
        } else {
          setLoadFailed(true);
        }
      }
    },
    [storage, flush],
  );

  useEffect(() => {
    dateRef.current = date;
    // Data fetching: state is only set after the requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(date);
  }, [date, load]);

  // A failed load is retried quickly (e.g. Wi-Fi still reconnecting when the iPad wakes up).
  useEffect(() => {
    if (!loadFailed) return;
    const timer = setTimeout(() => load(dateRef.current), RETRY_MS);
    return () => clearTimeout(timer);
  }, [loadFailed, load]);

  // Offline: keep trying, and try at once when the device says the connection is back.
  useEffect(() => {
    if (!offline) return;
    const retry = () => load(dateRef.current);
    const timer = setInterval(retry, OFFLINE_RETRY_MS);
    window.addEventListener("online", retry);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
    };
  }, [offline, load]);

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

  /** One tap = one step (the care, then each follow-up); a tap on a completed box empties it. */
  async function tap(item: CareItem, period: Period) {
    if (readOnly || !view) return;
    const key = checkKey(item.id, period);
    const pKey = pendingKey(date, item.id, period);
    const after = nextSteps(view.steps.get(key) ?? 0, stepCount(item, period));
    const apply = (value: number) =>
      setData((current) => {
        if (!current || current.date !== date) return current;
        const steps = new Map(current.steps);
        if (value > 0) steps.set(key, value);
        else steps.delete(key);
        return { ...current, steps };
      });

    queueStep(storage, pKey, after);
    apply(after);
    const result = await flush(today);
    setOffline(result.offline);
    if (result.rejected > 0) {
      setBanner(REJECTED);
      load(date);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        {offline ? (
          // Settings cannot be changed offline.
          <span className={`${styles.menu} ${styles.menuDisabled}`} aria-disabled="true" aria-label="Paramètres">
            <MenuIcon />
          </span>
        ) : (
          <Link href="/settings" className={styles.menu} aria-label="Paramètres">
            <MenuIcon />
          </Link>
        )}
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

      {offline && <p className={styles.offline}>Hors ligne — les cases cochées sont gardées sur cet appareil</p>}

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
                  const total = stepCount(item, period);
                  const steps = Math.min(view.steps.get(checkKey(item.id, period)) ?? 0, total);
                  const done = steps === total;
                  const inProgress = steps > 0 && !done;
                  // The follow-up still to do, shown under the box until the period is complete.
                  const nextFollowUp = inProgress ? followUpsFor(item, period)[steps - 1] : null;
                  return (
                    <td key={period} className={styles.checkCell}>
                      <button
                        className={`${styles.check} ${done ? styles.done : ""} ${inProgress ? styles.inProgress : ""}`}
                        onClick={() => tap(item, period)}
                        disabled={readOnly}
                        aria-pressed={done}
                        aria-label={`${item.name} — ${PERIOD_LABELS[period]}`}
                      >
                        {done ? "✓" : inProgress ? `${steps}/${total}` : ""}
                      </button>
                      {nextFollowUp && <div className={styles.followUp}>{nextFollowUp.text}</div>}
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
