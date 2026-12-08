require('dotenv').config();
const { getAgentSmsCdr } = require('./lib/lamixAgent');
const { sendToTelegram, formatSmsMessage } = require('./lib/telegram');
const { getRecentSentKeys, markKeySentSingle, cleanupOldKeys } = require('./lib/stateStore');

// SMS key uniquely identifies an SMS to prevent duplicates
function smsKey(sms) {
  const raw = `${sms.date}|${sms.number}|${sms.cli}|${sms.sms}`;
  return Buffer.from(raw).toString('base64').replace(/[.#$/\[\]]/g, '_');
}

const POLL_INTERVAL = (parseInt(process.env.POLL_INTERVAL_SECONDS) || 5) * 1000;

async function sync() {
  try {
    console.log('[Sync] Checking latest 30 SMS records...');
    const result = await getAgentSmsCdr(null, null, 30);


    const smsList = result.data || [];
    console.log(`[Sync] Fetched ${smsList.length} SMS records.`);

    if (smsList.length === 0) return;

    const recentKeys = await getRecentSentKeys();
    const newOnes = smsList.filter(sms => !recentKeys[smsKey(sms)]);
    newOnes.reverse(); // send oldest first

    console.log(`[Sync] ${newOnes.length} new SMS to forward to Telegram.`);

    const sentKeys = [];
    for (const sms of newOnes) {
      const key = smsKey(sms);

      try {
        await sendToTelegram(formatSmsMessage(sms));
        await markKeySentSingle(key, sms);
        sentKeys.push(key);
        console.log(`[Forwarded] ${sms.date} | ${sms.number} | ${(sms.sms || '').substring(0, 40)}...`);
      } catch (telegramErr) {
        console.error(`[Sync] Telegram send failed for ${sms.number}:`, telegramErr.message);
      }
      await new Promise(r => setTimeout(r, 1000));
    }

    if (sentKeys.length > 0) {
      console.log(`[Sync] Sent ${sentKeys.length} SMS to Telegram.`);
    }

    // Cleanup old keys periodically or if key count exceeds 200
    if (Object.keys(recentKeys).length > 200 || Math.random() < 0.1) {
      await cleanupOldKeys().catch(err => console.error('Cleanup failed:', err.message));
    }

  } catch (error) {
    console.error('❌ Sync error:', error.message);
  }
}

async function start() {
  console.log('🤖 Starting SMS Telegram Forwarder Daemon...');
  console.log(`⏱️ Polling interval: ${POLL_INTERVAL / 1000} seconds`);

  // Run immediately
  await sync();

  // Run on interval
  setInterval(sync, POLL_INTERVAL);
}

start();
