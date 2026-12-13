"use client";

import { useRef, useState, type FormEvent } from "react";
import { normalizeUsername, profileAvatarLimit, validUsername, type ProfileIdentity } from "@/lib/profile-identity";
import { identityEndpoint } from "@/lib/use-profile-identity";
import styles from "./ProfileSettings.module.css";

export default function ProfileIdentityEditor({ identity, onChange }: { identity: ProfileIdentity; onChange: (value: ProfileIdentity) => void }) {
  const photo = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const value = draft ?? identity.username ?? "";

  async function update(init: RequestInit, success: string) {
    setPending(true);
    setError(false);
    setMessage("");
    try {
      const response = await fetch(identityEndpoint, init);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось сохранить профиль");
      onChange(data);
      if (init.method === "PATCH") setDraft(undefined);
      setMessage(success);
    } catch (failure) {
      setError(true);
      setMessage(failure instanceof Error ? failure.message : "Не удалось сохранить профиль");
    } finally {
      setPending(false);
    }
  }

  function saveName(event: FormEvent) {
    event.preventDefault();
    const username = normalizeUsername(value);
    if (value.trim() && !validUsername(username)) {
      setError(true);
      setMessage("Используйте 3–24 латинские буквы, цифры или знак _");
      return;
    }
    void update({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }) }, "Имя пользователя сохранено");
  }

  return <div className={styles.profileEditor}>
    <div className={styles.profilePhotoRow}>
      <div><strong>Фото профиля</strong><small>Изображение до 3 МБ</small></div>
      <div className={styles.profilePhotoActions}>
        <input ref={photo} aria-label="Выбрать фото профиля" type="file" accept="image/*,.heic,.heif" hidden onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > profileAvatarLimit) {
            setError(true);
            setMessage("Фото должно быть до 3 МБ");
            return;
          }
          void update({ method: "PUT", body: file }, "Фото профиля сохранено");
        }}/>
        <button type="button" className="admin-secondary" disabled={pending} onClick={() => photo.current?.click()}>{identity.avatarVersion ? "Изменить фото" : "Загрузить фото"}</button>
        {identity.avatarVersion && <button type="button" className="admin-secondary" disabled={pending} onClick={() => void update({ method: "DELETE" }, "Фото профиля удалено")}>Удалить фото</button>}
      </div>
    </div>
    <form className={styles.usernameForm} onSubmit={saveName}>
      <label htmlFor="profile-username">Имя пользователя</label>
      <small id="profile-username-hint">По @имени тебя смогут найти и пригласить участники группы.</small>
      <div className={styles.usernameControls}>
        <span><span aria-hidden="true">@</span><input id="profile-username" value={value} onChange={event => setDraft(event.target.value)} aria-describedby="profile-username-hint" placeholder="ivan" maxLength={25} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={pending}/></span>
        <button type="submit" className="admin-primary" disabled={pending || value === (identity.username ?? "")}>Сохранить</button>
      </div>
    </form>
    {message && <p className={error ? "admin-error" : styles.status} role={error ? "alert" : "status"}>{message}</p>}
  </div>;
}
