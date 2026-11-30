# FixMyCity API Reference (for the ReactJS developer)

**Base URL:** `http://localhost:5000/api`  |  **Images:** `http://localhost:5000` + `image_url` (e.g. `http://localhost:5000/uploads/abc.png`)

## Conventions

Every response is JSON:

```json
{ "success": true,  "message": "Text", "data": { } }
{ "success": false, "message": "Validation failed", "errors": { "email": "Enter a valid email address" } }
```

- `errors` appears only on field validation failures (400).
- All MongoDB `_id` values are returned as `id` (string). Dates are ISO-8601 UTC strings.
- Status codes: 200/201 OK, 400 validation, 401 missing/invalid/expired token (redirect to login), 403 wrong role or not your data, 404 not found, 409 conflict / invalid workflow step.
- Pagination: list endpoints accept `page` (default 1) and `limit` (default 20, max 100) and return `{ items, total, page, limit, pages }`.
- Anywhere `<id>` appears you can use the complaint `id` or its code (`FMC-1001`).

## Authentication in React

Store `data.token` from login (e.g. localStorage) and send it on every protected request:

```js
fetch("http://localhost:5000/api/auth/me", {
  headers: { Authorization: `Bearer ${token}` }
});
// Axios: axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
```

Use `data.user.role` (`citizen` | `admin` | `worker`) from login to decide which screens to show.

## Uploading images (multipart/form-data)

Use `FormData`. Do NOT set `Content-Type` yourself; the browser adds the boundary.

```js
const form = new FormData();
form.append("title", "Big pothole");
form.append("description", "Huge pothole on main road");
form.append("category", "Road Damage/Potholes");
form.append("address", "MG Road, Bengaluru");
form.append("latitude", "12.9716");    // optional
form.append("longitude", "77.5946");   // optional
files.forEach(f => form.append("images", f));   // field name is always "images"
fetch("http://localhost:5000/api/complaints", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
```

Limits: max 3 images per request, jpg/jpeg/png/webp/gif, 5 MB each.

## Constants

- Statuses: `Pending, Verified, Assigned, In Progress, Resolution Pending, Resolved, Rejected`
- Priorities: `Low, Medium, High, Critical` (new complaints start at `Medium`)
- Categories: `Road Damage/Potholes, Garbage, Water Leakage, Streetlight, Drainage, Public Infrastructure, Other` (also from `GET /categories`)

## Complaint object (returned by most endpoints)

```json
{
  "id": "665f...", "complaint_id": "FMC-1001", "user_id": "665f...",
  "title": "Big pothole", "description": "...", "category": "Road Damage/Potholes",
  "location": { "address": "MG Road", "latitude": 12.97, "longitude": 77.59 },
  "image_urls": ["/uploads/abc.png"], "completion_image_urls": [],
  "department_id": null, "department_name": null,
  "assigned_worker_id": null, "assigned_worker": null,
  "priority": "Medium", "status": "Pending",
  "created_at": "...Z", "updated_at": "...Z", "resolved_at": null
}
```
`assigned_worker` = `{ id, name, phone }` once assigned. Admin and worker views also include `citizen` = `{ id, name, email, phone }`. Admin/worker detail endpoints add `history`.

---

## General (no token)

| Method | URL | Returns `data` |
|---|---|---|
| GET | `/health` | `{ database: "connected" }` |
| GET | `/departments` | `[ { id, department_name, description, is_active } ]` |
| GET | `/categories` | `{ categories: [...], priorities: [...], statuses: [...] }` |

## Auth

