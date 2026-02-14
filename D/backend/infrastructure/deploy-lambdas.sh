#!/bin/bash
# Create Lambda execution role, zip Lambdas, create functions, create API Gateway.
# Run from project root with .env loaded. Usage: ./backend/infrastructure/deploy-lambdas.sh [region]
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
LAMBDAS_DIR="$(cd "$SCRIPT_DIR/../lambdas" && pwd)"
if [ -f "$ROOT/.env" ]; then set -a; source "$ROOT/.env"; set +a; fi
REGION="${1:-${AWS_REGION:-ca-central-1}}"
TABLE_NAME="${DYNAMODB_TABLE:-AdvisoryCommandTower}"
ROLE_NAME="AdvisoryCommandTower-LambdaRole"
API_NAME="AdvisoryCommandTower-API"

# 1) Create Lambda execution role if not exists
if ! aws iam get-role --role-name "$ROLE_NAME" 2>/dev/null; then
  aws iam create-role --role-name "$ROLE_NAME" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' \
    --no-cli-pager
  sleep 10
fi
aws iam put-role-policy --role-name "$ROLE_NAME" --policy-name DynamoDBLogs \
  --policy-document '{
    "Version": "2012-10-17",
    "Statement": [
      {"Effect": "Allow", "Action": ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:Scan", "dynamodb:BatchGetItem"], "Resource": "*"},
      {"Effect": "Allow", "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"], "Resource": "*"}
    ]
  }' \
  --no-cli-pager

ROLE_ARN=$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text)
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null || true)

# 2) Zip and create Lambdas
cd "$LAMBDAS_DIR"
for name in get-reference list-lobs get-lob; do
  (cd "$name" && cp -r ../node_modules . 2>/dev/null; zip -r "../${name}.zip" index.mjs package.json node_modules -x "*.DS_Store" -q)
  aws lambda create-function --function-name "AdvisoryCommandTower-${name}" \
    --runtime nodejs20.x \
    --handler index.handler \
    --zip-file "fileb://${LAMBDAS_DIR}/${name}.zip" \
    --role "$ROLE_ARN" \
    --timeout 15 \
    --memory-size 256 \
    --environment "Variables={TABLE_NAME=$TABLE_NAME}" \
    --region "$REGION" \
    --no-cli-pager 2>/dev/null || \
  aws lambda update-function-code --function-name "AdvisoryCommandTower-${name}" --zip-file "fileb://${LAMBDAS_DIR}/${name}.zip" --region "$REGION" --no-cli-pager
done

echo "Lambdas ready. Creating API Gateway..."

# 3) Create REST API
API_ID=$(aws apigateway create-rest-api --name "$API_NAME" --endpoint-configuration types=REGIONAL --region "$REGION" --query 'id' --output text 2>/dev/null || true)
if [ -z "$API_ID" ]; then API_ID=$(aws apigateway get-rest-apis --region "$REGION" --query "items[?name=='$API_NAME'].id" --output text | head -1); fi
ROOT_ID=$(aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query 'items[?path==`/`].id' --output text)

# Resources: /reference, /reference/{type}, /lobs, /lobs/{id}
REF_ID=$(aws apigateway create-resource --rest-api-id "$API_ID" --parent-id "$ROOT_ID" --path-part reference --region "$REGION" --query 'id' --output text 2>/dev/null || aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='reference'].id" --output text)
TYPE_ID=$(aws apigateway create-resource --rest-api-id "$API_ID" --parent-id "$REF_ID" --path-part '{type}' --region "$REGION" --query 'id' --output text 2>/dev/null || aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='{type}'].id" --output text)
LOBS_ID=$(aws apigateway create-resource --rest-api-id "$API_ID" --parent-id "$ROOT_ID" --path-part lobs --region "$REGION" --query 'id' --output text 2>/dev/null || aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='lobs'].id" --output text)
LOB_ID=$(aws apigateway create-resource --rest-api-id "$API_ID" --parent-id "$LOBS_ID" --path-part '{id}' --region "$REGION" --query 'id' --output text 2>/dev/null || aws apigateway get-resources --rest-api-id "$API_ID" --region "$REGION" --query "items[?pathPart=='{id}'].id" --output text)

GET_REF_ARN=$(aws lambda get-function --function-name AdvisoryCommandTower-get-reference --region "$REGION" --query 'Configuration.FunctionArn' --output text)
LIST_LOBS_ARN=$(aws lambda get-function --function-name AdvisoryCommandTower-list-lobs --region "$REGION" --query 'Configuration.FunctionArn' --output text)
GET_LOB_ARN=$(aws lambda get-function --function-name AdvisoryCommandTower-get-lob --region "$REGION" --query 'Configuration.FunctionArn' --output text)

# OPTIONS and GET for CORS and GET /reference/{type}
aws apigateway put-method --rest-api-id "$API_ID" --resource-id "$TYPE_ID" --http-method GET --authorization-type NONE --region "$REGION" --no-cli-pager 2>/dev/null || true
aws apigateway put-integration --rest-api-id "$API_ID" --resource-id "$TYPE_ID" --http-method GET --type AWS_PROXY --integration-http-method POST --uri "arn:aws:apigateway:${REGION}:lambda:path/2015-03-31/functions/${GET_REF_ARN}/invocations" --region "$REGION" --no-cli-pager
# API Gateway needs permission to invoke Lambda; source ARN must include account ID (not *)
SOURCE_ARN="arn:aws:execute-api:${REGION}:${ACCOUNT_ID:-*}:${API_ID}/*"
aws lambda add-permission --function-name AdvisoryCommandTower-get-reference --statement-id apigw --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "$SOURCE_ARN" --region "$REGION" 2>/dev/null || true

# GET /lobs, GET /lobs/{id}
aws apigateway put-method --rest-api-id "$API_ID" --resource-id "$LOBS_ID" --http-method GET --authorization-type NONE --region "$REGION" --no-cli-pager 2>/dev/null || true
aws apigateway put-integration --rest-api-id "$API_ID" --resource-id "$LOBS_ID" --http-method GET --type AWS_PROXY --integration-http-method POST --uri "arn:aws:apigateway:${REGION}:lambda:path/2015-03-31/functions/${LIST_LOBS_ARN}/invocations" --region "$REGION" --no-cli-pager
aws lambda add-permission --function-name AdvisoryCommandTower-list-lobs --statement-id apigw --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "$SOURCE_ARN" --region "$REGION" 2>/dev/null || true

aws apigateway put-method --rest-api-id "$API_ID" --resource-id "$LOB_ID" --http-method GET --authorization-type NONE --region "$REGION" --no-cli-pager 2>/dev/null || true
aws apigateway put-integration --rest-api-id "$API_ID" --resource-id "$LOB_ID" --http-method GET --type AWS_PROXY --integration-http-method POST --uri "arn:aws:apigateway:${REGION}:lambda:path/2015-03-31/functions/${GET_LOB_ARN}/invocations" --region "$REGION" --no-cli-pager
aws lambda add-permission --function-name AdvisoryCommandTower-get-lob --statement-id apigw --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "$SOURCE_ARN" --region "$REGION" 2>/dev/null || true

# Deploy API
aws apigateway create-deployment --rest-api-id "$API_ID" --stage-name prod --region "$REGION" --no-cli-pager
echo "API base URL: https://${API_ID}.execute-api.${REGION}.amazonaws.com/prod"
echo "GET /reference/ministries  GET /reference/clusters  GET /lobs  GET /lobs/{lobId}"
