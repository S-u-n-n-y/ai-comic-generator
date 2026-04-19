export default async function CreatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex min-h-screen flex-col items-center bg-gray-950 text-white">
      <header className="w-full max-w-4xl px-6 py-8">
        <h1 className="text-2xl font-bold">生成中...</h1>
        <p className="mt-1 text-gray-400">项目ID: {id}</p>
      </header>

      <main className="w-full max-w-4xl flex-1 px-6 pb-16">
        {/* 进度追踪 */}
        <div className="mb-8 space-y-4">
          {/* 阶段1：分镜拆解 */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-gray-700" />
              <div>
                <h3 className="font-medium">分镜拆解</h3>
                <p className="text-sm text-gray-400">等待中</p>
              </div>
            </div>
          </div>

          {/* 阶段2：图片生成 */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-gray-700" />
              <div>
                <h3 className="font-medium">图片生成</h3>
                <p className="text-sm text-gray-400">等待中</p>
              </div>
            </div>
          </div>

          {/* 阶段3：视频合成 */}
          <div className="rounded-lg border border-gray-800 bg-gray-900 p-4">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-gray-700" />
              <div>
                <h3 className="font-medium">视频合成</h3>
                <p className="text-sm text-gray-400">等待中</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
