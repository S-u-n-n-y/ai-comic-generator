import { Router, Request, Response } from 'express';
import { supabase } from '../db/supabase';
import { generateStoryboard } from '../services/llm.service';
import { generateImage } from '../services/image.service';
import { generateVideo } from '../services/video.service';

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

// POST /api/projects/:id/images - 为所有分镜调用 Seedream 4.5 批量生成图片
router.post('/:id/images', async (req: Request, res: Response) => {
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

  if (project.status !== 'storyboarding' && project.status !== 'generating_images') {
    res.status(400).json({ error: `Project status is '${project.status}', expected 'storyboarding' or 'generating_images'` });
    return;
  }

  // 查询所有分镜
  const { data: storyboards, error: sbError } = await supabase
    .from('storyboards')
    .select('*')
    .eq('project_id', id)
    .order('sequence', { ascending: true });

  if (sbError || !storyboards || storyboards.length === 0) {
    res.status(400).json({ error: 'No storyboards found for this project' });
    return;
  }

  // 跳过已有图片的分镜（支持幂等重试）
  const pendingStoryboards = storyboards.filter((sb) => !sb.image_url);
  if (pendingStoryboards.length === 0) {
    res.json({
      message: 'Images already generated',
      project_id: id,
      storyboards,
    });
    return;
  }

  // 更新项目状态为 generating_images
  if (project.status !== 'generating_images') {
    await supabase
      .from('projects')
      .update({ status: 'generating_images', updated_at: new Date().toISOString() })
      .eq('id', id);
  }

  try {
    // 并发生成图片（最多 3 个同时）
    const updatedStoryboards = [...storyboards];
    const executing = new Set<Promise<void>>();
    let failedCount = 0;

    for (const sb of pendingStoryboards) {
      const p = (async () => {
        console.log(`Generating image for storyboard ${sb.sequence}/${storyboards.length}...`);
        const imageUrl = await generateImage(sb.image_prompt, project.style);
        const { data: updated, error: updateError } = await supabase
          .from('storyboards')
          .update({ image_url: imageUrl })
          .eq('id', sb.id)
          .select()
          .single();

        if (updateError) {
          console.error(`Failed to update storyboard ${sb.id}:`, updateError);
          failedCount++;
        } else {
          const idx = updatedStoryboards.findIndex((s) => s.id === sb.id);
          if (idx >= 0) updatedStoryboards[idx] = updated;
        }
      })();

      executing.add(p);
      p.catch(() => { failedCount++; });
      p.finally(() => executing.delete(p));
      if (executing.size >= 3) await Promise.race(executing);
    }

    await Promise.allSettled(executing);

    if (failedCount > 0) {
      res.json({
        message: `${pendingStoryboards.length - failedCount}/${pendingStoryboards.length} images generated`,
        project_id: id,
        storyboards: updatedStoryboards,
        warnings: [`${failedCount} image(s) failed to generate`],
      });
    } else {
      res.json({
        message: 'Images generated successfully',
        project_id: id,
        storyboards: updatedStoryboards,
      });
    }
  } catch (err: any) {
    console.error('Image generation failed:', err);
    await supabase
      .from('projects')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', id);
    res.status(500).json({ error: 'Image generation failed', detail: err.message });
  }
});

