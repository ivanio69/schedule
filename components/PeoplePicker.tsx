"use client";

import { useId, useState } from "react";
import { matchesPerson, type DirectoryPerson } from "@/lib/profile-identity";
import PersonAvatar from "./PersonAvatar";

export default function PeoplePicker({ people, selected, onToggle, locked, disabled = false, label = "Участники", statusFor }: {
  people: DirectoryPerson[];
  selected: (person: DirectoryPerson) => boolean;
  onToggle: (person: DirectoryPerson) => void;
  locked?: (person: DirectoryPerson) => boolean;
  disabled?: boolean;
  label?: string;
  statusFor?: (person: DirectoryPerson) => string | undefined;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const matches = people.filter(person => matchesPerson(person, query));
  const count = people.filter(selected).length;
  return <div className="people-picker">
    <label className="people-picker-search" htmlFor={id}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg>
      <input id={id} type="search" aria-label="Поиск участника" placeholder="Имя или @имя" value={query} onChange={event => setQuery(event.target.value)}/>
    </label>
    <div className="people-picker-results" role="group" aria-label={label}>
      {matches.map(person => {
        const picked = selected(person);
        const isLocked = locked?.(person) ?? false;
        const status = isLocked ? "Автор" : statusFor?.(person);
        return <button type="button" className="people-picker-person" key={person.id} aria-pressed={picked} disabled={disabled || isLocked} onClick={() => onToggle(person)}>
          <PersonAvatar id={person.id} name={person.name} version={person.avatarVersion}/>
          <span className="person-caption"><strong>{person.name}</strong>{person.username && <small>@{person.username}</small>}</span>
          {status && <small className="person-status">{status}</small>}
          {picked && <span className="person-check" aria-hidden="true">✓</span>}
        </button>;
      })}
      {!matches.length && <p>{query ? "Никого не нашли" : "Нет доступных участников"}</p>}
    </div>
    {count > 0 && <small className="people-picker-count">Выбрано: {count}</small>}
  </div>;
}
