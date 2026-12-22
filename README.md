# סימולטור מדור כטב"מ (Police UAV Simulator)

## התקנה
הורידו את קובץ ההתקנה והפעילו אותו:
**[PoliceUAVSimulator-Setup.exe](https://github.com/elguy24/PoliceUAVSimulator/releases/download/desktop-app/PoliceUAVSimulator-Setup.exe)**

אם Windows מציג "Windows protected your PC": לחצו "More info" ואז "Run anyway".

## עדכונים
התוכנה המותקנת בודקת בכל הפעלה אם יש גרסה חדשה (תיקייה `update/`), מורידה אותה ברקע ומפעילה אותה בהפעלה הבאה.
בלי אינטרנט היא ממשיכה לעבוד עם הגרסה שכבר מותקנת. אפשר לכבות או לבדוק ידנית בתפריט הגרפיקה, תחת "עדכוני תוכנה".

מגרסת ההתקנה 1.10 ואילך הסימולטור מחולק לקבצים (`update/app/`), והתוכנה מורידה רק את הקבצים שהשתנו: עדכון רגיל הוא כמה MB במקום כ-70 MB.
תחנות עם התקנה ישנה ממשיכות לקבל את הקובץ המלא, שמתפרסם בכל גרסה ב-GitHub Release בשם `sim-html`. כדי לעבור לעדכונים המהירים, מתקינים פעם אחת את קובץ ההתקנה החדש מעל הקיים. החשבונות, התוצאות וההגדרות נשמרים.

## פיתוח ושחרור גרסה
- הקוד של הסימולטור: `update/UAV_Simulator.html`, ונתוני הדגמים הגדולים ב-`update/src/` (מגבלת 100 MB לקובץ ב-GitHub). `python3 tools/srcpack.py assemble` מרכיב את הקובץ המלא. התוכנה למחשב (Electron) והמתקין: `desktop/`.
- שחרור גרסה: `python3 tools/release.py "מה השתנה"` (עם `--installer` אם `desktop/` השתנה). הסקריפט לוקח את הגרסה האחרונה מ-GitHub, מעלה את מספר הגרסה, בונה את הקבצים ובודק אותם.
- בדיקות: `cd tests && npm install && npx playwright install chromium && node e2e.js ../update/UAV_Simulator.html`. הבדיקות רצות גם אוטומטית ב-GitHub Actions בכל דחיפה.
