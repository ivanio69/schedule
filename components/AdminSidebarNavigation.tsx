"use client";

import type { ReactNode } from "react";
import ManagementWorkspace, { type WorkspaceGroup } from "./ManagementWorkspace";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type AdminTab = "parody" | "assessments" | "archive" | "schedule" | "people" | "individuals" | "seminars" | "rehearsals" | "notifications" | "announcements" | "quotes" | "analytics" | "diagnostics";

type NavItem = {
  value: AdminTab;
  label: string;
  icon: "calendar" | "people" | "person" | "book" | "music" | "bell" | "megaphone" | "quote" | "analytics" | "pulse" | "archive";
};

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Расписание и группа",
    items: [
      { value: "schedule", label: "Расписание", icon: "calendar" },
      { value: "assessments", label: "Зачёты и экзамены", icon: "calendar" },
      { value: "people", label: "Участники", icon: "people" },
      { value: "individuals", label: "Индивидуальные", icon: "person" },
      { value: "seminars", label: "Семинары", icon: "book" },
      { value: "rehearsals", label: "Репетиции", icon: "music" },
      { value: "archive", label: "Архив", icon: "archive" },
      { value: "parody", label: "Жеребьёвка пародий", icon: "people" },
    ],
  },
  {
    label: "Коммуникация",
    items: [
      { value: "notifications", label: "Уведомления", icon: "bell" },
      { value: "announcements", label: "Объявления", icon: "megaphone" },
      { value: "quotes", label: "Цитаты дня", icon: "quote" },
    ],
  },
  {
    label: "Система",
    items: [
      { value: "analytics", label: "Аналитика", icon: "analytics" },
      { value: "diagnostics", label: "Диагностика", icon: "pulse" },
    ],
  },
];

function resolveActive(pathname: string, tab: string | null): AdminTab {
  if (pathname.startsWith("/admin/parody")) return "parody";
  if (pathname.startsWith("/admin/assessments")) return "assessments";
  if (pathname.startsWith("/admin/archive")) return "archive";
  if (pathname.startsWith("/admin/rehearsals")) return "rehearsals";
  if (pathname.startsWith("/admin/individual")) return "individuals";
  const values = new Set<AdminTab>(["schedule","people","individuals","seminars","rehearsals","notifications","announcements","quotes","analytics","diagnostics"]);
  return values.has(tab as AdminTab) ? tab as AdminTab : "schedule";
}

export default function AdminSidebarNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [active, setActive] = useState<AdminTab>("schedule");
  useEffect(() => {
    const sync = () => setActive(resolveActive(window.location.pathname, new URLSearchParams(window.location.search).get("tab")));
    const onAdminTab = (event: Event) => {
      const value = (event as CustomEvent<AdminTab>).detail;
      if (value) setActive(value);
    };
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("admin:tabchange", onAdminTab);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("admin:tabchange", onAdminTab);
    };
  }, [pathname]);

  const groups: WorkspaceGroup[] = GROUPS.map(group => ({
    label: group.label,
    items: group.items.map(item => ({
      label: item.label,
      icon: item.icon,
      href: item.value === "parody" || item.value === "assessments" || item.value === "archive"
        ? `/admin/${item.value}` : `/admin?tab=${item.value}`,
      current: active === item.value,
      onSelect: () => {
        setActive(item.value);
        window.dispatchEvent(new CustomEvent<AdminTab>("admin:tabchange", { detail: item.value }));
      },
    })),
  }));
  const section = GROUPS.flatMap(group => group.items).find(item => item.value === active)?.label ?? "Расписание";
  return <ManagementWorkspace title="Админка" section={section} groups={groups} collapsible
    footer={[{ href: "/headman", label: "Панель старосты", icon: "list" }]}>
    {children}
  </ManagementWorkspace>;
}
