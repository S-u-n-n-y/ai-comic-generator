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

// GET /api/projects - 获取项目列表（含缩略图）
router.get('/', async (_req: Request, res: Response) => {
  const { data, error } = await supabase
    .from('projects')
    .select(`
      id, story_text, style, status, created_at, updated_at,
      storyboards:storyboards(id, sequence, image_url)
    `)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Failed to fetch projects:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
    return;
  }

  const projects = (data || []).map((p: any) => {
    const firstImage = (p.storyboards || []).find((sb: any) => sb.image_url);
    return {
      id: p.id,
      story_text: p.story_text,
      style: p.style,
      status: p.status,
      created_at: p.created_at,
      updated_at: p.updated_at,
      thumbnail_url: firstImage?.image_url || null,
      storyboard_count: p.storyboards?.length || 0,
    };
  });

  res.json(projects);
});

// DELETE /api/projects/:id - 删除项目（含关联的分镜和视频）
router.delete('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  const { data: project } = await supabase
    .from('projects')
    .select('id')
    .eq('id', id)
    .single();

  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const { error: videoErr } = await supabase.from('videos').delete().eq('project_id', id);
  const { error: sbErr } = await supabase.from('storyboards').delete().eq('project_id', id);
  if (videoErr) console.error('Failed to delete videos:', videoErr);
  if (sbErr) console.error('Failed to delete storyboards:', sbErr);

  const { error: deleteError } = await supabase
    .from('projects')
    .delete()
    .eq('id', id);

  if (deleteError) {
    console.error('Failed to delete project:', deleteError);
    res.status(500).json({ error: 'Failed to delete project' });
    return;
  }

  res.json({ message: 'Project deleted successfully' });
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
