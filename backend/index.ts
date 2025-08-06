import { Hono } from 'hono';
import { handle } from 'hono/aws-lambda';
import { cors } from 'hono/cors';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { v4 as uuidv4 } from 'uuid';

const app = new Hono({ strict: false });
const client = new DynamoDBClient({});
const dynamodb = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.TABLE_NAME || 'TodoTable';

console.log('Lambda initialized - TABLE_NAME:', TABLE_NAME);
console.log('Environment variables:', JSON.stringify(process.env));

app.use('/*', cors());

export interface Todo {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
  userId: string;
}

// APIルートの定義
const api = new Hono();

api.get('/todos', async (c) => {
  try {
    const userId = c.req.header('x-user-id') || 'anonymous';
    console.log('GET /todos - userId:', userId, 'tableName:', TABLE_NAME);
    
    const result = await dynamodb.send(new ScanCommand({
      TableName: TABLE_NAME,
      FilterExpression: 'userId = :userId',
      ExpressionAttributeValues: {
        ':userId': userId
      }
    }));
    
    console.log('Scan result:', JSON.stringify(result));
    return c.json({ todos: result.Items || [] });
  } catch (error) {
    console.error('Error fetching todos:', error);
    return c.json({ error: 'Failed to fetch todos' }, 500);
  }
});

api.get('/todos/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.header('x-user-id') || 'anonymous';
    
    const result = await dynamodb.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: {
        id,
        userId
      }
    }));
    
    if (!result.Item) {
      return c.json({ error: 'Todo not found' }, 404);
    }
    
    return c.json({ todo: result.Item });
  } catch (error) {
    console.error('Error fetching todo:', error);
    return c.json({ error: 'Failed to fetch todo' }, 500);
  }
});

api.post('/todos', async (c) => {
  try {
    const userId = c.req.header('x-user-id') || 'anonymous';
    console.log('POST /todos - userId:', userId, 'tableName:', TABLE_NAME);
    
    const body = await c.req.json();
    console.log('Request body:', JSON.stringify(body));
    
    const todo: Todo = {
      id: uuidv4(),
      title: body.title,
      description: body.description,
      completed: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      userId
    };
    
    console.log('Creating todo:', JSON.stringify(todo));
    
    const putCommand = new PutCommand({
      TableName: TABLE_NAME,
      Item: todo
    });
    
    console.log('PutCommand:', JSON.stringify(putCommand));
    
    const result = await dynamodb.send(putCommand);
    console.log('PutCommand result:', JSON.stringify(result));
    
    return c.json({ todo }, 201);
  } catch (error) {
    console.error('Error creating todo - Full error:', error);
    console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    return c.json({ error: 'Failed to create todo', details: error instanceof Error ? error.message : String(error) }, 500);
  }
});

api.put('/todos/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.header('x-user-id') || 'anonymous';
    const body = await c.req.json();
    
    const updateExpression = [];
    const expressionAttributeNames: any = {};
    const expressionAttributeValues: any = {};
    
    if (body.title !== undefined) {
      updateExpression.push('#title = :title');
      expressionAttributeNames['#title'] = 'title';
      expressionAttributeValues[':title'] = body.title;
    }
    
    if (body.description !== undefined) {
      updateExpression.push('#description = :description');
      expressionAttributeNames['#description'] = 'description';
      expressionAttributeValues[':description'] = body.description;
    }
    
    if (body.completed !== undefined) {
      updateExpression.push('#completed = :completed');
      expressionAttributeNames['#completed'] = 'completed';
      expressionAttributeValues[':completed'] = body.completed;
    }
    
    updateExpression.push('#updatedAt = :updatedAt');
    expressionAttributeNames['#updatedAt'] = 'updatedAt';
    expressionAttributeValues[':updatedAt'] = new Date().toISOString();
    
    const result = await dynamodb.send(new UpdateCommand({
      TableName: TABLE_NAME,
      Key: {
        id,
        userId
      },
      UpdateExpression: 'SET ' + updateExpression.join(', '),
      ExpressionAttributeNames: expressionAttributeNames,
      ExpressionAttributeValues: expressionAttributeValues,
      ReturnValues: 'ALL_NEW'
    }));
    
    return c.json({ todo: result.Attributes });
  } catch (error) {
    console.error('Error updating todo:', error);
    return c.json({ error: 'Failed to update todo' }, 500);
  }
});

api.delete('/todos/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const userId = c.req.header('x-user-id') || 'anonymous';
    
    await dynamodb.send(new DeleteCommand({
      TableName: TABLE_NAME,
      Key: {
        id,
        userId
      }
    }));
    
    return c.json({ message: 'Todo deleted successfully' });
  } catch (error) {
    console.error('Error deleting todo:', error);
    return c.json({ error: 'Failed to delete todo' }, 500);
  }
});

// メインアプリに/apiルートをマウント
app.route('/api', api);

// ヘルスチェック用のルート
app.get('/', (c) => c.json({ status: 'ok' }));

// デバッグ用のキャッチオールルート
app.all('*', (c) => {
  console.log('Catch-all route hit:', {
    method: c.req.method,
    path: c.req.path,
    url: c.req.url,
    headers: c.req.header(),
  });
  return c.json({
    error: 'Route not found',
    path: c.req.path,
    method: c.req.method,
  }, 404);
});

export const handler = handle(app);