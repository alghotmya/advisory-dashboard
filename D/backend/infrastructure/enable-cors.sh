#!/bin/bash
# Add OPTIONS method with CORS headers to API Gateway resources so browser requests succeed.
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
if [ -f "$ROOT/.env" ]; then set -a; source "$ROOT/.env"; set +a; fi
REGION="${1:-${AWS_REGION:-ca-central-1}}"
API_NAME="AdvisoryCommandTower-API"
# Optional second arg: specific API ID (use after deploy to target the new API)
if [ -n "$2" ]; then
  API_ID="$2"
else
  API_ID=$(aws apigateway get-rest-apis --region "$REGION" --query "items[?name=='$API_NAME'].id" --output text | awk '{print $1}')
fi
if [ -z "$API_ID" ]; then echo "API not found"; exit 1; fi

# Resource IDs
REF_ID=$(aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='reference'].id" --output text)
TYPE_ID=$(aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='{type}'].id" --output text)
LOBS_ID=$(aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='lobs'].id" --output text)
LOB_ID=$(aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='{id}'].id" --output text)

add_cors() {
  local RID="$1"
  local NAME="$2"
  aws apigateway put-method --rest-api-id "$API_ID" --resource-id "$RID" --http-method OPTIONS --authorization-type NONE --region "$REGION" --no-cli-pager 2>/dev/null || true
  aws apigateway put-integration --rest-api-id "$API_ID" --resource-id "$RID" --http-method OPTIONS --type MOCK --request-templates '{"application/json":"{\"statusCode\":200}"}' --region "$REGION" --no-cli-pager
  aws apigateway put-method-response --rest-api-id "$API_ID" --resource-id "$RID" --http-method OPTIONS --status-code 200 --response-parameters "method.response.header.Access-Control-Allow-Headers=false,method.response.header.Access-Control-Allow-Origin=false,method.response.header.Access-Control-Allow-Methods=false" --region "$REGION" --no-cli-pager 2>/dev/null || true
  aws apigateway put-integration-response --rest-api-id "$API_ID" --resource-id "$RID" --http-method OPTIONS --status-code 200 --response-parameters '{"method.response.header.Access-Control-Allow-Origin":"'"'"'*'"'"'","method.response.header.Access-Control-Allow-Headers":"'"'"'Content-Type,Authorization,X-Requested-With'"'"'","method.response.header.Access-Control-Allow-Methods":"'"'"'GET,OPTIONS'"'"'"}' --region "$REGION" --no-cli-pager
  echo "CORS OPTIONS added: $NAME"
}

add_cors "$TYPE_ID" "/reference/{type}"
add_cors "$LOBS_ID" "/lobs"
add_cors "$LOB_ID" "/lobs/{id}"

# Add CORS headers to ALL responses (including 4xx/5xx) so browser never blocks
aws apigateway put-gateway-response --rest-api-id "$API_ID" --response-type DEFAULT_4XX \
  --response-parameters '{"gatewayresponse.header.Access-Control-Allow-Origin":"'"'"'*'"'"'","gatewayresponse.header.Access-Control-Allow-Headers":"'"'"'Content-Type,Authorization,X-Requested-With'"'"'","gatewayresponse.header.Access-Control-Allow-Methods":"'"'"'GET,OPTIONS'"'"'"}' \
  --region "$REGION" --no-cli-pager
aws apigateway put-gateway-response --rest-api-id "$API_ID" --response-type DEFAULT_5XX \
  --response-parameters '{"gatewayresponse.header.Access-Control-Allow-Origin":"'"'"'*'"'"'","gatewayresponse.header.Access-Control-Allow-Headers":"'"'"'Content-Type,Authorization,X-Requested-With'"'"'","gatewayresponse.header.Access-Control-Allow-Methods":"'"'"'GET,OPTIONS'"'"'"}' \
  --region "$REGION" --no-cli-pager
echo "Gateway responses (4XX/5XX CORS) added."

aws apigateway create-deployment --rest-api-id "$API_ID" --stage-name prod --region "$REGION" --no-cli-pager
echo "CORS enabled. Redeployed prod."
