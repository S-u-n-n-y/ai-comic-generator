import { config } from '../config';

const ARK_IMAGE_API_URL = 'https://ark.cn-beijing.volces.com/api/v3/images/generations';

const STYLE_MAP: Record<string, string> = {
  japanese: 'Japanese manga anime style, black and white manga with screen tones',
  american: 'American comic book style, bold outlines, vibrant colors',
  watercolor: 'Watercolor painting style, soft brush strokes, pastel tones',
  realistic: 'Photorealistic style, cinematic lighting, high detail',
  pixel: 'Pixel art style, 16-bit retro game aesthetic',
  cyberpunk: 'Cyberpunk style, neon lights, dark futuristic atmosphere',
};

export async function generateImage(
  prompt: string,
  style: string
): Promise<string> {
  const styleDesc = STYLE_MAP[style] || style;
  const fullPrompt = `${prompt}, ${styleDesc}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  let response: Response;
  try {
    response = await fetch(ARK_IMAGE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.doubao.apiKey}`,
      },
      body: JSON.stringify({
        model: config.seedream.modelId,
        prompt: fullPrompt,
        size: '2048x2048',
        response_format: 'url',
      }),
      signal: controller.signal,
    });
  } catch (err: any) {
    throw new Error(err.name === 'AbortError' ? '图片生成超时，请稍后重试' : '网络连接失败，请检查网络后重试');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Seedream API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as { data: { url: string }[] };
  const imageUrl = data.data?.[0]?.url;

  if (!imageUrl) {
    throw new Error('Seedream API returned no image URL');
  }

  return imageUrl;
}