| Method | URL | Body | Returns `data` |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password (min 6), phone? }` | `{ token, user }` (citizen only) |
| POST | `/auth/login` | `{ email, password }` | `{ token, user }` |
| GET | `/auth/me` | | `user` (workers also get `department`) |

`user` = `{ id, name, email, phone, role, department_id, is_active, created_at }`

## Citizen (role: citizen unless noted)

| Method | URL | Notes |
|---|---|---|
| POST | `/complaints` | multipart: `title` (5+), `description` (10+), `category`, `address`, `latitude?`, `longitude?`, `images?`. Returns the new complaint (201). |
| GET | `/complaints/my?status=&page=&limit=` | Paginated own complaints |
| GET | `/complaints/<id>` | Citizen: own only. Worker: assigned only. Admin: any. |
| GET | `/complaints/<id>/history` | `{ complaint_id, current_status, history: [ { previous_status, new_status, remarks, image_url, updated_by_name, updated_by_role, updated_at } ] }` |
| POST | `/complaints/<id>/feedback` | JSON `{ rating: 1-5, comment? }`. Only own Resolved complaints, once. |
| GET | `/complaints/<id>/feedback` | `data` is the feedback or `null` (citizen or admin) |

Show Resolved/Rejected from `status`. The department is `department_name`, and the latest remark is the last item in `history`.

## Administrator (role: admin)

| Method | URL | Body / params |
|---|---|---|
| GET | `/admin/complaints` | Query: `status, category, priority, department (id), worker (id), search, page, limit` |
| GET | `/admin/complaints/<id>` | Complaint + `citizen` + `history` |
| PATCH | `/admin/complaints/<id>/verify` | `{ action: "verify" \| "reject", remarks }` (remarks required for reject). Needs status Pending (reject also allowed from Verified). |
| PATCH | `/admin/complaints/<id>/assign` | `{ department_id, worker_id, priority?, remarks? }`. Needs status Verified (or Assigned to reassign). Worker must belong to that department. |
| PATCH | `/admin/complaints/<id>/priority` | `{ priority }` (not allowed once Resolved/Rejected) |
| PATCH | `/admin/complaints/<id>/resolve` | `{ action: "approve" \| "rework", remarks }` (remarks required for rework). Needs status Resolution Pending. |
| GET | `/admin/workers?department=` | `[ { id, name, email, phone, department_id, department_name, is_active, open_tasks } ]` |
| POST | `/admin/workers` | `{ name, email, password, phone?, department_id }` -> 201 worker |
| GET | `/admin/departments` | Departments with `complaint_count` |
| GET | `/admin/dashboard` | see below |
| GET | `/admin/feedback` | `{ items, average_rating, count }` |

Dashboard `data`:
```json
{ "total_complaints": 0, "pending_complaints": 0, "in_progress_complaints": 0,
  "resolved_complaints": 0, "rejected_complaints": 0, "awaiting_final_verification": 0,
  "by_status": {}, "by_category": {}, "by_priority": {}, "by_department": {},
  "total_workers": 0, "total_citizens": 0 }
```

## Field worker (role: worker; accounts are created by an admin)

| Method | URL | Notes |
|---|---|---|
| GET | `/worker/tasks?status=&page=&limit=` | Only tasks assigned to this worker |
| GET | `/worker/tasks/<id>` | Task + `citizen` + `history` |
| PATCH | `/worker/tasks/<id>/status` | JSON or multipart: `status` = `"In Progress"` (start, from Assigned) or `"Resolution Pending"` (submit for admin check, from In Progress). `remarks` required for Resolution Pending. At least one completion image (`images`) required to submit. Any other status -> 403. |
| POST | `/worker/tasks/<id>/progress` | JSON or multipart: `remarks` (required), `images?`. Only while In Progress. Images are added to `completion_image_urls`. |

## Typical flow for testing

1. Admin logs in -> `POST /admin/workers` (create worker in a department).
2. Citizen registers -> `POST /complaints` (status Pending).
3. Admin `PATCH .../verify` -> `PATCH .../assign` (status Assigned).
4. Worker `PATCH .../status` In Progress -> `POST .../progress` -> `PATCH .../status` Resolution Pending (with image).
5. Admin `PATCH .../resolve` approve -> status Resolved; citizen may then `POST .../feedback`.
