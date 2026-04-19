export default function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-4xl px-6 py-8">
        <h1 className="text-2xl font-bold">预览</h1>
      </header>

      <main className="w-full max-w-4xl flex-1 px-6 pb-16">
        {/* 视频播放器 */}
        <div className="mb-8 aspect-video w-full overflow-hidden rounded-lg bg-gray-900">
          <div className="flex h-full items-center justify-center text-gray-500">
            视频加载中...
          </div>
        </div>

        {/* 分镜详情 */}
        <h2 className="mb-4 text-lg font-medium">分镜详情</h2>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="min-w-[200px] flex-shrink-0 rounded-lg border border-gray-800 bg-gray-900 p-3"
            >
              <div className="mb-2 aspect-[3/4] rounded bg-gray-800" />
              <p className="text-sm text-gray-400">分镜 {i}</p>
            </div>
          ))}
        </div>

        {/* 操作按钮 */}
        <div className="mt-8 flex gap-4">
          <button className="rounded-lg border border-gray-700 px-6 py-2 text-sm text-gray-300 hover:bg-gray-800">
            重新生成
          </button>
          <button className="rounded-lg bg-indigo-600 px-6 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            下载视频
          </button>
        </div>
      </main>
    </div>
  );
}
