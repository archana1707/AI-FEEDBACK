# AI Feedback Analyzer

## 1. Project Introduction

**AI Feedback Analyzer** is a full-stack SaaS web application built to collect, organize, and analyze customer feedback at scale. By integrating a Large Language Model (LLM) with MongoDB persistence and Redis caching, the platform automatically classifies feedback sentiment, extracts key customer issues, summarizes feedback trends, and generates actionable product-level insights.

---

## 2. Problem Statement

Growing product teams receive customer reviews, support messages, and survey responses across multiple products and categories. Manually reading and categorizing large volumes of unstructured text is slow, inconsistent, and makes it difficult to spot recurring product defects early. Teams need an automated system that turns raw customer feedback into structured sentiment metrics, recurring issue reports, and prioritized product improvements.

---

## 3. Project Objectives

- Centralize customer feedback management with product and category associations.
- Automate sentiment classification (`Positive`, `Negative`, `Neutral`), confidence scoring, key issue extraction, and concise summarization using an LLM API.
- Handle AI service outages gracefully without losing customer feedback, supporting manual retry.
- Aggregate real-time analytics (totals, averages, sentiment distribution, daily trends, product/category breakdowns) directly from MongoDB.
- Optimize analytics read performance using Redis caching with automatic cache invalidation.
- Provide an intuitive, responsive SaaS dashboard for product and customer experience teams.

---

## 4. Features

- **Authentication:** JWT-based user registration, login, logout, password hashing with `bcryptjs`, and protected frontend/backend routes.
- **Analytics Dashboard:** Summary cards, Sentiment Distribution (Pie Chart), Feedback Trends (Line Chart), Product-wise Feedback (Bar Chart), Category-wise Feedback (Bar Chart), Recent Feedback table, Most Reported Issues, and AI-Generated Executive Summary.
- **Feedback Management:** Full CRUD, search, filtering by product, category, sentiment, and date range, pagination, detail view, and Retry AI Analysis for failed analyses.
- **Product Management:** Full CRUD for products, search, category filtering, and live feedback counts/ratings per product.
- **AI Insights:** Dynamic analysis of stored MongoDB feedback covering overall sentiment summary, recurring issue clustering, positive feedback highlights, and product-wise strengths, weaknesses, and improvement suggestions.
- **Redis Caching:** 5-minute TTL caching for dashboard analytics with automatic invalidation on feedback/product mutations and graceful fallback when Redis is unavailable.

---

## 5. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React.js, Vite, JavaScript, Tailwind CSS, React Router, Axios, Recharts, Lucide React |
| **Backend** | Node.js, Express.js, REST API, express-validator |
| **Database** | MongoDB, Mongoose |
| **Caching** | Redis (`ioredis`) |
| **AI Integration** | LLM API (Google Gemini or OpenAI-compatible JSON API) |
| **Testing** | Jest, Supertest, `mongodb-memory-server` |
| **CI/CD** | GitHub Actions |
| **Deployment** | Vercel (Frontend), Render (Backend), MongoDB Atlas (Database), Redis Cloud (Cache) |

---

## 6. System Architecture Diagram

```mermaid
flowchart LR
    U[User Browser] --> FE[React + Vite + Tailwind UI]
    FE -->|Axios + JWT| API[Express.js REST API]
    API -->|Auth / CRUD / Aggregation| DB[(MongoDB Atlas)]
    API -->|Dashboard Cache 5m TTL| REDIS[(Redis Cloud)]
    API -->|Sentiment & Insights Prompt| LLM[LLM API Service]
```

---

## 7. Database Schema Diagram (ER Diagram)

```mermaid
erDiagram
    USER {
        ObjectId _id PK
        String name
        String email UK
        String password
        Date createdAt
    }

    PRODUCT {
        ObjectId _id PK
        String name
        String description
        String category
        Date createdAt
        Date updatedAt
    }

    FEEDBACK {
        ObjectId _id PK
        String customerName
        ObjectId productId FK
        String category
        String feedbackText
        Number rating
        String sentiment
        Number confidence
        String keyIssue
        String summary
        String analysisStatus
        String analysisError
        Date createdAt
        Date updatedAt
    }

    PRODUCT ||--o{ FEEDBACK : "has many"
```

