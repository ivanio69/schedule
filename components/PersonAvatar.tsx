"use client";

import Image from "next/image";
import { useState } from "react";
import { avatarUrl } from "@/lib/profile-identity";

export default function PersonAvatar({ id, name, version }: { id?: string; name: string; version?: string }) {
  const [unavailable, setUnavailable] = useState("");
  const source = id && version ? avatarUrl(id, version) : "";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => [...part][0]).join("").toUpperCase();
  return <span className="person-avatar" aria-hidden="true">
    {source && unavailable !== source
      ? <Image unoptimized src={source} alt="" width={64} height={64} onError={() => setUnavailable(source)}/>
      : initials}
  </span>;
}
