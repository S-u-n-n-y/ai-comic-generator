import { Router, Request, Response } from 'express';
import { supabase } from '../db/supabase';
import { generateStoryboard } from '../services/llm.service';

const router = Router();

// POST /api/projects/:id/storyboard - 调用LLM拆解分镜并存储到数据库
router.post('/:id/storyboard', async (req: Request, res: Response) => {
  const { id } = req.params;

  // 查询项目
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single();

  if (projectError || !project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  if (project.status !== 'created') {
    res.status(400).json({ error: `Project status is '${project.status}', expected 'created'` });
    return;
  }

  // 更新项目状态为 storyboarding
  await supabase
    .from('projects')
    .update({ status: 'storyboarding', updated_at: new Date().toISOString() })
    .eq('id', id);

  try {
    // 调用豆包LLM生成分镜
    const panels = await generateStoryboard(project.story_text, project.style);

    // 写入 storyboards 表
    const storyboardRows = panels.map((panel) => ({
      project_id: id,
      sequence: panel.sequence,
      scene_description: panel.scene_description,
      character_action: panel.character_action,
      dialogue: panel.dialogue,
      image_prompt: panel.image_prompt,
    }));

    const { data: insertedStoryboards, error: insertError } = await supabase
      .from('storyboards')
      .insert(storyboardRows)
      .select();

    if (insertError) {
      console.error('Failed to insert storyboards:', insertError);
      await supabase
        .from('projects')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', id);
      res.status(500).json({ error: 'Failed to save storyboards' });
      return;
    }

    // 更新项目状态为 storyboarding (completed, ready for next step)
    // 保持 storyboarding 状态表示分镜拆解已完成
    await supabase
      .from('projects')
      .update({ status: 'storyboarding', updated_at: new Date().toISOString() })
      .eq('id', id);

    res.json({
      message: 'Storyboard generated successfully',
      project_id: id,
      storyboards: insertedStoryboards,
    });
  } catch (err: any) {
    console.error('Storyboard generation failed:', err);
    await supabase
      .from('projects')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', id);
    res.status(500).json({ error: 'Storyboard generation failed', detail: err.message });
  }
});

// POST /api/projects/:id/images - 触发图片生成
router.post('/:id/images', async (req: Request, res: Response) => {
  const { id } = req.params;
  // TODO: 调用 Seedream 4.5 生成图片
  res.json({ message: 'Image generation started', project_id: id });
});

// POST /api/projects/:id/video - 触发视频生成
router.post('/:id/video', async (req: Request, res: Response) => {
  const { id } = req.params;
  // TODO: 调用 Seedance 1.5 pro 生成视频
  res.json({ message: 'Video generation started', project_id: id });
});

// GET /api/projects/:id/status - SSE 进度推送
router.get('/:id/status', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // TODO: 实时推送进度
  const data = JSON.stringify({ stage: 'created', progress: 0 });
  res.write(`data: ${data}\n\n`);

  req.on('close', () => {
    res.end();
  });
});

export default router;
