import { DynamoDBClient, QueryCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';

const client = new DynamoDBClient({});
const tableName = process.env.TABLE_NAME || 'AdvisoryCommandTower';

function corsHeaders() {
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Requested-With'
  };
}

export const handler = async (event) => {
  const cors = corsHeaders();
  try {
    const q = (event && event.queryStringParameters) || {};
    const ministry = q.ministry;
    const cluster = q.cluster;
    const epStatus = q.epStatus;

    let items = [];

    if (ministry) {
      const res = await client.send(new QueryCommand({
        TableName: tableName,
        IndexName: 'gsi1',
        KeyConditionExpression: 'gsi1pk = :pk',
        ExpressionAttributeValues: { ':pk': { S: `MINISTRY#${ministry}` } }
      }));
      items = (res.Items || []).map(i => unmarshall(i));
    } else if (cluster) {
      const res = await client.send(new QueryCommand({
        TableName: tableName,
        IndexName: 'gsi2',
        KeyConditionExpression: 'gsi2pk = :pk',
        ExpressionAttributeValues: { ':pk': { S: `CLUSTER#${cluster}` } }
      }));
      items = (res.Items || []).map(i => unmarshall(i));
    } else if (epStatus) {
      const res = await client.send(new QueryCommand({
        TableName: tableName,
        IndexName: 'gsi3',
        KeyConditionExpression: 'gsi3pk = :pk',
        ExpressionAttributeValues: { ':pk': { S: `EP_STATUS#${epStatus}` } }
      }));
      items = (res.Items || []).map(i => unmarshall(i));
    } else {
      const res = await client.send(new ScanCommand({
        TableName: tableName,
        FilterExpression: 'begins_with(pk, :prefix) AND #sk = :sk',
        ExpressionAttributeNames: { '#sk': 'sk' },
        ExpressionAttributeValues: { ':prefix': { S: 'LOB#' }, ':sk': { S: 'PROFILE' } }
      }));
      items = (res.Items || []).map(i => unmarshall(i));
    }

    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify(items)
    };
  } catch (err) {
    console.error(err);
    return {
      statusCode: 200,
      headers: cors,
      body: JSON.stringify([])
    };
  }
};