---

## 8. API Flow Diagram

```mermaid
sequenceDiagram
    participant C as React Client
    participant S as Express API
    participant R as Redis Cache
    participant M as MongoDB
    participant A as LLM Service

    C->>S: POST /api/feedback (JWT + payload)
    S->>M: Save feedback (analysisStatus: Pending)
    S->>A: Send feedback text for classification
    alt AI succeeds & passes validation
        A-->>S: { sentiment, confidence, keyIssue, summary }
        S->>M: Update feedback (analysisStatus: Completed)
    else AI unavailable or invalid JSON
        A-->>S: Error / Timeout
        S->>M: Update feedback (analysisStatus: Failed)
    end
    S->>R: DEL dashboard:* (Invalidate cache)
    S-->>C: 201 Created (feedback + status)

    C->>S: GET /api/dashboard/stats
    S->>R: GET dashboard:stats
    alt Cache Hit
        R-->>S: Cached JSON
        S-->>C: 200 OK (cached: true)
    else Cache Miss
        R-->>S: null
        S->>M: Run aggregation pipelines
        M-->>S: Fresh analytics
        S->>R: SET dashboard:stats EX 300
        S-->>C: 200 OK (cached: false)
    end
```

---

## 9. Database Collections Explanation

- **`users`**: Stores registered platform users (`name`, unique `email`, bcrypt-hashed `password`, `createdAt`).
- **`products`**: Stores tracked products (`name`, `description`, `category`, `createdAt`, `updatedAt`) with indexes on `name`, `category`, and `createdAt`.
- **`feedbacks`**: Stores customer feedback (`customerName`, `productId` referencing `Product`, `category`, `feedbackText`, `rating` 1–5) along with AI enrichment fields (`sentiment`, `confidence`, `keyIssue`, `summary`, `analysisStatus`, `analysisError`, `createdAt`, `updatedAt`). Indexed on `productId`, `category`, `sentiment`, `analysisStatus`, and `createdAt`.

---

## 10. API Documentation

All protected endpoints require the `Authorization: Bearer <token>` header.

### Health
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Check API, MongoDB, Redis, and AI configuration status | Public |

### Authentication
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Register a new user (`name`, `email`, `password`) | Public |
| `POST` | `/api/auth/login` | Authenticate user and return JWT (`email`, `password`) | Public |
| `GET` | `/api/auth/me` | Get authenticated user profile | Protected |

### Products
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/products` | Create a new product | Protected |
| `GET` | `/api/products` | List products (`?search=&category=&page=&limit=`) | Protected |
| `GET` | `/api/products/:id` | Get a single product by ID | Protected |
| `PUT` | `/api/products/:id` | Update a product | Protected |
| `DELETE` | `/api/products/:id` | Delete a product and its feedback | Protected |

### Feedback
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `POST` | `/api/feedback` | Create feedback and trigger AI sentiment analysis | Protected |
| `GET` | `/api/feedback` | List feedback with filters (`?search=&productId=&category=&sentiment=&startDate=&endDate=&page=&limit=`) | Protected |
| `GET` | `/api/feedback/:id` | Get single feedback details | Protected |
| `PUT` | `/api/feedback/:id` | Update feedback (re-analyzes if text changed) | Protected |
| `DELETE` | `/api/feedback/:id` | Delete feedback | Protected |
| `POST` | `/api/feedback/:id/analyze` | Retry AI sentiment analysis for an entry | Protected |

### Dashboard
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/stats` | Summary cards, product/category breakdowns, recent feedback, top issues, AI summary | Protected |
| `GET` | `/api/dashboard/trends` | Daily feedback volume & sentiment trends (`?days=30`) | Protected |
| `GET` | `/api/dashboard/sentiment` | Sentiment distribution counts and percentages | Protected |

