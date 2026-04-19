import { Router, Request, Response } from 'express';
import { supabase } from '../db/supabase';

const router = Router();

// POST /api/projects - 创建项目
router.post('/', async (req: Request, res: Response) => {
  const { story_text, style } = req.body;
  if (!story_text || !style) {
    res.status(400).json({ error: 'story_text and style are required' });
    return;
  }

  const { data, error } = await supabase
    .from('projects')
    .insert({ story_text, style, status: 'created' })
    .select()
    .single();

  if (error) {
    console.error('Failed to create project:', error);
    res.status(500).json({ error: 'Failed to create project' });
    return;
  }

  res.status(201).json(data);
});

// GET /api/projects/:id - 获取项目详情（含分镜和视频）
router.get('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single();

  if (projectError || !project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const { data: storyboards } = await supabase
    .from('storyboards')
    .select('*')
    .eq('project_id', id)
    .order('sequence', { ascending: true });

  const { data: videos } = await supabase
    .from('videos')
    .select('*')
    .eq('project_id', id);

  res.json({
    ...project,
    storyboards: storyboards || [],
    video: videos?.[0] || null,
  });
});

export default router;
