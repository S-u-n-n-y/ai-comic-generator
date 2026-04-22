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

const activeProjects = new Set<string>();

export default function StoryboardView({ projectId }: { projectId: string }) {
  const [storyboards, setStoryboards] = useState<Storyboard[]>([]);
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState<string | null>(null);
  const [imageProgress, setImageProgress] = useState({ current: 0, total: 0 });
  const [overallProgress, setOverallProgress] = useState(0);
  const [videoElapsed, setVideoElapsed] = useState(0);
  const [retryKey, setRetryKey] = useState(0);
  const [failedStage, setFailedStage] = useState<'storyboarding' | 'images' | 'video' | null>(null);
  const failedStageRef = useRef<'storyboarding' | 'images' | 'video' | null>(null);

  useEffect(() => {
    if (activeProjects.has(projectId)) return;
    activeProjects.add(projectId);

    let cancelled = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    const MAX_RECONNECT = 10;

    async function fetchProject() {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) throw new Error('项目不存在');
      return res.json();
    }

    // --- SSE for real-time progress display ---
    // Next.js rewrites buffer SSE responses, so connect directly to backend
    const sseBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    let lastSseStage = 'loading';
    function startSSE() {
      es = new EventSource(`${sseBase}/api/projects/${projectId}/status`);

      es.onmessage = (event) => {
        let data: { stage: string; progress: number; current?: number; total?: number; elapsed?: number };
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.stage === 'not_found') {
          setError('项目不存在');
          setStage('error');
          es?.close();
          return;
        }
        if (data.stage === 'failed') {
          const fs: 'storyboarding' | 'images' | 'video' =
            failedStageRef.current || (
            lastSseStage === 'generating_images' ? 'images'
            : lastSseStage === 'generating_video' ? 'video'
            : 'storyboarding');
          failedStageRef.current = fs;
          setFailedStage(fs);
          fetchProject().then((p) => {
            const sbs = p.storyboards || [];
            setStoryboards(sbs);
            const imgCount = sbs.filter((sb: Storyboard) => sb.image_url).length;
            setError(
              fs === 'storyboarding' ? '分镜拆解失败'
              : fs === 'images' ? `图片生成失败（${imgCount}/${sbs.length} 成功）`
              : '视频合成失败'
            );
            setStage('error');
          }).catch(() => {
            setError('项目生成失败');
            setStage('error');
          });
          es?.close();
          return;
        }
        if (data.stage === 'timeout') {
          setError('连接超时，请刷新页面重试');
          setStage('error');
          es?.close();
          return;
        }

        const stageMap: Record<string, Stage> = {
          created: 'loading',
          storyboarding: 'storyboarding',
          generating_images: 'generating_images',
          generating_video: 'generating_video',
          completed: 'done',
        };
        const newStage = stageMap[data.stage];
        if (newStage) {
          lastSseStage = data.stage;
          setStage(newStage);
        }
        setOverallProgress(data.progress ?? 0);

        if (data.stage === 'generating_images') {
          setImageProgress({ current: data.current ?? 0, total: data.total ?? 0 });
        }
        if (data.stage === 'storyboarding' && data.total) {
          setImageProgress({ current: 0, total: data.total });
        }
        if (data.stage === 'generating_video' && data.elapsed != null) {
          setVideoElapsed(data.elapsed);
        }

        if (data.stage === 'completed') {
          es?.close();
          refreshStoryboards();
          setTimeout(() => {
            if (!cancelled) {
              activeProjects.delete(projectId);
              window.location.href = `/preview/${projectId}`;
            }
          }, 1500);
        }
      };

      es.onerror = () => {
        es?.close();
        if (!cancelled && reconnectAttempts < MAX_RECONNECT) {
          reconnectAttempts++;
          reconnectTimer = setTimeout(startSSE, 3000);
        }
      };
    }

    async function refreshStoryboards() {
      try {
        const project = await fetchProject();
        const sbs: Storyboard[] = project.storyboards || [];
        if (sbs.length > 0) {
          setStoryboards(sbs);
          setImageProgress((prev) => ({
            current: sbs.filter((sb) => sb.image_url).length,
            total: sbs.length,
          }));
        }
      } catch {
        // ignore
      }
    }

    // --- Pipeline orchestration (POST chain) ---
    const POLL_INTERVAL = 3000;

    async function pollForImages(totalCount: number) {
      while (!cancelled) {
        try {
          const project = await fetchProject();
          const sbs: Storyboard[] = project.storyboards || [];
          setStoryboards(sbs);
          const withImages = sbs.filter((sb: Storyboard) => sb.image_url);
          setImageProgress({ current: withImages.length, total: totalCount });
          if (withImages.length >= totalCount) return;
        } catch {
          // continue polling
        }
        await new Promise((r) => setTimeout(r, POLL_INTERVAL));
      }
    }

    async function waitForVideo() {
      fetch(`/api/projects/${projectId}/video`, { method: 'POST' }).catch(() => {});
      while (!cancelled) {
        try {
          const project = await fetchProject();
          if (project.video?.video_url || project.status === 'completed') {
            setStage('done');
            setTimeout(() => {
              if (!cancelled) {
                activeProjects.delete(projectId);
                window.location.href = `/preview/${projectId}`;
              }
            }, 1500);
            return;
          }
          if (project.status === 'failed') throw new Error('视频生成失败');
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

        // Already completed → redirect
        if (project.status === 'completed' && project.video?.video_url) {
          activeProjects.delete(projectId);
          window.location.href = `/preview/${projectId}`;
          return;
        }

        // Failed → determine failed stage and either show error or retry
        if (project.status === 'failed') {
          setStoryboards(sbs);
          const fs: 'storyboarding' | 'images' | 'video' =
            sbs.length === 0 ? 'storyboarding'
            : !sbs.every((sb: Storyboard) => sb.image_url) ? 'images'
            : 'video';
          failedStageRef.current = fs;
          setFailedStage(fs);

          const imgCount = sbs.filter((sb: Storyboard) => sb.image_url).length;
          const errMsg =
            fs === 'storyboarding' ? '分镜拆解失败'
            : fs === 'images' ? `图片生成失败（${imgCount}/${sbs.length} 成功）`
            : '视频合成失败';

          if (retryKey === 0) {
            setError(errMsg);
            setStage('error');
            return;
          }

          // Retry: call the appropriate API and continue pipeline
          setError(null);
          lastSseStage = fs === 'storyboarding' ? 'storyboarding'
            : fs === 'images' ? 'generating_images' : 'generating_video';
          startSSE();
          try {
            if (fs === 'storyboarding') {
              const storyRes = await fetch(`/api/projects/${projectId}/storyboard`, { method: 'POST' });
              if (!storyRes.ok) {
                let detail = '分镜拆解失败';
                try { const err = await storyRes.json(); if (err.detail) detail = err.detail; } catch {}
                throw new Error(detail);
              }
              const data = await storyRes.json();
              const generatedSbs: Storyboard[] = data.storyboards || [];
              setStoryboards(generatedSbs);
              setImageProgress({ current: 0, total: generatedSbs.length });
              fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
              await pollForImages(generatedSbs.length);
              await waitForVideo();
            } else if (fs === 'images') {
              setImageProgress({ current: imgCount, total: sbs.length });
              fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
              await pollForImages(sbs.length);
              await waitForVideo();
            } else {
              setImageProgress({ current: sbs.length, total: sbs.length });
              await waitForVideo();
            }
          } catch (err) {
            if (cancelled) return;
            setError(err instanceof Error ? err.message : '重试失败');
            setStage('error');
          }
          return;
        }

        // Start SSE for real-time progress
        startSSE();

        // Video already generating → wait
        if (project.status === 'generating_video') {
          setStoryboards(sbs);
          setImageProgress({ current: sbs.length, total: sbs.length });
          await waitForVideo();
          return;
        }

        // All images done → trigger video
        if (sbs.length > 0 && sbs.every((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          setImageProgress({ current: sbs.length, total: sbs.length });
          await waitForVideo();
          return;
        }

        // Storyboards exist, images not started → trigger images
        if (sbs.length > 0 && !sbs.some((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          setImageProgress({ current: 0, total: sbs.length });
          fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
          await pollForImages(sbs.length);
          await waitForVideo();
          return;
        }

        // Some images already generated → continue
        if (sbs.length > 0 && sbs.some((sb: Storyboard) => sb.image_url)) {
          setStoryboards(sbs);
          const withImages = sbs.filter((sb: Storyboard) => sb.image_url).length;
          setImageProgress({ current: withImages, total: sbs.length });
          await pollForImages(sbs.length);
          await waitForVideo();
          return;
        }

        // No storyboards → generate them
        if (project.status === 'storyboarding') {
          while (!cancelled) {
            const p = await fetchProject();
            const storyboards = p.storyboards || [];
            if (storyboards.length > 0) {
              setStoryboards(storyboards);
              setImageProgress({ current: 0, total: storyboards.length });
              fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
              await pollForImages(storyboards.length);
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
          let detail = '分镜拆解失败';
          try { const err = await storyRes.json(); if (err.detail) detail = err.detail; } catch {}
          throw new Error(detail);
        }
        {
          const data = await storyRes.json();
          const generatedSbs: Storyboard[] = data.storyboards || [];
          if (generatedSbs.length === 0) {
            // 另一个请求正在生成，轮询等待
            while (!cancelled) {
              const p = await fetchProject();
              const pollSbs = p.storyboards || [];
              if (pollSbs.length > 0) {
                setStoryboards(pollSbs);
                setImageProgress({ current: 0, total: pollSbs.length });
                fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
                await pollForImages(pollSbs.length);
                await waitForVideo();
                return;
              }
              await new Promise((r) => setTimeout(r, POLL_INTERVAL));
            }
            return;
          }
          setStoryboards(generatedSbs);
          setImageProgress({ current: 0, total: generatedSbs.length });
          fetch(`/api/projects/${projectId}/images`, { method: 'POST' }).catch(() => {});
          await pollForImages(generatedSbs.length);
          await waitForVideo();
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '加载失败');
        setStage('error');
      }
    }

    run();

    return () => {
      cancelled = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      activeProjects.delete(projectId);
    };
  }, [projectId, retryKey]);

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

  // Calculate per-stage progress for the progress bar
  const getStageProgress = (target: 'storyboarding' | 'images' | 'video') => {
    if (target === 'storyboarding') {
      if (stage === 'loading') return 0;
      if (stage === 'storyboarding') return 50;
      return 100;
    }
    if (target === 'images') {
      if (stage === 'generating_images' && imageProgress.total > 0) {
        return Math.round((imageProgress.current / imageProgress.total) * 100);
      }
      if (stage === 'generating_video' || stage === 'done') return 100;
      return 0;
    }
    // video
    if (stage === 'done') return 100;
    if (stage === 'generating_video') return 50;
    return 0;
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-4xl px-6 py-8">
        <h1 className="text-2xl font-bold">AI漫剧生成器</h1>
        <p className="mt-1 text-gray-400">项目ID: {projectId}</p>
      </header>

      <main className="w-full max-w-4xl flex-1 px-6 pb-16">
        {/* Overall progress bar */}
        {stage !== 'error' && (
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm text-gray-400">总体进度</span>
              <span className="text-sm font-medium text-indigo-300">{overallProgress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-gray-800">
              <div
                className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-700"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Stage progress tracker */}
        <div className="mb-8 space-y-3">
          {[
            { key: 'storyboarding' as const, label: '分镜拆解', icon: '📝' },
            { key: 'images' as const, label: '图片生成', icon: '🎨' },
            { key: 'video' as const, label: '视频合成', icon: '🎬' },
          ].map((s) => {
            const status = stageStatus(s.key);
            const progress = getStageProgress(s.key);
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
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium">
                        <span className="mr-1">{s.icon}</span>
                        {s.label}
                      </h3>
                      <span
                        className={`text-xs ${
                          status === 'completed'
                            ? 'text-green-400'
                            : status === 'active'
                            ? 'text-indigo-300'
                            : 'text-gray-500'
                        }`}
                      >
                        {status === 'completed'
                          ? '已完成'
                          : status === 'active'
                          ? s.key === 'images' && imageProgress.total > 0
                            ? `${imageProgress.current}/${imageProgress.total} (${progress}%)`
                            : s.key === 'video' && videoElapsed > 0
                              ? `已等待 ${videoElapsed}s...`
                              : '进行中...'
                          : '等待中'}
                      </span>
                    </div>
                    {/* Per-stage progress bar */}
                    {status === 'active' && (
                      <div className="mt-2 h-1.5 w-full rounded-full bg-gray-700">
                        <div
                          className={`h-1.5 rounded-full transition-all duration-500 ${
                            s.key === 'images' ? 'bg-indigo-500' : 'bg-purple-500'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Completion notice */}
        {stage === 'done' && (
          <div className="mb-8 rounded-lg border border-green-800 bg-green-950/30 p-6 text-center">
            <div className="mb-2 text-3xl">🎬</div>
            <h2 className="text-lg font-semibold text-green-300">视频生成完成！</h2>
            <p className="mt-1 text-sm text-gray-400">正在跳转到预览页...</p>
          </div>
        )}

        {/* Error */}
        {stage === 'error' && (
          <div className="mb-8 rounded-lg border border-red-800 bg-red-950/30 p-4">
            <p className="text-red-400">{error}</p>
            <button
              onClick={() => setRetryKey((k) => k + 1)}
              className="mt-2 rounded bg-red-700 px-4 py-1.5 text-sm hover:bg-red-600"
            >
              重试
            </button>
          </div>
        )}

        {/* Storyboard list */}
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
                    {/* Image */}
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

                    {/* Text */}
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
