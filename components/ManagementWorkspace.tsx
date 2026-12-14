"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import styles from "./ManagementWorkspace.module.css";

const paths = {
  calendar: "M5 5h14v15H5z M8 3v4M16 3v4M5 10h14M8 14h2m4 0h2m-8 3h2",
  people: "M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM15 9a2.5 2.5 0 1 0 0-5M4 20v-2a5 5 0 0 1 10 0v2m2-7a4 4 0 0 1 4 4v3",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 20v-2a7 5 0 0 1 14 0v2",
  book: "M12 5c-2-2-6-2-8-1v15c2-1 6-1 8 1 2-2 6-2 8-1V4c-2-1-6-1-8 1v15",
  music: "M9 17V6l10-2v11M9 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  bell: "M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3a2 2 0 0 0 4 0",
  megaphone: "M4 13V9h4l10-4v12L8 13H4Zm4 0 2 6h3l-2-5",
  quote: "M5 7h6v6H7l-2 4v-4H5V7Zm8 0h6v6h-4l-2 4v-4h0V7Z",
  analytics: "M4 19V9m6 10V5m6 14v-7m6 7H2",
  pulse: "M3 12h4l2-6 4 12 2-6h6",
  archive: "M4 5h16v4H4z M6 9v11h12V9m-8 4h4",
  list: "M8 6h11M8 12h11M8 18h11M4 6h.01M4 12h.01M4 18h.01",
  alert: "M12 3 2 20h20L12 3Zm0 6v5m0 3h.01",
  exit: "M10 4H5v16h5m5-12 4 4-4 4m4-4H9",
  back: "m10 5-7 7 7 7m-7-7h17",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  collapse: "M4 4h16v16H4zm5 0v16m7-11-3 3 3 3",
  expand: "M4 4h16v16H4zm5 0v16m4-11 3 3-3 3",
};
type IconName = keyof typeof paths;
type Item = { label: string; icon: IconName; current?: boolean; count?: number } & (
  | { href: string; onSelect?: (event: MouseEvent<HTMLAnchorElement>) => void }
  | { action: () => void; disabled?: boolean }
);
export type WorkspaceGroup = { label: string; items: Item[] };
type WorkspaceProps = {
  title: string;
  section: string;
  subtitle?: string;
  groups: WorkspaceGroup[];
  footer?: Item[];
  collapsible?: boolean;
  children: ReactNode;
};

function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

const sidebarPreference = "admin_sidebar_collapsed";
function subscribeToSidebar(listener: () => void) {
  window.addEventListener(sidebarPreference, listener);
  return () => window.removeEventListener(sidebarPreference, listener);
}
function readCollapse() {
  try { return localStorage.getItem(sidebarPreference) === "1"; }
  catch { return false; }
}

export default function ManagementWorkspace({ title, section, subtitle, groups, footer = [], collapsible, children }: WorkspaceProps) {
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerId = useId();
  const savedCollapse = useSyncExternalStore(subscribeToSidebar, readCollapse, () => false);
  const collapsed = Boolean(collapsible && savedCollapse);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 861px)");
    const closeOnDesktop = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const close = () => drawer.current?.close();
  const returnLink: Item = { href: "/", label: "В приложение", icon: "back" };
  const navItem = (item: Item) => {
    const content = <><Icon name={item.icon}/><span>{item.label}</span>{!!item.count && <small>{item.count}</small>}</>;
    const attributes = { className: styles.navItem, "aria-current": item.current ? "page" as const : undefined, title: item.label, "aria-label": item.count ? `${item.label}, ${item.count}` : item.label };
    return "href" in item
      ? <Link key={item.label} {...attributes} href={item.href} onClick={event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          close();
          item.onSelect?.(event);
        }}>{content}</Link>
      : <button key={item.label} {...attributes} type="button" disabled={item.disabled} onClick={() => { close(); item.action(); }}>{content}</button>;
  };
  const panel = (mobile: boolean) => <>
    <div className={styles.brand}>
      <span className={styles.mark}>214Р</span>
      <div className={styles.brandCopy}><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</div>
      {mobile ? <button className={styles.iconButton} type="button" onClick={close} aria-label="Закрыть меню" autoFocus><Icon name="close"/></button> : collapsible && <button className={styles.iconButton} type="button" aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"} onClick={() => {
        try { localStorage.setItem(sidebarPreference, collapsed ? "0" : "1"); } catch { return; }
        window.dispatchEvent(new Event(sidebarPreference));
      }}><Icon name={collapsed ? "expand" : "collapse"}/></button>}
    </div>
    <nav className={styles.navigation} aria-label={`Разделы · ${title}`}>
      {groups.map(group => <section key={group.label} className={styles.navGroup} aria-label={group.label}>
        <p>{group.label}</p>
        {group.items.map(navItem)}
      </section>)}
    </nav>
    <footer className={styles.footer}>{[returnLink, ...footer].map(navItem)}</footer>
  </>;

  return <div className={styles.workspace} data-collapsed={collapsed || undefined}>
    <aside className={styles.sidebar}>{panel(false)}</aside>
    <div className={styles.main}>
      <div className={styles.mobileBar}>
        <button type="button" className={styles.iconButton} aria-label={`Открыть меню · ${title}`} aria-controls={drawerId} aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><Icon name="menu"/></button>
        <div><small>{title}</small><strong>{section}</strong></div>
        <Link href="/" className={styles.iconButton} aria-label="В приложение"><Icon name="back"/></Link>
      </div>
      <div className={styles.content}>{children}</div>
    </div>
    <dialog ref={drawer} id={drawerId} className={styles.drawer} aria-label={title} onClick={event => {
      if (event.target === event.currentTarget) close();
    }}>
      <div className={styles.drawerPanel}>{panel(true)}</div>
    </dialog>
  </div>;
}