### AI Insights
| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/ai/insights` | Overall sentiment summary, recurring issues, positive highlights, product summaries | Protected |
| `GET` | `/api/ai/product/:id/summary` | AI summary, strengths, weaknesses, and suggestions for a product | Protected |

---

## 11. AI Integration Explanation

The AI integration is isolated in `backend/src/services/aiService.js` and `backend/src/services/insightsService.js`:
1. **API Key Protection:** `LLM_API_KEY` is read strictly on the backend and never sent to the frontend.
2. **Structured JSON Classification:** When feedback is submitted, `analyzeFeedback` sends the feedback text, product name, category, and rating to the configured LLM (`gemini` or `openai`) requesting strict JSON output:
   ```json
   {
     "sentiment": "Negative",
     "confidence": 0.92,
     "keyIssue": "Battery drains quickly",
     "summary": "Customer reports poor battery performance"
   }
   ```
3. **Response Validation:** `validateAnalysisPayload` enforces valid `sentiment` (`Positive`, `Negative`, `Neutral`), `confidence` in `[0, 1]`, and non-empty `keyIssue` and `summary`.
4. **Resilient Fallback:** If the LLM service is unreachable, times out (15s), or returns invalid JSON, the original feedback remains safely stored in MongoDB with `analysisStatus: "Failed"` and an error reason, allowing users to click **Retry AI Analysis** (`POST /api/feedback/:id/analyze`).
5. **Dynamic Insights:** `GET /api/ai/insights` and `GET /api/ai/product/:id/summary` query actual MongoDB documents to cluster recurring issues, highlight positive features, and generate improvement recommendations.

---

## 12. Redis Caching Strategy

Dashboard analytics aggregations can become expensive as feedback volume grows. The caching layer (`backend/src/services/cacheService.js`) implements a **Cache-Aside (Lazy Loading)** pattern:
- **Cached Keys:** `dashboard:stats`, `dashboard:sentiment`, and `dashboard:trends:<days>`.
- **TTL:** `300` seconds (5 minutes), configurable via `REDIS_TTL_SECONDS`.
- **Cache Hit:** Returns cached JSON immediately with `cached: true`.
- **Cache Miss / Expiration:** Queries MongoDB aggregation pipelines, stores the result in Redis with `EX 300`, and returns fresh data.
- **Invalidation:** Any create, update, delete, or re-analysis mutation on feedback or products calls `invalidateDashboardCache()`, using non-blocking `SCAN` (`dashboard:*`) plus predefined dashboard keys to delete only dashboard cache entries without touching unrelated Redis keys.
- **Stale Write Prevention:** A monotonic cache-version guard tracks invalidations occurring while MongoDB aggregations are in flight, preventing stale reads from overwriting Redis.
- **Graceful Degradation:** If Redis is not configured or disconnects, `isRedisReady()` returns `false` and the backend seamlessly queries MongoDB without throwing errors.

---

## 13. Project Folder Structure

```text
AI-feedback/
├── .github/
│   └── workflows/
│       └── ci.yml
├── backend/
│   ├── src/
│   │   ├── config/          # Environment, MongoDB, and Redis clients
│   │   ├── controllers/     # Request handlers
│   │   ├── middleware/      # Auth guard, validation, centralized error handling
│   │   ├── models/          # Mongoose schemas (User, Product, Feedback)
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # AI service, Redis cache service, dashboard & insights logic
│   │   ├── utils/           # ApiError, response formatter, asyncHandler
│   │   ├── validators/      # express-validator rules
│   │   ├── app.js           # Express app configuration
│   │   └── server.js        # Server entry point
│   ├── tests/               # Jest & Supertest integration tests
│   ├── .env.example
│   ├── jest.config.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios client and endpoint modules
│   │   ├── components/      # Reusable layout, chart, modal, and UI components
│   │   ├── context/         # AuthContext and ToastContext
│   │   ├── pages/           # Dashboard, Feedback, Products, AI Insights, Settings, Auth
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vercel.json
│   └── vite.config.js
├── render.yaml
└── README.md
```

---

## 14. Installation Instructions

### Prerequisites
- Node.js 18+ (recommended Node 20+)
- MongoDB Atlas or local MongoDB instance
- Redis Cloud or local Redis instance (optional; app falls back gracefully if unavailable)
- An LLM API key (Google Gemini or OpenAI)

### Setup
1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd AI-feedback
   ```
