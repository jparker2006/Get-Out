# Get Out

Multi-agent escape room prototype. A designer crew generates a puzzle, three player agents attempt to solve it, and the run streams to a browser over SSE.

## Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Set `ANTHROPIC_API_KEY` before starting real agent runs. The default model is `claude-sonnet-4-6`.

For a deterministic smoke run without model calls, submit `"model": "fixture"` in the run config.

## Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Tests

```bash
cd backend
pytest
```

The focused backend tests cover fixture validation, the canonical solve path, referee rejection behavior, and DM leak prevention.
