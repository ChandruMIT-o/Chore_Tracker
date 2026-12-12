/* eslint-disable require-jsdoc */
import * as crypto from "crypto";
import * as admin from "firebase-admin";
import {getFirestore} from "firebase-admin/firestore";
import {setGlobalOptions} from "firebase-functions/v2";
import {HttpsError, onCall} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import * as logger from "firebase-functions/logger";

admin.initializeApp();

const FIRESTORE_DB_ID = "flatsync";
const flatsyncDb = () => getFirestore(admin.app(), FIRESTORE_DB_ID);

// Colocated with Firestore in asia-south1; tight memory & instance caps
setGlobalOptions({
  region: "asia-south1",
  maxInstances: 2,
  memory: "256MiB",
});

type FlatmateId = "chandru" | "somil" | "mandar";

const VALID_MATES: FlatmateId[] = ["chandru", "somil", "mandar"];
const MATE_NAMES: Record<FlatmateId, string> = {
  chandru: "Chandru",
  somil: "Somil",
  mandar: "Mandar",
};
const AUTH_EMAIL_DOMAIN = "flatsync.local";

function isFlatmateId(value: unknown): value is FlatmateId {
  return (
    typeof value === "string" &&
    VALID_MATES.includes(value as FlatmateId)
  );
}

function flatmateEmail(id: FlatmateId): string {
  return `${id}@${AUTH_EMAIL_DOMAIN}`;
}

function flatmateFromEmail(email: string | undefined): FlatmateId | null {
  if (!email) return null;
  const lower = email.toLowerCase();
  for (const id of VALID_MATES) {
    if (lower === flatmateEmail(id)) return id;
  }
  return null;
}

function hashRecoveryWord(word: string, salt: string): string {
  const normalized = word.trim().toLowerCase();
  return crypto.scryptSync(normalized, salt, 32).toString("hex");
}

function verifyRecoveryWord(
  word: string,
  salt: string,
  expectedHex: string
): boolean {
  const derived = Buffer.from(hashRecoveryWord(word, salt), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface StoredDayOff {
  flatmateId: FlatmateId;
  startDate: string;
  endDate: string;
}

interface StoredFixedChore {
  title: string;
  assignedTo: FlatmateId;
  scheduledDate: string;
  completedByDate?: Record<string, unknown[]>;
}

interface StoredAdhocTask {
  title: string;
  dateKey: string;
  plannedFor: FlatmateId | null;
  records?: unknown[];
}

interface StoredFlatDoc {
  fixedChores?: StoredFixedChore[];
  adhocTasks?: StoredAdhocTask[];
  dayOffs?: StoredDayOff[];
  reminderSettings?: {enabled?: boolean; time?: string};
  claimedProfiles?: Partial<Record<FlatmateId, {uid: string}>>;
}

// Sends a multicast FCM web push to all registered tokens for `to`
// and prunes dead/unregistered tokens automatically.
async function pushToFlatmate(
  to: FlatmateId,
  title: string,
  body: string,
  tag: string
): Promise<number> {
  const db = flatsyncDb();
  const tokenRef = db.collection("fcmTokens").doc(to);
  const snap = await tokenRef.get();
  if (!snap.exists) return 0;

  const rawTokens = snap.data()?.tokens;
  if (!Array.isArray(rawTokens) || rawTokens.length === 0) return 0;

  const tokens = rawTokens.filter(
    (t): t is string => typeof t === "string" && t.length > 0
  );
  if (tokens.length === 0) return 0;

  const response = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: {title, body},
    data: {title, body, tag},
    android: {
      priority: "high",
      notification: {
        sound: "default",
        channelId: "flatsync_alerts",
      },
    },
    webpush: {
      headers: {Urgency: "high", TTL: "86400"},
      notification: {
        title,
        body,
        icon: "/pwa-icon.svg",
        badge: "/pwa-icon.svg",
        tag,
        silent: false,
        renotify: true,
        vibrate: [200, 90, 220],
      },
      fcmOptions: {link: "/"},
    },
  });

  // Prune stale tokens so future pushes stay fast & clean
  const deadTokens: string[] = [];
  response.responses.forEach((res, idx) => {
    if (!res.success) {
      const code = res.error?.code ?? "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        deadTokens.push(tokens[idx]);
      }
    }
  });

  if (deadTokens.length > 0) {
    await tokenRef.update({
      tokens: admin.firestore.FieldValue.arrayRemove(...deadTokens),
      updatedAt: new Date().toISOString(),
    });
  }

  return response.successCount;
}

