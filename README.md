# duole-ai-blog

多乐 AI 博客是一个前后端分离的个人技术站点，用于沉淀 AI 学习内容、展示项目与简历，并提供后台内容管理能力。

## 项目状态

- 当前阶段: 学习项目长期维护中
- 前端: 已具备公开页与后台页基础功能
- 后端: 已具备认证、文章、项目、标签、简历、搜索 API
- 部署方式: Cloudflare Pages（公开站）+ Vercel（后台）+ Render（后端）+ Neon（数据库），见 `docs/zh/11-deployment-guide.md`

## 技术栈

### 前端 (apps)

- Next.js 16 (App Router)
- React 19
- TypeScript
- Tailwind CSS 4
- Radix UI / shadcn 风格组件

### 后端 (backend)

- Python 3.12+
- FastAPI
- SQLAlchemy 2.0 (async)
- PostgreSQL (asyncpg)
- JWT (python-jose)

## 仓库结构

```text
duole-ai-blog/
  apps/                # Next.js 前端
  backend/             # FastAPI 后端
  docs/                # 项目文档（zh/、en/ 各 17 份）、设计稿和原型
  start-dev.ps1        # 一键启动（Windows PowerShell）
  stop-dev.ps1         # 一键停止（Windows PowerShell）
  setup.ps1            # 一键初始化依赖与 .env
  README.md
```

## 快速开始 (Windows)

### 1) 一键初始化

```powershell
.\setup.ps1
```

该脚本会自动完成:

- 前端依赖安装 (`apps/npm install`)
- 后端虚拟环境创建 (`backend/.venv`)
- 后端依赖安装 (`pip install -r requirements.txt`)
- `.env.example` 复制为 `.env`（若目标文件不存在）

### 2) 配置环境变量

请检查并修改以下文件:

- `.env`
- `apps/.env`
- `backend/.env`

模板见:

- `.env.example`
- `apps/.env.example`
- `backend/.env.example`

### 3) 启动项目

```powershell
.\start-dev.ps1
```

访问地址:

- 前端: http://localhost:3000
- 后端: http://127.0.0.1:8000
- OpenAPI: http://127.0.0.1:8000/docs

停止服务:

```powershell
.\stop-dev.ps1
```

## 文档导航

- 前端开发: `apps/README.md`
- 后端开发: `backend/README.md`
- 项目文档（中英双语）: `docs/zh/00-overview.md`、`docs/en/00-overview.md`
- 架构设计: `docs/zh/03-high-level-design.md`
- API 清单: `docs/zh/05-interface-design.md`
- 开发与配置: `docs/zh/10-development-guide.md`
- 部署说明: `docs/zh/11-deployment-guide.md`
- 运维（备份、密钥、故障处理）: `docs/zh/12-operations-manual.md`
- 产品说明（功能介绍和截图）: `docs/zh/14-product-overview.md`
- 用户操作手册: `docs/zh/15-user-manual.md`
- 项目总结: `docs/zh/13-project-summary.md`
- 用语集: `docs/zh/16-glossary.md`

## 已知不足

- 只有后端有自动化测试，前端还没有
- 尚未配置 CI

## 下一步方向

- 上线后补 SEO、RSS
- 基于自己文章的 AI 问答

## 许可

当前仓库未声明开源许可证。如需开源发布，建议补充 LICENSE 文件。
