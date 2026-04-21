import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/database';

const router = Router();

// POST /api/projects - 创建项目
router.post('/', async (req: Request, res: Response) => {
  const { story_text, style } = req.body;
  if (!story_text || !style) {
    res.status(400).json({ error: 'story_text and style are required' });
    return;
  }

  try {
    const id = uuidv4();
    await pool.query(
      'INSERT INTO projects (id, story_text, style, status, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
      [id, story_text, style, 'created']
    );
    const [rows]: any = await pool.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
    res.status(201).json(rows[0]);
  } catch (error) {
    console.error('Failed to create project:', error);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// GET /api/projects - 获取项目列表（含缩略图）
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [projects]: any = await pool.query(
      'SELECT id, story_text, style, status, created_at, updated_at FROM projects ORDER BY updated_at DESC LIMIT 50'
    );

    const result = [];
    for (const p of projects) {
      const [storyboards]: any = await pool.query(
        'SELECT id, sequence, image_url FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
        [p.id]
      );
      const firstImage = storyboards.find((sb: any) => sb.image_url);
      result.push({
        id: p.id,
        story_text: p.story_text,
        style: p.style,
        status: p.status,
        created_at: p.created_at,
        updated_at: p.updated_at,
        thumbnail_url: firstImage?.image_url || null,
        storyboard_count: storyboards.length,
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Failed to fetch projects:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

// DELETE /api/projects/:id - 删除项目（含关联的分镜和视频）
router.delete('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const [projects]: any = await pool.query('SELECT id FROM projects WHERE id = ? LIMIT 1', [id]);
    if (projects.length === 0) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    await pool.query('DELETE FROM videos WHERE project_id = ?', [id]);
    await pool.query('DELETE FROM storyboards WHERE project_id = ?', [id]);
    await pool.query('DELETE FROM projects WHERE id = ?', [id]);

    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Failed to delete project:', error);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

// GET /api/projects/:id - 获取项目详情（含分镜和视频）
router.get('/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const [projects]: any = await pool.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
    if (projects.length === 0) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const project = projects[0];

    const [storyboards]: any = await pool.query(
      'SELECT * FROM storyboards WHERE project_id = ? ORDER BY sequence ASC',
      [id]
    );

    const [videos]: any = await pool.query(
      'SELECT * FROM videos WHERE project_id = ?',
      [id]
    );

    res.json({
      ...project,
      storyboards: storyboards || [],
      video: videos?.[0] || null,
    });
  } catch (error) {
    console.error('Failed to fetch project:', error);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

export default router;