/**
 * Callable function invoked ONLY when someone taps "Nudge" in Crew.
 * Far cheaper than a Firestore trigger on the main flat document.
 */
export const sendNudgePush = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign-in required.");
  }

  const {from, to, body, taskTitle} = (request.data ?? {}) as {
    from?: unknown;
    to?: unknown;
    body?: unknown;
    taskTitle?: unknown;
  };

  if (!isFlatmateId(from) || !isFlatmateId(to)) {
    throw new HttpsError("invalid-argument", "Invalid flatmate ID.");
  }
  if (typeof body !== "string" || body.trim().length === 0) {
    throw new HttpsError("invalid-argument", "Message body is required.");
  }

  // Verify caller is authenticated as `from`
  const callerMate = flatmateFromEmail(request.auth.token.email);
  if (callerMate !== from) {
    throw new HttpsError("permission-denied", "Profile belongs to another.");
  }

  const cleanBody = body.trim().slice(0, 120);
  const title =
    typeof taskTitle === "string" && taskTitle.trim().length > 0 ?
      `${MATE_NAMES[from]}: ${taskTitle.trim().slice(0, 48)}` :
      `${MATE_NAMES[from]} nudged you`;

  const sent = await pushToFlatmate(
    to,
    title,
    cleanBody,
    `nudge-${from}-${Date.now()}`
  );
  logger.info("sendNudgePush completed", {from, to, sent});
  return {sent};
});

function getIstDateKey(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

/**
 * Lightweight scheduled reminder: runs 2x/day (9 AM & 7 PM IST).
 * Reads 1 doc (`flats/main`) + up to 3 token docs.
 */
export const dailyChoreReminder = onSchedule(
  {
    schedule: "0 9,19 * * *",
    timeZone: "Asia/Kolkata",
    maxInstances: 1,
  },
  async () => {
    const db = flatsyncDb();
    const flatSnap = await db.collection("flats").doc("main").get();
    if (!flatSnap.exists) return;

    const flat = flatSnap.data() as StoredFlatDoc;
    if (flat.reminderSettings?.enabled === false) return;

    const todayKey = getIstDateKey();
    const dayOffs = flat.dayOffs ?? [];
    const fixedChores = flat.fixedChores ?? [];
    const adhocTasks = flat.adhocTasks ?? [];

    for (const mateId of VALID_MATES) {
      const isAway = dayOffs.some(
        (d) =>
          d.flatmateId === mateId &&
          d.startDate <= todayKey &&
          todayKey <= d.endDate
      );
      if (isAway) continue;

      const dueTitles: string[] = [];

      for (const chore of fixedChores) {
        if (chore.assignedTo !== mateId) continue;
        if (!chore.scheduledDate || chore.scheduledDate > todayKey) continue;
        const doneToday = chore.completedByDate?.[todayKey] ?? [];
        if (doneToday.length > 0) continue;
        dueTitles.push(chore.title);
      }

      for (const task of adhocTasks) {
        if (task.plannedFor !== mateId) continue;
        if (task.dateKey > todayKey) continue;
        if ((task.records?.length ?? 0) > 0) continue;
        dueTitles.push(task.title);
      }

      if (dueTitles.length === 0) continue;

      const body =
        dueTitles.length === 1 ?
          `${dueTitles[0]} is due today.` :
          `${dueTitles.length} tasks due: ${dueTitles.slice(0, 2).join(", ")}`;

      await pushToFlatmate(
        mateId,
        "FlatSync Task Reminder",
        body,
        `daily-${mateId}-${todayKey}`
      );
    }
  }
);

/**
 * Returns whether each of the 3 fixed FlatSync usernames already has a
 * password created and whether a recovery word is configured.
 */
export const flatsyncAuthStatus = onCall(async () => {
  const db = flatsyncDb();
  const accounts: Record<
    FlatmateId,
    {hasPassword: boolean; hasRecovery: boolean}
  > = {
    chandru: {hasPassword: false, hasRecovery: false},
    somil: {hasPassword: false, hasRecovery: false},
    mandar: {hasPassword: false, hasRecovery: false},
  };

  await Promise.all(
    VALID_MATES.map(async (id) => {
      let hasPassword = false;
      try {
        await admin.auth().getUserByEmail(flatmateEmail(id));
        hasPassword = true;
      } catch (err) {
        const code = (err as {code?: string})?.code;
        if (code !== "auth/user-not-found") {
          logger.warn("flatsyncAuthStatus lookup error", {id, code});
        }
      }

      let hasRecovery = false;
      if (hasPassword) {
        const authDoc = await db.collection("flatsyncAuth").doc(id).get();
        hasRecovery = Boolean(authDoc.exists && authDoc.data()?.recoveryHash);
      }

      accounts[id] = {hasPassword, hasRecovery};
    })
  );

  return {accounts};
});

/**
 * Saves or updates the signed-in flatmate's hashed recovery word so they can
 * self-service reset their password if forgotten.
 */
export const flatsyncSaveRecovery = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign-in required.");
  }

  const mateId = flatmateFromEmail(request.auth.token.email);
  if (!mateId) {
    throw new HttpsError("permission-denied", "Not a FlatSync account.");
  }

  const {recoveryWord} = (request.data ?? {}) as {recoveryWord?: unknown};
  if (typeof recoveryWord !== "string" || recoveryWord.trim().length < 2) {
    throw new HttpsError(
      "invalid-argument",
      "Recovery word must be at least 2 characters."
    );
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const recoveryHash = hashRecoveryWord(recoveryWord, salt);

  await flatsyncDb().collection("flatsyncAuth").doc(mateId).set({
    flatmateId: mateId,
    recoverySalt: salt,
    recoveryHash,
    updatedAt: new Date().toISOString(),
  });

  return {ok: true};
});