2. Install backend dependencies and configure environment:
   ```bash
   cd backend
   npm install
   cp .env.example .env
   ```
   Update `backend/.env` with your MongoDB URI, JWT secret, Redis URL, and LLM API key.
3. Install frontend dependencies and configure environment:
   ```bash
   cd ../frontend
   npm install
   cp .env.example .env
   ```
4. Run both servers in development:
   ```bash
   # Terminal 1 (Backend)
   cd backend
   npm run dev

   # Terminal 2 (Frontend)
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173`.

---

## 15. Environment Variable Names

### Backend (`backend/.env`)
- `PORT`
- `NODE_ENV`
- `FRONTEND_URL`
- `MONGODB_URI`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `REDIS_URL`
- `REDIS_TTL_SECONDS`
- `LLM_PROVIDER` (`gemini` or `openai`)
- `LLM_API_KEY`
- `LLM_MODEL`
- `LLM_BASE_URL` (optional, for OpenAI-compatible endpoints)

### Frontend (`frontend/.env`)
- `VITE_API_BASE_URL` (e.g., `http://localhost:5000/api` or `https://your-backend.onrender.com/api`)

---

## 16. How to Run Tests

Backend tests use **Jest**, **Supertest**, and **mongodb-memory-server**, with LLM and Redis mocked so no external API keys or services are required:

```bash
cd backend
npm test
```

Test coverage includes:
- Authentication (`register`, duplicate email, `login`, invalid login, unauthorized route access)
- Products CRUD and filtering
- Feedback CRUD, input validation, product/category filtering
- AI sentiment classification, AI failure handling, invalid AI payload rejection, retry analysis, and MongoDB-backed AI insights
- Dashboard statistics, Redis cache hit/miss behavior, and cache invalidation on feedback mutations

---

## 17. GitHub Actions CI/CD Explanation

The workflow in `.github/workflows/ci.yml` runs automatically on every `push` and `pull_request` to `main`/`master`:
1. **`ci` job:** Checks out code, sets up Node.js 20, installs frontend and backend dependencies, runs backend Jest tests (`npm test`), and builds the React frontend (`npm run build`).
2. **`deploy` job:** Depends on `ci` (`needs: ci`) and runs only on `push` to `main`/`master`. When the required GitHub Secrets (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `RENDER_DEPLOY_HOOK_URL`) are configured, it deploys the frontend to Vercel and triggers the Render backend deploy hook.

---

## 18. Vercel Deployment Instructions (Frontend)

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com/), click **Add New Project** and import your GitHub repository.
3. Set **Root Directory** to `frontend`.
4. Set **Framework Preset** to `Vite` (Build Command: `npm run build`, Output Directory: `dist`).
5. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-render-backend-service>.onrender.com/api`
6. Deploy. `frontend/vercel.json` handles SPA client-side routing rewrites automatically.

---

## 19. Render Deployment Instructions (Backend)

1. Create a MongoDB Atlas cluster and copy the connection string (`MONGODB_URI`).
2. Create a Redis Cloud database and copy the Redis connection URL (`REDIS_URL`).
3. In [Render](https://render.com/), create a new **Web Service** (or use the included `render.yaml` Blueprint):
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Add Environment Variables:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your-mongodb-atlas-uri>`
   - `REDIS_URL=<your-redis-cloud-url>`
   - `REDIS_TTL_SECONDS=300`
   - `JWT_SECRET=<strong-random-secret>`
   - `FRONTEND_URL=<your-vercel-frontend-url>`
   - `LLM_PROVIDER=gemini` (or `openai`)
   - `LLM_API_KEY=<your-llm-api-key>`
   - `LLM_MODEL=gemini-2.0-flash`
5. Deploy and verify `https://<your-render-backend>.onrender.com/api/health`.

---

## 20. Live Frontend URL

- *Not yet deployed — deploy the `frontend/` directory to Vercel following Section 18 and update this link after verification.*

---

## 21. Live Backend URL

- *Not yet deployed — deploy the `backend/` directory to Render following Section 19 and update this link after verification.*

