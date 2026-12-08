require('dotenv').config();
const express = require('express');
const { getAgentSmsCdr } = require('./lib/lamixAgent');
const { sendToTelegram, formatSmsMessage } = require('./lib/telegram');
const { getRecentSentKeys, markKeySentSingle, cleanupOldKeys, acquireSyncLock, releaseSyncLock } = require('./lib/stateStore');

const app = express();
const PORT = process.env.PORT || 3000;

// Poll interval in milliseconds (default 5 seconds)
const SYNC_INTERVAL_MS = (parseInt(process.env.POLL_INTERVAL_SECONDS) || 5) * 1000;

// Instance-level guard (same process)
let isSyncing = false;
let lastRunInfo = { time: null, fetched: 0, sent: 0, error: null };

// Unique ID for instance locking
const INSTANCE_ID = `inst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

// Unique dedup key (date + number + cli + message)
function smsKey(sms) {
  const raw = `${sms.date}|${sms.number}|${sms.cli}|${sms.sms}`;
  return Buffer.from(raw).toString('base64').replace(/[.#$/\[\]]/g, '_');
}

// Build batch keys for duplicate identical SMS in single payload
function buildBatchKeys(smsList) {
  const countMap = {};
  return smsList.map(sms => {
    const base = smsKey(sms);
    countMap[base] = (countMap[base] || 0) + 1;
    return countMap[base] === 1 ? base : `${base}_${countMap[base]}`;
  });
}

async function runSyncOnce() {
  if (isSyncing) {
    console.log('[Sync] Previous sync is still running, skipping...');
    return;
  }

  const lockAcquired = await acquireSyncLock(INSTANCE_ID);
  if (!lockAcquired) {
    console.log('[Sync] Another instance holds the sync lock. Skipping.');
    return;
  }

  isSyncing = true;
  try {
    const result = await getAgentSmsCdr(null, null, 30);


    const smsList = result.data || [];

    const recentKeys = await getRecentSentKeys();

    const orderedList = [...smsList].reverse();
    const batchKeys = buildBatchKeys(orderedList);

    const newOnes = orderedList
      .map((sms, i) => ({ sms, key: batchKeys[i] }))
      .filter(({ key }) => !recentKeys[key]);

    let sentCount = 0;
    for (const { sms, key } of newOnes) {
      const freshKeys = await getRecentSentKeys();
      if (freshKeys[key]) {
        console.log(`[Sync] Key already marked (concurrent send), skipping: ${sms.number}`);
        continue;
      }

      try {
        await sendToTelegram(formatSmsMessage(sms));
        // Record key ONLY AFTER successful delivery to Telegram
        await markKeySentSingle(key, sms);
        sentCount++;
        console.log(`[Forwarded] ${sms.date} | ${sms.number} | ${(sms.sms || '').substring(0, 40)}...`);
      } catch (telegramErr) {
        console.error(`[Sync] Telegram send failed for ${sms.number}:`, telegramErr.message);
      }

      await new Promise(r => setTimeout(r, 1000));
    }

    if (Object.keys(recentKeys).length > 200 || Math.random() < 0.1) {
      await cleanupOldKeys().catch(e => console.error('[Cleanup Error]:', e.message));
    }

    lastRunInfo = { time: new Date().toISOString(), fetched: smsList.length, sent: sentCount, error: null };
    console.log(`[Sync] fetched=${smsList.length} sent=${sentCount}`);
  } catch (error) {
    lastRunInfo = { time: new Date().toISOString(), fetched: 0, sent: 0, error: error.message };
    console.error('[Sync] Error:', error.message);
  } finally {
    isSyncing = false;
    await releaseSyncLock();
  }
}

// Render Health Check endpoint (Web Service)
app.get('/', (req, res) => {
  res.json({ status: 'alive', lastRun: lastRunInfo });
});

// Manual sync trigger endpoint
app.get('/sync-now', async (req, res) => {
  if (process.env.CRON_SECRET && req.query.secret !== process.env.CRON_SECRET) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }
  await runSyncOnce();
  res.json({ success: true, lastRun: lastRunInfo });
});

app.listen(PORT, () => {
  console.log(`[Server] Listening on port ${PORT}`);
  console.log(`⏱️ Polling interval set to: ${SYNC_INTERVAL_MS / 1000} seconds`);

  runSyncOnce();
  setInterval(runSyncOnce, SYNC_INTERVAL_MS);
});
