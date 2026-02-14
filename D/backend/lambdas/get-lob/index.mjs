import { DynamoDBClient, GetItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';

const client = new DynamoDBClient({});
const tableName = process.env.TABLE_NAME || 'AdvisoryCommandTower';

export const handler = async (event) => {
  const cors = corsHeaders();
  try {
    let id = event && event.pathParameters && event.pathParameters.id;
    if (!id && event && (event.path || event.rawPath)) {
      const path = event.path || event.rawPath;
      const parts = String(path).split('/').filter(Boolean);
      id = parts[parts.length - 1];
    }
    if (!id) {
      return { statusCode: 200, headers: cors, body: JSON.stringify({ error: 'Missing lob id' }) };
    }
    const pk = String(id).startsWith('LOB#') ? id : `LOB#${id}`;
    const res = await client.send(new GetItemCommand({
      TableName: tableName,
      Key: { pk: { S: pk }, sk: { S: 'PROFILE' } }
    }));

    if (!res.Item) {
      return { statusCode: 200, headers: cors, body: JSON.stringify({ error: 'LoB not found' }) };
    }
    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify(unmarshall(res.Item))
    };
  } catch (err) {
    console.error(err);
    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify({ error: String(err && err.message || err) })
    };
  }
};

function corsHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization'
  };
}
