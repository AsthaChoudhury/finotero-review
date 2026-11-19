# Google Drive document collection

When a file on a deal moves to **Docs Pending**, Finotero creates a folder on
Finotero's Google Drive (e.g. `Manufyx – PID 50 L`) with one subfolder per
document on the customer's checklist. It shares the folder with the
customer's contact email. Every 5 minutes it checks the subfolders, and any
document whose subfolder now has a file is marked **Received** (source:
Drive, with a link to the file).

All of this is free: a Google Cloud project, the Drive API and OAuth cost
nothing. Files that customers upload count against their own Drive storage.

## One-time setup (about 15 minutes)

1. **Pick the Google account** that will own the folders, e.g.
   `docs@finotero.ai` or a free Gmail account.
   **Use an account just for this**, not anyone's personal one: the app
   is granted access to everything in that account's Drive, and the
   refresh token in the environment variables can read it all. Keep that
   token secret like a password. If it leaks, remove the app's access at
   myaccount.google.com/permissions and generate a new token.
2. **Create a Google Cloud project** at console.cloud.google.com, signed in as
   that account. No billing account is needed.
3. **Enable the API:** APIs & Services → Library → *Google Drive API* →
   Enable.
4. **Set up the OAuth consent screen:** APIs & Services → OAuth consent
   screen.
   - User type **External** (or **Internal** if the account is on Google
     Workspace).
   - Add the scope `https://www.googleapis.com/auth/drive`.
   - Then click **Publish app** (set the status to *In production*). While
     the app is in *Testing*, Google expires the refresh token every 7 days.
     You don't need Google's verification: only this one account signs in,
     and it sees a one-time "Google hasn't verified this app" warning
     (Advanced → Continue).
5. **Create the credentials:** APIs & Services → Credentials → Create
   credentials → OAuth client ID → **Web application**. Add this authorized
   redirect URI: `https://developers.google.com/oauthplayground`. Copy the
   client ID and client secret.
6. **Get the refresh token:**
   - Open https://developers.google.com/oauthplayground. Click the gear
     icon, tick *Use your own OAuth credentials*, and paste the client ID and
     secret.
   - In step 1, enter `https://www.googleapis.com/auth/drive`, click
     *Authorize APIs*, and sign in as the account from step 1.
   - In step 2, click *Exchange authorization code for tokens* and copy the
     **refresh token**.
7. **Optional:** create a parent folder such as `Finotero – Customers` in
   that Drive and copy its id from the URL
   (`drive.google.com/drive/folders/<id>`).
8. **Set the environment variables** and restart the backend:

   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_DRIVE_REFRESH_TOKEN=...
   GOOGLE_DRIVE_PARENT_FOLDER_ID=...   # optional
   GOOGLE_DRIVE_POLL_MS=300000         # optional, default 5 minutes
   GOOGLE_DRIVE_SHARE=true             # optional; false = don't share folders with customers
   ```

If these variables aren't set, the feature stays off and nothing changes.

When testing locally on the demo data, set `GOOGLE_DRIVE_SHARE=false`. The
demo customers have real-looking email addresses, and Google would email the
folder invite to whoever owns them.

## How it behaves

- **When folders are created:** when an application moves to Docs Pending.
  A deal's panel also has **Create Drive folder** (for deals already past
  that stage) and **Refresh folders** (adds subfolders for documents added
  to the checklist later).
- **Which documents get subfolders:** every customer document on the
  checklist for the customer's entity type. The customer needs an entity
  type set first.
- **Sharing:** the folder is shared as *Editor* with the customer's contact
  email, and Google sends them an invite. If the customer has no email, or
  sharing fails, the folder is still created and you can share it by hand.
- **The Documents pending message** includes the folder link once the
  folder exists.
- **Statuses:** a document marked *Query* only goes back to *Received* when
  the customer adds a file newer than the query. Documents already
  *Received* or *Sent* are never touched.
- **Failures:** if Drive is down, stage changes still go through. The folder
  can be created later from the deal panel, and the next sync picks up
  missed files.
- **Known limitation:** Drive keeps a file's original creation time when the
  customer *moves* an old file from elsewhere in their Drive into a
  subfolder. For a document under *Query*, a moved-in old file therefore
  doesn't count as a new upload; a fresh upload does. Pending documents
  aren't affected.
