# Advisory Command Tower – Backend

AWS infrastructure and APIs for the System of Record: DynamoDB, Lambda, API Gateway.

## What’s built

- **DynamoDB** – Single table `AdvisoryCommandTower` (ca-central-1) with:
  - **PK/SK:** LoB items `LOB#<id>` / `PROFILE`; reference items `REF#MINISTRY`, `REF#CLUSTER`, etc. / `<id>`
  - **GSI1:** ministry → LoBs (`gsi1pk` = `MINISTRY#<code>`, `gsi1sk` = `LOB#<id>`)
  - **GSI2:** cluster → LoBs (`gsi2pk` = `CLUSTER#<code>`, `gsi2sk` = `LOB#<id>`)
  - **GSI3:** EP status → LoBs (`gsi3pk` = `EP_STATUS#<status>`, `gsi3sk` = `LOB#<id>`)
- **Seed data:** 17 ministries (PortfolioOwners), 9 clusters/ITS (Clusters_and_ITS), 69 LoBs (LoBs_Canonical), 9 intake categories, 12 document types (from Excel export).
- **Lambda:** `AdvisoryCommandTower-get-reference`, `AdvisoryCommandTower-list-lobs`, `AdvisoryCommandTower-get-lob` (Node 20, TABLE_NAME env).
- **API Gateway:** REST API `AdvisoryCommandTower-API` (prod stage):
  - `GET /reference/ministries` – list ministries
  - `GET /reference/clusters` – list clusters
  - `GET /lobs?ministry=&cluster=&epStatus=` – list LoBs (optional filters)
  - `GET /lobs/{id}` – get one LoB

## Commands (from project root, with `.env` loaded)

```bash
# Export Excel to JSON (set EXCEL_PATH or pass path)
node backend/scripts/export-excel-to-json.mjs [path-to-xlsx]

# Create DynamoDB table (once)
./backend/infrastructure/create-table.sh ca-central-1

# Seed DynamoDB (after table is ACTIVE)
node backend/scripts/seed-dynamodb.mjs AdvisoryCommandTower ca-central-1

# Deploy Lambdas + API Gateway (create or update)
./backend/infrastructure/deploy-lambdas.sh ca-central-1
```

## API base URL

After deploy, the API base URL is printed (e.g. `https://77cc9z7j19.execute-api.ca-central-1.amazonaws.com/prod`). Set `VITE_API_URL` in the app to point the frontend at this URL.

## Direct Lambda test

```bash
aws lambda invoke --function-name AdvisoryCommandTower-get-reference \
  --payload fileb://backend/lambdas/test-event.json \
  --region ca-central-1 /tmp/out.json && cat /tmp/out.json
```
