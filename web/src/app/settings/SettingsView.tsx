"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CareItem, CareItemInput } from "@/lib/careItems";
import { PERIOD_LABELS } from "@/lib/periods";
import {
  ApiError,
  createCareItem,
  deleteCareItem,
  fetchCareItems,
  reorderCareItems,
  updateCareItem,
} from "../home/api";
import { CareItemForm } from "./CareItemForm";
import styles from "./settings.module.css";

type Editing = { mode: "new" } | { mode: "edit"; item: CareItem } | null;

const CONNECTION_ERROR = "Action impossible — vérifiez la connexion";

export default function SettingsView() {
  const [items, setItems] = useState<CareItem[] | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchCareItems());
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) setBanner(CONNECTION_ERROR);
    }
  }, []);

  useEffect(() => {
    // Data fetching: state is only set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function save(input: CareItemInput) {
    if (editing?.mode === "edit") await updateCareItem(editing.item.id, input);
    else await createCareItem(input);
    setEditing(null);
    await load();
  }

  async function remove(id: number) {
    setConfirmingDelete(null);
    try {
      await deleteCareItem(id);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) setBanner(CONNECTION_ERROR);
    }
    await load();
  }

  async function move(index: number, offset: -1 | 1) {
    if (!items) return;
    const reordered = [...items];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    setItems(reordered);
    try {
      await reorderCareItems(reordered.map((item) => item.id));
    } catch {
      setBanner(CONNECTION_ERROR);
      await load();
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.back}>
          ← Retour
        </Link>
        <h1 className={styles.title}>Paramètres</h1>
      </header>

      {banner && (
        <p className={styles.banner} role="alert" onClick={() => setBanner(null)}>
          {banner}
        </p>
      )}

      {editing ? (
        <section className={styles.card}>
          <h2 className={styles.subtitle}>{editing.mode === "new" ? "Nouveau soin" : "Modifier le soin"}</h2>
          <CareItemForm
            initial={editing.mode === "edit" ? editing.item : undefined}
            onSave={save}
            onCancel={() => setEditing(null)}
          />
        </section>
      ) : (
        <button className={styles.add} onClick={() => setEditing({ mode: "new" })}>
          + Ajouter un soin
        </button>
      )}

      {items?.length === 0 && !editing && <p className={styles.empty}>Aucun soin pour l&apos;instant.</p>}

      <ul className={styles.list}>
        {items?.map((item, index) => (
          <li key={item.id} className={styles.card}>
            <div className={styles.itemText}>
              <div className={styles.itemName}>{item.name}</div>
              {item.details && <div className={styles.itemDetails}>{item.details}</div>}
              <div className={styles.itemPeriods}>{item.periods.map((p) => PERIOD_LABELS[p]).join(" · ")}</div>
              {item.followUps.map((followUp, index) => (
                <div key={index} className={styles.itemFollowUp}>
                  Suivi : {followUp.text} ({followUp.periods.map((p) => PERIOD_LABELS[p]).join(" · ")})
                </div>
              ))}
            </div>

            {confirmingDelete === item.id ? (
              <div className={styles.confirm}>
                <span>Supprimer « {item.name} » ?</span>
                <div className={styles.actions}>
                  <button className={styles.secondary} onClick={() => setConfirmingDelete(null)}>
                    Annuler
                  </button>
                  <button className={styles.danger} onClick={() => remove(item.id)}>
                    Oui, supprimer
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.itemActions}>
                <button
                  className={styles.icon}
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label="Monter"
                >
                  ↑
                </button>
                <button
                  className={styles.icon}
                  onClick={() => move(index, 1)}
                  disabled={index === items.length - 1}
                  aria-label="Descendre"
                >
                  ↓
                </button>
                <button className={styles.secondary} onClick={() => setEditing({ mode: "edit", item })}>
                  Modifier
                </button>
                <button className={styles.secondary} onClick={() => setConfirmingDelete(item.id)}>
                  Supprimer
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
