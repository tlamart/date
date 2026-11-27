# Docker Compose deployment

The primary Compose file uses published images and binds only the gateway to
`127.0.0.1:${APP_PORT:-3001}`. Copy `.env.example` to `.env` and replace the
database password and internal API key before starting it.

```bash
cp .env.example .env
docker compose pull
docker compose up -d
docker compose ps
```

After registering the first administrator account, promote it explicitly:

```bash
docker compose run --rm auth npm --workspace auth run set-admin -- --email admin@example.com
```

Sign out and back in to receive the updated administrator role.

Build and start the application images from the current checkout:

```bash
./docker/compose-dev.sh build gateway auth challenge admin multiplayer
./docker/compose-dev.sh up -d
```

The script uses the local date in `YYYYMMDD` format. Set `DATE_IMAGE_TAG` to
reuse a tag from an earlier build. Services that share an image also share its
tag.

After logging in to Docker Hub, build and push all five images with today's tag:

```bash
DATE_IMAGE_PREFIX=docker.io/thibaldocker/date-   ./docker/compose-dev.sh build --push gateway auth challenge admin multiplayer
```

Publishing again on the same day updates the same tags.

The `auth-migrate` and `challenge-migrate` one-shot services run before their
applications. The `daily-worker` finalizes old attempts and creates the current
UTC challenge. PostgreSQL and Redis use named volumes and are not published to
the host.

Useful operations:

```bash
docker compose logs -f gateway auth challenge admin multiplayer
docker compose restart auth challenge admin multiplayer
docker compose down
docker compose exec postgres pg_dump -U date_trainer date_trainer > date-trainer.sql
docker compose exec -T postgres psql -U date_trainer date_trainer < date-trainer.sql
```

Use immutable image tags in `.env` for repeatable deployments. To expose the
application beyond the local machine, put a TLS-terminating reverse proxy in
front of port 3001; production session cookies require HTTPS.

## Tiny VPS deployment

For a host with roughly 1 GB of RAM, add the low-memory production override:

```bash
cp .env.example .env
# Edit .env and replace every placeholder secret first.
docker compose -f docker-compose.yml -f docker-compose.tiny.yml pull
docker compose -f docker-compose.yml -f docker-compose.tiny.yml up -d
docker compose -f docker-compose.yml -f docker-compose.tiny.yml ps
```

The tested tiny release published on 2026-08-06 can be pinned in `.env`:

```dotenv
DATE_TRAINER_GATEWAY_IMAGE=docker.io/thibaldocker/date-gateway:tiny-20260806
DATE_TRAINER_AUTH_IMAGE=docker.io/thibaldocker/date-auth:tiny-20260806
DATE_TRAINER_CHALLENGE_IMAGE=docker.io/thibaldocker/date-challenge:tiny-20260806
DATE_TRAINER_MULTIPLAYER_IMAGE=docker.io/thibaldocker/date-multiplayer:tiny-20260806
DATE_TRAINER_ADMIN_IMAGE=docker.io/thibaldocker/date-admin:tiny-20260806
```

This mode keeps all features, limits the whole stack to at most about 736 MB,
reduces each API's PostgreSQL connection pool, and folds the daily worker into
the challenge API to remove one always-running Node process. PostgreSQL and
Redis also receive conservative memory settings.

Build images on a development machine or in CI and push them to a registry.
Building the frontend and all Node images directly on a 1 GB server can run out
of memory. Only copy `docker-compose.yml`, `docker-compose.tiny.yml`, and `.env`
to a server that pulls prebuilt images.

Before deploying, enable at least 1 GB of swap on the host for short-lived
memory spikes. Swap is a safety net rather than application memory. Monitor the
running stack with:

```bash
docker stats --no-stream
df -h
docker system df
```

The Compose file deliberately does not publish PostgreSQL or Redis. Keep the
gateway bound to localhost and place a TLS reverse proxy in front of it.
