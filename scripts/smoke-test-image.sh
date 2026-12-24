#!/bin/sh
# Boot IMAGE with an empty database and wait for its health check.
set -eu
image="${1:?Image required}"
container="$(docker run --detach --network none --cap-drop ALL \
  --env BASE_URL=https://tailor.example.com \
  --env INITIAL_USERNAME=smoke --env INITIAL_PASSWORD=smoke-test-password "$image")"
trap 'docker rm --force --volumes "$container" >/dev/null' EXIT
for attempt in $(seq 1 45); do
  state="$(docker inspect --format '{{.State.Status}} {{.State.Health.Status}}' "$container")"
  case "$state" in
    "running healthy") echo "Smoke test passed"; exit 0 ;;
    "running starting") sleep 2 ;;
    *) break ;;
  esac
done
docker logs --tail 50 "$container"
exit 1
