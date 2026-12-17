# Google Drive backup for Bouquet

Bouquet keeps your wines on your phone. This small Google Apps Script runs in
your own Google account and copies them to Drive every time you add, edit or
delete a wine. No Google Cloud project and no sign-in inside the app.

In Drive you get a **Bouquet backups** folder that contains:
- **Bouquet wines**, a spreadsheet of your wines table, rewritten on each backup
- `bouquet-latest.json`, which Bouquet uses for *Restore from Drive*
- `bouquet-YYYY-MM-DD.json`, one snapshot per day (the last 30 are kept)

## Setup (about 5 minutes, on a computer)
1. Go to https://script.google.com and click **New project**. Name it "Bouquet backup".
2. Replace the editor contents with [`Code.gs`](Code.gs). On the first line, change
   `CHANGE-ME` to a long secret of your own, such as a password-manager string. Save.
3. Pick **testSetup** in the function dropdown and click **Run**. Google asks for
   permission. Because this is your own unverified script, click *Advanced → Go to
   Bouquet backup (unsafe)*, then **Allow**.
4. Click **Deploy → New deployment**. Under the gear icon, choose **Web app**. Set
   *Execute as: Me* and *Who has access: Anyone*. Click **Deploy** and copy the **Web app URL**.
5. In Bouquet on your phone, open **Backup → Google Drive**, paste the URL and
   your secret, and tap **Connect Google Drive**.

"Anyone" only means the URL can be reached without a Google login. Every
request must include your secret, so keep the URL and secret private.

If you edit the script later, use **Deploy → Manage deployments → Edit → New
version**. That keeps the same URL.
