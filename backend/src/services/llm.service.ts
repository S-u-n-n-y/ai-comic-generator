// 豆包大模型 - 分镜拆解服务
export interface StoryboardPanel {
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
}

export async function generateStoryboard(
  storyText: string,
  style: string
): Promise<StoryboardPanel[]> {
  // TODO: 调用豆包大模型 API
  throw new Error('Not implemented');
}
