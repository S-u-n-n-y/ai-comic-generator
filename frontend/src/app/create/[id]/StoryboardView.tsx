'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';

interface Storyboard {
  id: string;
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
  image_url: string | null;
}

type Stage = 'loading' | 'storyboarding' | 'generating_images' | 'generating_video' | 'done' | 'error';

const POLL_INTERVAL = 3000;

export default function StoryboardView({ projectId }: { projectId: string }) {
  const [storyboards, setStoryboards] = useState<Storyboard[]>([]);
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState<string | null>(null);
  const [imageProgress, setImageProgress] = useState({ current: 0, total: 0 });
  const initiated = useRef(false);

  async function fetchProject() {
    const res = await fetch(`/api/projects/${projectId}`);
    if (!res.ok) throw new Error('项目不存在');
    return res.json();
  }

  useEffect(() => {
    if (initiated.current) return;
    initiated.current = true;

    let cancelled = false;

    async function pollForImages(totalCount: number) {
      while (!cancelled) {
        try {
          const project = await fetchProject();
          const sbs: Storyboard[] = project.storyboards || [];
          setStoryboards(sbs);

          const withImages = sbs.filter((sb: Storyboard) => sb.image_url);
          setImageProgress({ current: withImages.length, total: totalCount });

          if (withImages.length >= totalCount) {
            return;
          }
        } catch {
          // continue polling
        }

        await new Promise((r) => setTimeout(r, POLL_INTERVAL));
      }
    }

    async function waitForVideo() {
      // Trigger video generation
      fetch(`/api/projects/${projectId}/video`, { method: 'POST' }).catch(() => {});

      // Poll until video is ready
      while (!cancelled) {
        try {
          const project = await fetchProject();
          if (project.video?.video_url || project.status === 'completed') {
            setStage('done');
            // Auto-redirect to preview page
            setTimeout(() => {
              window.location.href = `/preview/${projectId}`;
            }, 1500);
            return;
          }
          if (project.status === 'failed') {
            throw new Error('视频生成失败');
          }
        } catch (err) {
          if (err instanceof Error && err.message === '视频生成失败') throw err;
        }

        await new Promise((r) => setTimeout(r, POLL_INTERVAL));
      }
    }

    async function run() {
      try {
        setStage('loading');
        const project = await fetchProject();
        const sbs: Storyboard[] = project.storyboards || [];

        // Already completed → redirect to preview
        if (project.status === 'completed' && project.video?.video_url) {
          window.location.href = `/preview/${projectId}`;
          return;
        }

        // Video already generating → wait for it
        if (project.status === 'generating_video') {
          setStoryboards(sbs);
          setImageProgress({ current: sbs.length, total: sbs.length });
          setStage('generating_video');
          await waitForVideo();
          return;
        }

        // All storyboards with images → trigger video
        if (sbs.length > 0 && sbs.every((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          setImageProgress({ current: sbs.length, total: sbs.length });
          setStage('generating_video');
          await waitForVideo();
          return;
        }

        // Storyboards exist but images not started → trigger image generation
        if (sbs.length > 0 && !sbs.some((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          setImageProgress({ current: 0, total: sbs.length });
          setStage('generating_images');

          fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
          await pollForImages(sbs.length);
          setStage('generating_video');
          await waitForVideo();
          return;
        }

        // Some images already generated → continue polling
        if (sbs.length > 0 && sbs.some((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          const withImages = sbs.filter((sb: Storyboard) => sb.image_url).length;
          setImageProgress({ current: withImages, total: sbs.length });
          setStage('generating_images');
          await pollForImages(sbs.length);
          setStage('generating_video');
          await waitForVideo();
          return;
        }

        // No storyboards yet → generate them
        setStage('storyboarding');

        if (project.status === 'storyboarding') {
          while (!cancelled) {
            const p = await fetchProject();
            const storyboards = p.storyboards || [];
            if (storyboards.length > 0) {
              setStoryboards(storyboards);
              setImageProgress({ current: 0, total: storyboards.length });
              setStage('generating_images');

              fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
              await pollForImages(storyboards.length);
              setStage('generating_video');
              await waitForVideo();
              return;
            }
            await new Promise((r) => setTimeout(r, POLL_INTERVAL));
          }
          return;
        }

        // Trigger storyboard generation
        const storyRes = await fetch(`/api/projects/${projectId}/storyboard`, { method: 'POST' });
        if (!storyRes.ok) {
          while (!cancelled) {
            const p = await fetchProject();
            const storyboards = p.storyboards || [];
            if (storyboards.length > 0) {
              setStoryboards(storyboards);
              setImageProgress({ current: 0, total: storyboards.length });
              setStage('generating_images');
              fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
              await pollForImages(storyboards.length);
              setStage('generating_video');
              await waitForVideo();
              return;
            }
            await new Promise((r) => setTimeout(r, POLL_INTERVAL));
          }
          return;
        }

        const data = await storyRes.json();
        const generatedSbs: Storyboard[] = data.storyboards || [];
        setStoryboards(generatedSbs);
        setImageProgress({ current: 0, total: generatedSbs.length });
        setStage('generating_images');

        fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
        await pollForImages(generatedSbs.length);
        setStage('generating_video');
        await waitForVideo();
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '加载失败');
        setStage('error');
      }
    }

    run();

    return () => { cancelled = true; };
  }, [projectId]);

  const stageStatus = (target: 'storyboarding' | 'images' | 'video') => {
    if (target === 'storyboarding') {
      if (stage === 'generating_images' || stage === 'generating_video' || stage === 'done') return 'completed';
      if (stage === 'storyboarding' || stage === 'loading') return 'active';
      return 'waiting';
    }
    if (target === 'images') {
      if (stage === 'generating_video' || stage === 'done') return 'completed';
      if (stage === 'generating_images') return 'active';
      return 'waiting';
    }
    // video
    if (stage === 'done') return 'completed';
    if (stage === 'generating_video') return 'active';
    return 'waiting';
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-4xl px-6 py-8">
        <h1 className="text-2xl font-bold">AI漫剧生成器</h1>
        <p className="mt-1 text-gray-400">项目ID: {projectId}</p>
      </header>

      <main className="w-full max-w-4xl flex-1 px-6 pb-16">
        {/* 进度追踪 */}
        <div className="mb-8 space-y-3">
          {[
            { key: 'storyboarding' as const, label: '分镜拆解' },
            { key: 'images' as const, label: '图片生成' },
            { key: 'video' as const, label: '视频合成' },
          ].map((s) => {
            const status = stageStatus(s.key);
            return (
              <div
                key={s.key}
                className={`rounded-lg border p-4 transition-colors ${
                  status === 'completed'
                    ? 'border-green-800 bg-green-950/30'
                    : status === 'active'
                    ? 'border-indigo-600 bg-indigo-950/30'
                    : 'border-gray-800 bg-gray-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                      status === 'completed'
                        ? 'bg-green-600 text-white'
                        : status === 'active'
                        ? 'bg-indigo-600 text-white animate-pulse'
                        : 'bg-gray-700 text-gray-400'
                    }`}
                  >
                    {status === 'completed' ? '✓' : status === 'active' ? '⟳' : '·'}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-medium">{s.label}</h3>
                    <p className={`text-sm ${status === 'active' ? 'text-indigo-300' : 'text-gray-400'}`}>
                      {status === 'completed'
                        ? '已完成'
                        : status === 'active'
                        ? s.key === 'images' && imageProgress.total > 0
                          ? `生成中 ${imageProgress.current}/${imageProgress.total}...`
                          : '进行中...'
                        : '等待中'}
                    </p>
                    {status === 'active' && s.key === 'images' && imageProgress.total > 0 && (
                      <div className="mt-2 h-1.5 w-full rounded-full bg-gray-700">
                        <div
                          className="h-1.5 rounded-full bg-indigo-500 transition-all duration-500"
                          style={{ width: `${(imageProgress.current / imageProgress.total) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 完成提示 */}
        {stage === 'done' && (
          <div className="mb-8 rounded-lg border border-green-800 bg-green-950/30 p-6 text-center">
            <div className="mb-2 text-3xl">🎬</div>
            <h2 className="text-lg font-semibold text-green-300">视频生成完成！</h2>
            <p className="mt-1 text-sm text-gray-400">正在跳转到预览页...</p>
          </div>
        )}

        {/* 错误提示 */}
        {stage === 'error' && (
          <div className="mb-8 rounded-lg border border-red-800 bg-red-950/30 p-4">
            <p className="text-red-400">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-2 rounded bg-red-700 px-4 py-1.5 text-sm hover:bg-red-600"
            >
              重试
            </button>
          </div>
        )}

        {/* 分镜列表 */}
        {storyboards.length > 0 && (
          <section>
            <h2 className="mb-4 text-lg font-semibold">
              分镜列表（{storyboards.length} 个分镜）
            </h2>
            <div className="space-y-4">
              {storyboards.map((sb) => (
                <div
                  key={sb.id}
                  className="rounded-lg border border-gray-700 bg-gray-900 p-5 transition-colors hover:border-gray-600"
                >
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold">
                      {sb.sequence}
                    </span>
                    <h3 className="font-medium">分镜 {sb.sequence}</h3>
                    {sb.image_url && (
                      <span className="ml-auto text-xs text-green-400">图片已生成</span>
                    )}
                  </div>

                  <div className="flex flex-col gap-4 lg:flex-row">
                    {/* 图片区域 */}
                    <div className="flex-shrink-0">
                      {sb.image_url ? (
                        <div className="relative h-48 w-48 overflow-hidden rounded-lg border border-gray-600">
                          <Image
                            src={sb.image_url}
                            alt={`分镜 ${sb.sequence}`}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div className="flex h-48 w-48 items-center justify-center rounded-lg border border-dashed border-gray-600 bg-gray-800">
                          <div className="text-center text-gray-500">
                            <div className="mb-1 text-2xl">🎨</div>
                            <div className="text-xs">图片生成中...</div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 文字描述 */}
                    <div className="flex-1 space-y-2 text-sm">
                      <div>
                        <span className="text-gray-400">场景：</span>
                        <span className="text-gray-200">{sb.scene_description}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">动作：</span>
                        <span className="text-gray-200">{sb.character_action}</span>
                      </div>
                      {sb.dialogue && (
                        <div>
                          <span className="text-gray-400">对白：</span>
                          <span className="text-yellow-300 italic">&ldquo;{sb.dialogue}&rdquo;</span>
                        </div>
                      )}
                      <div className="rounded bg-gray-800 px-3 py-2 text-gray-300">
                        <span className="text-gray-500">画面提示词：</span>
                        {sb.image_prompt}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
