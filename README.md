# Cyberfest Admin

Run `npm start` with Node.js 22.13 or later, then open [the portal](http://127.0.0.1:3000). The first launch seeds a SQLite database at `data/cyberfest.sqlite`. Changes persist across restarts.

The sign-in screen offers sample logins. The shared sample password is `Cyberfest2026!`.

| Staff ID | Access |
| --- | --- |
| `admin` | Overall coordinator. Review payments, scan attendance, create subevents and staff logins, and export reports. |
| `desk` | View registrations, confirm payments, and preview participant emails. |
| `gate` | Scan gate entry and record ID-card handover. |
| `ananya`, `karthik` | Record attendance for assigned subevents. |

## Deploy a Netlify preview

1. In Netlify, select **Add new project → Import an existing project → GitHub** and choose `sunilp2109/Cyberfest`.
2. Select `main` as the branch and deploy. `netlify.toml` configures `npm run build`, the `dist` publish directory, and the `/api/*` function. No environment variables are required for the sample preview.
3. Open the Netlify URL and select a sample staff role on the sign-in screen.

Netlify Blobs keeps a shared sample database for each deployment so different devices can test the payment and attendance handoff. A new deployment starts with fresh sample data. Use sample information and passwords on the hosted preview. The email outbox previews messages locally in the app.

To test the Netlify build locally, run `npm ci` and `npx netlify-cli build --offline`. To serve that build with the API locally, run `npx netlify-cli dev --offline`. The generated `dist` directory contains the frontend assets. Deploy from the repository or through Netlify CLI so the API function is included.

## Try the full workflow

1. Sign in as `admin` or `desk`. Open **Registrations**, select a pending team such as **Zero Day**, and confirm payment after marking the verification checkbox.
2. Open **Email outbox** and preview a participant's confirmation. Download the QR image or copy the participant code. Each member has their own pass.
3. Open **Gate entry** as `gate` or `admin`. Use the camera, upload the saved image, or enter the code. Select **Record ID-card handover** when the participant receives their card.
4. Open **Event attendance** as `ananya` or `admin`, choose **Capture the Flag**, and scan the same pass. Gate and subevent attendance are separate records. Repeat scans return the existing check-in.
5. As `admin`, open **Subevents** and select **Create subevent**. Assign an existing coordinator or select **Create a coordinator login** to set their ID and password during setup. You can also create staff accounts under **Staff access** and assign coordinators later by editing a subevent.

Camera scanning works on localhost or HTTPS after granting camera permission. A USB scanner that types text can use the participant code field. Run `npm test` to verify the database workflow and QR output.

## Registration and email integration

The sample portal reads registrations directly from SQLite. The production registration system and outbound mail service are still to be connected. The local outbox previews emails and does not deliver them to inboxes.

Set the festival start date, time and time zone on **Overview → Registration window**. Registration opens at the same local time two calendar months earlier and closes at the same local time seven days earlier. If the opening month has fewer days, it opens on that month's last day. The sample festival is set four weeks after the first launch in the Asia/Kolkata time zone.

The registration website can call `GET /api/registration-window` from its server and use `accepting_registrations` to accept or reject each new submission before writing to the database. The response includes `status` and, once scheduled, the opening and closing instants in `opens_at_utc` and `closes_at_utc`. Payment verification and attendance in the admin portal stay available after registration closes.

The schema is in `lib/store.cjs`. A registration contains a `teams` row, one `participants` row per member with an email address, and `teams.leader_id` pointing to the leader's participant row. The team includes an existing `events.id`, a unique payment reference, the amount in rupees, and the registration timestamp. Insert the team and members and set the leader in one transaction. Leave confirmation and QR fields empty. The main site can send its acknowledgement when the registration is received. Payment approval updates the team, assigns every participant a QR token, and queues all confirmation emails atomically in `outbox`. Each confirmation connects to the participant through `participant_id`.

To initialize the portal without sample data, set `CYBERFEST_DEMO=0`, point `CYBERFEST_DB` at a fresh SQLite file, and set `CYBERFEST_ADMIN_PASSWORD` before the first launch. The initial staff ID is `admin`. The default listener stays on `127.0.0.1`. For an HTTPS deployment behind a reverse proxy, set `CYBERFEST_SECURE_COOKIE=1`.
