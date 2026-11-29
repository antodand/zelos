# Zelos

Zelos is a minimal, open-source, self-hosted web application for tracking habits and hobbies and gaining insights into your progress over time.

It started as a personal project, driven by my need for a simple and distraction-free habit tracker. The philosophy behind Zelos is to focus on what matters: essential features, a clean interface, and full control over your own data, without unnecessary complexity.

<img src="static/zelos-192.png" width="72" height="72" alt="Zelos logo">

![Daily Log in dark mode](assets/daily-log.png)

## Features

- Create, customize and organize activities.
- Track daily completion, duration and quantity.
- Browse and edit past activity records.
- Review daily, weekly, monthly and yearly insights.
- Export your data.
- Self-hosted with Docker.
- Server-centric architecture with centralized SQLite storage.
- No reliance on third-party cloud services.
- Installable as a Progressive Web App (PWA).

## Getting started

Install Docker Engine and Docker Compose. Save the following as `compose.yaml` in a dedicated directory:

```yaml
services:
  app:
    image: ghcr.io/antodand/zelos:0.1.0
    restart: unless-stopped
    environment:
      ORIGIN: http://${ZELOS_BIND_IP}:3000
    ports:
      - '${ZELOS_BIND_IP}:3000:3000'
    volumes:
      - data:/app/data
volumes:
  data:
```

Set the IP to your server's trusted LAN address and start Zelos:

```sh
echo 'ZELOS_BIND_IP=YOUR_IP' > .env
docker compose pull
docker compose up -d
docker compose exec -T app node scripts/bootstrap-token.ts
```

Open `http://ZELOS_BIND_IP:3000` using your chosen IP. Enter the setup token, create the administrator and sign in. Under **Activities**, choose **+ New**, then record your first entry in **Daily Log**.

## Configuration

- **Address and port.** Use your server's LAN IP. If you change the published port, update the browser origin to match. HTTP carries credentials and cookies in cleartext.
- **HTTPS.** Set `ORIGIN` to the exact external HTTPS origin behind your reverse proxy and recreate the service. Restrict access to the upstream port.
- **Storage.** Keep the same Compose project and volume across updates. SQLite data lives under `/app/data`. See [Documentation](#documentation) for backup and export commands.

## Technology stack

SvelteKit, TypeScript, Node.js 24, Drizzle ORM and SQLite.

## Development

From a source checkout on Linux:

```sh
export LOCAL_UID="$(id -u)" LOCAL_GID="$(id -g)"
mkdir -p data
docker compose -f compose.dev.yaml up -d dev
docker compose -f compose.dev.yaml exec -T dev npm ci
docker compose -f compose.dev.yaml exec -T dev npm run db:migrate
docker compose -f compose.dev.yaml exec dev npm run dev -- --host 0.0.0.0
```

Open `http://localhost:5173`. On first setup, generate the administrator setup token in a second terminal:

```sh
docker compose -f compose.dev.yaml exec -T dev node scripts/bootstrap-token.ts
```

The development database is stored locally at `data/zelos-dev.sqlite` and excluded from Git.

Run the checks in a second terminal:

```sh
docker compose -f compose.dev.yaml exec -T dev sh -ec 'npm run format:check && npm run lint && npm run check && npm test && npm run build'
```

## Documentation

Create a consistent backup and copy it out of the container, or export personal activity data as JSON:

```sh
umask 077
snapshot=$(docker compose exec -T app node scripts/maintenance.ts backup)
docker compose cp "app:$snapshot" ./zelos-backup.sqlite
docker compose exec -T app node scripts/maintenance.ts export > zelos-export.json
```

See the [Compose configuration](compose.yaml) and [configuration example](.env.example) for the full deployment settings.

## Project status

0.1.0 is the first usable version. The Docker image targets Linux amd64. Zelos supports one administrator and requires a connection to the server for all personal data.

## License

Zelos is licensed under the [MIT License](LICENSE).
