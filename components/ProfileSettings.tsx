import type { ReactNode } from "react";
import Link from "next/link";
import PersonAvatar from "./PersonAvatar";
import ProfileIdentityEditor from "./ProfileIdentityEditor";
import { useProfileIdentity } from "@/lib/use-profile-identity";
import styles from "./ProfileSettings.module.css";

export function ProfileHeader({ personId, name, role, status }: { personId: string; name: string; role: "user" | "headman" | "admin"; status: string }) {
  const { identity, updateIdentity } = useProfileIdentity(personId);
  return <>
    <header className={styles.profile}>
      <div className={styles.avatar}><PersonAvatar id={personId} name={name || "214Р"} version={identity?.avatarVersion}/></div>
      <div className={styles.identity}>
        <h1>{name || "Настройки"}</h1>
        <span>{identity?.username ? `@${identity.username} · ` : ""}Группа 214Р</span>
        <span className={styles.role}>{role === "admin" ? "Администратор" : role === "headman" ? "Староста" : "Студент"}</span>
      </div>
    </header>
    {personId && <SettingsSection title="Редактировать профиль" icon="profile">
      {identity ? <ProfileIdentityEditor identity={identity} onChange={updateIdentity}/> :
        <p className={styles.status} role="status">{identity === null ? "Не удалось загрузить профиль" : "Загружаем профиль…"}</p>}
    </SettingsSection>}
    <p className={styles.status} role="status">{status}</p>
  </>;
}

export function ProfileProjectLinks() {
  return <nav className={styles.links} aria-label="Проекты группы">
    <Link href="/archive"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M9 13h6"/></svg><span>Архив</span><span aria-hidden="true">›</span></Link>
    <Link href="/parody"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg><span>Жеребьёвка пародий</span><span aria-hidden="true">›</span></Link>
  </nav>;
}

const sectionIcons = {
  profile: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  appearance: "M12 3a9 9 0 1 0 0 18 2 2 0 0 0 2-2c0-1-.5-1.5-.5-2.25A1.75 1.75 0 0 1 15.25 15H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z M7 11h.01 M10 7h.01 M15 7h.01 M17 10h.01",
  calendar: "M5 5h14v15H5z M8 3v4M16 3v4M5 10h14M8 14h2M14 14h2",
  bell: "M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3a2 2 0 0 0 4 0",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  app: "M7 3h10v18H7z M11 17h2",
};

export function SettingsSection({ title, children, icon, defaultOpen = false }: { title: string; icon: keyof typeof sectionIcons; children: ReactNode; defaultOpen?: boolean }) {
  return <details className={styles.section} open={defaultOpen}>
    <summary><svg className={styles.sectionIcon} viewBox="0 0 24 24" aria-hidden="true"><path d={sectionIcons[icon]}/></svg><h2>{title}</h2><svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></summary>
    <div className={styles.content}>{children}</div>
  </details>;
}
