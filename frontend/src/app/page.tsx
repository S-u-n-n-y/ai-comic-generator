'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const STYLE_CARDS = [
  { id: 'japanese', label: '日漫风', desc: '经典日式动漫', emoji: '🎌', gradient: 'from-pink-500 to-violet-500' },
  { id: 'american', label: '美漫风', desc: '美式超级英雄', emoji: '💥', gradient: 'from-red-500 to-yellow-500' },
  { id: 'watercolor', label: '水彩风', desc: '柔和梦幻水彩', emoji: '🎨', gradient: 'from-blue-400 to-teal-300' },
  { id: 'realistic', label: '写实风', desc: '逼真照片质感', emoji: '📷', gradient: 'from-gray-400 to-gray-600' },
  { id: 'pixel', label: '像素风', desc: '复古像素艺术', emoji: '👾', gradient: 'from-green-400 to-cyan-500' },
  { id: 'cyberpunk', label: '赛博朋克', desc: '霓虹科幻未来', emoji: '🌆', gradient: 'from-purple-500 to-cyan-400' },
];
const MIN_LENGTH = 50;

export default function Home() {
  const router = useRouter();
  const [story, setStory] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const charCount = story.length;
  const isValid = charCount >= MIN_LENGTH && selectedStyle !== null;

  const handleCreate = async () => {
    if (!isValid || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_text: story, style: selectedStyle }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '创建项目失败');
      }
      const project = await res.json();
      router.push(`/create/${project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建项目失败');
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <main className="w-full max-w-4xl flex-1 px-6 py-8 pb-16">
        {/* 故事输入区 */}
        <section className="mb-8">
          <label htmlFor="story" className="mb-2 block text-sm font-medium text-gray-300">
            故事文本
          </label>
          <textarea
            id="story"
            rows={8}
            value={story}
            onChange={(e) => setStory(e.target.value)}
            className="w-full rounded-lg border border-gray-700 bg-gray-900 p-4 text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none"
            placeholder="请输入你的故事...（至少50字）"
          />
          <p className={`mt-1 text-right text-sm ${charCount >= MIN_LENGTH ? 'text-green-400' : 'text-gray-500'}`}>
            {charCount} 字{charCount > 0 && charCount < MIN_LENGTH && `（还需 ${MIN_LENGTH - charCount} 字）`}
          </p>
        </section>

        {/* 风格选择 */}
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-medium text-gray-300">选择画面风格</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {STYLE_CARDS.map((card) => {
              const selected = selectedStyle === card.id;
              return (
                <button
                  key={card.id}
                  onClick={() => setSelectedStyle(card.id)}
                  className={`group relative flex flex-col items-center rounded-xl border-2 p-4 transition-all ${
                    selected
                      ? 'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20 scale-[1.02]'
                      : 'border-gray-700 bg-gray-900 hover:border-gray-500 hover:bg-gray-800'
                  }`}
                >
                  {selected && (
                    <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500 text-xs">
                      ✓
                    </span>
                  )}
                  <div className={`mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br ${card.gradient} text-2xl`}>
                    {card.emoji}
                  </div>
                  <span className={`text-sm font-medium ${selected ? 'text-indigo-300' : 'text-gray-300 group-hover:text-white'}`}>
                    {card.label}
                  </span>
                  <span className="mt-0.5 text-xs text-gray-500">{card.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 开始按钮 */}
        <button
          disabled={!isValid || isLoading}
          onClick={handleCreate}
          className="w-full rounded-lg bg-indigo-600 py-3 text-lg font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? '创建中...' : '开始创作'}
        </button>
        {error && (
          <p className="mt-2 text-center text-sm text-red-400">{error}</p>
        )}
        <div className="mt-4 text-center">
          <a
            href="/projects"
            className="inline-flex items-center gap-1.5 text-sm text-gray-400 transition-colors hover:text-indigo-400"
          >
            查看历史项目
          </a>
        </div>
        {!isValid && !error && (
          <p className="mt-2 text-center text-sm text-gray-500">
            {!selectedStyle && charCount >= MIN_LENGTH && '请选择一个画面风格'}
            {selectedStyle && charCount > 0 && charCount < MIN_LENGTH && `还需输入 ${MIN_LENGTH - charCount} 字`}
            {!selectedStyle && charCount === 0 && '请输入故事并选择画面风格'}
          </p>
        )}
      </main>
    </div>
  );
}
