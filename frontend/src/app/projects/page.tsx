'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { fetchProjects, deleteProject } from '@/lib/api';
import { ProjectListItem } from '@/lib/types';

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  created:          { label: '已创建',    color: 'text-gray-400' },
  storyboarding:    { label: '分镜拆解中', color: 'text-yellow-400' },
  generating_images:{ label: '图片生成中', color: 'text-indigo-400' },
  generating_video: { label: '视频合成中', color: 'text-purple-400' },
  completed:        { label: '已完成',    color: 'text-green-400' },
  failed:           { label: '生成失败',  color: 'text-red-400' },
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProjects()
      .then(setProjects)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm('确认删除此项目？删除后无法恢复。')) return;
    try {
      await deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch {
      alert('删除失败，请重试');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-32 text-white">
        <div className="text-center">
          <p className="text-gray-400 animate-pulse">加载项目列表...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center py-32 text-white">
        <div className="text-center">
          <p className="mb-4 text-red-400">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-32 text-white">
        <div className="text-center">
          <p className="mb-2 text-gray-300">还没有创作记录</p>
          <p className="mb-6 text-sm text-gray-500">开始你的第一个漫剧创作吧</p>
          <Link
            href="/"
            className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            开始创作
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <main className="w-full max-w-5xl flex-1 px-6 py-8">
        <h1 className="mb-6 text-2xl font-bold">我的项目</h1>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const statusInfo = STATUS_MAP[project.status] || { label: project.status, color: 'text-gray-400' };
            const previewText = project.story_text.length > 80
              ? project.story_text.slice(0, 80) + '...'
              : project.story_text;
            const href = project.status === 'completed'
              ? `/preview/${project.id}`
              : `/create/${project.id}`;
            return (
              <div
                key={project.id}
                className="group relative rounded-xl border border-gray-800 bg-gray-900 overflow-hidden transition-colors hover:border-gray-600"
              >
                <Link href={href}>
                  <div className="relative aspect-video w-full bg-gray-800">
                    {project.thumbnail_url ? (
                      <Image
                        src={project.thumbnail_url}
                        alt={previewText}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-gray-600">
                        <span className="text-2xl">🎨</span>
                      </div>
                    )}
                    <div className={`absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs ${statusInfo.color}`}>
                      {statusInfo.label}
                    </div>
                  </div>
                </Link>
                <div className="p-4">
                  <Link href={href}>
                    <p className="text-sm text-gray-200 line-clamp-2 hover:text-white">
                      {previewText}
                    </p>
                  </Link>
                  <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                    <span>{project.style} · {project.storyboard_count} 个分镜</span>
                    <span>{new Date(project.created_at).toLocaleDateString()}</span>
                  </div>
                  <button
                    onClick={(e) => handleDelete(project.id, e)}
                    className="mt-2 text-xs text-gray-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-red-400"
                  >
                    删除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
