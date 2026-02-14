import { DynamoDBClient, QueryCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';

const client = new DynamoDBClient({});
const tableName = process.env.TABLE_NAME || 'AdvisoryCommandTower';

const REF_MAP = {
  ministries: { pk: 'REF#MINISTRY', attrs: ['name', 'ownerTypeTypical'] },
  clusters: { pk: 'REF#CLUSTER', attrs: ['deliveryGroupName', 'deliveryGroupType', 'isCluster'] },
  'intake-categories': { pk: 'REF#INTAKE_CATEGORY', attrs: ['name', 'description', 'otherTextRequired'] },
  'doc-types': { pk: 'REF#DOC_TYPE', attrs: ['description'] }
};

function corsHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Requested-With'
  };
}

async function handleEvent(event) {
  const cors = corsHeaders();
  const ok = (body) => ({ statusCode: 200, headers: cors, body: typeof body === 'string' ? body : JSON.stringify(body) });
  try {
    if (!event || typeof event !== 'object') {
      return ok([]);
    }
    let type = (event.pathParameters && event.pathParameters.type) || event.type;
    if (!type) {
      const path = event.path || event.rawPath || (event.requestContext && event.requestContext.path) || '';
      const parts = String(path).split('/').filter(Boolean);
      type = parts[parts.length - 1] || 'ministries';
    }
    type = String(type || 'ministries').toLowerCase();
    const ref = REF_MAP[type] || REF_MAP.ministries;

    const res = await client.send(new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': { S: ref.pk } }
    }));

    const items = (res.Items || []).map(i => unmarshall(i));
    return ok(items);
  } catch (err) {
    console.error(err);
    return ok([]);
  }
}

export const handler = async (event) => {
  const cors = corsHeaders();
  try {
    if (typeof event === 'string') {
      try { event = JSON.parse(event); } catch (_) { event = {}; }
    }
    return await handleEvent(event || {});
  } catch (e) {
    console.error(e);
    return { statusCode: 200, headers: cors, body: '[]' };
  }
};
