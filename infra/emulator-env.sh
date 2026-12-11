# Aponta AWS CLI, SDK e Terraform para o emulador da AWS (ADR 0002).
# Uso: source infra/emulator-env.sh

EMULATOR_PORT="${EMULATOR_PORT:-9297}"
EMULATOR_DIR="$HOME/.aws/emulator/$EMULATOR_PORT"

export AWS_ENDPOINT_URL="https://127.0.0.1:$EMULATOR_PORT"
export AWS_CA_BUNDLE="$EMULATOR_DIR/ca.pem"
export NODE_EXTRA_CA_CERTS="$EMULATOR_DIR/ca.pem"
export AWS_SHARED_CREDENTIALS_FILE="$EMULATOR_DIR/emulator_credentials"
export AWS_REGION="us-east-1"
export AWS_PROFILE="default"
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN

echo "AWS -> emulador em $AWS_ENDPOINT_URL"
