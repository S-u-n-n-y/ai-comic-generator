import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const config = {
  port: parseInt(process.env.PORT || '4000'),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  volc: {
    accessKey: process.env.VOLC_ACCESS_KEY || '',
    secretKey: process.env.VOLC_SECRET_KEY || '',
  },
  doubao: {
    apiKey: process.env.DOUBAO_API_KEY || '',
    modelEndpoint: process.env.DOUBAO_MODEL_ENDPOINT || '',
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'ai-comic-generator',
  },
  seedream: {
    modelId: process.env.SEEDREAM_MODEL_ID || 'doubao-seedream-4-5-251128',
  },
  seedance: {
    endpointId: process.env.SEEDANCE_ENDPOINT || '',
  },
};
