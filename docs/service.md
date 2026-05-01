# Meowlab Service API

本文档描述 `apps/service` 第一阶段后端接口。当前阶段包含注册、密码登录、忘记密码、个人猫、房间进入/离开、房间状态查询、WebSocket 实时同步。

## 基础信息

默认本地地址：

```text
http://127.0.0.1:3000
```

环境变量：

```env
PORT=3000
HOST=127.0.0.1
CORS_ORIGINS=*
CORS_CREDENTIALS=false
DATABASE_URL=postgres://postgres:postgres@localhost:5432/meowlab
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace-with-a-long-random-secret
NODE_ENV=development
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=smtp-user
SMTP_PASS=smtp-password
SMTP_FROM="Meowlab <no-reply@example.com>"
EMAIL_VERIFICATION_URL=http://127.0.0.1:3001/auth/verify-email?token={token}
PASSWORD_RESET_URL=http://127.0.0.1:3001/auth/reset-password?token={token}
```

CORS 配置：

- `CORS_ORIGINS`: 允许跨域访问的前端 Origin，多个值用英文逗号分隔。
- `CORS_ORIGINS=*`: 允许所有 Origin，适合本地开发。
- `CORS_CREDENTIALS`: 是否允许浏览器携带 credentials，当前接口使用 `Authorization` header，通常保持 `false` 即可。
- `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`: 邮箱验证和忘记密码邮件使用的 SMTP 配置；`SMTP_USER`/`SMTP_PASS` 可按邮件服务要求配置。
- `EMAIL_VERIFICATION_URL`: 邮箱验证前端地址，必须包含 `{token}` 占位符，服务端会替换为一次性验证 token。
- `PASSWORD_RESET_URL`: 重置密码前端地址，必须包含 `{token}` 占位符，服务端会替换为一次性重置 token。

