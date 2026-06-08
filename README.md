# Holmes



<img width="1672" height="705" alt="Workflow" src="https://github.com/user-attachments/assets/c0b5eb57-d2b7-45e8-9dc3-4620e37271e4" />





[![Watch the video](https://youtu.be/A1fVweWJPYI)](https://youtu.be/A1fVweWJPYI)




Holmes is a VS Code / Cursor-compatible extension that reviews AI-assisted code changes against user stories, business requirements, technical requirements, and acceptance criteria. It identifies requirement mismatches, missing tests, documentation gaps, and recurring AI-generated coding errors.

> **AI review output requires human validation.** Holmes does not guarantee correctness, security, or production readiness.

## Features (MVP)

- **Sidebar review panel** — paste ticket ID, user story, acceptance criteria, and technical requirements
- **Review modes** — current file, selected code, or Git diff
- **Structured findings** — alignment score, covered/missing requirements, documentation gaps, suggested tests, AI error categories
- **Mock review mode** — demo without an API key
- **Live AI review** — OpenAI-compatible API via secure key storage or backend API
- **Express backend** — optional REST API with review history and ledger persistence
- **Jira-ready comments** — generate and copy formatted review comments (no auto-posting)
- **Markdown export** — save summaries to `docs/holmes-review-summaries/`
- **AI Error Ledger** — cumulative counts of recurring issue categories


## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- VS Code 1.85+ or Cursor
- Git (for diff review)

### Extension (Development)

```bash
cd extension
npm install
npm run compile
```

Press **F5** in VS Code (open the `extension/` folder) to launch the Extension Development Host.

### Backend (Optional)

```bash
cd backend
npm install
cp .env.example .env   # set OPENAI_API_KEY for live reviews
npm run dev            # http://localhost:3847
```

Verify: `curl http://localhost:3847/health`

Then in VS Code settings, set:

- `holmes.backendUrl` → `http://localhost:3847`

Reviews will route through the backend, which persists history to `backend/.holmes-data/`.

### Configure AI Review

**Option A — Extension direct (default)**

1. Command Palette → **Holmes: Configure API Key**
2. Settings: `holmes.apiBaseUrl`, `holmes.model`

**Option B — Backend API**

1. Start backend with `OPENAI_API_KEY` in `.env`
2. Set `holmes.backendUrl` in VS Code settings
3. Optionally set `holmes.backendApiKey` if `HOLMES_API_KEY` is configured on the server

Without an API key, Holmes returns realistic mock findings for demos.

## Demo Workflow

1. Open the Holmes sidebar (activity bar icon, or **Holmes: Open Panel**)
2. Paste sample requirements from [`docs/sample-requirements.md`](docs/sample-requirements.md)
3. Open any source file in your workspace
4. Click **Review Current File**
5. Review the alignment score, missing requirements, and suggested tests
6. Click **Generate Jira Comment** → **Copy to Clipboard**
7. Click **Export Markdown Summary** — file saved to `docs/holmes-review-summaries/`

## Commands

| Command | Description |
|---|---|
| `Holmes: Open Panel` | Focus the Holmes sidebar |
| `Holmes: Review Current File` | Review the active editor file |
| `Holmes: Review Selected Code` | Review the current selection |
| `Holmes: Review Git Diff` | Review unstaged/staged changes vs HEAD |
| `Holmes: Configure API Key` | Store API key in VS Code SecretStorage |
| `Holmes: Configure Jira` | Set Jira site URL, email, and API token |
| `Holmes: Import Jira Ticket` | Fetch ticket and populate requirements |

### Jira Ticket Import

1. Command Palette → **Holmes: Configure Jira**
   - Site URL: `https://yourorg.atlassian.net`
   - Atlassian email + [API token](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Enter a ticket key (e.g. `PROJ-123`) in the Holmes panel
3. Click **Import from Jira**

Holmes fetches the ticket summary, description, status, labels, and epic link. It parses acceptance criteria and technical requirements from:

- Optional custom fields (`holmes.jira.acceptanceCriteriaField`, `holmes.jira.technicalRequirementsField`)
- Description sections titled **Acceptance Criteria**, **AC**, **Technical Requirements**, or **Definition of Done**

If `holmes.backendUrl` is set and extension Jira is not configured, import is proxied through `GET /api/jira/:ticketKey` on the backend.

## API Endpoints (Backend)

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/api/review` | Submit code + requirements for review |
| `GET` | `/api/reviews` | Review history (JSON storage) |
| `GET` | `/api/ledger` | AI error ledger counts |
| `GET` | `/api/jira/:ticketKey` | Import Jira ticket (requires server Jira env vars) |

### Example review request

```bash
curl -X POST http://localhost:3847/api/review \
  -H "Content-Type: application/json" \
  -d '{
    "codeContent": "function login() { return jwt.sign({}); }",
    "fileName": "auth.ts",
    "language": "typescript",
    "userStory": "As a user I want secure sessions",
    "acceptanceCriteria": "Sessions expire after 30 minutes",
    "technicalRequirements": "Use JWT",
    "reviewType": "current-file",
    "ticketId": "PROJ-123"
  }'
```

## Project Structure

```
Holmes/
├── extension/              # VS Code extension
│   └── src/
│       ├── extension.ts
│       ├── services/       # review, git, export, storage, LLM, backend
│       ├── webview/
│       └── types/
├── backend/                # Express review API
│   └── src/
│       ├── server.ts
│       ├── routes/
│       ├── services/
│       ├── prompts/
│       └── schemas/
├── docs/
│   ├── sample-requirements.md
│   └── holmes-review-summaries/
└── README.md
```

## Docker (Backend)

```bash
cd backend
docker build -t holmes-backend .
docker run -p 3847:3847 -e OPENAI_API_KEY=sk-... -v holmes-data:/data holmes-backend
```

## Status Rules

| Alignment Score | Recommended Status |
|---|---|
| &lt; 70% | Needs Revision |
| 70–89% | Needs Human Review |
| ≥ 90% | Likely Ready for Review |

High-severity security issues override the score and always recommend **Needs Revision**.

## Safety

- Never automatically modifies source code
- Never automatically posts to Jira
- AI review only runs when you click a Review button
- API keys stored in VS Code SecretStorage (extension) or server env (backend)

## License

MIT (add license file as needed for portfolio use)
