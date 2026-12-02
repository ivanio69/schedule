"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./ParodyDraw.module.css";

export default function DashboardParodyButton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/parody", { cache: "no-store", signal: controller.signal }).then(r => r.ok ? r.json() : null).then(data => setVisible(data?.state === "ready" || data?.state === "drawn")).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!visible) return null;
  return <Link href="/parody" className={styles.entry}><span className={styles.entryIcon} aria-hidden="true">♧</span><span className={styles.entryCopy}><strong>Секретная роль</strong><small>Вытяни имя для своей пародии</small></span><span className={styles.entryArrow} aria-hidden="true">↗</span></Link>;
}
