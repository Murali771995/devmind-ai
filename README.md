---
title: DevMind AI
emoji: 🧭
colorFrom: green
colorTo: blue
sdk: docker
app_port: 8181
---

# DevMind AI

**A Java engineering workspace for diagnosing logs, reviewing code, drafting tests and questioning runbooks.** Run the full toolkit locally or share a guided portfolio demo without accepting visitor code or documents.

[Try it with Docker](#launch-the-guided-demo) · [Local setup](#run-the-local-workspace) · [Architecture](#architecture) · [Deploy](#deploy-to-hugging-face-spaces) · [Tests](#verification)

![DevMind AI portfolio and four interactive tools](docs/screenshots/portfolio.png)

## A two-minute tour

1. **Log analyser:** classify a HikariCP timeout. Inspect the matching words, then compare database availability with connection-pool exhaustion.
2. **Java review:** see why averaging `[1, 2]` with integer division returns `1.0`.
3. **Test generator:** draft JUnit Jupiter tests using Mockito. Check that invalid quantities never reach the inventory lookup. DevMind does not execute submitted or generated code.
4. **Document Q&A:** ask about getting money back and compare the response with the refund policy. In local mode, try the same process with a redacted text PDF.

![Classifier evidence and a labelled sample explanation when live AI is unavailable](docs/screenshots/analysis.png)

## Choose a profile

| Capability | `local` · Gradle default | `cloud` · Docker default |
|---|---|---|
| Input | Editable examples, pasted text, text PDFs | Fixed synthetic examples only |
| Classifier | In-process Java model | Same model on the sample log |
| Generation | Spring AI → Ollama, streaming | Optional Groq request, one complete response |
| Document answers | MiniLM retrieval and numbered excerpts | Short built-in policy supplied directly to the model |
| No model available | Classifier still works | Explicitly labelled, prewritten examples |

## Launch the guided demo

From the repository root, with Docker running:

```sh
docker build -t devmind:cloud .
docker run --rm --read-only --tmpfs /tmp -p 127.0.0.1:18181:8181 devmind:cloud
```

Open [localhost:18181](http://127.0.0.1:18181). No API key, Ollama installation or GPU is needed for the sample path. The multi-stage Dockerfile builds React and Java from source, runs tests and copies the distribution into a non-root Java 21 runtime.

## Run the local workspace

Install JDK 21, Node.js 22 with npm and [Ollama](https://ollama.com/). Start Ollama on its default loopback port, then run:

```sh
ollama pull qwen2.5:14b
ollama pull all-minilm:22m
./gradlew run
```

Open [localhost:8181](http://127.0.0.1:8181). Use `gradlew.bat` on Windows. The initial downloads include roughly 9 GB for Qwen and 45 MB for MiniLM. Gradle installs locked npm dependencies, type-checks TypeScript and bundles React. The local application binds to loopback. Keep this profile private.

## Architecture

```mermaid
flowchart LR
    UI[React 19 + TypeScript] --> Mode{Spring Boot profile}
    Mode -->|local| Local[Editable workspace]
    Mode -->|cloud| Public[Body-free demo selection]
    Local --> Classifier[Java Naive Bayes]
    Public --> Classifier
    Local --> AI[Spring AI]
    AI --> Qwen[Ollama Qwen2.5]
    Public --> Gate{Key and budget?}
    Gate -->|yes| API[Groq: fixed samples only]
    Gate -->|no| Sample[Labelled sample answer]
    API -->|Unavailable or incomplete| Sample
```

### Local document retrieval

```mermaid
flowchart LR
    PDF[Selectable PDF] --> Box[PDFBox]
    Box --> Text[Editable text]
    Text --> Chunks[Overlapping passages]
    Chunks --> Embed[MiniLM embeddings]
    Question[Question] --> Embed
    Embed --> Rank[Cosine similarity]
    Rank -->|Top 3 above cutoff| Answer[Qwen + source excerpts]
    Rank -->|No match| Abstain[Ask another question]
```

Blank lines delimit paragraphs. Long paragraphs are split into passages of up to 600 characters with 60 characters of overlap. Each query embeds at most 100 passages. The 0.32 similarity threshold is a heuristic. Check the displayed excerpts: paragraph numbers refer to extracted text, not PDF pages.

### Data handling

- Local PDF intake accepts one extraction at a time: up to 2 MiB, 20 pages and 30,000 extracted characters. Encrypted and image-only documents are unsupported. The app does not save files, text or vectors to a document store. Uploaded parts are configured to stay in memory. API responses use `no-store`.
- Local drafts and results remain in browser memory when switching tools. Use **Clear** or reload to discard them. Use synthetic or redacted data; separately managed runtime and hosting logs are outside the app's control.
- Public mode disables multipart processing and the local tool controllers. Public inference uses the server's [sample catalogue](src/main/resources/examples.json), never user-provided prompts. The provider receives the selected synthetic sample and task only when enabled. No model key is served to the browser.

### Classifier evaluation

[Classifier.java](src/main/java/devmind/Classifier.java) trains at startup on [36 synthetic examples](src/main/resources/training.tsv). It uses distinct terms, equal priors and additive smoothing of 0.25 across database, memory, network, configuration, dependencies and runtime categories. Weak or ambiguous signals return `Unclear`. The [synthetic holdout](src/test/java/devmind/ClassifierTest.java) matched 18/18 examples. These share vocabulary with training data and do not measure production accuracy.

## Deploy to Hugging Face Spaces

**Static SDK (free portfolio):** `npm ci --ignore-scripts` then `npm run build:static` creates `build/space/`. Upload its contents at the root of the [Static Space](https://huggingface.co/spaces/Murali771995/devmind-ai), including its generated static README instead of the Docker README. The classifier uses the shared training TSV in the browser. Review, tests and document Q&A show explicitly labelled sample answers. No API or keys are required at runtime.

For automatic updates, configure `HUGGING` as a GitHub Actions repository secret with write access limited to this Space. The publish step maps it to `HF_TOKEN` for the Hugging Face CLI. Run **DevMind CI** on `main`. After verification the workflow publishes the static bundle on manual runs and pushes to main. Never put the token in frontend code or Space variables.

### Optional Docker Space (requires compute)

1. Create a [Docker Space](https://huggingface.co/docs/hub/spaces-sdks-docker) and choose hardware within your allowance. Check current hosting and provider pricing before enabling paid features.
2. Publish the reviewed project files at the Space root, including this README, `Dockerfile`, `.dockerignore`, Gradle build files, npm manifests, `tsconfig.json`, `ui/`, `src/` and `docs/screenshots/`. The README metadata sets port `8181`. Exclude local settings, build outputs and private files.
3. Leave `SPRING_PROFILES_ACTIVE=cloud`. Verify the labelled examples before enabling inference. No credentials are needed for this step.
4. Optional: in **Space Settings → Variables and secrets**, add `GROQ_API_KEY` as a **secret**, not a variable. Use a dedicated, limited provider project. Never put a key in source, Docker build arguments, frontend variables, screenshots or workflow logs. Remove the secret to return to sample-only mode.
5. Confirm the selected [Groq model](https://console.groq.com/docs/models) is available to your account. Restart and select **Java review**. A successful live result says **Generated by Groq**. A labelled sample is not evidence of a successful live call.

| Runtime setting | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` | absent | Server-only runtime secret for optional inference |
| `DEVMIND_MODEL` | `llama-3.3-70b-versatile` | Groq chat model ID |
| `DEVMIND_MINUTELIMIT` | `6` | Provider attempts per UTC minute |
| `DEVMIND_DAILYLIMIT` | `100` | Provider attempts per UTC day |

Cloud mode allows 60 POSTs per minute across all visitors per process, then returns HTTP 429. The smaller AI limits count attempts, including failed calls. Setting either AI limit to zero disables live calls. Missing keys, exhausted budgets, provider errors and incomplete generations use prewritten answers. Each live call requests at most 1,000 completion tokens with a 25-second timeout.

**Budget scope:** counters are in memory, reset on restart and are independent per replica. They are not a billing guarantee. Use provider-side spending controls where available or leave the key unset for a demo with no inference charges.

## Verification

```sh
./gradlew test installDist
# Against the no-key Docker demo running on port 18181:
node tests/smoke.mjs http://127.0.0.1:18181
uv run --no-project --with playwright tests/cloud.py
# Against the local workspace and Ollama running on port 8181:
uv run --no-project --with playwright tests/browser.py
```

Browser checks require Chrome and `uv`. The cloud check regenerates both screenshots. The local check exercises streaming, cancellation, semantic search and synthetic PDF intake. Unit tests mock provider calls; no external AI credential is required in CI. [GitHub Actions](.github/workflows/ci.yml) builds the cloud image and runs its smoke check on pull requests, pushes to `main` and manual runs. Only static assets are published.
