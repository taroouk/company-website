# Deployment

One server with Node.js 22 or later, PostgreSQL, and a reverse proxy with HTTPS.
The dashboard and the API must be on the same domain: the sign-in cookie is not
sent across sites.

## Settings

Keep them in a file only the service user can read, for example
`/etc/showroom.env`. `apps/api/.env.example` lists them all. Behind the proxy
set `HOST=127.0.0.1` and `TRUST_PROXY=1`, and keep `NODE_ENV=production`.

## Install and update

Back up first (below). Migrations only go forward.

```bash
npm ci
```

```bash
npm run build
```

```bash
node --env-file=/etc/showroom.env apps/api/dist/migrate.js
```

```bash
node --env-file=/etc/showroom.env apps/api/dist/server.js
```

Run the last one under a process manager so it restarts.

## First admin

On a new database, once:

```bash
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your name" node --env-file=/etc/showroom.env apps/api/dist/create-admin.js
```

It prints a password once. Use an address you own. Add everyone else from the
dashboard. There is no password recovery by email: if the only admin's password
is lost, run the same command with another address.

## Mail for website messages

Set `SMTP_URL` and `MAIL_FROM`, check them, then enter the receiving address
under "Message delivery" in the dashboard.

```bash
MAIL_TO=you@example.com node --env-file=/etc/showroom.env apps/api/dist/test-mail.js
```

## Reverse proxy (nginx)

```nginx
server {
    listen 443 ssl;
    server_name showroom.example.com;
    # ssl_certificate and ssl_certificate_key, for example from certbot.

    root /srv/showroom/apps/web/dist;
    # The default, 1 MB, would refuse photos and logos.
    client_max_body_size 5m;

    location /api/ {
        proxy_pass http://127.0.0.1:4100;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri /index.html;
    }
}
```

Rate limits are counted in memory, so run one API process.

Run the API as **one process**. Open pages hold a stream to `/api/v1/events`
that tells them something changed, and the API keeps those streams in memory: a
second process would not tell the pages connected to the first. The stream asks
nginx not to buffer it and sends a line every 25 seconds, so the default proxy
timeouts are enough.

## Company website

Set the GitHub repository variable `DASHBOARD_API` to the API's public address,
and `WEBSITE_URL` to the website's. Then run the Pages workflow. Without the
variable the site shows its original texts and the contact form is switched off.
With it, the build fails if the API cannot be reached.

## Backup and restore

Everything, including uploaded photos and logos, is in the database. Back it up
daily, encrypt the copies and keep them on another machine.

```bash
pg_dump --format=custom --file=showroom-$(date +%F).dump "$DATABASE_URL"
```

Restore into an empty database, then point `DATABASE_URL` at it:

```bash
pg_restore --no-owner --dbname="$RESTORE_DATABASE_URL" showroom-2027-01-01.dump
```

Rehearse a restore before going live, and after each PostgreSQL upgrade.

## Secrets

Never commit them. To replace one, edit the settings file and restart the API.

| Secret            | Effect of replacing it                                    |
| ----------------- | --------------------------------------------------------- |
| `JWT_SECRET`      | Open pages renew themselves; no one has to sign in again. |
| Database password | Change it in PostgreSQL and `DATABASE_URL` together.      |
| Mail password     | Run the mail test again.                                  |

Generate a secret with `openssl rand -hex 32`.

## Sample data

It exists only in `npm run dev` (`apps/api/scripts/`), which the build leaves
out. A new production database holds the colour list and nothing else to sell.
Never copy `.data/` or a development dump to the server.
