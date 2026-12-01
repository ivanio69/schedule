import webpush from "web-push";
import { getDatabase } from "@/lib/database";

export type NotificationCategory = "seminars" | "seminarParticipants" | "individuals" | "scheduleChanges";
type Sub = {
  personId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
  updatedAt: string;
};
type PushPayload = { title: string; body: string; url: string; tag?: string };

function cfg() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", publicKey, privateKey);
  return true;
}

export async function savePushSubscription(personId: string, subscription: Pick<Sub, "endpoint" | "keys">) {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.collection<Sub>("push_subscriptions").updateOne(
    { endpoint: subscription.endpoint },
    { $set: { endpoint: subscription.endpoint, keys: subscription.keys, personId, updatedAt: now }, $setOnInsert: { createdAt: now } },
    { upsert: true },
  );
}

export async function sendPush(ids: string[], category: NotificationCategory | null, payload: PushPayload) {
  const startedAt = Date.now();
  if (!cfg()) {
    console.error("Push delivery unavailable: VAPID keys are missing");
    return { subscriptions: 0, sent: 0, failed: 0 };
  }
  if (!ids.length) return { subscriptions: 0, sent: 0, failed: 0 };
  const db = await getDatabase();
  const profiles = await db.collection("profile_settings").find({ personId: { $in: ids } }).toArray();
  const off = new Set(profiles.filter(profile => category && profile.notificationPreferences?.[category] === false).map(profile => profile.personId));
  const subscriptions = db.collection<Sub>("push_subscriptions");
  const subs = await subscriptions.find({ personId: { $in: ids.filter(id => !off.has(id)) } }).toArray();
  const message = JSON.stringify(payload);
  const results = await Promise.all(subs.map(async sub => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, message, {
        urgency: "high",
        // Avoid keeping time-sensitive schedule updates in the provider queue for weeks.
        TTL: 60 * 60,
        timeout: 10_000,
      });
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number } | null)?.statusCode;
      // Do not log endpoints, keys, provider response bodies or notification text.
      console.warn("Push delivery failed", { category, status: status ?? "network", expired: status === 404 || status === 410 });
      if (status === 404 || status === 410) {
        try {
          // A renewed subscription must not be deleted by an older failed request.
          await subscriptions.deleteOne({ endpoint: sub.endpoint, updatedAt: sub.updatedAt, keys: sub.keys });
        } catch {
          console.warn("Expired push subscription cleanup failed");
        }
      }
      return false;
    }
  }));
  const result = { subscriptions: subs.length, sent: results.filter(Boolean).length, failed: results.filter(value => !value).length };
  // "sent" means accepted by the push service, not displayed on the device.
  console.info("Push delivery completed", { ...result, category, durationMs: Date.now() - startedAt });
  return result;
}
