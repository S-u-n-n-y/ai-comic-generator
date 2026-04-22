import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/database';
import { generateStoryboard } from '../services/llm.service';
import { generateImage } from '../services/image.service';
import { generateVideo } from '../services/video.service';

const router = Router();

// POST /api/projects/:id/storyboard - 调用LLM拆解分镜并存储到数据库
router.post('/:id/storyboard', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const [projects]: any = await pool.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
    const project = projects[0];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!['created', 'storyboarding', 'failed'].includes(project.status)) {
      res.status(400).json({ error: `Project status is '${project.status}', expected 'created', 'storyboarding' or 'failed'` });
      return;
    }

    // 已在分镜拆解中 → 返回已有分镜（幂等）
    if (project.status === 'storyboarding') {
      const [existingSb]: any = await pool.query(
        'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
        [id]
      );
      if (existingSb.length > 0) {
        res.json({
          message: 'Storyboard already exists',
          project_id: id,
          storyboards: existingSb,
        });
        return;
      }
      // 另一个请求正在生成分镜，返回空列表让前端轮询
      res.json({
        message: 'Storyboard generation in progress',
        project_id: id,
        storyboards: [],
      });
      return;
    }

    // 失败重试：有分镜则返回，无分镜则重新生成
    if (project.status === 'failed') {
      const [existingSb]: any = await pool.query(
        'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
        [id]
      );
      if (existingSb.length > 0) {
        res.json({
          message: 'Storyboard already exists',
          project_id: id,
          storyboards: existingSb,
        });
        return;
      }
    }

    await pool.query(
      'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
      ['storyboarding', id]
    );

    // 调用豆包LLM生成分镜
    const panels = await generateStoryboard(project.story_text, project.style);

    // 批量写入 storyboards 表
    const values = panels.map((panel) => [
      uuidv4(),
      id,
      panel.sequence,
      panel.scene_description,
      panel.character_action,
      panel.dialogue,
      panel.image_prompt,
    ]);
    const placeholders = values.map(() => '(?, ?, ?, ?, ?, ?, ?, NOW())').join(', ');
    const flatValues = values.flat();

    const [insertResult]: any = await pool.query(
      `INSERT INTO storyboards (id, project_id, sequence, scene_description, character_action, dialogue, image_prompt, created_at) VALUES ${placeholders}`,
      flatValues
    );

    const [insertedStoryboards]: any = await pool.query(
      'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
      [id]
    );

    res.json({
      message: 'Storyboard generated successfully',
      project_id: id,
      storyboards: insertedStoryboards,
    });
  } catch (err: any) {
    console.error('Storyboard generation failed:', err);
    await pool.query(
      'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
      ['failed', id]
    );
    res.status(500).json({ error: 'Storyboard generation failed', detail: err.message });
  }
});

