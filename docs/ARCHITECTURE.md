# 架构设计

## 总览

项目采用前后端分离:

- 前端: Next.js 16 App Router
- 后端: FastAPI + SQLAlchemy Async
- 数据库: PostgreSQL

```mermaid
flowchart LR
    U[Browser] --> F[Next.js apps]
    U --> S[(Cloudflare R2 images)]
    F --> B[FastAPI backend]
    B --> D[(PostgreSQL)]
    B -. optional .-> R[(Redis cache)]
```

## 分层设计

### 前端层

- 公共页面: 首页 / 博客 / 项目 / 简历
- 管理页面: admin 下内容管理与用户管理
- 数据访问:
  - 公共页面在 Server Component 中通过 `lib/public-api.ts` 请求后端，数据缓存 60 秒
  - 管理页面通过 `lib/admin-api.ts` 请求本站 `/api/v1`，由 Next.js 转发到后端

### 后端层

- 路由层: `app/api/v1/*`
- 认证层: `app/auth.py`
- 配置层: `app/config.py`
- 数据层: `app/models/*` + `app/database.py`
- 缓存层: `app/cache.py`，仅缓存匿名公开读取，Redis 不可用时回退数据库

## 关键数据流

### 登录流程

```mermaid
sequenceDiagram
    participant C as Client
    participant A as /api/v1/auth/login
    participant DB as PostgreSQL
    C->>A: email + password
    A->>DB: query user + verify password
    A-->>C: set-cookie(access_token)
```

### 内容读取流程

```mermaid
sequenceDiagram
    participant U as User Browser
    participant N as Next.js Page
    participant API as FastAPI
    participant DB as PostgreSQL
    U->>N: request /blog?page=1
    N->>API: GET /api/v1/articles?page=1&page_size=10
    API->>R: read public page cache
    R-->>API: hit or miss
    API->>DB: query articles
    API-->>N: JSON data
    N-->>U: rendered HTML
```

## 当前架构不足

- 路由层承担了较多业务逻辑，后续可抽取 service/repository
- 缺少完整缓存监控、全文搜索和异步任务队列

## 演进建议

1. 增加 service/repository 层
2. 引入任务队列处理耗时操作
