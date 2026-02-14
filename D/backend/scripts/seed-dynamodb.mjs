#!/usr/bin/env node
/**
 * Seed DynamoDB single table from JSON files in ../seed-data.
 * Load .env from project root, then: node seed-dynamodb.mjs [tableName] [region]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DynamoDBClient, BatchWriteItemCommand, CreateTableCommand, DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedDir = path.join(__dirname, '../seed-data');
const tableName = process.argv[2] || process.env.DYNAMODB_TABLE || 'AdvisoryCommandTower';
const region = process.argv[3] || process.env.AWS_REGION || 'ca-central-1';

function loadEnv() {
  const envPath = path.join(__dirname, '../../.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split('\n')) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}
loadEnv();

const client = new DynamoDBClient({ region });

function toItem(obj) {
  const item = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === '' || v === null || v === undefined) continue;
    if (typeof v === 'boolean') item[k] = { BOOL: v };
    else if (typeof v === 'number') item[k] = { N: String(v) };
    else item[k] = { S: String(v) };
  }
  return item;
}

async function seed() {
  const items = [];

  // REF#MINISTRY
  const ministries = JSON.parse(fs.readFileSync(path.join(seedDir, 'PortfolioOwners.json'), 'utf8'));
  for (const r of ministries) {
    items.push({
      PutRequest: {
        Item: marshall({
          pk: 'REF#MINISTRY',
          sk: r.portfolioOwnerCode,
          name: r.portfolioOwnerName,
          ownerTypeTypical: r.ownerTypeTypical,
          type: 'MINISTRY'
        }, { removeUndefinedValues: true })
      }
    });
  }

  // REF#CLUSTER
  const clusters = JSON.parse(fs.readFileSync(path.join(seedDir, 'Clusters_and_ITS.json'), 'utf8'));
  for (const r of clusters) {
    items.push({
      PutRequest: {
        Item: marshall({
          pk: 'REF#CLUSTER',
          sk: r.deliveryGroupCode,
          deliveryGroupName: r.deliveryGroupName,
          deliveryGroupType: r.deliveryGroupType,
          isCluster: r.isCluster,
          type: 'CLUSTER'
        }, { removeUndefinedValues: true })
      }
    });
  }

  // REF#INTAKE_CATEGORY
  const categories = JSON.parse(fs.readFileSync(path.join(seedDir, 'EP_Intake_Categories_1to9.json'), 'utf8'));
  for (const r of categories) {
    items.push({
      PutRequest: {
        Item: marshall({
          pk: 'REF#INTAKE_CATEGORY',
          sk: String(r.epCategoryId),
          name: r.epCategoryName,
          description: r.epCategoryDescription,
          otherTextRequired: r.otherTextRequired === true || r.otherTextRequired === 'TRUE',
          type: 'INTAKE_CATEGORY'
        }, { removeUndefinedValues: true })
      }
    });
  }

  // REF#DOC_TYPE
  const docTypes = JSON.parse(fs.readFileSync(path.join(seedDir, 'Document_Types.json'), 'utf8'));
  for (const r of docTypes) {
    items.push({
      PutRequest: {
        Item: marshall({
          pk: 'REF#DOC_TYPE',
          sk: r.docType,
          description: r.description,
          type: 'DOC_TYPE'
        }, { removeUndefinedValues: true })
      }
    });
  }

  // LoBs
  const lobs = JSON.parse(fs.readFileSync(path.join(seedDir, 'LoBs_Canonical.json'), 'utf8'));
  for (const r of lobs) {
    const dgCode = r.deliveryGroupCode || 'UNKNOWN';
    const ministryCode = r.portfolioOwnerCode || 'UNKNOWN';
    const epStatus = r.epAdoptionStatus || 'UNKNOWN';
    items.push({
      PutRequest: {
        Item: marshall({
          pk: `LOB#${r.lobId}`,
          sk: 'PROFILE',
          gsi1pk: `MINISTRY#${ministryCode}`,
          gsi1sk: `LOB#${r.lobId}`,
          gsi2pk: `CLUSTER#${dgCode}`,
          gsi2sk: `LOB#${r.lobId}`,
          gsi3pk: `EP_STATUS#${epStatus}`,
          gsi3sk: `LOB#${r.lobId}`,
          lobId: r.lobId,
          lobKey: r.lobKey,
          programAreaName: r.programAreaName,
          acronym: r.acronym || '',
          ownerType: r.ownerType || '',
          portfolioOwnerCode: r.portfolioOwnerCode || '',
          portfolioOwnerName: r.portfolioOwnerName || '',
          deliveryGroupType: r.deliveryGroupType || '',
          deliveryGroupCode: dgCode,
          deliveryGroupName: r.deliveryGroupName || '',
          serviceOntarioFlag: r.serviceOntarioFlag || '',
          epAdoptionStatus: epStatus,
          epGoLiveDate: r.epGoLiveDate || '',
          epTargetGoLiveDate: r.epTargetGoLiveDate || '',
          epTargetWindow: r.epTargetWindow || '',
          epStateSource: r.epStateSource || '',
          type: 'LOB'
        }, { removeUndefinedValues: true })
      }
    });
  }

  // BatchWrite 25 at a time
  const BATCH = 25;
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH);
    await client.send(new BatchWriteItemCommand({
      RequestItems: { [tableName]: batch }
    }));
    console.log('Wrote', Math.min(i + BATCH, items.length), '/', items.length);
  }
  console.log('Seed done. Table:', tableName);
}

seed().catch(e => { console.error(e); process.exit(1); });
