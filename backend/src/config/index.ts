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
  supabase: {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    serviceKey: process.env.SUPABASE_SERVICE_KEY || '',
  },
  seedream: {
    modelId: process.env.SEEDREAM_MODEL_ID || 'doubao-seedream-4-5-251128',
  },
  seedance: {
    endpointId: process.env.SEEDANCE_ENDPOINT || '',
  },
};
