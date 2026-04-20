import { ProjectListItem } from './types';

export async function fetchProjects(): Promise<ProjectListItem[]> {
  const res = await fetch('/api/projects');
  if (!res.ok) throw new Error('获取项目列表失败');
  return res.json();
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('删除项目失败');
}
