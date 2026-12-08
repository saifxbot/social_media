# API Quick Reference

## Base URLs

- **Development**: `http://localhost:3000/api`
- **Production**: `https://api.amanah.app`

---

## Authentication

### Login (Session)

```bash
POST /auth/register
{
  "email": "user@example.com",
  "password": "password123",
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "01/15/2000"
}
```

### Bearer Token

```bash
Authorization: Bearer YOUR_JWT_TOKEN
```

---

## Core Endpoints

### Users

| Method | Endpoint                                   | Auth     | Purpose              |
| ------ | ------------------------------------------ | -------- | -------------------- |
| GET    | `/users`                                   | Optional | Get all users        |
| GET    | `/users/[userId]`                          | Optional | Get user details     |
| POST   | `/users/[userId]/profile-photo`            | Required | Upload profile photo |
| POST   | `/users/[userId]/following/[targetUserId]` | Required | Follow user          |
| DELETE | `/users/[userId]/following/[targetUserId]` | Required | Unfollow user        |

### Posts

| Method | Endpoint                   | Auth     | Purpose              |
| ------ | -------------------------- | -------- | -------------------- |
| GET    | `/posts`                   | Optional | Get all posts        |
| GET    | `/posts/[postId]`          | Optional | Get post details     |
| POST   | `/posts`                   | Required | Create post          |
| PATCH  | `/posts/[postId]`          | Required | Update post          |
| DELETE | `/posts/[postId]`          | Required | Delete post          |
| POST   | `/posts/[postId]/like`     | Required | Like post            |
| DELETE | `/posts/[postId]/like`     | Required | Unlike post          |
| GET    | `/posts/[postId]/comments` | Optional | Get comments         |
| POST   | `/posts/[postId]/comments` | Required | Add comment          |
| GET    | `/posts/hashtag/[hashtag]` | Optional | Get posts by hashtag |

### Videos

| Method | Endpoint                  | Auth     | Purpose             |
| ------ | ------------------------- | -------- | ------------------- |
| GET    | `/videos`                 | Optional | Get all videos      |
| GET    | `/videos/[id]`            | Optional | Get video details   |
| POST   | `/videos/upload`          | Required | Upload video        |
| PATCH  | `/videos/[id]`            | Required | Update video        |
| DELETE | `/videos/[id]`            | Required | Delete video        |
| POST   | `/videos/[id]/view`       | Optional | Record view         |
| POST   | `/videos/[id]/like`       | Required | Like video          |
| GET    | `/videos/[id]/comments`   | Optional | Get comments        |
| POST   | `/videos/[id]/comments`   | Required | Add comment         |
| GET    | `/videos/recommendations` | Optional | Get recommendations |

### Channels

| Method | Endpoint                       | Auth     | Purpose                      |
| ------ | ------------------------------ | -------- | ---------------------------- |
| GET    | `/channels`                    | Optional | Get all channels             |
| GET    | `/channels/[handle]`           | Optional | Get channel details          |
| GET    | `/channels/me`                 | Required | Get my channel               |
| POST   | `/channels/request`            | Required | Request channel              |
| POST   | `/channels/create`             | Optional | Request channel (guest form) |
| PATCH  | `/channels/update`             | Required | Update channel               |
| POST   | `/channels/[handle]/subscribe` | Required | Subscribe                    |
| GET    | `/channels/[handle]/videos`    | Optional | Get channel videos           |

### Comments

| Method | Endpoint                        | Auth     | Purpose          |
| ------ | ------------------------------- | -------- | ---------------- |
| GET    | `/comments/[commentId]`         | Optional | Get comment      |
| PATCH  | `/comments/[commentId]`         | Required | Update comment   |
| DELETE | `/comments/[commentId]`         | Required | Delete comment   |
| POST   | `/comments/[commentId]/replies` | Required | Reply to comment |
| POST   | `/comments/[commentId]/like`    | Required | Like comment     |

### Analytics

| Method | Endpoint                              | Auth     | Purpose       |
| ------ | ------------------------------------- | -------- | ------------- |
| GET    | `/analytics/channel/me/overview`      | Required | Channel stats |
| GET    | `/analytics/video/[videoId]/overview` | Required | Video stats   |
| POST   | `/analytics/track/feature`            | Required | Track feature |
| POST   | `/analytics/track/session`            | Optional | Track session |

