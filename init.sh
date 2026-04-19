#!/bin/bash
# AI漫剧生成器 - 开发环境启动脚本

echo "=== AI漫剧生成器 开发环境启动 ==="

# 安装后端依赖
echo "[1/4] 安装后端依赖..."
cd backend && pnpm install && cd ..

# 安装前端依赖
echo "[2/4] 安装前端依赖..."
cd frontend && pnpm install && cd ..

# 检查 .env 文件
echo "[3/4] 检查环境配置..."
if [ ! -f .env ]; then
  echo "⚠️  未找到 .env 文件，已从 .env.example 复制，请填入实际配置"
  cp .env.example .env
fi

# 启动服务
echo "[4/4] 启动开发服务器..."
echo "  后端: http://localhost:4000"
echo "  前端: http://localhost:3000"
cd backend && pnpm dev &
cd frontend && pnpm dev &
wait
