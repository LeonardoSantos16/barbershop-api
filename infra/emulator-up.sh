# Sobe o emulador da AWS em um container (imagem aws-emulator, ver dockerfile).
# Uso: sh infra/emulator-up.sh

set -e

EMULATOR_PORT="${EMULATOR_PORT:-9297}"
LISTENER_RANGE="9298-9317"
CONTAINER="aws-emulator"
HOST_DIR="$HOME/.aws/emulator"
if command -v cygpath >/dev/null 2>&1; then
  HOST_DIR="$(cygpath -w "$HOST_DIR")"
fi

if [ -n "$(docker ps -q --filter "name=^${CONTAINER}$")" ]; then
  echo "Emulador já está rodando ($CONTAINER)"
  exit 0
fi

mkdir -p "$HOME/.aws/emulator"

MSYS_NO_PATHCONV=1 docker run -d --rm --name "$CONTAINER" \
  -p "$EMULATOR_PORT:$EMULATOR_PORT" \
  -p "$LISTENER_RANGE:$LISTENER_RANGE" \
  -e EMULATOR_LISTENER_PORT_RANGE="$LISTENER_RANGE" \
  -e EMULATOR_TELEMETRY=off \
  -v "$HOST_DIR:/home/emulator/.aws/emulator" \
  aws-emulator -p "$EMULATOR_PORT" >/dev/null

CA="$HOME/.aws/emulator/$EMULATOR_PORT/ca.pem"
for _ in $(seq 1 30); do
  if [ -f "$CA" ] && curl -sf --cacert "$CA" "https://127.0.0.1:$EMULATOR_PORT/__admin/health" >/dev/null; then
    echo "Emulador no ar em https://127.0.0.1:$EMULATOR_PORT"
    exit 0
  fi
  sleep 1
done

echo "Emulador não respondeu em 30s; veja: docker logs $CONTAINER" >&2
exit 1