本地前端示例：

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CORS_CREDENTIALS=false
```

生产环境示例：

```env
CORS_ORIGINS=https://meowlab.example.com
CORS_CREDENTIALS=false
```

健康检查：

```http
GET /health
```

响应：

```json
{
	"ok": true
}
```

## 鉴权

除 `POST /auth/register`、`POST /auth/login`、`POST /auth/email/verify`、`POST /auth/password/forgot`、`POST /auth/password/reset` 和 `GET /health` 外，REST API 都需要 JWT。

请求头：

```http
Authorization: Bearer <token>
```

WebSocket 通过 query 参数传 token：

```text
/ws/room?token=<token>&roomId=<roomId>
```

## 数据模型

用户：

```ts
type User = {
	id: string;
	email: string;
	uid: string;
};
```

猫：

```ts
type Cat = {
	id: string;
	userId: string;
	name: string;
	mood: string;
	affection: number;
	createdAt: string;
	updatedAt: string;
};
```

房间：

```ts
type Room = {
	id: string;
	ownerUserId: string;
};
```

房间状态：

```ts
type RoomState = {
	roomId: string;
	ownerUserId: string;
	members: Array<{
		userId: string;
		uid: string;
		cat: {
			id: string;
			name: string;
			mood: string;
			affection: number;
		};
		position: {
			x: number;
			y: number;
		};
	}>;
};
```

邮箱验证：

```ts
type EmailVerification = {
	id: string;
	purpose: "email_verification" | "password_reset";
	email: string;
	userId: string;
	tokenHash: string;
	expiresAt: string;
	consumedAt: string | null;
	createdAt: string;
};
```

说明：

- 注册时的 `nickname` 会保存为猫名。
- 房间最多 20 人。
- 每个用户同一时间只能在一个房间中。
- 加入新房间时，服务端会先移除旧房间成员关系。
- 邮箱验证和忘记密码 token 只在邮件链接中出现一次，数据库仅保存 SHA-256 哈希。

## REST API

### 注册

```http
POST /auth/register
Content-Type: application/json
```

请求体：

```json
{
	"email": "alice@example.com",
	"password": "password123",
	"nickname": "Mochi"
}
```

规则：

- `email` 会被 `trim` 并转为小写，必须是合法邮箱，最长 254。
- `password` 长度范围：8 到 128。
- `nickname` 会被 `trim`，长度范围：1 到 64，并保存为小猫名字。
- 注册只创建用户和小猫，不自动登录，不创建个人房间。
- 注册成功后，服务端会创建 24 小时有效的邮箱验证 token，并发送 `EMAIL_VERIFICATION_URL` 配置的验证链接。
- `uid` 由系统生成，格式为 9 位数字字符串，例如 `000000001`。

响应：

```json
{
	"user": {
		"id": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"email": "alice@example.com",
		"uid": "000000001"
	},
	"cat": {
		"id": "2b625d2e-9cce-41ca-b535-0df1c3d7150c",
		"userId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"name": "Mochi",
		"mood": "calm",
		"affection": 0,
		"createdAt": "2026-04-26T08:00:00.000Z",
		"updatedAt": "2026-04-26T08:00:00.000Z"
	}
}
```

### 登录

```http
POST /auth/login
Content-Type: application/json
```

请求体：

```json
{
	"email": "alice@example.com",
	"password": "password123"
}
```

规则：

- `email` 会被 `trim` 并转为小写，必须是合法邮箱，最长 254。
- `password` 长度范围：8 到 128。
- 用户不存在或密码错误时统一返回 `401 UNAUTHORIZED`。
- 邮箱未验证时返回 `401 UNAUTHORIZED`，需要先完成邮箱验证。
- 用户登录后如果没有个人房间，会自动创建个人房间。
- 用户登录后如果当前不在任何房间，会自动进入自己的房间。

响应：

```json
{
	"token": "jwt-token",
	"user": {
		"id": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"email": "alice@example.com",
		"uid": "000000001"
	},
	"cat": {
		"id": "2b625d2e-9cce-41ca-b535-0df1c3d7150c",
		"userId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"name": "Mochi",
		"mood": "calm",
		"affection": 0,
		"createdAt": "2026-04-26T08:00:00.000Z",
		"updatedAt": "2026-04-26T08:00:00.000Z"
	},
	"room": {
		"id": "0a6d8f96-8189-4f17-aa99-7f736433f7be",
		"ownerUserId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189"
	}
}
```

### 请求重置密码邮件

```http
POST /auth/password/forgot
Content-Type: application/json
```

请求体：

```json
{
	"email": "alice@example.com"
}
```

规则：

- `email` 会被 `trim` 并转为小写，必须是合法邮箱，最长 254。
- 无论邮箱是否存在，都返回 `202`，避免泄露账号是否注册。
- 如果邮箱存在，服务端会废弃该用户旧的未使用重置 token，创建 30 分钟有效的新 token，并通过 SMTP 发送重置链接。
- 如果 SMTP 发送失败，服务端会记录错误日志，但接口仍返回 `202`。

响应：

```json
{
	"ok": true
}
```

### 重置密码

```http
POST /auth/password/reset
Content-Type: application/json
```

请求体：

```json
{
	"token": "password-reset-token-from-email",
	"password": "newPassword123"
}
```

规则：

- `token` 必须来自重置密码邮件链接。
- `password` 长度范围：8 到 128。
- token 只能使用一次，过期时间为 30 分钟。
- token 无效、过期或已使用时返回 `400 BAD_REQUEST`。
- 重置成功后，旧密码不能再登录。

响应：

```json
{
	"ok": true
}
```

### 获取当前用户信息

```http
GET /me
Authorization: Bearer <token>
```

响应：

```json
{
	"user": {
		"id": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"email": "alice@example.com",
		"uid": "000000001"
	},
	"cat": {
		"id": "2b625d2e-9cce-41ca-b535-0df1c3d7150c",
		"userId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"name": "Mochi",
		"mood": "calm",
		"affection": 0,
		"createdAt": "2026-04-26T08:00:00.000Z",
		"updatedAt": "2026-04-26T08:00:00.000Z"
	},
	"room": {
		"id": "0a6d8f96-8189-4f17-aa99-7f736433f7be",
		"ownerUserId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189"
	}
}
```

### 加入房间

```http
POST /rooms/:roomId/join
Authorization: Bearer <token>
```

路径参数：

```text
roomId: uuid
```

规则：

- 目标房间不存在时返回 `404`。
- 目标房间人数达到 20 时返回 `409`。
- 如果用户已经在其他房间，服务端会先离开旧房间，再进入目标房间。
- 加入成功后，服务端会向旧房间和新房间的 WebSocket 客户端广播最新 `room_state`。

响应：

```json
{
	"roomId": "0a6d8f96-8189-4f17-aa99-7f736433f7be",
	"ownerUserId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
	"members": [
		{
			"userId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
			"uid": "000000001",
			"cat": {
				"id": "2b625d2e-9cce-41ca-b535-0df1c3d7150c",
				"name": "Mochi",
				"mood": "calm",
				"affection": 0
			},
			"position": {
				"x": 128,
				"y": 240
			}
		}
	]
}
```

### 离开当前房间

```http
POST /rooms/leave
Authorization: Bearer <token>
```

规则：

- 当前实现只离开当前房间，不自动回到自己的房间。
- 离开成功后，服务端会向原房间 WebSocket 客户端广播最新 `room_state`。
- 如果用户本来不在任何房间，也返回成功。

响应：

```json
{
	"ok": true
}
```

### 获取房间状态

```http
GET /rooms/:roomId
Authorization: Bearer <token>
```

路径参数：

```text
roomId: uuid
```

响应：

```json
{
	"roomId": "0a6d8f96-8189-4f17-aa99-7f736433f7be",
	"ownerUserId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
	"members": []
}
```

## WebSocket

### 连接房间

```text
GET /ws/room?token=<token>&roomId=<roomId>
```

连接规则：

- `token` 必填，必须是登录接口返回的 JWT。
- `roomId` 必填，必须是 uuid。
- 连接建立后服务端会校验 token。
- 校验通过后服务端会让用户加入该房间。
- 加入房间会复用 REST 的房间规则：最多 20 人、先离开旧房间。
- 加入成功后服务端会广播最新 `room_state`。

### 服务端事件：房间状态

服务端发送：

```json
{
	"type": "room_state",
	"payload": {
		"roomId": "0a6d8f96-8189-4f17-aa99-7f736433f7be",
		"ownerUserId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
		"members": [
			{
				"userId": "a9a7e88a-8e5a-4fb3-9587-0d496dd58189",
				"uid": "000000001",
				"cat": {
					"id": "2b625d2e-9cce-41ca-b535-0df1c3d7150c",
					"name": "Mochi",
					"mood": "calm",
					"affection": 0
				},
				"position": {
					"x": 128,
					"y": 240
				}
			}
		]
	}
}
```

### 服务端事件：错误

服务端发送错误后会关闭连接：

```json
{
	"type": "error",
	"payload": {
		"message": "Invalid token"
	}
}
```

### 客户端事件：移动猫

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

字段规则：

- `x`: integer，范围 0 到 10000。
- `y`: integer，范围 0 到 10000。

处理规则：

- 服务端检查当前 WebSocket 用户是否已加入该房间。
- 更新 `room_members.x` 和 `room_members.y`。
- 向房间内所有 WebSocket 客户端广播最新 `room_state`。

## 错误格式

REST API 错误响应格式：

```json
{
	"error": {
		"code": "BAD_REQUEST",
		"message": "Invalid request"
	}
}
```

Zod 校验错误会附带 `issues`：

```json
{
	"error": {
		"code": "BAD_REQUEST",
		"message": "Invalid request",
		"issues": []
	}
}
```

常见错误码：

| HTTP | code             | 场景                     |
| ---- | ---------------- | ------------------------ |
| 400  | `BAD_REQUEST`    | 请求参数不合法           |
| 401  | `UNAUTHORIZED`   | 缺少 token、token 无效   |
| 403  | `FORBIDDEN`      | 已保留，当前阶段较少使用 |
| 404  | `NOT_FOUND`      | 用户或房间不存在         |
| 409  | `CONFLICT`       | 注册邮箱已存在           |
| 409  | `ROOM_FULL`      | 房间人数已达到 20        |
| 500  | `INTERNAL_ERROR` | 服务端未知错误           |

## 前端接入流程建议

1. 调用 `POST /auth/register` 创建账号和小猫。
2. 调用 `POST /auth/login` 获取 `token`、`user`、`cat`、`room`。
3. 用 `room.id` 连接 `/ws/room?token=<token>&roomId=<room.id>`。
4. 收到 `room_state` 后渲染 `members` 中所有猫。
5. 用户移动猫时发送 `cat_move`。
6. 通过 `POST /rooms/:roomId/join` 或重新连接 WebSocket 进入其他房间。
