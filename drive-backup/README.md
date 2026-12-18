# Google Drive for Bouquet

With this connected, **Google Drive is where your wines live**. Bouquet loads
them from Drive every time it opens, on any phone or computer, and sends every
add, edit and delete straight back. The phone keeps a copy only so the app opens
instantly and still works offline. Changes made offline are sent once you're
back online.

It runs as a small Google Apps Script in your own Google account. You don't need
a Google Cloud project, and there's no sign-in inside the app.

In Drive you get a **Bouquet backups** folder that contains:
- `bouquet-latest.json`, your wines (the file the app reads and writes)
- **Bouquet wines**, a spreadsheet copy you can browse. It's rewritten on
  every change, so make edits in the app, not in the sheet
- `bouquet-YYYY-MM-DD.json`, one snapshot per day (the last 30 are kept)

## First-time setup (about 5 minutes, on a computer)
1. Go to https://script.google.com and click **New project**. Name it "Bouquet backup".
2. Replace the editor contents with [`Code.gs`](Code.gs) and save.
3. Click the **gear icon (Project Settings)**. Scroll to **Script Properties**, click
   **Add script property**, set *Property* to `SECRET`, and set *Value* to a long
   secret of your own. Click **Save script properties**.
4. Go back to the editor (the `< >` icon). Pick **testSetup** in the function
   dropdown and click **Run**. Google asks for permission. Because this is your own
   script, click *Advanced → Go to Bouquet backup (unsafe)*, then **Allow**.
5. Click **Deploy → New deployment**. Under the gear icon, choose **Web app**. Set
   *Execute as: Me* and *Who has access: Anyone*. Click **Deploy** and copy the **Web app URL**.
6. In Bouquet, open **Storage → Google Drive**, paste the URL and your secret,
   and tap **Connect Google Drive**. Do this on each device you use.

"Anyone" only means the URL can be reached without a Google login. Every
request must include your secret. Keep the URL and secret private, and don't
put the secret in this repository, because it's public.

## Updating an existing setup
When `Code.gs` changes, the URL stays the same:
1. Open your project at https://script.google.com and replace all the code with the new `Code.gs`. Save.
2. If your old code had `const SECRET = '...'` on the first line, move the secret to a
   **Script Property** named `SECRET` (step 3 above). Pick a **new** secret if the old one
   was ever committed to GitHub, then enter the new one in the app: **Storage →
   Disconnect**, then connect again with the same URL.
3. Click **Deploy → Manage deployments**. Click the **pencil (Edit)** icon, open the
   **Version** dropdown, choose **New version**, and click **Deploy**.
   (Saving the code alone doesn't update the live web app. This step does.)
