const axios = require('axios');
const { parsePhoneNumberFromString } = require('libphonenumber-js');

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

async function sendToTelegram(text, maxRetries = 3) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID environment variable is missing');
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await axios.post(url, {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      return;
    } catch (err) {
      const isRateLimit = err.response && err.response.status === 429;
      const retryAfterSec = err.response?.data?.parameters?.retry_after || 3;

      if (isRateLimit && attempt < maxRetries) {
        console.warn(`[Telegram] Rate limited (429). Waiting ${retryAfterSec}s before retry ${attempt}/${maxRetries}...`);
        await new Promise(r => setTimeout(r, (retryAfterSec + 1) * 1000));
      } else if (attempt < maxRetries) {
        console.warn(`[Telegram] Send failed (${err.message}). Retrying in 2s...`);
        await new Promise(r => setTimeout(r, 2000));
      } else {
        throw err;
      }
    }
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getFlagEmoji(countryCode) {
  if (!countryCode || countryCode.length !== 2) return '📱';
  const codePoints = countryCode
    .toUpperCase()
    .split('')
    .map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

const CALLING_CODE_MAP = [
  { prefix: '1242', country: 'BS' },
  { prefix: '1246', country: 'BB' },
  { prefix: '1264', country: 'AI' },
  { prefix: '1268', country: 'AG' },
  { prefix: '1284', country: 'VG' },
  { prefix: '1345', country: 'KY' },
  { prefix: '1441', country: 'BM' },
  { prefix: '1473', country: 'GD' },
  { prefix: '1664', country: 'MS' },
  { prefix: '1721', country: 'SX' },
  { prefix: '1758', country: 'LC' },
  { prefix: '1767', country: 'DM' },
  { prefix: '1784', country: 'VC' },
  { prefix: '1809', country: 'DO' },
  { prefix: '1829', country: 'DO' },
  { prefix: '1849', country: 'DO' },
  { prefix: '1868', country: 'TT' },
  { prefix: '1869', country: 'KN' },
  { prefix: '1876', country: 'JM' },
  { prefix: '880', country: 'BD' },
  { prefix: '966', country: 'SA' },
  { prefix: '971', country: 'AE' },
  { prefix: '965', country: 'KW' },
  { prefix: '974', country: 'QA' },
  { prefix: '968', country: 'OM' },
  { prefix: '973', country: 'BH' },
  { prefix: '962', country: 'JO' },
  { prefix: '961', country: 'LB' },
  { prefix: '964', country: 'IQ' },
  { prefix: '963', country: 'SY' },
  { prefix: '967', country: 'YE' },
  { prefix: '960', country: 'MV' },
  { prefix: '977', country: 'NP' },
  { prefix: '975', country: 'BT' },
  { prefix: '976', country: 'MN' },
  { prefix: '992', country: 'TJ' },
  { prefix: '993', country: 'TM' },
  { prefix: '994', country: 'AZ' },
  { prefix: '995', country: 'GE' },
  { prefix: '996', country: 'KG' },
  { prefix: '998', country: 'UZ' },
  { prefix: '212', country: 'MA' },
  { prefix: '213', country: 'DZ' },
  { prefix: '216', country: 'TN' },
  { prefix: '218', country: 'LY' },
  { prefix: '220', country: 'GM' },
  { prefix: '221', country: 'SN' },
  { prefix: '234', country: 'NG' },
  { prefix: '254', country: 'KE' },
  { prefix: '255', country: 'TZ' },
  { prefix: '256', country: 'UG' },
  { prefix: '260', country: 'ZM' },
  { prefix: '263', country: 'ZW' },
  { prefix: '351', country: 'PT' },
  { prefix: '352', country: 'LU' },
  { prefix: '353', country: 'IE' },
  { prefix: '354', country: 'IS' },
  { prefix: '358', country: 'FI' },
  { prefix: '370', country: 'LT' },
  { prefix: '371', country: 'LV' },
  { prefix: '372', country: 'EE' },
  { prefix: '380', country: 'UA' },
  { prefix: '502', country: 'GT' },
  { prefix: '503', country: 'SV' },
  { prefix: '504', country: 'HN' },
  { prefix: '505', country: 'NI' },
  { prefix: '506', country: 'CR' },
  { prefix: '507', country: 'PA' },
  { prefix: '593', country: 'EC' },
  { prefix: '595', country: 'PY' },
  { prefix: '598', country: 'UY' },
  { prefix: '91', country: 'IN' },
  { prefix: '92', country: 'PK' },
  { prefix: '93', country: 'AF' },
  { prefix: '94', country: 'LK' },
  { prefix: '95', country: 'MM' },
  { prefix: '98', country: 'IR' },
  { prefix: '60', country: 'MY' },
  { prefix: '61', country: 'AU' },
  { prefix: '62', country: 'ID' },
  { prefix: '63', country: 'PH' },
  { prefix: '64', country: 'NZ' },
  { prefix: '65', country: 'SG' },
  { prefix: '66', country: 'TH' },
  { prefix: '81', country: 'JP' },
  { prefix: '82', country: 'KR' },
  { prefix: '84', country: 'VN' },
  { prefix: '86', country: 'CN' },
  { prefix: '90', country: 'TR' },
  { prefix: '44', country: 'GB' },
  { prefix: '49', country: 'DE' },
  { prefix: '33', country: 'FR' },
  { prefix: '39', country: 'IT' },
  { prefix: '34', country: 'ES' },
  { prefix: '31', country: 'NL' },
  { prefix: '32', country: 'BE' },
  { prefix: '41', country: 'CH' },
  { prefix: '43', country: 'AT' },
  { prefix: '46', country: 'SE' },
  { prefix: '47', country: 'NO' },
  { prefix: '45', country: 'DK' },
  { prefix: '48', country: 'PL' },
  { prefix: '55', country: 'BR' },
  { prefix: '54', country: 'AR' },
  { prefix: '52', country: 'MX' },
  { prefix: '56', country: 'CL' },
  { prefix: '57', country: 'CO' },
  { prefix: '58', country: 'VE' },
  { prefix: '51', country: 'PE' },
  { prefix: '20', country: 'EG' },
  { prefix: '27', country: 'ZA' },
  { prefix: '1', country: 'US' },
  { prefix: '7', country: 'RU' }
];

function getCountryDetails(num) {
  if (!num) return { flag: '📱', countryName: 'Unknown', countryCode: null };
  const cleanNum = String(num).replace(/[^\d+]/g, '');
  if (!cleanNum) return { flag: '📱', countryName: 'Unknown', countryCode: null };

  const normalized = cleanNum.startsWith('+') ? cleanNum : '+' + cleanNum;
  let countryCode = null;

  try {
    const phoneNumber = parsePhoneNumberFromString(normalized);
    if (phoneNumber && phoneNumber.country) {
      countryCode = phoneNumber.country;
    }
  } catch (e) {}

  if (!countryCode) {
    const digitsOnly = normalized.replace(/^\+/, '');
    for (const item of CALLING_CODE_MAP) {
      if (digitsOnly.startsWith(item.prefix)) {
        countryCode = item.country;
        break;
      }
    }
  }

  if (countryCode) {
    const flag = getFlagEmoji(countryCode);
    let countryName = 'Unknown';
    try {
      countryName = regionNames.of(countryCode) || countryCode;
    } catch (e) {
      countryName = countryCode;
    }
    return { flag, countryName, countryCode };
  }

  return { flag: '📱', countryName: 'Unknown', countryCode: null };
}

function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  try {
    const options = {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    };

    const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(d);
    const map = {};
    parts.forEach(p => map[p.type] = p.value);

    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
  } catch (e) {
    return dateStr;
  }
}

function formatSmsMessage(sms) {
  const { flag, countryName } = getCountryDetails(sms.number);
  const cli = sms.cli || 'Unknown';
  const message = sms.sms || '(empty)';
  const formattedTime = formatDateTime(sms.date);

  let text = `${flag} ✨ <b>New SMS Received</b>\n` +
    `📲 <b>Number:</b> ${escapeHtml(sms.number)}\n` +
    `👤 <b>From:</b> ${escapeHtml(cli)}\n` +
    `🌐 <b>Country:</b> ${escapeHtml(countryName)}\n`;

  if (sms.range) {
    text += `📊 <b>Range:</b> ${escapeHtml(sms.range)}\n`;
  }

  text += `💌 <b>Message:</b> ${escapeHtml(message)}\n` +
    `🕰️ <b>Time:</b> ${escapeHtml(formattedTime)}`;

  return text;
}

module.exports = { sendToTelegram, formatSmsMessage, getCountryDetails, formatDateTime };

