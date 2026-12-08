import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./ProfileSettings.module.css";

export function ProfileHeader({ name, role, status }: { name: string; role: "user" | "headman" | "admin"; status: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("") || "214";
  return <>
    <header className={styles.profile}>
      <span className={styles.avatar} aria-hidden="true">{initials}</span>
      <div className={styles.identity}><p>Профиль</p><h1>{name || "Настройки"}</h1><span>Группа 214Р</span></div>
      <span className={styles.role}>{role === "admin" ? "Администратор" : role === "headman" ? "Староста" : "Студент"}</span>
    </header>
    <p className={styles.status} role="status">{status}</p>
    <nav className={styles.links} aria-label="Проекты группы">
      <Link href="/archive"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M9 13h6"/></svg><span>Архив проектов</span><span aria-hidden="true">›</span></Link>
      <Link href="/parody"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg><span>Жеребьёвка пародий</span><span aria-hidden="true">›</span></Link>
    </nav>
  </>;
}

export function SettingsSection({ title, description, children, defaultOpen = false }: { title: string; description: string; children: ReactNode; defaultOpen?: boolean }) {
  return <details className={styles.section} open={defaultOpen}>
    <summary><span><h2>{title}</h2><small>{description}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></summary>
    <div className={styles.content}>{children}</div>
  </details>;
}
