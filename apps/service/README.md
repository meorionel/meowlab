# Meowlab Service

第一阶段后端：在线自习室 + 猫咪养成的最小可运行版本。

## 目录结构

```text
src/
  config/          环境变量解析
  db/              Drizzle schema 与 PostgreSQL 连接
  infra/           Redis 等基础设施客户端
  modules/
    auth/          注册/登录路由与认证服务
    rooms/         房间路由、业务服务、仓储、类型
    users/         用户/猫/个人房间仓储
  shared/          鉴权与错误处理
  ws/              房间 WebSocket 与广播 hub
```

## 依赖

核心依赖已经写入 `package.json`：

- `elysia`
- `@elysiajs/jwt`
- `drizzle-orm`
- `drizzle-kit`
- `pg`
- `ioredis`
- `zod`

## 环境变量

复制 `.env.example` 并按本机环境修改：

```bash
cp .env.example .env
```

```env
PORT=3000
HOST=127.0.0.1
CORS_ORIGINS=*
CORS_CREDENTIALS=false
DATABASE_URL=postgres://postgres:postgres@localhost:5432/meowlab
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace-with-a-long-random-secret
NODE_ENV=development
```

## 数据库

生成 migration：

```bash
bun run db:generate
```

执行 migration：

```bash
bun run db:migrate
```

当前 schema 包含：

- `users`
- `cats`
- `rooms`
- `room_members`

## 运行

```bash
bun install
bun run dev
```

服务默认监听 `http://localhost:3000`。

## REST API

`POST /auth/login`

```json
{
	"identifier": "alice@example.com",
	"password": "password123"
}
```

返回 JWT、用户、猫、当前房间。用户必须先注册；旧的 username-only 自动建号登录已废弃。登录 identifier 支持邮箱或用户名，登录后如果用户没有个人房间，会自动创建个人房间；如果用户当前不在任何房间，会自动进入自己的房间。

`POST /auth/register`

```json
{
	"email": "alice@example.com",
	"password": "password123",
	"username": "alice",
	"nickname": "Mochi"
}
```

创建用户和小猫，`nickname` 会保存为小猫名字。注册只创建账号和小猫，不自动登录、不创建个人房间；邮箱或用户名重复时返回 `409 CONFLICT`。

需要鉴权的接口使用：

```http
Authorization: Bearer <token>
```

接口：

- `GET /me`
- `POST /rooms/:roomId/join`
- `POST /rooms/leave`
- `GET /rooms/:roomId`

## WebSocket

连接：

```text
GET /ws/room?token=<token>&roomId=<roomId>
```

服务端发送：

```json
{
	"type": "room_state",
	"payload": {
		"roomId": "...",
		"ownerUserId": "...",
		"members": []
	}
}
```

客户端发送：

```json
{
	"type": "cat_move",
	"payload": {
		"x": 100,
		"y": 200
	}
}
```

房间人数上限为 20。用户加入新房间时会先离开旧房间，`room_members.user_id` 唯一约束保证同一用户同一时间只能在一个房间里。
