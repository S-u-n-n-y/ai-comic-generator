import { Router, Request, Response } from 'express';

const router = Router();

// POST /api/projects/:id/storyboard - 触发分镜拆解
router.post('/:id/storyboard', async (req: Request, res: Response) => {
  const { id } = req.params;
  // TODO: 调用豆包LLM拆解分镜
  res.json({ message: 'Storyboard generation started', project_id: id });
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
