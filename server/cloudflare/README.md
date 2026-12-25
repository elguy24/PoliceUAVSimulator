# שרת הסימולטור על Cloudflare (Workers + D1)

אותו API של שרת Lovable (חשבונות, טיסות, שידור חי, קוד יומי, תרחישים) ועוד נתיבי הקורסים. עובד בתוכנית החינמית.

## בדיקה מקומית
`npm install` ואז `npm test` (מריץ את השרת ואת מסד הנתונים על המחשב, בלי חשבון).

## פריסה ראשונה
1. פותחים חשבון חינמי ב-Cloudflare.
2. `npx wrangler login` (נפתח דפדפן, מאשרים).
3. `npx wrangler d1 create police-uav-sim` ומעתיקים את ה-`database_id` אל `wrangler.toml`.
4. `npx wrangler d1 execute police-uav-sim --remote --file=schema.sql`
5. `npm run deploy`
6. שלושה סודות, לא נשמרים בקוד: `npx wrangler secret put DATA_KEY` (64 תווי hex), `ADMIN_SETUP_CODE`, `OWNER_EMAIL`.
7. בודקים `<url>/api/health`, ואז יוצרים את חשבון המדריך הראשון עם קוד ההגדרה.

## לפני שעוברים בסימולטור
- להחליף את כתובת השרת ב-`update/UAV_Simulator.html` ולשחרר גרסה.
- להאט את הדגימה: היום כל טייס מחובר שולח בקשה כל 1.2 שניות (`/api/rtc/poll`) וכל 2 שניות (`/api/live`), בערך 4,800 בשעה. המכסה החינמית היא 100,000 ביום.
- לבדוק שהכניסה לא עוברת את מגבלת המעבד של התוכנית החינמית (שגיאה 1102). אם כן, להוריד את `ITER` ב-`src/index.js`.

## נתונים ישנים
משתמשים וטיסות מ-Lovable אפשר להעביר רק כשמסד הנתונים שם יחזור לפעול, ורק עם אותו `DATA_KEY` (אחרת המיילים והמספרים האישיים לא ניתנים לפענוח).