/**
 * Self-service Forgot Password reset using the flatmate's saved recovery word.
 */
export const flatsyncResetPassword = onCall(async (request) => {
  const {flatmateId, recoveryWord, newPassword} = (request.data ?? {}) as {
    flatmateId?: unknown;
    recoveryWord?: unknown;
    newPassword?: unknown;
  };

  if (!isFlatmateId(flatmateId)) {
    throw new HttpsError("invalid-argument", "Invalid username.");
  }
  if (typeof recoveryWord !== "string" || recoveryWord.trim().length < 2) {
    throw new HttpsError("invalid-argument", "Enter your recovery word.");
  }
  if (typeof newPassword !== "string" || newPassword.length < 6) {
    throw new HttpsError(
      "invalid-argument",
      "New password must be at least 6 characters."
    );
  }

  const authSnap = await flatsyncDb()
    .collection("flatsyncAuth")
    .doc(flatmateId)
    .get();
  if (!authSnap.exists) {
    throw new HttpsError(
      "failed-precondition",
      "No recovery word set. Ask Chandru to reset your account in Settings."
    );
  }

  const data = authSnap.data() as {
    recoverySalt?: string;
    recoveryHash?: string;
  };
  if (
    !data.recoverySalt ||
    !data.recoveryHash ||
    !verifyRecoveryWord(recoveryWord, data.recoverySalt, data.recoveryHash)
  ) {
    throw new HttpsError("permission-denied", "Incorrect recovery word.");
  }

  try {
    const userRecord = await admin
      .auth()
      .getUserByEmail(flatmateEmail(flatmateId));
    await admin.auth().updateUser(userRecord.uid, {password: newPassword});
    logger.info("flatsyncResetPassword succeeded", {flatmateId});
    return {ok: true};
  } catch (err) {
    logger.warn("flatsyncResetPassword failed", {flatmateId, err});
    throw new HttpsError("not-found", "Account not found.");
  }
});

/**
 * Admin-only (Chandru): resets a flatmate's password account so they can
 * create a fresh password on next open. Keeps all Firestore chore data intact.
 */
export const flatsyncAdminResetAccount = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign-in required.");
  }
  if (flatmateFromEmail(request.auth.token.email) !== "chandru") {
    throw new HttpsError(
      "permission-denied",
      "Only Chandru can reset accounts."
    );
  }

  const {targetId} = (request.data ?? {}) as {targetId?: unknown};
  if (!isFlatmateId(targetId) || targetId === "chandru") {
    throw new HttpsError("invalid-argument", "Invalid target flatmate.");
  }

  try {
    const userRecord = await admin
      .auth()
      .getUserByEmail(flatmateEmail(targetId));
    await admin.auth().deleteUser(userRecord.uid);
  } catch (err) {
    const code = (err as {code?: string})?.code;
    if (code !== "auth/user-not-found") {
      logger.warn("flatsyncAdminResetAccount delete error", {targetId, code});
      throw new HttpsError("internal", "Could not reset account.");
    }
  }

  await flatsyncDb().collection("flatsyncAuth").doc(targetId).delete();
  logger.info("flatsyncAdminResetAccount completed", {targetId});
  return {ok: true};
});
