# AI漫剧生成器 - 开发规范

## 工作流程

每次会话按以下步骤严格执行：

1. **环境定位**：读取 `claude-progress.txt`、`feature_list.json`、`git log` 了解当前进度
2. **启动 init.sh**：运行开发环境，确保前后端正常运行
3. **回归验证**：确认已有功能没有被破坏
4. **选一个功能**：从 `feature_list.json` 中选第一个 `passes: false` 的功能
5. **实现功能**：编码实现该功能
6. **浏览器验证**：启动浏览器验证功能是否正常工作
7. **更新 feature_list.json**：将该功能的 `passes` 改为 `true`
8. **Git commit**：提交代码变更
9. **更新 claude-progress.txt**：记录本次完成的内容和下一步计划
10. **干净收尾**：确保代码可编译可运行，不留半成品

## 铁律

1. 每次会话只做 **一个功能**，不贪多
2. 功能完成后 **必须用浏览器验证**，不能只靠单元测试或 curl
3. feature_list.json **只能改 passes: false → true**，禁止删改测试项
4. 每次会话结束代码必须 **可编译可运行**，不留半成品
5. 每次结束前 **git commit + 更新 claude-progress.txt**

## 项目结构

```
frontend/    - Next.js 16 + Tailwind CSS + TypeScript (端口 3000)
backend/     - Node.js + Express + TypeScript (端口 4000)
```

## 技术栈

- 前端：Next.js 16 + Tailwind CSS + TypeScript
- 后端：Node.js + Express + TypeScript
- LLM 分镜拆解：火山引擎豆包大模型
- 图片生成：火山引擎 Seedream 4.5
- 视频生成：火山引擎 Seedance 1.5 pro
- 数据库：MySQL 8.4.5（本地 localhost:3306）

## 环境变量

配置在 `.env` 文件中，包括火山引擎 AK/SK、豆包 API Key、MySQL 连接信息。
