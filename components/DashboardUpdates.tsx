"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { AnnouncementSummary } from "./DashboardAnnouncements";

const EventDialog = dynamic(() => import("./EventDialog"));

export default function DashboardUpdates({ invitations, announcements }: {
  invitations: number;
  announcements: AnnouncementSummary | null;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const destination = useRef<string | null>(null);
  const pending = invitations + (announcements?.unacknowledged ?? 0);

  function close() {
    setOpen(false);
    setClosing(false);
    const target = destination.current;
    destination.current = null;
    if (!target) return;
    // The dialog restores focus during unmount. Move to the chosen section afterwards.
    requestAnimationFrame(() => {
      const section = document.getElementById(target);
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: "start" });
    });
  }

  function openSection(id: string) {
    destination.current = id;
    setClosing(true);
  }

  return <>
    <button
      type="button"
      className="dashboard-updates-trigger"
      aria-label={pending ? `Уведомления, требуют внимания: ${pending}` : "Уведомления"}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setOpen(true)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      {pending > 0 && <span aria-hidden="true">{pending > 9 ? "9+" : pending}</span>}
    </button>
    {open && <EventDialog title="Уведомления" eyebrow="214Р" closing={closing} onClose={close}>
      <div className="dashboard-updates-list">
        {invitations > 0 && <button type="button" onClick={() => openSection("dashboard-invitations")}>
          <strong>Приглашения на события</strong><small>Ждут ответа: {invitations}</small><span aria-hidden="true">›</span>
        </button>}
        {announcements && announcements.total > 0 && <button type="button" onClick={() => openSection("dashboard-announcements")}>
          <strong>Объявления</strong><small>{announcements.unacknowledged ? `Ждут подтверждения: ${announcements.unacknowledged}` : `Активные: ${announcements.total}`}</small><span aria-hidden="true">›</span>
        </button>}
        {!announcements && <p role="status">Загружаем объявления…</p>}
        {announcements?.failed && <p role="status">Не удалось загрузить объявления.</p>}
        {!invitations && announcements?.total === 0 && !announcements.failed && <p>Пока нет объявлений и приглашений.</p>}
      </div>
    </EventDialog>}
  </>;
}
