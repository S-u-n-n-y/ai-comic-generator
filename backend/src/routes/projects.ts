import { Router, Request, Response } from 'express';

const router = Router();

// POST /api/projects - 创建项目
router.post('/', async (req: Request, res: Response) => {
  const { story_text, style } = req.body;
  if (!story_text || !style) {
    res.status(400).json({ error: 'story_text and style are required' });
    return;
  }
  // TODO: 存入 Supabase
  const project = {
    id: 'mock-' + Date.now(),
    story_text,
    style,
    status: 'created',
    created_at: new Date().toISOString(),
  };
  res.status(201).json(project);
});

// GET /api/projects/:id - 获取项目详情
router.get('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  // TODO: 从 Supabase 查询
  res.json({
    id,
    story_text: 'mock story',
    style: 'anime',
    status: 'created',
    storyboards: [],
    video: null,
  });
});

export default router;