// POST /api/projects/:id/images - 为所有分镜调用 Seedream 4.5 批量生成图片
router.post('/:id/images', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const [projects]: any = await pool.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
    const project = projects[0];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!['storyboarding', 'generating_images', 'failed'].includes(project.status)) {
      res.status(400).json({ error: `Project status is '${project.status}', expected 'storyboarding', 'generating_images' or 'failed'` });
      return;
    }

    const [storyboards]: any = await pool.query(
      'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
      [id]
    );

    if (!storyboards || storyboards.length === 0) {
      res.status(400).json({ error: 'No storyboards found for this project' });
      return;
    }

    // 跳过已有图片的分镜（支持幂等重试）
    const pendingStoryboards = storyboards.filter((sb: any) => !sb.image_url);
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
      await pool.query(
        'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
        ['generating_images', id]
      );
    }

    // 并发生成图片（最多 3 个同时）
    const updatedStoryboards = [...storyboards];
    const executing = new Set<Promise<void>>();
    let failedCount = 0;

    for (const sb of pendingStoryboards) {
      const p = (async () => {
        console.log(`Generating image for storyboard ${sb.sequence}/${storyboards.length}...`);
        const imageUrl = await generateImage(sb.image_prompt, project.style);
        await pool.query(
          'UPDATE storyboards SET image_url = ? WHERE id = ?',
          [imageUrl, sb.id]
        );
        const [updated]: any = await pool.query(
          'SELECT * FROM storyboards WHERE id = ? LIMIT 1',
          [sb.id]
        );
        if (updated.length > 0) {
          const idx = updatedStoryboards.findIndex((s: any) => s.id === sb.id);
          if (idx >= 0) updatedStoryboards[idx] = updated[0];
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
    await pool.query(
      'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
      ['failed', id]
    );
    res.status(500).json({ error: 'Image generation failed', detail: err.message });
  }
});

// POST /api/projects/:id/video - 调用 Seedance 1.5 pro 合成视频
router.post('/:id/video', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const [projects]: any = await pool.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
    const project = projects[0];
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!['generating_images', 'generating_video', 'failed'].includes(project.status)) {
      res.status(400).json({ error: `Project status is '${project.status}', expected 'generating_images' or 'failed'` });
      return;
    }

    // 已经在生成视频 → 返回当前状态（幂等）
    if (project.status === 'generating_video') {
      const [existingVideos]: any = await pool.query(
        'SELECT * FROM videos WHERE project_id = ?',
        [id]
      );
      res.json({
        message: 'Video already generating',
        project_id: id,
        video: existingVideos?.[0] || null,
      });
      return;
    }

    const [storyboards]: any = await pool.query(
      'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
      [id]
    );

    if (!storyboards || storyboards.length === 0) {
      res.status(400).json({ error: 'No storyboards found for this project' });
      return;
    }

    const imageUrls = storyboards.map((sb: any) => sb.image_url).filter(Boolean);
    if (imageUrls.length === 0) {
      res.status(400).json({ error: 'No images generated yet' });
      return;
    }

    // 清理旧的失败视频记录（重试场景）
    await pool.query('DELETE FROM videos WHERE project_id = ? AND status = ?', [id, 'failed']);

    // 更新项目状态为 generating_video
    await pool.query(
      'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
      ['generating_video', id]
    );

    let videoRecordId: string | null = null;
    try {
      // 构建提示词：融合所有分镜的场景描述
      const promptParts = storyboards.map(
        (sb: any, i: number) => `Scene ${i + 1}: ${sb.scene_description}. ${sb.character_action || ''}`
      );
      const videoPrompt = `Create a cinematic comic video transitioning through these scenes: ${promptParts.join(' | ')}`;

      // 创建视频记录
      const videoId = uuidv4();
      const [insertResult]: any = await pool.query(
        'INSERT INTO videos (id, project_id, status, created_at) VALUES (?, ?, ?, NOW())',
        [videoId, id, 'processing']
      );
      videoRecordId = videoId;

      // 调用 Seedance 1.5 pro 生成视频
      const { videoUrl, duration } = await generateVideo(imageUrls, videoPrompt);

      // 更新视频记录
      await pool.query(
        'UPDATE videos SET video_url = ?, duration = ?, status = ? WHERE id = ?',
        [videoUrl, duration || null, 'completed', videoRecordId]
      );

      // 更新项目状态为 completed
      await pool.query(
        'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
        ['completed', id]
      );

      res.json({
        message: 'Video generated successfully',
        project_id: id,
        video_url: videoUrl,
      });
    } catch (err: any) {
      console.error('Video generation failed:', err);
      await pool.query(
        'UPDATE projects SET status = ?, updated_at = NOW() WHERE id = ?',
        ['failed', id]
      );

      if (videoRecordId) {
        await pool.query(
          'UPDATE videos SET status = ? WHERE id = ? AND project_id = ?',
          ['failed', videoRecordId, id]
        );
      }

      res.status(500).json({ error: 'Video generation failed', detail: err.message });
    }
  } catch (error) {
    console.error('Video endpoint error:', error);
    res.status(500).json({ error: 'Video generation failed' });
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
      const [projects]: any = await pool.query(
        'SELECT id, status FROM projects WHERE id = ? LIMIT 1',
        [req.params.id]
      );

      const project = projects[0];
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
        const [storyboards]: any = await pool.query(
          'SELECT id FROM storyboards WHERE project_id = ?',
          [req.params.id]
        );
        const total = storyboards?.length ?? 0;
        send({ stage: 'storyboarding', progress: 30, total });
      } else if (status === 'generating_images') {
        const [storyboards]: any = await pool.query(
          'SELECT id, image_url FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
          [req.params.id]
        );
        const total = storyboards?.length ?? 0;
        const current = storyboards?.filter((s: any) => s.image_url).length ?? 0;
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
