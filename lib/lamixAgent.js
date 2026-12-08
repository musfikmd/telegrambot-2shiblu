const axios = require('axios');

const LAMIX_STATS_URL = process.env.LAMIX_STATS_URL || 'https://panel.lamix.org/api/v1/cdrs';
const LAMIX_TOKEN = process.env.LAMIX_TOKEN;

/**
 * Fetch SMS CDR records directly from Lamix API
 * @param {string} [dt1] - Optional start date
 * @param {string} [dt2] - Optional end date
 * @param {number} [records=30] - Number of records to return
 */
async function getAgentSmsCdr(dt1, dt2, records = 30) {
  const token = process.env.LAMIX_TOKEN || LAMIX_TOKEN;
  const statsUrl = process.env.LAMIX_STATS_URL || LAMIX_STATS_URL;

  const params = {
    token,
    limit: records || 30,
    records: records || 30
  };

  if (dt1) params.dt1 = dt1;
  if (dt2) params.dt2 = dt2;

  try {
    const res = await axios.get(statsUrl, {
      params,
      timeout: 15000
    });

    if (!res.data) {
      return { total: 0, data: [] };
    }

    let rawList = [];
    if (Array.isArray(res.data.records)) {
      rawList = res.data.records;
    } else if (Array.isArray(res.data.data)) {
      rawList = res.data.data;
    } else if (Array.isArray(res.data)) {
      rawList = res.data;
    } else if (res.data.msg === 'No Records Found') {
      return { total: 0, data: [] };
    }

    const parsed = rawList.map(item => ({
      date: item.time || item.dt || item.date || '',
      number: item.number || item.num || '',
      cli: item.cli || '',
      sms: item.content || item.message || item.sms || '',
      range: item.range || ''
    })).filter(sms => sms.number && (sms.date || sms.sms));

    return { total: res.data.count || res.data.total || parsed.length, data: parsed };
  } catch (err) {
    console.error('[LamixApi] Fetch error:', err.message);
    return { total: 0, data: [] };
  }
}

module.exports = { getAgentSmsCdr };
