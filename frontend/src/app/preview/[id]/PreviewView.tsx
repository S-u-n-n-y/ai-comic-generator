'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';

interface Storyboard {
  id: string;
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
  image_url: string | null;
}

interface Video {
  id: string;
  video_url: string | null;
  duration: number | null;
  status: string;
}

interface Project {
  id: string;
  story_text: string;
  style: string;
  status: string;
  storyboards: Storyboard[];
  video: Video | null;
}

export default function PreviewView({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/projects/${projectId}`);
        if (!res.ok) throw new Error('项目不存在');
        const data = await res.json();
        setProject(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载失败');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [projectId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 text-white">
        <div className="text-center">
          <div className="mb-3 text-3xl animate-pulse">🎬</div>
          <p className="text-gray-400">加载预览中...</p>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-950 text-white">
        <div className="text-center">
          <p className="mb-4 text-red-400">{error || '项目不存在'}</p>
          <Link href="/" className="text-indigo-400 hover:text-indigo-300">
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  const hasVideo = project.video?.video_url;
  const storyboards = project.storyboards || [];

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-5xl px-6 py-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">作品预览</h1>
            <p className="mt-1 text-sm text-gray-400">
              {project.style} · {storyboards.length} 个分镜
            </p>
          </div>
          <Link
            href="/"
            className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800"
          >
            返回首页
          </Link>
        </div>
      </header>

      <main className="w-full max-w-5xl flex-1 px-6 pb-16">
        {/* 视频播放器 */}
        <div className="mb-10">
          {hasVideo ? (
            <div className="overflow-hidden rounded-xl border border-gray-800 bg-black">
              <video
                src={project.video!.video_url!}
                controls
                autoPlay
                className="aspect-video w-full"
              />
            </div>
          ) : (
            <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-gray-800 bg-gray-900">
              <div className="text-center text-gray-500">
                <div className="mb-2 text-4xl">🎬</div>
                <p>视频暂不可用</p>
              </div>
            </div>
          )}
        </div>

        {/* 分镜详情卡片 - 横向滚动 */}
        {storyboards.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">分镜详情</h2>
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
              {storyboards.map((sb) => (
                <div
                  key={sb.id}
                  className="min-w-[220px] max-w-[220px] flex-shrink-0 rounded-lg border border-gray-800 bg-gray-900 overflow-hidden transition-colors hover:border-gray-600"
                >
                  {/* 图片 */}
                  <div className="relative aspect-[3/4] w-full bg-gray-800">
                    {sb.image_url ? (
                      <Image
                        src={sb.image_url}
                        alt={`分镜 ${sb.sequence}`}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-gray-600">
                        无图片
                      </div>
                    )}
                    {/* 序号标签 */}
                    <div className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold">
                      {sb.sequence}
                    </div>
                  </div>

                  {/* 文字描述 */}
                  <div className="p-3 space-y-1.5 text-xs">
                    <p className="text-gray-300 line-clamp-2">
                      {sb.scene_description}
                    </p>
                    {sb.dialogue && (
                      <p className="text-yellow-300 italic line-clamp-2">
                        &ldquo;{sb.dialogue}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 操作按钮 */}
        <div className="mt-8 flex gap-4">
          {hasVideo && (
            <a
              href={project.video!.video_url!}
              download
              className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              下载视频
            </a>
          )}
          <Link
            href={`/create/${projectId}`}
            className="rounded-lg border border-gray-700 px-6 py-2.5 text-sm text-gray-300 hover:bg-gray-800"
          >
            重新生成
          </Link>
        </div>
      </main>
    </div>
  );
}
