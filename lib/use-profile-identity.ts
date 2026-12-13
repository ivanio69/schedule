"use client";

import { useEffect, useState } from "react";
import { fetchSharedRead } from "@/lib/shared-read";
import type { ProfileIdentity } from "@/lib/profile-identity";

export const identityEndpoint = "/api/profile/identity";

export function useProfileIdentity(personId: string) {
  const [result, setResult] = useState<{ id: string; identity: ProfileIdentity | null }>();
  useEffect(() => {
    if (!personId) return;
    let active = true;
    void fetchSharedRead(identityEndpoint)
      .then(async response => response.ok ? await response.json() as ProfileIdentity : null)
      .catch(() => null)
      .then(identity => { if (active) setResult({ id: personId, identity }); });
    return () => { active = false; };
  }, [personId]);
  const identity = result?.id === personId ? result?.identity : undefined;
  return { identity, updateIdentity: (value: ProfileIdentity) => setResult({ id: personId, identity: value }) };
}
