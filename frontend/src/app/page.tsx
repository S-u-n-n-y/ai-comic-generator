export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-4xl px-6 py-8">
        <h1 className="text-3xl font-bold">AI漫剧生成器</h1>
        <p className="mt-2 text-gray-400">输入故事，选择风格，AI自动生成分镜漫剧视频</p>
      </header>

      <main className="w-full max-w-4xl flex-1 px-6 pb-16">
        {/* 故事输入区 */}
        <section className="mb-8">
          <label htmlFor="story" className="mb-2 block text-sm font-medium text-gray-300">
            故事文本
          </label>
          <textarea
            id="story"
            rows={8}
            className="w-full rounded-lg border border-gray-700 bg-gray-900 p-4 text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none"
            placeholder="请输入你的故事...（至少50字）"
          />
          <p className="mt-1 text-right text-sm text-gray-500">0 字</p>
        </section>

        {/* 风格选择 */}
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-medium text-gray-300">选择画面风格</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {['日漫风', '美漫风', '水彩风', '写实风', '像素风', '赛博朋克'].map((style) => (
              <button
                key={style}
                className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-4 text-sm text-gray-300 transition-colors hover:border-indigo-500 hover:text-white"
              >
                {style}
              </button>
            ))}
          </div>
        </section>

        {/* 开始按钮 */}
        <button className="w-full rounded-lg bg-indigo-600 py-3 text-lg font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
          开始创作
        </button>
      </main>
    </div>
  );
}