// POST /api/projects/:id/video - 调用 Seedance 1.5 pro 合成视频
router.post('/:id/video', async (req: Request, res: Response) => {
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

  if (project.status !== 'generating_images' && project.status !== 'generating_video') {
    res.status(400).json({ error: `Project status is '${project.status}', expected 'generating_images'` });
    return;
  }

  // 已经在生成视频 → 返回当前状态（幂等）
  if (project.status === 'generating_video') {
    const { data: existingVideos } = await supabase
      .from('videos')
      .select('*')
      .eq('project_id', id);
    res.json({
      message: 'Video already generating',
      project_id: id,
      video: existingVideos?.[0] || null,
    });
    return;
  }

  // 查询所有分镜
  const { data: storyboards, error: sbError } = await supabase
    .from('storyboards')
    .select('*')
    .eq('project_id', id)
    .order('sequence', { ascending: true });

  if (sbError || !storyboards || storyboards.length === 0) {
    res.status(400).json({ error: 'No storyboards found for this project' });
    return;
  }

  const imageUrls = storyboards.map((sb) => sb.image_url).filter(Boolean);
  if (imageUrls.length === 0) {
    res.status(400).json({ error: 'No images generated yet' });
    return;
  }

  // 更新项目状态为 generating_video
  await supabase
    .from('projects')
    .update({ status: 'generating_video', updated_at: new Date().toISOString() })
    .eq('id', id);

  let videoRecord: any;
  try {
    // 构建提示词：融合所有分镜的场景描述
    const promptParts = storyboards.map(
      (sb, i) => `Scene ${i + 1}: ${sb.scene_description}. ${sb.character_action || ''}`
    );
    const videoPrompt = `Create a cinematic comic video transitioning through these scenes: ${promptParts.join(' | ')}`;

    // 创建视频记录
    const { data: record, error: videoInsertError } = await supabase
      .from('videos')
      .insert({
        project_id: id,
        status: 'processing',
      })
      .select()
      .single();

    videoRecord = record;
    if (videoInsertError || !videoRecord) {
      console.error('Failed to create video record:', videoInsertError);
      throw new Error('Failed to create video record in database');
    }

    // 调用 Seedance 1.5 pro 生成视频
    const { videoUrl, duration } = await generateVideo(imageUrls, videoPrompt);

    // 更新视频记录
    await supabase
      .from('videos')
      .update({
        video_url: videoUrl,
        duration: duration || null,
        status: 'completed',
      })
      .eq('id', videoRecord.id);

    // 更新项目状态为 completed
    await supabase
      .from('projects')
      .update({ status: 'completed', updated_at: new Date().toISOString() })
      .eq('id', id);

    res.json({
      message: 'Video generated successfully',
      project_id: id,
      video_url: videoUrl,
    });
  } catch (err: any) {
    console.error('Video generation failed:', err);
    await supabase
      .from('projects')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', id);

    // 更新视频记录状态
    await supabase
      .from('videos')
      .update({ status: 'failed' })
      .eq('id', videoRecord?.id)
      .eq('project_id', id);

    res.status(500).json({ error: 'Video generation failed', detail: err.message });
  }
});

// GET /api/projects/:id/status - SSE 进度推送
router.get('/:id/status', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let closed = false;
  let lastPayload = '';
  let videoStartTime: number | null = null;
  const startTime = Date.now();
  const MAX_SSE_DURATION = 30 * 60 * 1000; // 30 minutes

  const send = (data: object) => {
    const payload = JSON.stringify(data);
    if (payload === lastPayload) return;
    lastPayload = payload;
    res.write(`data: ${payload}\n\n`);
  };

  const poll = async () => {
    if (closed) return;
    if (Date.now() - startTime > MAX_SSE_DURATION) {
      send({ stage: 'timeout', progress: 0 });
      closed = true;
      res.end();
      return;
    }

    try {
      const { data: project } = await supabase
        .from('projects')
        .select('id, status')
        .eq('id', req.params.id)
        .single();

      if (!project) {
        send({ stage: 'not_found', progress: 0 });
        closed = true;
        res.end();
        return;
      }

      const status = project.status;

      if (status !== 'generating_video') videoStartTime = null;

      if (status === 'created') {
        send({ stage: 'created', progress: 0 });
      } else if (status === 'storyboarding') {
        const { data: storyboards } = await supabase
          .from('storyboards')
          .select('id')
          .eq('project_id', req.params.id);
        const total = storyboards?.length ?? 0;
        send({ stage: 'storyboarding', progress: 30, total });
      } else if (status === 'generating_images') {
        const { data: storyboards } = await supabase
          .from('storyboards')
          .select('id, image_url')
          .eq('project_id', req.params.id)
          .order('sequence', { ascending: true });
        const total = storyboards?.length ?? 0;
        const current = storyboards?.filter((s) => s.image_url).length ?? 0;
        const progress = total > 0 ? 30 + Math.round((current / total) * 30) : 30;
        send({ stage: 'generating_images', progress, current, total });
      } else if (status === 'generating_video') {
        if (!videoStartTime) videoStartTime = Date.now();
        const elapsed = Math.round((Date.now() - videoStartTime) / 1000);
        send({ stage: 'generating_video', progress: 90, elapsed, _ts: Date.now() });
      } else if (status === 'completed') {
        send({ stage: 'completed', progress: 100 });
        closed = true;
        res.end();
        return;
      } else if (status === 'failed') {
        send({ stage: 'failed', progress: 0 });
        closed = true;
        res.end();
        return;
      }
    } catch (err) {
      console.error('SSE poll error:', err);
    }

    if (!closed) {
      setTimeout(poll, 2000);
    }
  };

  poll();

  req.on('close', () => {
    closed = true;
  });
});

export default router;