### Admin

| Method | Endpoint                                 | Auth     | Purpose              |
| ------ | ---------------------------------------- | -------- | -------------------- |
| GET    | `/admin/moderation/users`                | Required | Get users (admin)    |
| GET    | `/admin/moderation/users/[id]`           | Required | User details (admin) |
| PATCH  | `/admin/moderation/users/[id]/WARNED`    | Required | Warn user            |
| PATCH  | `/admin/moderation/users/[id]/SUSPENDED` | Required | Suspend user         |
| PATCH  | `/admin/moderation/users/[id]/BANNED`    | Required | Ban user             |
| DELETE | `/admin/moderation/users/[id]/unban`     | Required | Unban user           |
| POST   | `/report`                                | Required | Report content       |

---

## Common Request/Response Patterns

### Pagination Query

```bash
GET /posts?page=1&limit=20&sort=latest
```

### Create Request

```bash
POST /posts
Content-Type: application/json
Authorization: Bearer TOKEN

{
  "content": "Post content",
  "hashtags": ["tag1", "tag2"],
  "visibility": "public"
}
```

### Update Request

```bash
PATCH /posts/[postId]
Content-Type: application/json
Authorization: Bearer TOKEN

{
  "content": "Updated content"
}
```

### Successful Response (200)

```json
{
  "id": "resource_id",
  "data": {...},
  "message": "Success"
}
```

### Created Response (201)

```json
{
  "id": "new_resource_id",
  "data": {...},
  "message": "Resource created"
}
```

### Error Response

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": [...],
  "timestamp": "2026-02-24T..."
}
```

---

## Status Codes

| Code | Meaning           | Example           |
| ---- | ----------------- | ----------------- |
| 200  | OK                | Request succeeded |
| 201  | Created           | Resource created  |
| 204  | No Content        | Successful delete |
| 400  | Bad Request       | Invalid data      |
| 401  | Unauthorized      | Auth required     |
| 403  | Forbidden         | No permission     |
| 404  | Not Found         | Resource missing  |
| 409  | Conflict          | Duplicate email   |
| 429  | Too Many Requests | Rate limit        |
| 500  | Server Error      | Internal error    |

---

## Error Codes

| Code                | Meaning               |
| ------------------- | --------------------- |
| `INVALID_INPUT`     | Validation failed     |
| `AUTH_REQUIRED`     | Authentication needed |
| `PERMISSION_DENIED` | No access             |
| `NOT_FOUND`         | Resource missing      |
| `DUPLICATE`         | Email/handle exists   |
| `RATE_LIMIT`        | Too many requests     |
| `INVALID_TOKEN`     | Bad/expired token     |
| `EXPIRED_LINK`      | Reset link expired    |

---

## Common Curl Examples

### Create Post

```bash
curl -X POST http://localhost:3000/api/posts \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Hello world!",
    "hashtags": ["hello", "world"]
  }'
```

### Get Posts with Pagination

```bash
curl "http://localhost:3000/api/posts?page=1&limit=20&sort=latest"
```

### Like a Post

```bash
curl -X POST http://localhost:3000/api/posts/POST_ID/like \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Upload Video

```bash
curl -X POST http://localhost:3000/api/videos/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@video.mp4" \
  -F "title=My Video" \
  -F "description=Video description"
```

### Get Video Analytics

```bash
curl "http://localhost:3000/api/analytics/video/VIDEO_ID/overview?period=month" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## Rate Limiting

### Headers in Response

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1708881600
```

### Limits

- **Unauthenticated**: 100 req/min
- **Authenticated**: 200 req/min
- **Admin**: 500 req/min

Wait for `X-RateLimit-Reset` epoch time before retry.

---

## Useful Links

- Full Documentation: [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- GitHub: https://github.com/amanah
- Issues: https://github.com/amanah/api/issues
- Support: api-support@amanah.app

---

## Tips

1. **Use pagination** for large result sets
2. **Cache responses** where possible
3. **Handle errors gracefully** with retry logic
4. **Test in development** before production
5. **Check rate limit headers** to avoid hitting limits
6. **Use webhooks** for real-time updates instead of polling
7. **Always validate timestamps** (they're in ISO 8601 format)

---

_Quick Reference - Last Updated: February 24, 2026_
