import { config } from '../config';

const ARK_TASK_API_URL = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks';
const POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 120; // 10 minutes max

interface TaskResponse {
  id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'expired';
  content?: {
    video_url?: string;
  };
  error_msg?: string;
  duration?: number;
}

async function createVideoTask(
  prompt: string,
  firstFrameUrl?: string,
  lastFrameUrl?: string
): Promise<string> {
  const content: any[] = [
    { type: 'text', text: prompt },
  ];

  if (firstFrameUrl) {
    content.push({
      type: 'image_url',
      image_url: { url: firstFrameUrl },
      role: 'first_frame',
    });
  }

  if (lastFrameUrl) {
    content.push({
      type: 'image_url',
      image_url: { url: lastFrameUrl },
      role: 'last_frame',
    });
  }

  const body = {
    model: config.seedance.endpointId,
    content,
    duration: -1,
    resolution: '720p',
    generate_audio: false,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  let response: Response;
  try {
    response = await fetch(ARK_TASK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.doubao.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err: any) {
    throw new Error(err.name === 'AbortError' ? '视频任务创建超时，请稍后重试' : '网络连接失败，请检查网络后重试');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Seedance create task failed: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as { id: string };
  if (!data.id) {
    throw new Error('Seedance API returned no task ID');
  }

  return data.id;
}

async function pollTaskStatus(taskId: string): Promise<TaskResponse> {
  const url = `${ARK_TASK_API_URL}/${taskId}`;

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const pollTimeout = setTimeout(() => controller.abort(), 15000);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${config.doubao.apiKey}`,
        },
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(pollTimeout);
      if (err.name === 'AbortError') {
        throw new Error('视频状态查询超时，请稍后重试');
      }
      throw new Error('网络连接失败，请检查网络后重试');
    } finally {
      clearTimeout(pollTimeout);
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Seedance poll task failed: ${response.status} - ${errorText}`);
    }

    const task = (await response.json()) as TaskResponse;

    if (task.status === 'succeeded') {
      return task;
    }

    if (task.status === 'failed') {
      throw new Error(`Seedance task failed: ${task.error_msg || 'unknown error'}`);
    }

    if (task.status === 'expired') {
      throw new Error('Seedance task expired');
    }

    // queued or running — wait and retry
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error('Seedance task timed out after maximum polling attempts');
}

export async function generateVideo(
  imageUrls: string[],
  prompt?: string
): Promise<{ videoUrl: string; duration?: number }> {
  if (!imageUrls || imageUrls.length === 0) {
    throw new Error('At least one image URL is required');
  }

  const firstFrameUrl = imageUrls[0];
  const lastFrameUrl = imageUrls.length > 1 ? imageUrls[imageUrls.length - 1] : undefined;
  const textPrompt = prompt || 'Create a smooth animated video from this comic panel image';

  console.log(`Creating Seedance video task with ${imageUrls.length} images...`);
  const taskId = await createVideoTask(textPrompt, firstFrameUrl, lastFrameUrl);
  console.log(`Seedance task created: ${taskId}, polling for completion...`);

  const result = await pollTaskStatus(taskId);

  const videoUrl = result.content?.video_url;
  if (!videoUrl) {
    throw new Error('Seedance task succeeded but no video URL found in response');
  }

  console.log(`Seedance video generated successfully: ${videoUrl}`);
  return { videoUrl, duration: result.duration };
}
