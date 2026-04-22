import { config } from '../config';

export interface StoryboardPanel {
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
}

const ARK_API_URL = 'https://ark.cn-beijing.volces.com/api/v3/chat/completions';

const STYLE_MAP: Record<string, string> = {
  japanese: '日漫风格（Japanese manga/anime style）',
  american: '美漫风格（American comic book style）',
  watercolor: '水彩画风格（Watercolor painting style）',
  realistic: '写实风格（Photorealistic style）',
  pixel: '像素风格（Pixel art style）',
  cyberpunk: '赛博朋克风格（Cyberpunk style）',
};

const SYSTEM_PROMPT = `你是一位专业的漫画分镜师。你的任务是将用户的故事文本精确拆解为 5 个漫画分镜。

每个分镜必须包含以下字段，以 JSON 数组格式返回：
- sequence: 序号（从1到5）
- scene_description: 场景描述（用中文，描述这个分镜的场景环境）
- character_action: 角色动作（用中文，描述角色的动作和表情）
- dialogue: 对白或旁白（用中文，角色的台词或旁白文字）
- image_prompt: 画面提示词（用英文，用于AI绘图，需包含风格、构图、光影、色调等细节）

要求：
1. 必须返回恰好 5 个分镜，不能多也不能少
2. 每个分镜要推进故事发展，合理分配故事的起承转合
3. image_prompt 要详细具体，包含角色外貌、动作、场景、光照、色调等
4. 只返回 JSON 数组，不要包含其他文字
5. image_prompt 末尾要加上指定的画面风格描述`;

export async function generateStoryboard(
  storyText: string,
  style: string
): Promise<StoryboardPanel[]> {
  const styleDesc = STYLE_MAP[style] || style;

  const userPrompt = `请将以下故事拆解为恰好 5 个漫画分镜，画面风格为：${styleDesc}

故事文本：
${storyText}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  let response: Response;
  try {
    response = await fetch(ARK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.doubao.apiKey}`,
      },
      body: JSON.stringify({
        model: config.doubao.modelEndpoint,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 4096,
      }),
      signal: controller.signal,
    });
  } catch (err: any) {
    throw new Error(err.name === 'AbortError' ? '分镜拆解超时，请稍后重试' : '网络连接失败，请检查网络后重试');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Doubao API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('Doubao API returned empty content');
  }

  return parseStoryboardResponse(content);
}

function parseStoryboardResponse(content: string): StoryboardPanel[] {
  // Extract JSON array from response (may be wrapped in markdown code block)
  let jsonStr = content.trim();

  const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim();
  }

  // Try to find JSON array directly
  const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    jsonStr = arrayMatch[0];
  }

  let panels: any[];
  try {
    panels = JSON.parse(jsonStr);
  } catch {
    throw new Error('LLM 返回了无法解析的内容，请重试');
  }

  if (!Array.isArray(panels) || panels.length === 0) {
    throw new Error('LLM did not return a valid storyboard array');
  }

  return panels.map((panel: any, index: number) => ({
    sequence: panel.sequence || index + 1,
    scene_description: panel.scene_description || '',
    character_action: panel.character_action || '',
    dialogue: panel.dialogue || '',
    image_prompt: panel.image_prompt || '',
  }));
}
