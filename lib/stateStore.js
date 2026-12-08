const axios = require('axios');

// Firebase Realtime Database REST API
const BASE_URL = process.env.FIREBASE_DATABASE_URL;
const SECRET = process.env.FIREBASE_DB_SECRET;
// Firebase e ei bot er data kon path e thakbe (protita bot er alada hote hobe)
const ROOT_PATH = process.env.FIREBASE_PATH || 'smsTelegramSync';

function buildUrl(path) {
  const sep = SECRET ? `?auth=${SECRET}` : '';
  return `${BASE_URL}/${path}.json${sep}`;
}

// In-memory RAM cache for dedup keys to keep Firebase download bandwidth at ~0 MB
let localRecentSentKeys = null;

async function getRecentSentKeys(forceRefresh = false) {
  if (!forceRefresh && localRecentSentKeys !== null) {
    return localRecentSentKeys;
  }
  try {
    const res = await axios.get(buildUrl(`${ROOT_PATH}/recentKeys`));
    localRecentSentKeys = res.data || {};
    return localRecentSentKeys;
  } catch (err) {
    console.error('[StateStore] Failed to fetch recentKeys:', err.message);
    return localRecentSentKeys || {};
  }
}

// ✅ 1. Mark key as sent in Firebase + local RAM cache
// ✅ 2. Store details of last sent message in Firebase (lastSent)
async function markKeySentSingle(key, sms = null) {
  try {
    if (!localRecentSentKeys) localRecentSentKeys = {};
    const now = Date.now();
    localRecentSentKeys[key] = now;

    // Write sent key
    await axios.put(buildUrl(`${ROOT_PATH}/recentKeys/${key}`), JSON.stringify(now));

    // Update lastSent metadata
    if (sms) {
      const lastSentData = {
        key,
        date: sms.date || '',
        number: sms.number || '',
        cli: sms.cli || '',
        sentAt: new Date().toISOString()
      };
      await axios.put(buildUrl(`${ROOT_PATH}/lastSent`), JSON.stringify(lastSentData)).catch(() => {});
    }
  } catch (err) {
    console.error(`[StateStore] Failed to mark key ${key} as sent:`, err.message);
  }
}

// Distributed lock (prevents multiple Render instances from syncing simultaneously)
const LOCK_TTL_MS = 60 * 1000;

async function acquireSyncLock(instanceId) {
  try {
    const lockUrl = buildUrl(`${ROOT_PATH}/syncLock`);
    const existing = await axios.get(lockUrl);
    const lock = existing.data;

    if (!lock || (Date.now() - lock.at) > LOCK_TTL_MS) {
      await axios.put(lockUrl, JSON.stringify({ by: instanceId, at: Date.now() }));
      await new Promise(r => setTimeout(r, 250));
      const verify = await axios.get(lockUrl);
      if (verify.data && verify.data.by === instanceId) {
        return true;
      }
    }
    return false;
  } catch (err) {
    console.error('[StateStore] acquireSyncLock error:', err.message);
    return true;
  }
}

async function releaseSyncLock() {
  try {
    await axios.delete(buildUrl(`${ROOT_PATH}/syncLock`));
  } catch (err) {
    console.error('[StateStore] releaseSyncLock error:', err.message);
  }
}

// ✅ Clean up keys older than 3 hours OR if total keys count > 300
// Keeps Firebase DB tiny (~few KB max) and prevents filling up
async function cleanupOldKeys() {
  try {
    const all = await getRecentSentKeys(true);
    const now = Date.now();
    const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
    const MAX_KEYS = 300;

    const entries = Object.entries(all);
    if (entries.length === 0) return;

    const updates = {};
    let changed = false;

    // 1. Delete keys older than 3 hours
    const validEntries = [];
    for (const [key, ts] of entries) {
      if (typeof ts === 'number' && (now - ts) > THREE_HOURS_MS) {
        updates[key] = null;
        delete all[key];
        changed = true;
      } else {
        validEntries.push([key, ts]);
      }
    }

    // 2. Cap total remaining keys at MAX_KEYS (keep newest 300)
    if (validEntries.length > MAX_KEYS) {
      validEntries.sort((a, b) => (a[1] || 0) - (b[1] || 0)); // Ascending by timestamp (oldest first)
      const toDelete = validEntries.slice(0, validEntries.length - MAX_KEYS);
      for (const [key] of toDelete) {
        updates[key] = null;
        delete all[key];
        changed = true;
      }
    }

    if (changed && Object.keys(updates).length > 0) {
      localRecentSentKeys = all;
      const patchUrl = `${BASE_URL}/${ROOT_PATH}/recentKeys.json${SECRET ? `?auth=${SECRET}` : ''}`;
      await axios.patch(patchUrl, updates);
      console.log(`[StateStore] Cleaned up ${Object.keys(updates).length} old keys from Firebase.`);
    }
  } catch (err) {
    console.error('[StateStore] Cleanup error:', err.message);
  }
}

module.exports = {
  getRecentSentKeys,
  markKeySentSingle,
  acquireSyncLock,
  releaseSyncLock,
  cleanupOldKeys
};

