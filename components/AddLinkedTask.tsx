"use client";

import dynamic from "next/dynamic";
import { Suspense, useState } from "react";
import { taskDayChangedEvent, type TaskEvent } from "@/lib/tasks";

const TaskEditor = dynamic(() => import("./TaskEditor"));

export default function AddLinkedTask({ event, date = event.date }: { event: TaskEvent; date?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="admin-secondary add-linked-task" onClick={() => setOpen(true)}>
      <span aria-hidden="true">+</span> Добавить задачу
    </button>
    {open && <Suspense fallback={<span role="status">Открываем форму…</span>}>
      <TaskEditor
        date={date}
        initialEvent={event}
        onClose={() => setOpen(false)}
        onSaved={savedDate => window.dispatchEvent(new CustomEvent(taskDayChangedEvent, { detail: savedDate }))}
      />
    </Suspense>}
  </>;
}
