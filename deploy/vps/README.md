# The live server (Hostinger VPS)

Copies of the files that run https://tecbro.co, taken from the server on
18 Nov 2026. The server's own files are the ones in use; these are the record
of how it is set up. If you change one on the server, copy it back here.

| File here | Lives on the server at | What it does |
|---|---|---|
| `nginx-tecbro-co.conf` | `/etc/nginx/sites-available/tecbro-co` | tecbro.co over HTTPS; http and www forward to https://tecbro.co |
| `nginx-snippet-tecbro-app.conf` | `/etc/nginx/snippets/tecbro-app.conf` | the reverse proxy to the app (site on :3000; /api and /uploads go through it to :4000) |
| `nginx-tecbro-vps-name.conf` | `/etc/nginx/sites-available/tecbro` | the server's own name (srv2091161.hstgr.cloud) and bare IP forward to tecbro.co |
| `ecosystem.config.cjs` | `/srv/tecbro/ecosystem.config.cjs` | PM2: the data server (tecbro-api) and the site (tecbro-web). `SITE` is the public address |
| `tecbro-release` | `/usr/local/bin/tecbro-release` | installs, builds and reloads after `deploy.sh` uploads a commit |
| `tecbro-backup` | `/usr/local/bin/tecbro-backup` | nightly: database, photos, enquiry files and consent photos to /srv/backups, kept 14 days |

- Deploy: commit, then `bash deploy.sh` from the project folder. It uploads the
  last commit (never `server/data`, which on the server is the live shop's data)
  and runs `tecbro-release`. It does not delete files removed from the project;
  remove those on the server by hand.
- Certificates: Let's Encrypt via certbot, renewed automatically
  (tecbro.co uses the webroot `/var/www/letsencrypt`).
- Not in this repository, by design: `server/data` (the database, customer
  uploads, consent photos, enquiry files) and the keys in `server/data/secrets.env`,
  `analytics.json`, `ga-key.json` and `clarity.json`. They stay on the server.
- DNS for tecbro.co is managed in the Hostinger account that holds the domain
  (A record `@` -> the VPS IP, `www` -> CNAME tecbro.co). Its email records
  (MX, SPF, DKIM, DMARC) belong to Hostinger email; leave them alone.
- The old WooCommerce store runs at https://old.tecbro.co on the other
  Hostinger account's web hosting.
