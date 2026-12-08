# SMS → Telegram Forwarder

তোমার Lamix agent panel-এ আসা সব SMS/OTP প্রতি ১ মিনিটে চেক করে নতুনগুলো Telegram channel-এ পাঠায়। এটা তোমার মূল backend থেকে সম্পূর্ণ আলাদা, independent Vercel project।

> ✅ `.env` ফাইলে তোমার সব আসল ভ্যালু (Lamix, Telegram, Firebase, Cron secret) আগে থেকেই বসানো আছে — লোকাল রেফারেন্সের জন্য। **Vercel .env ফাইল থেকে অটো পড়ে না**, তাই deploy করার আগে এই একই ভ্যালুগুলো Vercel Dashboard → Settings → Environment Variables এ ম্যানুয়ালি কপি-পেস্ট করতে হবে (নিচে ধাপ ৩ দেখো)।

## কীভাবে কাজ করে
1. Vercel Cron প্রতি মিনিটে `/api/sync` কল করে
2. সেই endpoint Lamix agent panel-এ login করে (session cache করা থাকে ~20 মিনিট)
3. গত ৩০ মিনিটের SMS আনে
4. যেগুলো আগে পাঠানো হয়নি (Firebase-এ track করা), সেগুলো Telegram-এ পাঠায়
5. পাঠানো SMS-এর key Firebase-এ মার্ক করে রাখে, যাতে duplicate না যায়

## Setup ধাপ (তোমার জন্য যা যা আগে থেকেই করা আছে)

✅ Telegram Bot বানানো হয়ে গেছে (`@pro_sms_feed_bot`), channel-এ admin করা হয়ে গেছে
✅ Firebase Realtime Database + Database Secret নেওয়া হয়ে গেছে
✅ সব ভ্যালু `.env` ফাইলে বসানো আছে

### ৩. Environment Variables (Vercel Dashboard → Settings → Environment Variables)
`.env` ফাইল খুলে ওখানের প্রতিটা key-value Vercel dashboard এ একই নামে বসাও:
- `LAMIX_USERNAME`, `LAMIX_PASSWORD`
- `LAMIX_LOGIN_URL`, `LAMIX_SIGNIN_URL`
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
- `FIREBASE_DATABASE_URL`, `FIREBASE_DB_SECRET`
- `CRON_SECRET`

`vercel.json`-এ secret আগে থেকেই বসানো আছে (`.env`-এর `CRON_SECRET`-এর সাথে মিলিয়ে), তাই ওটা বদলানোর দরকার নেই।

### ৪. Deploy
```bash
npm install
vercel deploy --prod
```
বা GitHub repo বানিয়ে Vercel-এ import করে দিলেই auto-deploy হয়ে যাবে।

## ⚠️ গুরুত্বপূর্ণ নোট

1. **Vercel Cron frequency (Hobby প্ল্যান)**: কনফার্মড — Hobby প্ল্যানে cron দিনে সর্বোচ্চ ১ বার চলে, প্রতি মিনিটে/ঘন ঘন চলে না। তাই `vercel.json`-এর crons config-টা একটা harmless daily placeholder (`0 0 * * *`) হিসেবে রাখা হয়েছে — এটা শুধু deploy error এড়ানোর জন্য, আসল কাজ এটা করবে না।

   **আসল ঘন ঘন trigger করার জন্য একটা ফ্রি external cron service ব্যবহার করো:**
   - [cron-job.org](https://cron-job.org)-এ ফ্রি অ্যাকাউন্ট বানাও
   - নতুন cronjob বানাও:
     - URL: `https://your-project.vercel.app/api/sync?secret=93KvRG5ng1I06W4LdJ3bBgLemgjLD80qIYMhzvQZJkQ`
     - Schedule: Every 1 বা 5 minute
   - Save করলেই এটা নিয়মিত ping করে যাবে, Vercel প্ল্যানের সীমার বাইরে গিয়ে
2. **Column order** — তোমার স্ক্রিনশট (Agent panel > SMS CDR Reports) দিয়ে কনফার্ম করা হয়েছে: Date, Range, Number, CLI, Client, SMS, Currency, My Payout, Client Payout। তবুও deploy করার পর প্রথমবার test URL খুলে `data` array-এর `sms` আর `number` field ঠিকমতো বসছে কিনা একবার চোখে দেখে নেওয়া ভালো অভ্যাস।
3. **Credentials**: আগে শেয়ার করা `.env`-এর password/token গুলো (Lamix password, JWT secret) এই কথোপকথনে চলে এসেছে বলে সেগুলো এখনই বদলে ফেলা ভালো। এই নতুন backend-এ নতুন/বদলানো credential ব্যবহার কোরো।
