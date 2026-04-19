'use client';

import { useState, useEffect, useRef } from 'react';

interface Storyboard {
  id: string;
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
}

type Stage = 'loading' | 'storyboarding' | 'done' | 'error';

const POLL_INTERVAL = 3000;

export default function StoryboardView({ projectId }: { projectId: string }) {
  const [storyboards, setStoryboards] = useState<Storyboard[]>([]);
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState<string | null>(null);
  const initiated = useRef(false);

  useEffect(() => {
    if (initiated.current) return;
    initiated.current = true;

    let cancelled = false;

    async function pollUntilDone() {
      while (!cancelled) {
        const res = await fetch(`/api/projects/${projectId}`);
        if (!res.ok) {
          setError('项目不存在');
          setStage('error');
          return;
        }
        const project = await res.json();

        if (project.storyboards?.length > 0) {
          setStoryboards(project.storyboards);
          setStage('done');
          return;
        }

        if (!cancelled) {
          setStage('storyboarding');
          await new Promise((r) => setTimeout(r, POLL_INTERVAL));
        }
      }
    }

    async function loadStoryboard() {
      try {
        const projectRes = await fetch(`/api/projects/${projectId}`);
        if (!projectRes.ok) throw new Error('项目不存在');
        const project = await projectRes.json();

        if (project.storyboards?.length > 0) {
          setStoryboards(project.storyboards);
          setStage('done');
          return;
        }

        setStage('storyboarding');

        // If already storyboarding (e.g. strict mode re-render), just poll
        if (project.status === 'storyboarding') {
          await pollUntilDone();
          return;
        }

        // Trigger storyboard generation
        const storyRes = await fetch(`/api/projects/${projectId}/storyboard`, { method: 'POST' });
        if (!storyRes.ok) {
          await pollUntilDone();
          return;
        }
        const data = await storyRes.json();
        setStoryboards(data.storyboards);
        setStage('done');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '加载失败');
        setStage('error');
      }
    }

    loadStoryboard();

    return () => { cancelled = true; };
  }, [projectId]);

  const stageStatus = (target: 'storyboarding' | 'images' | 'video') => {
    if (target === 'storyboarding') {
      if (stage === 'done') return 'completed';
      if (stage === 'storyboarding' || stage === 'loading') return 'active';
      return 'waiting';
    }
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
                  <div>
                    <h3 className="font-medium">{s.label}</h3>
                    <p className={`text-sm ${status === 'active' ? 'text-indigo-300' : 'text-gray-400'}`}>
                      {status === 'completed' ? '已完成' : status === 'active' ? '进行中...' : '等待中'}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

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
        {stage === 'done' && storyboards.length > 0 && (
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
                  </div>

                  <div className="space-y-2 text-sm">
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
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
