"use client";

import { useState, type ReactNode } from "react";
import ManagementWorkspace, { type WorkspaceGroup } from "./ManagementWorkspace";
import { resetLocalAppearance } from "@/lib/appearance-client";
import type { HeadmanTab } from "@/components/HeadmanPanel";

type Props={
  active:HeadmanTab;
  onChange:(tab:HeadmanTab)=>void;
  affectedLessons:number;
  reports:number;
  actorName:string;
  children:ReactNode;
};

export const headmanSections: Record<HeadmanTab, string> = {
  today: "Сегодня", assessments: "Зачёты и экзамены", reports: "Отметки",
  announcements: "Объявления", analytics: "Аналитика", anger: "Гневная кнопка",
};

export default function HeadmanSidebarNavigation({active,onChange,affectedLessons,reports,actorName,children}:Props){
  const [loggingOut,setLoggingOut]=useState(false);
  const logout=async()=>{
    if(loggingOut)return;
    setLoggingOut(true);
    try{await fetch("/api/auth/session",{method:"DELETE",cache:"no-store"}).catch(()=>null)}finally{
      localStorage.removeItem("schedule_person_id");
      resetLocalAppearance({animate:true});
      window.dispatchEvent(new Event("schedule-auth-change"));
      window.location.replace("/login");
    }
  };
  const item = (id: HeadmanTab, icon: WorkspaceGroup["items"][number]["icon"], count = 0) => ({
    icon, count, label: headmanSections[id], current: active === id, action: () => onChange(id),
  });
  const groups: WorkspaceGroup[] = [
    { label: "Учёба", items: [item("today","calendar",affectedLessons), item("reports","list",reports), item("assessments","book")] },
    { label: "Группа", items: [item("announcements","megaphone"), item("anger","alert"), item("analytics","analytics")] },
  ];
  return <ManagementWorkspace title="Панель старосты" section={headmanSections[active]} subtitle={actorName} groups={groups}
    footer={[{ label: loggingOut ? "Выходим…" : "Выйти", icon: "exit", action: () => void logout(), disabled: loggingOut }]}>
    {children}
  </ManagementWorkspace>;
}
