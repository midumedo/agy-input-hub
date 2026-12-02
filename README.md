# Input Hub (`agy-input-hub`)

Side-pane ASR dictation refiner, personal lexicon/confusion manager, and zero-pollution prompt workbench for **Antigravity (AGY)**.

---

## Features

- **Zero Main-Chat Pollution**: Runs as a native AGY Sidecar Web UI in the right-hand `aux_pane` (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`) — injects zero MCP tools, hooks, or system prompts into your main conversation KV cache.
- **Per-Window Conversation Lock**: Reads native `window.sidecar.conversationId` and live `workspaceUris` so multiple open AGY windows stay strictly locked to their own active conversations.
- **Multi-Strategy Parallel Refinement**: Turn messy voice dictation (ASR output) into clean, ready-to-send prompts using customizable strategies (`minimal-clean`, `clear-organize`, `agent-prompt`, `deep-articulate`, `exploratory-reframe`).
- **Context-Aware**: Safely reads your active conversation transcript (`transcript.jsonl` / SQLite session binding) with multi-window isolation and subagent filtering.
- **Personal Lexicon & Confusion Map**: Automatically tracks frequent technical terms, ASR homophone/near-sound corrections, and supports one-click trace distillation.
- **Multi-Protocol LLM Support**: Works with OpenAI Responses API, OpenAI Chat Completions, and native Gemini endpoints (plus backup key failover).

---

## Requirements

- **Node.js `>= 26`** (uses Node's built-in `node:sqlite`, zero native C++ build dependencies)
- **Antigravity (AGY)** desktop IDE or CLI
- Your own LLM API key (OpenAI-compatible or Gemini)

---

## Installation

Clone this repository directly into Antigravity's global plugins directory:

**macOS / Linux:**

```bash
git clone https://github.com/midumedo/agy-input-hub ~/.gemini/config/plugins/agy-input-hub
```

**Windows (PowerShell):**

```powershell
git clone https://github.com/midumedo/agy-input-hub "$env:USERPROFILE\.gemini\config\plugins\agy-input-hub"
```

After cloning, open the `+` menu in Antigravity's right side pane and select **Input Hub** (the plugin is discovered automatically without restarting).

---

## Setup & Privacy

1. Open the **Settings** tab in Input Hub.
2. Choose `apiFormat` (`openai-responses`, `openai-chat`, or `gemini-native`), enter your `baseUrl`, `apiKey`, and `model`, then save.
3. All configuration, SQLite refinement traces (`input_hub.db`), lexicon/confusion rules, strategies, and staged attachments are stored locally inside Antigravity's Sidecar data directory (`ANTIGRAVITY_EXECUTABLE_DATA_DIR`, mapped via `INPUT_HUB_CONFIG_PATH` / `INPUT_HUB_DATA_DIR`) and are never sent anywhere except your configured LLM endpoint.

### Optional Environment Overrides

You can override storage paths via environment variables if desired:

- `INPUT_HUB_CONFIG_PATH`: Custom path to `config.json`
- `INPUT_HUB_DATA_DIR`: Custom directory for SQLite DB, confusion map, lexicon, strategies, and attachments

---

## License

MIT — see [LICENSE](./LICENSE).
