import { createRequire as __ihCreateRequire } from 'node:module'; const require = __ihCreateRequire(import.meta.url);

// surfaces/agy/sidecar-server.mjs
import fs10 from "node:fs";
import http from "node:http";
import path10 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// surfaces/agy/tool-handlers.mjs
import { spawnSync } from "node:child_process";
import fs9 from "node:fs";
import path9 from "node:path";

// core/paths.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
function pickDefaultRoot(winPath, unixRelativeSegments) {
  if (process.platform === "win32" && fs.existsSync("D:\\")) {
    return winPath;
  }
  return path.join(os.homedir(), ...unixRelativeSegments);
}
var DEFAULT_CONFIG_PATH = pickDefaultRoot("D:\\.config\\input-hub\\config.json", [
  ".config",
  "input-hub",
  "config.json"
]);
var DEFAULT_DATA_DIR = pickDefaultRoot("D:\\.data\\input-hub", [".local", "share", "input-hub"]);
function resolveConfigPath(override) {
  if (typeof override === "string" && override.trim()) {
    return path.resolve(override.trim());
  }
  const envPath = process.env.INPUT_HUB_CONFIG_PATH;
  if (typeof envPath === "string" && envPath.trim()) {
    return path.resolve(envPath.trim());
  }
  return DEFAULT_CONFIG_PATH;
}
function resolveDataDir(override, config = null) {
  if (typeof override === "string" && override.trim()) {
    return path.resolve(override.trim());
  }
  const envDir = process.env.INPUT_HUB_DATA_DIR;
  if (typeof envDir === "string" && envDir.trim()) {
    return path.resolve(envDir.trim());
  }
  if (config && typeof config.dataDir === "string" && config.dataDir.trim()) {
    return path.resolve(config.dataDir.trim());
  }
  return DEFAULT_DATA_DIR;
}
function getDataPaths(dataDir) {
  const root = path.resolve(dataDir || DEFAULT_DATA_DIR);
  const exportsDir = path.join(root, "exports");
  return {
    dataDir: root,
    dbPath: path.join(root, "input_hub.db"),
    profilePath: path.join(root, "profile.md"),
    confusionPath: path.join(root, "confusion_map.jsonl"),
    strategiesDir: path.join(root, "strategies"),
    promptsDir: path.join(root, "prompts"),
    attachmentsDir: path.join(root, "attachments"),
    exportsDir,
    capsWriterDir: path.join(exportsDir, "capswriter")
  };
}

// core/config.mjs
import fs2 from "node:fs";
import path2 from "node:path";
var VALID_REASONING_EFFORTS = ["auto", "none", "minimal", "low", "medium", "high"];
var DEFAULT_CONFIG = {
  schemaVersion: 1,
  dataDir: DEFAULT_DATA_DIR,
  activeProvider: "default",
  providers: {
    default: {
      label: "Default OpenAI Compatible",
      apiFormat: "openai-responses",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      fallbackApiKeys: [],
      model: "",
      reasoningEffort: "low",
      timeoutMs: 9e4,
      retryWaitMs: 5e3,
      maxFallbackAttempts: 1
    }
  },
  defaults: {
    selectedStrategies: ["minimal-clean", "clear-organize", "agent-prompt"],
    strategyReasoningOverrides: {
      "minimal-clean": "minimal",
      "clear-organize": "minimal",
      "agent-prompt": "low",
      "deep-articulate": "low",
      "exploratory-reframe": "medium"
    },
    strategyModelOverrides: {},
    contextTurns: 6,
    maxContextChars: 6e3
  }
};
function maskSecret(secret) {
  if (typeof secret !== "string") return "";
  const trimmed = secret.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}
function normalizeProvider(id, raw = {}) {
  const fallbackApiKeys = Array.isArray(raw.fallbackApiKeys) ? raw.fallbackApiKeys.map((k) => typeof k === "string" ? k.trim() : "").filter(Boolean) : [];
  const timeoutNum = Number(raw.timeoutMs);
  const retryWaitNum = Number(raw.retryWaitMs);
  const maxFallbackNum = Number(raw.maxFallbackAttempts);
  return {
    label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : id,
    apiFormat: ["openai-responses", "openai-chat", "gemini-native"].includes(raw.apiFormat) ? raw.apiFormat : "openai-responses",
    baseUrl: typeof raw.baseUrl === "string" ? raw.baseUrl.trim() : "",
    apiKey: typeof raw.apiKey === "string" ? raw.apiKey.trim() : "",
    fallbackApiKeys,
    model: typeof raw.model === "string" ? raw.model.trim() : "",
    reasoningEffort: VALID_REASONING_EFFORTS.includes(raw.reasoningEffort) ? raw.reasoningEffort : "low",
    timeoutMs: Number.isFinite(timeoutNum) && timeoutNum >= 1e3 ? Math.min(Math.floor(timeoutNum), 3e5) : 9e4,
    retryWaitMs: Number.isFinite(retryWaitNum) && retryWaitNum >= 0 ? Math.min(Math.floor(retryWaitNum), 6e4) : 5e3,
    maxFallbackAttempts: Number.isFinite(maxFallbackNum) && maxFallbackNum >= 0 ? Math.min(Math.floor(maxFallbackNum), 5) : 1
  };
}
function normalizeConfig(raw = {}) {
  const providersInput = raw.providers && typeof raw.providers === "object" ? raw.providers : {};
  const providers = {};
  for (const [id, p] of Object.entries(providersInput)) {
    if (p && typeof p === "object") {
      providers[id] = normalizeProvider(id, p);
    }
  }
  if (Object.keys(providers).length === 0) {
    providers.default = normalizeProvider("default", DEFAULT_CONFIG.providers.default);
  }
  const activeProvider = typeof raw.activeProvider === "string" && providers[raw.activeProvider] ? raw.activeProvider : Object.keys(providers)[0];
  const rawDefaults = raw.defaults && typeof raw.defaults === "object" ? raw.defaults : {};
  const selectedStrategies = Array.isArray(rawDefaults.selectedStrategies) ? rawDefaults.selectedStrategies.filter((s) => typeof s === "string" && s.trim()) : [...DEFAULT_CONFIG.defaults.selectedStrategies];
  const hasOverrides = rawDefaults.strategyReasoningOverrides && typeof rawDefaults.strategyReasoningOverrides === "object";
  const rawOverrides = hasOverrides ? rawDefaults.strategyReasoningOverrides : DEFAULT_CONFIG.defaults.strategyReasoningOverrides;
  const strategyReasoningOverrides = {};
  for (const [k, v] of Object.entries(rawOverrides)) {
    if (typeof v === "string") {
      const trimmed = v.trim();
      if (VALID_REASONING_EFFORTS.includes(trimmed)) {
        strategyReasoningOverrides[k] = trimmed;
      }
    }
  }
  const rawModelOverrides = rawDefaults.strategyModelOverrides && typeof rawDefaults.strategyModelOverrides === "object" ? rawDefaults.strategyModelOverrides : DEFAULT_CONFIG.defaults.strategyModelOverrides;
  const strategyModelOverrides = {};
  for (const [k, v] of Object.entries(rawModelOverrides)) {
    if (typeof v === "string" && v.trim()) {
      strategyModelOverrides[k] = v.trim();
    }
  }
  const turnsNum = Number(rawDefaults.contextTurns);
  const charsNum = Number(rawDefaults.maxContextChars);
  const fallbackDataDir = typeof process.env.INPUT_HUB_DATA_DIR === "string" && process.env.INPUT_HUB_DATA_DIR.trim() ? path2.resolve(process.env.INPUT_HUB_DATA_DIR.trim()) : DEFAULT_DATA_DIR;
  return {
    schemaVersion: Number(raw.schemaVersion) || 1,
    dataDir: typeof raw.dataDir === "string" && raw.dataDir.trim() ? raw.dataDir.trim() : fallbackDataDir,
    activeProvider,
    providers,
    defaults: {
      selectedStrategies,
      strategyReasoningOverrides,
      strategyModelOverrides,
      contextTurns: Number.isFinite(turnsNum) && turnsNum >= 1 ? Math.min(Math.floor(turnsNum), 50) : 6,
      maxContextChars: Number.isFinite(charsNum) && charsNum >= 200 ? Math.min(Math.floor(charsNum), 5e4) : 6e3
    }
  };
}
function loadRawConfig(configPathOverride) {
  const configPath = resolveConfigPath(configPathOverride);
  if (!fs2.existsSync(configPath)) {
    return normalizeConfig({ ...DEFAULT_CONFIG, dataDir: "" });
  }
  const text = fs2.readFileSync(configPath, "utf8");
  if (!text.trim()) {
    return normalizeConfig({ ...DEFAULT_CONFIG, dataDir: "" });
  }
  const parsed = JSON.parse(text);
  return normalizeConfig(parsed);
}
function sanitizeProvider(provider) {
  const rawKey = typeof provider.apiKey === "string" ? provider.apiKey.trim() : "";
  const rawFallbacks = Array.isArray(provider.fallbackApiKeys) ? provider.fallbackApiKeys.map((k) => typeof k === "string" ? k.trim() : "").filter(Boolean) : [];
  return {
    label: provider.label,
    apiFormat: provider.apiFormat,
    baseUrl: provider.baseUrl,
    model: provider.model,
    reasoningEffort: provider.reasoningEffort,
    timeoutMs: provider.timeoutMs,
    retryWaitMs: provider.retryWaitMs,
    maxFallbackAttempts: provider.maxFallbackAttempts,
    hasApiKey: Boolean(rawKey),
    maskedKey: maskSecret(rawKey),
    fallbackCount: rawFallbacks.length,
    fallbackMaskedKeys: rawFallbacks.map(maskSecret)
  };
}
function getSanitizedConfig(configPathOverride) {
  const configPath = resolveConfigPath(configPathOverride);
  const raw = loadRawConfig(configPath);
  const sanitizedProviders = {};
  for (const [id, p] of Object.entries(raw.providers)) {
    sanitizedProviders[id] = sanitizeProvider(p);
  }
  return {
    schemaVersion: raw.schemaVersion,
    configPath,
    dataDir: resolveDataDir(null, raw),
    activeProvider: raw.activeProvider,
    providers: sanitizedProviders,
    defaults: structuredClone(raw.defaults)
  };
}
function isSameMaskList(incomingList, existingRawList) {
  if (incomingList.length !== existingRawList.length) return false;
  return incomingList.every((val, idx) => val === maskSecret(existingRawList[idx]));
}
function saveConfig(patch = {}, configPathOverride) {
  const configPath = resolveConfigPath(configPathOverride);
  const current = loadRawConfig(configPath);
  const nextProviders = structuredClone(current.providers);
  if (patch.providers && typeof patch.providers === "object") {
    for (const [id, incoming] of Object.entries(patch.providers)) {
      if (!incoming || typeof incoming !== "object") continue;
      const existing = nextProviders[id] || normalizeProvider(id, {});
      const existingMasked = maskSecret(existing.apiKey);
      let nextApiKey = existing.apiKey;
      if (incoming.clearApiKey === true) {
        nextApiKey = "";
      } else if (typeof incoming.apiKey === "string") {
        const trimmed = incoming.apiKey.trim();
        if (trimmed && trimmed !== existingMasked) {
          nextApiKey = trimmed;
        }
      }
      let nextFallbacks = [...existing.fallbackApiKeys];
      if (incoming.clearFallbackApiKeys === true) {
        nextFallbacks = [];
      } else if (Array.isArray(incoming.fallbackApiKeys)) {
        const cleaned = incoming.fallbackApiKeys.map((k) => typeof k === "string" ? k.trim() : "").filter(Boolean);
        if (cleaned.length > 0 && !isSameMaskList(cleaned, existing.fallbackApiKeys)) {
          nextFallbacks = cleaned.map((val, idx) => {
            const prevSecret = existing.fallbackApiKeys[idx];
            if (prevSecret && val === maskSecret(prevSecret)) {
              return prevSecret;
            }
            return val;
          });
        }
      }
      nextProviders[id] = normalizeProvider(id, {
        ...existing,
        ...incoming,
        apiKey: nextApiKey,
        fallbackApiKeys: nextFallbacks
      });
    }
  }
  const nextDefaults = {
    ...current.defaults,
    ...patch.defaults && typeof patch.defaults === "object" ? patch.defaults : {},
    strategyReasoningOverrides: {
      ...current.defaults.strategyReasoningOverrides,
      ...patch.defaults?.strategyReasoningOverrides && typeof patch.defaults.strategyReasoningOverrides === "object" ? patch.defaults.strategyReasoningOverrides : {}
    },
    strategyModelOverrides: {
      ...current.defaults.strategyModelOverrides,
      ...patch.defaults?.strategyModelOverrides && typeof patch.defaults.strategyModelOverrides === "object" ? patch.defaults.strategyModelOverrides : {}
    }
  };
  const merged = normalizeConfig({
    schemaVersion: current.schemaVersion,
    dataDir: typeof patch.dataDir === "string" && patch.dataDir.trim() ? patch.dataDir.trim() : current.dataDir,
    activeProvider: typeof patch.activeProvider === "string" && nextProviders[patch.activeProvider] ? patch.activeProvider : current.activeProvider,
    providers: nextProviders,
    defaults: nextDefaults
  });
  fs2.mkdirSync(path2.dirname(configPath), { recursive: true });
  fs2.writeFileSync(configPath, `${JSON.stringify(merged, null, 2)}
`, "utf8");
  return getSanitizedConfig(configPath);
}
function getActiveProviderConfig(configPathOverride) {
  const raw = loadRawConfig(configPathOverride);
  const id = raw.activeProvider;
  const provider = raw.providers[id] || Object.values(raw.providers)[0];
  return { id, provider, config: raw };
}

// core/store/db.mjs
import fs3 from "node:fs";
import path3 from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
var STOPWORDS = /* @__PURE__ */ new Set([
  "the",
  "and",
  "for",
  "with",
  "this",
  "that",
  "from",
  "have",
  "will",
  "your",
  "what",
  "when",
  "where",
  "which",
  "there",
  "their",
  "about",
  "into",
  "only",
  "also",
  "just",
  "than",
  "then",
  "them",
  "they",
  "some",
  "more",
  "very",
  "can",
  "not",
  "are",
  "was",
  "were",
  "been",
  "has",
  "had",
  "but",
  "you",
  "all",
  "any",
  "out",
  "use",
  "how",
  "who",
  "why",
  "let",
  "get",
  "set",
  "run",
  "new",
  "old",
  "one",
  "two",
  "is",
  "in",
  "to",
  "of",
  "on",
  "at",
  "by",
  "or",
  "an",
  "as",
  "be",
  "do",
  "go",
  "if",
  "it",
  "me",
  "my",
  "no",
  "so",
  "up",
  "us",
  "we",
  "he",
  "am",
  "http",
  "https",
  "com",
  "org",
  "net",
  "www",
  "true",
  "false",
  "null",
  "waiting",
  "auto",
  "deep",
  "first",
  "second",
  "third",
  "maybe",
  "already",
  "really",
  "actually"
]);
var NOISY_TOKEN_RE = /^(?:Q\d+[a-z]?|V\d+(?:\.\d+)?|P\d+)$/i;
function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function loadDdlSql() {
  if ("PRAGMA journal_mode = WAL;\nPRAGMA foreign_keys = ON;\n\nCREATE TABLE IF NOT EXISTS lexicon_stats (\n  term TEXT PRIMARY KEY,\n  freq INTEGER NOT NULL DEFAULT 1 CHECK (freq >= 0),\n  last_seen_at TEXT NOT NULL,\n  source_counts_json TEXT NOT NULL DEFAULT '{}'\n);\n\nCREATE INDEX IF NOT EXISTS idx_lexicon_freq_desc\n  ON lexicon_stats (freq DESC, last_seen_at DESC);\n\nCREATE TABLE IF NOT EXISTS refinement_traces (\n  trace_id TEXT PRIMARY KEY,\n  created_at TEXT NOT NULL,\n  surface_id TEXT NOT NULL,\n  context_source TEXT NOT NULL,\n  session_ref TEXT NOT NULL DEFAULT '',\n  context_excerpt TEXT NOT NULL DEFAULT '',\n  raw_input TEXT NOT NULL,\n  candidates_json TEXT NOT NULL,\n  chosen_source TEXT NOT NULL,\n  final_text TEXT NOT NULL,\n  edit_diff_summary TEXT NOT NULL DEFAULT '',\n  outcome_note TEXT NOT NULL DEFAULT '',\n  tags_json TEXT NOT NULL DEFAULT '[]'\n);\n\nCREATE INDEX IF NOT EXISTS idx_traces_created_desc\n  ON refinement_traces (created_at DESC);\n\nCREATE INDEX IF NOT EXISTS idx_traces_surface\n  ON refinement_traces (surface_id, created_at DESC);\n".trim()) {
    return "PRAGMA journal_mode = WAL;\nPRAGMA foreign_keys = ON;\n\nCREATE TABLE IF NOT EXISTS lexicon_stats (\n  term TEXT PRIMARY KEY,\n  freq INTEGER NOT NULL DEFAULT 1 CHECK (freq >= 0),\n  last_seen_at TEXT NOT NULL,\n  source_counts_json TEXT NOT NULL DEFAULT '{}'\n);\n\nCREATE INDEX IF NOT EXISTS idx_lexicon_freq_desc\n  ON lexicon_stats (freq DESC, last_seen_at DESC);\n\nCREATE TABLE IF NOT EXISTS refinement_traces (\n  trace_id TEXT PRIMARY KEY,\n  created_at TEXT NOT NULL,\n  surface_id TEXT NOT NULL,\n  context_source TEXT NOT NULL,\n  session_ref TEXT NOT NULL DEFAULT '',\n  context_excerpt TEXT NOT NULL DEFAULT '',\n  raw_input TEXT NOT NULL,\n  candidates_json TEXT NOT NULL,\n  chosen_source TEXT NOT NULL,\n  final_text TEXT NOT NULL,\n  edit_diff_summary TEXT NOT NULL DEFAULT '',\n  outcome_note TEXT NOT NULL DEFAULT '',\n  tags_json TEXT NOT NULL DEFAULT '[]'\n);\n\nCREATE INDEX IF NOT EXISTS idx_traces_created_desc\n  ON refinement_traces (created_at DESC);\n\nCREATE INDEX IF NOT EXISTS idx_traces_surface\n  ON refinement_traces (surface_id, created_at DESC);\n";
  }
  const sqlUrl = new URL("../../schemas/input_hub.sql", import.meta.url);
  return fs3.readFileSync(sqlUrl, "utf8");
}
function toPlainObject(row) {
  if (!row || typeof row !== "object") return null;
  return { ...row };
}
function normalizeEditText(str) {
  return String(str || "").replace(/\r\n/g, "\n").trim();
}
function splitIntoClauses(text) {
  const norm = normalizeEditText(text);
  if (!norm) return [];
  const parts = [];
  for (const line of norm.split(/\n+/)) {
    const sub = line.split(/(?<=[。！？!?；;])\s*/);
    for (const item of sub) {
      const clean = item.trim();
      if (clean) parts.push(clean);
    }
  }
  return parts.slice(0, 80);
}
function computeBigramDice(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = /* @__PURE__ */ new Map();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      inter += 1;
    }
  }
  return 2 * inter / (a.length - 1 + (b.length - 1));
}
function cleanDiffFragment(str) {
  return String(str || "").replace(/^[，,、；;：:\s]+/, "").replace(/\s+/g, " ").trim();
}
function extractInlineSpanEdit(fromClause, toClause) {
  if (!fromClause || !toClause || fromClause === toClause) return null;
  const isAsciiTokenChar = (ch) => Boolean(ch && /[A-Za-z0-9_.-]/.test(ch));
  let prefixLen = 0;
  const minLen = Math.min(fromClause.length, toClause.length);
  while (prefixLen < minLen && fromClause[prefixLen] === toClause[prefixLen]) {
    prefixLen += 1;
  }
  while (prefixLen > 0 && isAsciiTokenChar(fromClause[prefixLen - 1]) && (isAsciiTokenChar(fromClause[prefixLen]) || isAsciiTokenChar(toClause[prefixLen]))) {
    prefixLen -= 1;
  }
  let suffixLen = 0;
  while (suffixLen < minLen - prefixLen && fromClause[fromClause.length - 1 - suffixLen] === toClause[toClause.length - 1 - suffixLen]) {
    suffixLen += 1;
  }
  while (suffixLen > 0 && isAsciiTokenChar(fromClause[fromClause.length - suffixLen]) && (isAsciiTokenChar(fromClause[fromClause.length - 1 - suffixLen]) || isAsciiTokenChar(toClause[toClause.length - 1 - suffixLen]))) {
    suffixLen -= 1;
  }
  if (prefixLen + suffixLen < 3) return null;
  const fromInner = cleanDiffFragment(fromClause.slice(prefixLen, fromClause.length - suffixLen));
  const toInner = cleanDiffFragment(toClause.slice(prefixLen, toClause.length - suffixLen));
  if (!fromInner && toInner) {
    return { kind: "insert", added: toInner };
  }
  if (fromInner && !toInner) {
    return { kind: "delete", removed: fromInner };
  }
  if (fromInner && toInner && fromInner.length <= 64 && toInner.length <= 64) {
    return { kind: "replace", from: fromInner, to: toInner };
  }
  return null;
}
function lcsAnchors(aList, bList) {
  const n = aList.length;
  const m = bList.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i2 = n - 1; i2 >= 0; i2 -= 1) {
    for (let j2 = m - 1; j2 >= 0; j2 -= 1) {
      dp[i2][j2] = aList[i2] === bList[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    }
  }
  const anchors = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (aList[i] === bList[j]) {
      anchors.push([i, j]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return anchors;
}
function summarizeFinalEdits({
  rawInput = "",
  candidates = [],
  chosenSource = "",
  baseSource = "",
  baseText = "",
  finalText = ""
} = {}) {
  const cleanFinal = normalizeEditText(finalText);
  if (!cleanFinal) return "";
  const validCandidates = (Array.isArray(candidates) ? candidates : []).filter(
    (c) => c && typeof c.text === "string" && c.text.trim()
  );
  const cleanChosen = typeof chosenSource === "string" ? chosenSource.trim() : "";
  const cleanBaseSource = typeof baseSource === "string" ? baseSource.trim() : "";
  const cleanRaw = normalizeEditText(rawInput);
  if (cleanChosen && cleanChosen !== "manual") {
    if (cleanChosen === "raw") return "";
    const exactCand = validCandidates.find((c) => c.strategy_id === cleanChosen);
    if (!exactCand || normalizeEditText(exactCand.text) === cleanFinal) {
      return "";
    }
  }
  let resolvedSource = cleanBaseSource && cleanBaseSource !== "manual" ? cleanBaseSource : "";
  let resolvedBase = normalizeEditText(baseText);
  if (!resolvedBase && resolvedSource) {
    if (resolvedSource === "raw") {
      resolvedBase = cleanRaw;
    } else {
      const matched = validCandidates.find((c) => c.strategy_id === resolvedSource);
      if (matched) resolvedBase = normalizeEditText(matched.text);
    }
  }
  if (!resolvedBase && validCandidates.length > 0) {
    let bestCand = null;
    let bestScore = 0;
    for (const c of validCandidates) {
      const ct = normalizeEditText(c.text);
      if (!ct) continue;
      if (ct === cleanFinal) return "";
      if (cleanFinal.startsWith(ct) || cleanFinal.endsWith(ct)) {
        bestCand = c;
        bestScore = 1;
        break;
      }
      const score = computeBigramDice(ct, cleanFinal);
      if (score > bestScore) {
        bestScore = score;
        bestCand = c;
      }
    }
    if (bestCand && bestScore >= 0.35) {
      resolvedSource = bestCand.strategy_id || "candidate";
      resolvedBase = normalizeEditText(bestCand.text);
    }
  }
  if (!resolvedBase && cleanRaw) {
    if (cleanRaw === cleanFinal) return "";
    if (cleanFinal.startsWith(cleanRaw) || computeBigramDice(cleanRaw, cleanFinal) >= 0.4) {
      resolvedSource = resolvedSource || "raw";
      resolvedBase = cleanRaw;
    }
  }
  if (!resolvedBase) {
    return "base=scratch | op=from_scratch";
  }
  if (resolvedBase === cleanFinal) {
    return "";
  }
  const label = resolvedSource || "candidate";
  if (cleanFinal.startsWith(resolvedBase)) {
    const tail = cleanDiffFragment(cleanFinal.slice(resolvedBase.length));
    if (tail) {
      return `base=${label} | op=append | added=${JSON.stringify([tail.slice(0, 180)])}`.slice(0, 600);
    }
  }
  if (cleanFinal.endsWith(resolvedBase)) {
    const head = cleanDiffFragment(cleanFinal.slice(0, cleanFinal.length - resolvedBase.length));
    if (head) {
      return `base=${label} | op=prepend | added=${JSON.stringify([head.slice(0, 180)])}`.slice(0, 600);
    }
  }
  const baseClauses = splitIntoClauses(resolvedBase);
  const finalClauses = splitIntoClauses(cleanFinal);
  const anchors = [...lcsAnchors(baseClauses, finalClauses), [baseClauses.length, finalClauses.length]];
  const added = [];
  const removed = [];
  const replaced = [];
  let hasRewrite = false;
  let prevA = 0;
  let prevB = 0;
  for (const [ancA, ancB] of anchors) {
    const remSeg = baseClauses.slice(prevA, ancA);
    const addSeg = finalClauses.slice(prevB, ancB);
    prevA = ancA + 1;
    prevB = ancB + 1;
    if (remSeg.length === 0 && addSeg.length > 0) {
      for (const item of addSeg) added.push(item.slice(0, 140));
      continue;
    }
    if (addSeg.length === 0 && remSeg.length > 0) {
      for (const item of remSeg) removed.push(item.slice(0, 140));
      continue;
    }
    const pairCount = Math.min(remSeg.length, addSeg.length);
    for (let k = 0; k < pairCount; k += 1) {
      const span = extractInlineSpanEdit(remSeg[k], addSeg[k]);
      if (span?.kind === "insert") {
        added.push(span.added.slice(0, 140));
      } else if (span?.kind === "delete") {
        removed.push(span.removed.slice(0, 140));
      } else if (span?.kind === "replace") {
        replaced.push({ from: span.from, to: span.to });
      } else {
        hasRewrite = true;
        removed.push(remSeg[k].slice(0, 140));
        added.push(addSeg[k].slice(0, 140));
      }
    }
    for (let k = pairCount; k < remSeg.length; k += 1) {
      removed.push(remSeg[k].slice(0, 140));
    }
    for (let k = pairCount; k < addSeg.length; k += 1) {
      added.push(addSeg[k].slice(0, 140));
    }
  }
  const ops = [];
  if (replaced.length > 0) ops.push("replace");
  if (hasRewrite || removed.length > 0 && added.length > 0 && hasRewrite) {
    ops.push("edit");
  } else if (removed.length > 0 && added.length === 0) {
    ops.push("delete");
  }
  if (added.length > 0 && (!hasRewrite || added.length > removed.length)) {
    ops.push("append");
  }
  const opStr = ops.length > 0 ? ops.join("+") : "edit";
  const parts = [`base=${label}`, `op=${opStr}`];
  if (replaced.length > 0) parts.push(`replaced=${JSON.stringify(replaced.slice(0, 6))}`);
  if (added.length > 0) parts.push(`added=${JSON.stringify(added.slice(0, 5))}`);
  if (removed.length > 0) parts.push(`removed=${JSON.stringify(removed.slice(0, 4))}`);
  return parts.join(" | ").slice(0, 600);
}
function extractLexiconTerms(finalText, { confusionTargets = [], manualTerms = [], knownTerms = [] } = {}) {
  const text = typeof finalText === "string" ? finalText : "";
  const termsByLower = /* @__PURE__ */ new Map();
  const addTerm = (val) => {
    const clean = typeof val === "string" ? val.trim() : "";
    if (!clean) return;
    const key = clean.toLowerCase();
    const prev = termsByLower.get(key);
    if (!prev || prev === prev.toLowerCase() && clean !== clean.toLowerCase()) {
      termsByLower.set(key, clean);
    }
  };
  if (text.trim()) {
    const matches = text.match(/[A-Za-z][A-Za-z0-9._-]{1,40}/g) || [];
    for (const raw of matches) {
      const cleaned = raw.replace(/^[._-]+|[._-]+$/g, "");
      if (cleaned.length < 2) continue;
      if (NOISY_TOKEN_RE.test(cleaned)) continue;
      if (STOPWORDS.has(cleaned.toLowerCase())) continue;
      addTerm(cleaned);
    }
    for (const target of [...confusionTargets, ...knownTerms]) {
      if (typeof target !== "string") continue;
      const trimmed = target.trim();
      if (!trimmed || NOISY_TOKEN_RE.test(trimmed)) continue;
      const isAscii = /^[\x00-\x7F]+$/.test(trimmed);
      if (isAscii) {
        const re = new RegExp(`(?:^|[^A-Za-z0-9])${escapeRegExp(trimmed)}(?:$|[^A-Za-z0-9])`, "i");
        if (re.test(text)) {
          addTerm(trimmed);
        }
      } else if (text.includes(trimmed)) {
        addTerm(trimmed);
      }
    }
  }
  for (const manual of manualTerms) {
    if (typeof manual === "string" && manual.trim()) {
      addTerm(manual);
    }
  }
  return Array.from(termsByLower.values());
}
function openStoreDb(dbPath) {
  const resolved = path3.resolve(dbPath);
  fs3.mkdirSync(path3.dirname(resolved), { recursive: true });
  const db = new DatabaseSync(resolved);
  db.exec(loadDdlSql());
  return db;
}
function upsertLexiconTerm(db, term, surfaceId = "manual", seenAt = (/* @__PURE__ */ new Date()).toISOString()) {
  const cleanTerm = typeof term === "string" ? term.trim() : "";
  if (!cleanTerm) return null;
  let existing = toPlainObject(
    db.prepare("SELECT term, freq, last_seen_at, source_counts_json FROM lexicon_stats WHERE term = ?").get(cleanTerm)
  );
  if (!existing) {
    existing = toPlainObject(
      db.prepare("SELECT term, freq, last_seen_at, source_counts_json FROM lexicon_stats WHERE lower(term) = lower(?) LIMIT 1").get(cleanTerm)
    );
  }
  if (!existing) {
    const counts2 = { [surfaceId]: 1 };
    db.prepare(
      "INSERT INTO lexicon_stats (term, freq, last_seen_at, source_counts_json) VALUES (?, 1, ?, ?)"
    ).run(cleanTerm, seenAt, JSON.stringify(counts2));
    return { term: cleanTerm, freq: 1, last_seen_at: seenAt, source_counts: counts2 };
  }
  let counts = {};
  try {
    counts = JSON.parse(existing.source_counts_json || "{}");
  } catch {
    counts = {};
  }
  counts[surfaceId] = (Number(counts[surfaceId]) || 0) + 1;
  const nextFreq = Number(existing.freq) + 1;
  const isCuratedSource = surfaceId === "manual" || surfaceId === "ai_distill";
  const incomingHasUpper = cleanTerm !== cleanTerm.toLowerCase();
  const existingAllLower = existing.term === existing.term.toLowerCase();
  const canonicalTerm = existing.term !== cleanTerm && (isCuratedSource || existingAllLower && incomingHasUpper) ? cleanTerm : existing.term;
  if (canonicalTerm !== existing.term) {
    db.prepare("DELETE FROM lexicon_stats WHERE term = ?").run(existing.term);
    db.prepare(
      "INSERT INTO lexicon_stats (term, freq, last_seen_at, source_counts_json) VALUES (?, ?, ?, ?)"
    ).run(canonicalTerm, nextFreq, seenAt, JSON.stringify(counts));
  } else {
    db.prepare(
      "UPDATE lexicon_stats SET freq = ?, last_seen_at = ?, source_counts_json = ? WHERE term = ?"
    ).run(nextFreq, seenAt, JSON.stringify(counts), canonicalTerm);
  }
  return { term: canonicalTerm, freq: nextFreq, last_seen_at: seenAt, source_counts: counts };
}
function deriveLexiconOrigins(sourceCounts = {}) {
  const origins = [];
  const entries = Object.entries(sourceCounts || {}).filter(([, count]) => Number(count) > 0);
  const hasManual = entries.some(([k]) => k === "manual");
  const hasAiDistill = entries.some(([k]) => k === "ai_distill");
  const hasAuto = entries.some(([k]) => k !== "manual" && k !== "ai_distill");
  if (hasAiDistill) origins.push("ai_distill");
  if (hasManual) origins.push("manual");
  if (hasAuto) origins.push("auto");
  if (origins.length === 0) origins.push("auto");
  return {
    origins,
    primary_origin: origins[0]
  };
}
function deleteLexiconTerm(db, term) {
  const cleanTerm = typeof term === "string" ? term.trim() : "";
  if (!cleanTerm) return { deleted: false, term: "" };
  const res = db.prepare("DELETE FROM lexicon_stats WHERE term = ?").run(cleanTerm);
  return { deleted: Number(res.changes) > 0, term: cleanTerm };
}
function listTopLexicon(db, limit = 60) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 60, 500));
  const rows = db.prepare("SELECT term, freq, last_seen_at, source_counts_json FROM lexicon_stats ORDER BY freq DESC, last_seen_at DESC LIMIT ?").all(safeLimit);
  return rows.map((row) => {
    const plain = toPlainObject(row);
    let sourceCounts = {};
    try {
      sourceCounts = JSON.parse(plain.source_counts_json || "{}");
    } catch {
      sourceCounts = {};
    }
    const { origins, primary_origin } = deriveLexiconOrigins(sourceCounts);
    return {
      term: plain.term,
      freq: Number(plain.freq),
      last_seen_at: plain.last_seen_at,
      source_counts: sourceCounts,
      origins,
      primary_origin
    };
  });
}
var VISUAL_DEICTIC_CUE_RE = /(?:这张图|那张图|截图|配图|附图|图里|图中|上图|下图|红框|黄标|左上角|右上角|左下角|右下角|看图)/;
function deriveTraceMetadata({
  rawInput = "",
  finalText = "",
  deliveryMode = "",
  attachmentNames = [],
  hasExternalImage = false,
  outcomeNote = "",
  tags = []
} = {}) {
  const tagSet = new Set(
    (Array.isArray(tags) ? tags : []).filter((t) => typeof t === "string" && t.trim()).map((t) => t.trim())
  );
  const cleanAttNames = (Array.isArray(attachmentNames) ? attachmentNames : []).filter((n) => typeof n === "string" && n.trim()).map((n) => n.trim());
  const combinedText = `${rawInput || ""}
${finalText || ""}`;
  const hasVisualCueText = VISUAL_DEICTIC_CUE_RE.test(combinedText);
  if (deliveryMode === "copy") {
    tagSet.add("copied_to_chat");
  } else if (deliveryMode === "send") {
    tagSet.add("sent_to_chat");
  } else if (deliveryMode === "save_only") {
    tagSet.add("saved_only");
  }
  let imageSummary = "";
  if (cleanAttNames.length > 0) {
    tagSet.add("has_image");
    tagSet.add("panel_attachment");
    const previewNames = cleanAttNames.slice(0, 3).join(", ");
    imageSummary = `images=${cleanAttNames.length}(${previewNames})`;
  } else if (hasExternalImage) {
    tagSet.add("has_image");
    tagSet.add("external_chat_image");
    imageSummary = "images=left_chat_box";
  } else if (deliveryMode === "copy" && hasVisualCueText) {
    tagSet.add("has_image");
    tagSet.add("inferred_visual_cue");
    imageSummary = "images=inferred_visual_cue";
  }
  let resolvedNote = typeof outcomeNote === "string" ? outcomeNote.trim() : "";
  if (!resolvedNote) {
    const noteParts = [];
    if (deliveryMode) noteParts.push(`delivery=${deliveryMode}`);
    if (imageSummary) noteParts.push(imageSummary);
    resolvedNote = noteParts.join(" | ");
  }
  return {
    tags: Array.from(tagSet),
    outcomeNote: resolvedNote.slice(0, 240)
  };
}
function commitTrace(db, traceInput, options = {}) {
  const createdAt = traceInput.createdAt || (/* @__PURE__ */ new Date()).toISOString();
  const surfaceId = traceInput.surfaceId || "cli";
  const contextSource = traceInput.contextSource || "none";
  const sessionRef = traceInput.sessionRef || "";
  const contextExcerpt = traceInput.contextExcerpt || "";
  const rawInput = traceInput.rawInput || "";
  const candidates = Array.isArray(traceInput.candidates) ? traceInput.candidates : [];
  const chosenSource = traceInput.chosenSource || "manual";
  const finalText = traceInput.finalText || "";
  if (!traceInput.traceId) {
    const recentDup = toPlainObject(
      db.prepare(
        "SELECT trace_id, created_at FROM refinement_traces WHERE raw_input = ? AND final_text = ? AND chosen_source = ? ORDER BY created_at DESC LIMIT 1"
      ).get(rawInput, finalText, chosenSource)
    );
    if (recentDup) {
      const diffMs = Math.abs(Date.parse(createdAt) - Date.parse(recentDup.created_at));
      if (Number.isFinite(diffMs) && diffMs <= 3e4) {
        return {
          traceId: recentDup.trace_id,
          createdAt: recentDup.created_at,
          updatedTerms: [],
          deduplicated: true
        };
      }
    }
  }
  const traceId = traceInput.traceId || `tr_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const editDiffSummary = traceInput.editDiffSummary || summarizeFinalEdits({
    rawInput,
    candidates,
    chosenSource,
    baseSource: traceInput.baseSource || "",
    baseText: traceInput.baseText || "",
    finalText
  });
  const derivedMeta = deriveTraceMetadata({
    rawInput,
    finalText,
    deliveryMode: traceInput.deliveryMode || "",
    attachmentNames: traceInput.attachmentNames || [],
    hasExternalImage: Boolean(traceInput.hasExternalImage),
    outcomeNote: traceInput.outcomeNote || "",
    tags: traceInput.tags || []
  });
  const outcomeNote = derivedMeta.outcomeNote;
  const tags = derivedMeta.tags;
  db.prepare(
    `INSERT INTO refinement_traces (
      trace_id, created_at, surface_id, context_source, session_ref, context_excerpt,
      raw_input, candidates_json, chosen_source, final_text, edit_diff_summary, outcome_note, tags_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    traceId,
    createdAt,
    surfaceId,
    contextSource,
    sessionRef,
    contextExcerpt,
    rawInput,
    JSON.stringify(candidates),
    chosenSource,
    finalText,
    editDiffSummary,
    outcomeNote,
    JSON.stringify(tags)
  );
  const curatedRows = db.prepare(
    `SELECT term FROM lexicon_stats WHERE source_counts_json LIKE '%"manual"%' OR source_counts_json LIKE '%"ai_distill"%'`
  ).all();
  const autoKnownTerms = curatedRows.map((r) => r.term).filter(Boolean);
  const terms = extractLexiconTerms(finalText, {
    ...options,
    knownTerms: [...autoKnownTerms, ...Array.isArray(options.knownTerms) ? options.knownTerms : []]
  });
  for (const term of terms) {
    upsertLexiconTerm(db, term, surfaceId, createdAt);
  }
  return { traceId, createdAt, updatedTerms: terms };
}
function listRecentTraces(db, limit = 20) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 200));
  const rows = db.prepare("SELECT * FROM refinement_traces ORDER BY created_at DESC LIMIT ?").all(safeLimit);
  return rows.map((row) => {
    const plain = toPlainObject(row);
    let candidates = [];
    let tags = [];
    try {
      candidates = JSON.parse(plain.candidates_json || "[]");
    } catch {
      candidates = [];
    }
    try {
      tags = JSON.parse(plain.tags_json || "[]");
    } catch {
      tags = [];
    }
    return {
      trace_id: plain.trace_id,
      created_at: plain.created_at,
      surface_id: plain.surface_id,
      context_source: plain.context_source,
      session_ref: plain.session_ref,
      context_excerpt: plain.context_excerpt,
      raw_input: plain.raw_input,
      candidates,
      chosen_source: plain.chosen_source,
      final_text: plain.final_text,
      edit_diff_summary: plain.edit_diff_summary,
      outcome_note: plain.outcome_note,
      tags
    };
  });
}
function listUndistilledTraces(db, limit = 25) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 25, 200));
  const all = listRecentTraces(db, 200);
  return all.filter((tr) => !Array.isArray(tr.tags) || !tr.tags.includes("distilled")).slice(0, safeLimit);
}
function countUndistilledTraces(db) {
  const rows = db.prepare("SELECT tags_json FROM refinement_traces").all();
  let count = 0;
  for (const row of rows) {
    try {
      const tags = JSON.parse(row.tags_json || "[]");
      if (!Array.isArray(tags) || !tags.includes("distilled")) {
        count += 1;
      }
    } catch {
      count += 1;
    }
  }
  return count;
}
function markTracesDistilled(db, traceIds = []) {
  const ids = Array.isArray(traceIds) ? traceIds.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()) : [];
  if (ids.length === 0) return 0;
  const selectStmt = db.prepare("SELECT tags_json FROM refinement_traces WHERE trace_id = ?");
  const updateStmt = db.prepare("UPDATE refinement_traces SET tags_json = ? WHERE trace_id = ?");
  let updated = 0;
  for (const id of ids) {
    const row = selectStmt.get(id);
    if (!row) continue;
    let tags = [];
    try {
      const parsed = JSON.parse(row.tags_json || "[]");
      if (Array.isArray(parsed)) tags = parsed;
    } catch {
      tags = [];
    }
    if (!tags.includes("distilled")) {
      tags.push("distilled");
      updateStmt.run(JSON.stringify(tags), id);
      updated += 1;
    }
  }
  return updated;
}

// core/store/text-assets.mjs
import fs4 from "node:fs";
import path4 from "node:path";
var DEFAULT_PROFILE_MD = `# \u4E2A\u4EBA\u9886\u57DF\u80CC\u666F\u753B\u50CF

> \u4EC5\u4F5C\u8BED\u4E49\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u804A\u65E0\u5173\u8BDD\u9898\u65F6\u8BF7\u52FF\u786C\u5957\u3002

- \u5E38\u7528\u5DE5\u4F5C\u8BED\u8A00\uFF1A\u4E2D\u6587\u4E3A\u4E3B\uFF0C\u5939\u6742\u82F1\u6587\u6280\u672F\u672F\u8BED\u4E0E\u9879\u76EE\u4EE3\u53F7
- \u5173\u6CE8\u9886\u57DF\uFF1AAgent Engineering\u3001LLM\u3001Prompt\u3001AI-native \u5DE5\u4F5C\u6D41\u3001\u8F6F\u4EF6\u67B6\u6784
- \u5E38\u7528\u7B80\u79F0\uFF1A\`AGY\`\uFF08Antigravity\uFF09\u3001\`DSH\`\uFF08DeepSeek harness\uFF09\u3001\`MCP\`\u3001\`ASR\`
`;
var DEFAULT_STRATEGIES = [
  {
    id: "minimal-clean",
    label: "\u539F\u5473\u7EA0\u9519",
    version: "1.0",
    defaultSelected: true,
    order: 1,
    description: "\u6700\u5C0F\u5E72\u9884\uFF0C\u4EC5\u4FEE ASR \u540C\u97F3/\u4E2D\u82F1\u6DF7\u8BF4\u8BEF\u8F6C\u3001\u6F0F\u5B57\u4E0E\u6807\u70B9\uFF0C\u4FDD\u7559\u539F\u672C\u8BED\u6C14\u4E0E\u5F3A\u8C03\u91CD\u590D\u3002",
    prompt: "\u5BF9\u53E3\u8FF0\u505A\u6700\u5C0F\u5E72\u9884\u7EA0\u9519\uFF1A\u4EC5\u4FEE\u590D ASR \u540C\u97F3\u8BEF\u8F6C\u3001\u4E2D\u82F1\u6DF7\u8BF4\u8BEF\u8F6C\u3001\u660E\u663E\u6F0F\u5B57\u4E0E\u6807\u70B9\u65AD\u53E5\u95EE\u9898\uFF0C\u53BB\u6389\u7EAF\u5361\u987F\u53E3\u7656\u548C\u8FB9\u8BF4\u8FB9\u6539\u53E3\u81EA\u6211\u63A8\u7FFB\u7684\u524D\u534A\u53E5\uFF1B\u5C3D\u91CF\u4FDD\u7559\u539F\u672C\u8BED\u5E8F\u3001\u4E2A\u4EBA\u53E3\u543B\u4E0E\u523B\u610F\u5F3A\u8C03\u7684\u91CD\u590D\u3002\u4E0D\u8981\u56DE\u7B54\u95EE\u9898\uFF0C\u4E0D\u8981\u6DFB\u52A0\u672A\u8BF4\u51FA\u7684\u89C2\u70B9\uFF0C\u4E5F\u4E0D\u8981\u4F7F\u7528\u4EE3\u7801\u5757\u3002"
  },
  {
    id: "clear-organize",
    label: "\u6E05\u6670\u6574\u7406",
    version: "1.1",
    defaultSelected: true,
    order: 2,
    description: "\u96F6\u5916\u63A8\uFF1B\u77ED\u8BDD\u538B\u5E72\u8106\uFF0C\u591A\u70B9/\u591A\u9898\u957F\u53E3\u8FF0\u987A\u7740\u539F\u903B\u8F91\u5206\u6BB5\u7406\u6E05\u6307\u4EE3\u4E0E\u5C42\u6B21\u3002",
    prompt: "\u5728\u4E0D\u65B0\u589E\u7ACB\u573A\u6216\u89C2\u70B9\u7684\u524D\u63D0\u4E0B\u6574\u7406\u8868\u8FBE\uFF1A\u82E5\u539F\u53E3\u8FF0\u77ED\u4E14\u610F\u56FE\u5355\u4E00\uFF0C\u5219\u505A\u51CF\u6CD5\u538B\u5E72\u8106\uFF1B\u82E5\u542B\u591A\u4E2A\u8981\u70B9\u6216 Q1/Q2 \u5206\u9898\u4F5C\u7B54\uFF0C\u52A1\u5FC5\u81EA\u7136\u5206\u6BB5\u6362\u884C\u7406\u6E05\u300C\u8FD9/\u90A3/\u5B83\u300D\u6307\u4EE3\u3002\u4E25\u5B88\u539F\u53E5\u8BED\u6C14\u5F3A\u5F31\uFF0C\u4E0D\u64C5\u81EA\u589E\u5220\u201C\u53EA/\u4EC5\u201D\u7B49\u9650\u5B9A\u8BCD\uFF1B\u9047\u8BED\u5883\u65E0\u628A\u63E1\u7684\u7F29\u5199\u6216\u4E13\u540D\u4FDD\u7559\u539F\u6837\u5E76\u5728 note \u63D0\u793A\uFF0C\u4E0D\u56DE\u7B54\u95EE\u9898\uFF0C\u5C11\u5E26 AI \u8154\u3002"
  },
  {
    id: "deep-articulate",
    label: "\u6DF1\u5EA6\u8868\u8FBE",
    version: "1.1",
    defaultSelected: false,
    order: 3,
    description: "\u5403\u900F\u8BED\u5883\u4E0E\u771F\u5B9E\u5173\u5207\uFF0C\u7528\u66F4\u7CBE\u51C6\u7684\u6982\u5FF5\u4E0E\u8868\u8FBE\u5F20\u529B\u628A\u89C2\u70B9\u8BF4\u900F\u3002",
    prompt: "\u5403\u900F\u8BED\u5883\u548C\u8BF4\u8BDD\u4EBA\u7684\u771F\u5B9E\u5173\u5207\uFF0C\u5728\u4E0D\u626D\u66F2\u539F\u610F\u3001\u7ACB\u573A\u4E0E\u884C\u4E3A\u4E3B\u8BED\u7684\u524D\u63D0\u4E0B\uFF0C\u7528\u66F4\u7CBE\u51C6\u7684\u6982\u5FF5\u8FB9\u754C\u4E0E\u66F4\u6709\u5F20\u529B\u7684\u81EA\u7136\u4E2D\u6587\u628A\u89C2\u70B9\u8BF4\u900F\u3002\u8FB9\u8BF4\u8FB9\u6539\u53E3\u7684\u524D\u534A\u53E5\u76F4\u63A5\u843D\u5230\u6700\u7EC8\u7ED3\u8BBA\u3001\u7701\u53BB\u5197\u957F\u7EA0\u6B63\u94FA\u57AB\uFF1B\u591A\u9898\u8BA8\u8BBA\u4FDD\u6301\u6E05\u6670\u5206\u6BB5\uFF0C\u4FDD\u6301\u7B2C\u4E00\u4EBA\u79F0\u771F\u4EBA\u601D\u8003\u53E3\u543B\uFF0C\u5207\u5FCC\u5199\u6210\u516C\u6587\u6216 AI \u6A21\u677F\u8154\u3002"
  },
  {
    id: "agent-prompt",
    label: "Agent \u6307\u4EE4",
    version: "1.0",
    defaultSelected: true,
    order: 4,
    description: "\u628A\u53E3\u8FF0\u8F6C\u8BD1\u4E3A\u9002\u5408\u76F4\u63A5\u6295\u9012\u7ED9\u7F16\u7801\u6216\u7814\u7A76 Agent \u6267\u884C\u7684\u6E05\u6670\u6307\u4EE4\u3002",
    prompt: "\u628A\u53E3\u8FF0\u9700\u6C42\u8F6C\u8BD1\u4E3A\u9002\u5408\u76F4\u63A5\u53D1\u7ED9 AI \u7F16\u7801\u6216\u7814\u7A76 Agent \u6267\u884C\u7684\u6E05\u6670\u6307\u4EE4\uFF1A\u660E\u786E\u6838\u5FC3\u76EE\u6807\u3001\u76F8\u5173\u80CC\u666F\u6216\u7EA6\u675F\u6761\u4EF6\u4E0E\u671F\u671B\u4EA7\u51FA\uFF0C\u6D88\u9664\u6A21\u7CCA\u6307\u4EE3\u4E0E\u4E8C\u4E49\u6027\u3002\u4FDD\u6301\u7CBE\u7EC3\u76F4\u63A5\uFF0C\u4E0D\u81EA\u95EE\u81EA\u7B54\uFF0C\u4E0D\u7528\u4EE3\u7801\u5757\u5305\u88F9\u6574\u4F53\u6B63\u6587\u3002"
  },
  {
    id: "exploratory-reframe",
    label: "\u542F\u53D1\u5916\u63A8",
    version: "1.0",
    defaultSelected: false,
    order: 5,
    description: "\u987A\u7740\u53E3\u8FF0\u610F\u56FE\u5F80\u524D\u591A\u60F3\u4E00\u6B65\u91CD\u6784\u8868\u8FBE\uFF0C\u5E76\u5728 note \u4E2D\u6807\u51FA\u9690\u542B\u5047\u8BBE\u4E0E\u9057\u6F0F\u8FB9\u754C\u3002",
    prompt: "\u5F53\u60F3\u6CD5\u8FD8\u504F\u6BDB\u7CD9\u6216\u7EF4\u5EA6\u6DF7\u6742\u65F6\uFF0C\u987A\u7740\u8BF4\u8BDD\u4EBA\u610F\u56FE\u5F80\u524D\u591A\u60F3\u4E00\u6B65\uFF0C\u5728 text \u4E2D\u7ED9\u51FA\u66F4\u6E05\u6670\u7684\u91CD\u6784\u8868\u8FBE\uFF1B\u540C\u65F6\u5C06\u989D\u5916\u63A8\u6F14\u51FA\u7684\u9690\u542B\u5047\u8BBE\u3001\u6DF7\u6DC6\u7EF4\u5EA6\u6216\u9057\u6F0F\u8FB9\u754C\u7B80\u660E\u5199\u5165 JSON \u7684 note \u5B57\u6BB5\uFF08\u4E0D\u8981\u628A\u989D\u5916\u5916\u63A8\u786C\u4F2A\u88C5\u6210\u539F\u8BDD\uFF09\u3002"
  }
];
var DEFAULT_PROMPTS = [
  {
    id: "code-review",
    content: `# \u4EE3\u7801\u4E0E\u67B6\u6784\u5BA1\u67E5

\u8BF7\u5BF9\u5F53\u524D\u6539\u52A8\u6216\u65B9\u6848\u505A\u4E25\u683C\u5BA1\u67E5\uFF0C\u805A\u7126\u4EE5\u4E0B\u7EF4\u5EA6\uFF1A
1. **\u6B63\u786E\u6027\u4E0E\u8FB9\u754C\u6761\u4EF6**\uFF1A\u662F\u5426\u5B58\u5728\u72B6\u6001\u7ADE\u6001\u3001\u7A7A\u503C\u5904\u7406\u9057\u6F0F\u3001\u5F02\u5E38\u6062\u590D\u7F3A\u5931\u6216\u9759\u9ED8\u5931\u8D25\uFF1B
2. **\u5951\u7EA6\u4E0E\u5206\u5C42\u8FB9\u754C**\uFF1A\u662F\u5426\u9075\u5B88\u6A21\u5757\u8FB9\u754C\u4E0E\u6570\u636E\u9694\u79BB\u8981\u6C42\uFF0C\u662F\u5426\u5B58\u5728\u9690\u6027\u8026\u5408\uFF1B
3. **\u6027\u80FD\u4E0E\u56DE\u5F52\u98CE\u9669**\uFF1A\u70ED\u70B9\u8DEF\u5F84\u3001\u5E76\u53D1\u63A7\u5236\u3001\u8D44\u6E90\u91CA\u653E\u4E0E\u5DF2\u6709\u884C\u4E3A\u517C\u5BB9\u98CE\u9669\u3002

\u8F93\u51FA\u8981\u6C42\uFF1A\u5148\u7ED9\u660E\u786E\u7ED3\u8BBA\uFF08\u901A\u8FC7 / \u9700\u4FEE\u6539\uFF09\uFF0C\u518D\u6309\u4E25\u91CD\u5EA6\uFF08High / Medium / Low\uFF09\u5217\u51FA\u5177\u4F53\u8BC1\u636E\u3001\u6587\u4EF6\u4F4D\u7F6E\u4E0E\u53EF\u76F4\u63A5\u843D\u5730\u7684\u4FEE\u6539\u5EFA\u8BAE\u3002
`
  },
  {
    id: "research-brief",
    content: `# \u8C03\u7814\u4E0E\u65B9\u6848\u5BF9\u6BD4

\u8BF7\u56F4\u7ED5\u5F53\u524D\u4E3B\u9898\u505A\u4E00\u6B21\u7ED3\u6784\u5316\u8C03\u7814\u4E0E\u65B9\u6848\u5BF9\u6BD4\uFF1A
- **\u5F85\u89E3\u51B3\u95EE\u9898\u4E0E\u6838\u5FC3\u7EA6\u675F**\uFF1A\u5148\u5BF9\u9F50\u76EE\u6807\u573A\u666F\u3001\u786C\u6027\u8FB9\u754C\u4E0E\u4E0D\u505A\u4EC0\u4E48\uFF1B
- **\u5019\u9009\u65B9\u6848\u6A2A\u8BC4**\uFF1A\u6309\u67B6\u6784\u8DEF\u7EBF\u3001\u63A5\u5165\u6210\u672C\u3001\u53EF\u7EF4\u62A4\u6027\u4E0E\u5173\u952E\u6743\u8861\u9010\u9879\u5BF9\u6BD4\uFF08\u4F18\u5148\u7ED9\u5BA2\u89C2\u4E8B\u5B9E\u4E0E\u4E00\u624B\u4F9D\u636E\uFF0C\u4E0D\u6CDB\u6CDB\u800C\u8C08\uFF09\uFF1B
- **\u63A8\u8350\u9009\u578B\u4E0E\u843D\u5730\u6B65\u9AA4**\uFF1A\u7ED9\u51FA\u660E\u786E\u63A8\u8350\u7ED3\u8BBA\u3001\u98CE\u9669\u515C\u5E95\u4EE5\u53CA\u6700\u5C0F\u53EF\u9A8C\u8BC1\u7B2C\u4E00\u6B65\u3002
`
  }
];
function sanitizeId(rawId, fallback = "item") {
  const cleaned = String(rawId || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}
function ensureDataSubstrate(dataDir) {
  const paths = getDataPaths(dataDir);
  fs4.mkdirSync(paths.dataDir, { recursive: true });
  fs4.mkdirSync(paths.strategiesDir, { recursive: true });
  fs4.mkdirSync(paths.promptsDir, { recursive: true });
  fs4.mkdirSync(paths.attachmentsDir, { recursive: true });
  fs4.mkdirSync(paths.exportsDir, { recursive: true });
  fs4.mkdirSync(paths.capsWriterDir, { recursive: true });
  if (!fs4.existsSync(paths.profilePath)) {
    fs4.writeFileSync(paths.profilePath, DEFAULT_PROFILE_MD, "utf8");
  }
  if (!fs4.existsSync(paths.confusionPath)) {
    fs4.writeFileSync(paths.confusionPath, "", "utf8");
  }
  const existingStrategies = fs4.readdirSync(paths.strategiesDir).filter((f) => f.endsWith(".json"));
  if (existingStrategies.length === 0) {
    for (const s of DEFAULT_STRATEGIES) {
      fs4.writeFileSync(path4.join(paths.strategiesDir, `${s.id}.json`), `${JSON.stringify(s, null, 2)}
`, "utf8");
    }
  }
  const existingPrompts = fs4.readdirSync(paths.promptsDir).filter((f) => f.endsWith(".md"));
  if (existingPrompts.length === 0) {
    for (const p of DEFAULT_PROMPTS) {
      fs4.writeFileSync(path4.join(paths.promptsDir, `${p.id}.md`), p.content, "utf8");
    }
  }
  return paths;
}
function readProfile(dataDir) {
  const paths = ensureDataSubstrate(dataDir);
  return fs4.readFileSync(paths.profilePath, "utf8");
}
function saveProfile(dataDir, content) {
  const paths = ensureDataSubstrate(dataDir);
  const text = typeof content === "string" ? content : "";
  fs4.writeFileSync(paths.profilePath, text, "utf8");
  return text;
}
function listStrategies(dataDir) {
  const paths = ensureDataSubstrate(dataDir);
  const files = fs4.readdirSync(paths.strategiesDir).filter((f) => f.endsWith(".json"));
  const items = [];
  for (const file of files) {
    try {
      const raw = JSON.parse(fs4.readFileSync(path4.join(paths.strategiesDir, file), "utf8"));
      if (raw && typeof raw.id === "string" && typeof raw.prompt === "string") {
        items.push({
          id: raw.id,
          label: raw.label || raw.id,
          version: raw.version || "1.0",
          defaultSelected: Boolean(raw.defaultSelected),
          order: Number(raw.order) || 99,
          description: raw.description || "",
          prompt: raw.prompt
        });
      }
    } catch {
    }
  }
  items.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return items;
}
function saveStrategy(dataDir, strategy = {}) {
  const paths = ensureDataSubstrate(dataDir);
  const label = typeof strategy.label === "string" ? strategy.label.trim() : "";
  const prompt = typeof strategy.prompt === "string" ? strategy.prompt.trim() : "";
  if (!label) {
    throw new Error("\u8868\u8FBE\u65B9\u5F0F\u540D\u79F0\uFF08label\uFF09\u4E0D\u80FD\u4E3A\u7A7A\u3002");
  }
  if (!prompt) {
    throw new Error("\u8868\u8FBE\u65B9\u5F0F\u6539\u5199\u8981\u6C42\uFF08prompt\uFF09\u4E0D\u80FD\u4E3A\u7A7A\u3002");
  }
  const existingList = listStrategies(dataDir);
  const explicitId = typeof strategy.id === "string" && strategy.id.trim() ? sanitizeId(strategy.id, "") : "";
  let id = explicitId;
  if (!id) {
    const labelSlug = sanitizeId(label, "");
    id = labelSlug || `custom-${Date.now().toString(36)}`;
    if (fs4.existsSync(path4.join(paths.strategiesDir, `${id}.json`))) {
      id = `${id}-${Date.now().toString(36).slice(-4)}-${Math.random().toString(36).slice(2, 4)}`;
    }
  }
  const existingItem = existingList.find((item) => item.id === id) || null;
  const maxOrder = existingList.reduce((max, item) => Math.max(max, Number(item.order) || 0), 0);
  const order = Number.isFinite(Number(strategy.order)) ? Number(strategy.order) : existingItem ? existingItem.order : maxOrder + 1;
  const rawDesc = typeof strategy.description === "string" ? strategy.description.trim() : "";
  const description = rawDesc || prompt.replace(/\s+/g, " ").trim().slice(0, 60);
  const normalized = {
    id,
    label,
    version: typeof strategy.version === "string" && strategy.version.trim() ? strategy.version.trim() : existingItem?.version || "1.0",
    defaultSelected: strategy.defaultSelected !== void 0 ? Boolean(strategy.defaultSelected) : existingItem?.defaultSelected ?? true,
    order,
    description,
    prompt
  };
  fs4.writeFileSync(path4.join(paths.strategiesDir, `${id}.json`), `${JSON.stringify(normalized, null, 2)}
`, "utf8");
  return normalized;
}
function deleteStrategy(dataDir, id) {
  const paths = ensureDataSubstrate(dataDir);
  const cleanId = sanitizeId(id, "");
  if (!cleanId) return { deleted: false, id: "" };
  const target = path4.join(paths.strategiesDir, `${cleanId}.json`);
  if (!fs4.existsSync(target)) return { deleted: false, id: cleanId };
  const files = fs4.readdirSync(paths.strategiesDir).filter((f) => f.endsWith(".json"));
  if (files.length <= 1) {
    throw new Error("\u81F3\u5C11\u9700\u8981\u4FDD\u7559 1 \u4E2A\u8868\u8FBE\u65B9\u5F0F\uFF0C\u65E0\u6CD5\u5220\u9664\u6700\u540E\u4E00\u4E2A\u3002");
  }
  fs4.unlinkSync(target);
  return { deleted: true, id: cleanId };
}
var VALID_CONFUSION_SOURCES = /* @__PURE__ */ new Set(["manual", "auto_detect", "ai_distill"]);
var VALID_CONFUSION_SCOPES = /* @__PURE__ */ new Set(["all", "llm_only"]);
function normalizeConfusionSource(rawSource, fallback = "manual") {
  return VALID_CONFUSION_SOURCES.has(rawSource) ? rawSource : fallback;
}
function normalizeConfusionScope(rawScope, fallback = "all") {
  return VALID_CONFUSION_SCOPES.has(rawScope) ? rawScope : fallback;
}
function listConfusions(dataDir) {
  const paths = ensureDataSubstrate(dataDir);
  const raw = fs4.readFileSync(paths.confusionPath, "utf8");
  const items = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.wrong === "string" && typeof parsed.right === "string") {
        items.push({
          wrong: parsed.wrong,
          right: parsed.right,
          kind: parsed.kind || "other",
          scope: normalizeConfusionScope(parsed.scope, "all"),
          source: normalizeConfusionSource(parsed.source, "manual"),
          note: parsed.note || "",
          hits: Number(parsed.hits) || 1,
          updated_at: parsed.updated_at || (/* @__PURE__ */ new Date(0)).toISOString()
        });
      }
    } catch {
    }
  }
  return items;
}
function writeConfusions(confusionPath, items) {
  const lines = items.map((item) => JSON.stringify(item));
  fs4.writeFileSync(confusionPath, lines.length ? `${lines.join("\n")}
` : "", "utf8");
}
function upsertConfusion(dataDir, entry) {
  const paths = ensureDataSubstrate(dataDir);
  const wrong = typeof entry.wrong === "string" ? entry.wrong.trim() : "";
  const right = typeof entry.right === "string" ? entry.right.trim() : "";
  if (!wrong || !right) {
    throw new Error('Both "wrong" and "right" are required for a confusion entry.');
  }
  const kind = ["zh_homophone", "en_homophone", "mixed", "punctuation", "other"].includes(entry.kind) ? entry.kind : "other";
  const requestedScope = entry.scope ? normalizeConfusionScope(entry.scope, "") : "";
  const requestedSource = entry.source ? normalizeConfusionSource(entry.source, "") : "";
  const note = typeof entry.note === "string" ? entry.note.trim() : "";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const items = listConfusions(dataDir);
  const idx = items.findIndex((item) => item.wrong === wrong && item.right === right);
  let saved;
  if (idx >= 0) {
    const prev = items[idx];
    const nextSource = requestedSource && (prev.source === "auto_detect" || requestedSource === "manual" || requestedSource === "ai_distill") ? requestedSource : prev.source || "manual";
    saved = {
      wrong,
      right,
      kind: entry.kind ? kind : prev.kind,
      scope: requestedScope || prev.scope || "all",
      source: nextSource,
      note: note || prev.note,
      hits: (Number(prev.hits) || 1) + 1,
      updated_at: now
    };
    items[idx] = saved;
  } else {
    saved = {
      wrong,
      right,
      kind,
      scope: requestedScope || "all",
      source: requestedSource || "manual",
      note,
      hits: Number(entry.hits) > 0 ? Math.floor(Number(entry.hits)) : 1,
      updated_at: now
    };
    items.push(saved);
  }
  writeConfusions(paths.confusionPath, items);
  return saved;
}
function deleteConfusion(dataDir, { wrong, right }) {
  const paths = ensureDataSubstrate(dataDir);
  const items = listConfusions(dataDir);
  const filtered = items.filter((item) => !(item.wrong === wrong && item.right === right));
  const deleted = filtered.length !== items.length;
  if (deleted) {
    writeConfusions(paths.confusionPath, filtered);
  }
  return { deleted, remaining: filtered.length };
}
function extractPromptTitle(id, content) {
  const firstHeading = String(content || "").split(/\r?\n/).map((line) => line.trim()).find((line) => line.startsWith("# "));
  return firstHeading ? firstHeading.slice(2).trim() : id;
}
function listPrompts(dataDir) {
  const paths = ensureDataSubstrate(dataDir);
  const files = fs4.readdirSync(paths.promptsDir).filter((f) => f.endsWith(".md")).sort();
  return files.map((file) => {
    const id = file.replace(/\.md$/i, "");
    const fullPath = path4.join(paths.promptsDir, file);
    const content = fs4.readFileSync(fullPath, "utf8");
    const stat = fs4.statSync(fullPath);
    return {
      id,
      title: extractPromptTitle(id, content),
      content,
      updatedAt: stat.mtime.toISOString()
    };
  });
}
function savePrompt(dataDir, { id, title, content }) {
  const paths = ensureDataSubstrate(dataDir);
  const cleanId = sanitizeId(id || title, `prompt-${Date.now()}`);
  let body = typeof content === "string" ? content : "";
  const cleanTitle = typeof title === "string" ? title.trim() : "";
  if (cleanTitle && !body.trimStart().startsWith("# ")) {
    body = `# ${cleanTitle}

${body}`;
  } else if (!body.trim()) {
    body = `# ${cleanTitle || cleanId}

`;
  }
  const normalizedContent = body.endsWith("\n") ? body : `${body}
`;
  fs4.writeFileSync(path4.join(paths.promptsDir, `${cleanId}.md`), normalizedContent, "utf8");
  return {
    id: cleanId,
    title: extractPromptTitle(cleanId, normalizedContent),
    content: normalizedContent,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function deletePrompt(dataDir, id) {
  const paths = ensureDataSubstrate(dataDir);
  const cleanId = sanitizeId(id, "");
  if (!cleanId) return { deleted: false };
  const target = path4.join(paths.promptsDir, `${cleanId}.md`);
  if (!fs4.existsSync(target)) return { deleted: false };
  fs4.unlinkSync(target);
  return { deleted: true, id: cleanId };
}

// core/store/attachments.mjs
import crypto2 from "node:crypto";
import fs5 from "node:fs";
import path5 from "node:path";
import { pathToFileURL } from "node:url";
var MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
var MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/svg+xml": "svg"
};
var EXT_TO_MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml"
};
function sanitizeBaseName(fileName) {
  const base = path5.basename(String(fileName || "screenshot")).replace(/[^A-Za-z0-9._\u4e00-\u9fff-]+/g, "_");
  return base.slice(0, 64) || "screenshot";
}
function saveAttachment(dataDir, { dataBase64, mimeType, fileName } = {}) {
  const paths = ensureDataSubstrate(dataDir);
  let rawBase64 = typeof dataBase64 === "string" ? dataBase64.trim() : "";
  let resolvedMime = typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (dataUrlMatch) {
    if (!resolvedMime) {
      resolvedMime = dataUrlMatch[1].trim().toLowerCase();
    }
    rawBase64 = dataUrlMatch[2].trim();
  }
  if (!resolvedMime && typeof fileName === "string") {
    const ext2 = path5.extname(fileName).toLowerCase().replace(/^\./, "");
    resolvedMime = EXT_TO_MIME[ext2] || "";
  }
  const ext = MIME_TO_EXT[resolvedMime];
  if (!ext) {
    throw new Error(`\u4E0D\u652F\u6301\u7684\u56FE\u7247\u683C\u5F0F: ${resolvedMime || "unknown"}`);
  }
  if (!rawBase64) {
    throw new Error("\u56FE\u7247\u5185\u5BB9\u4E3A\u7A7A\uFF0C\u65E0\u6CD5\u4FDD\u5B58\u9644\u4EF6\u3002");
  }
  const buffer = Buffer.from(rawBase64, "base64");
  if (buffer.length === 0) {
    throw new Error("\u56FE\u7247\u89E3\u7801\u7ED3\u679C\u4E3A\u7A7A\u3002");
  }
  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new Error(`\u56FE\u7247\u8D85\u8FC7 10 MB \u9650\u5236 (${Math.round(buffer.length / 1024)} KB)\u3002`);
  }
  const now = /* @__PURE__ */ new Date();
  const monthDir = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const targetDir = path5.join(paths.attachmentsDir, monthDir);
  fs5.mkdirSync(targetDir, { recursive: true });
  const id = `img_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`;
  const storedName = `${id}.${ext}`;
  const fullPath = path5.resolve(targetDir, storedName);
  fs5.writeFileSync(fullPath, buffer);
  const safeDisplayName = sanitizeBaseName(fileName || storedName);
  return {
    id,
    fileName: safeDisplayName.includes(".") ? safeDisplayName : `${safeDisplayName}.${ext}`,
    mimeType: resolvedMime,
    sizeBytes: buffer.length,
    filePath: fullPath,
    fileUri: pathToFileURL(fullPath).href
  };
}
function deleteAttachment(dataDir, { filePath } = {}) {
  const paths = ensureDataSubstrate(dataDir);
  const rawPath = typeof filePath === "string" ? filePath.trim() : "";
  if (!rawPath) {
    throw new Error("\u9644\u4EF6\u8DEF\u5F84\u4E0D\u80FD\u4E3A\u7A7A\u3002");
  }
  const baseDir = path5.resolve(paths.attachmentsDir);
  const resolved = path5.resolve(rawPath);
  const rel = path5.relative(baseDir, resolved);
  if (!rel || rel.startsWith("..") || path5.isAbsolute(rel)) {
    throw new Error("\u62D2\u7EDD\u5220\u9664 attachments \u76EE\u5F55\u4EE5\u5916\u7684\u6587\u4EF6\u3002");
  }
  if (!fs5.existsSync(resolved)) {
    return { deleted: false, filePath: resolved };
  }
  fs5.unlinkSync(resolved);
  return { deleted: true, filePath: resolved };
}

// core/store/distill.mjs
import fs6 from "node:fs";
import path6 from "node:path";
import { pathToFileURL as pathToFileURL2 } from "node:url";

// core/llm/client.mjs
var REASONING_ERROR_RE = /reasoning|reasoning_effort|effort|thinking/i;
var LlmClientError = class extends Error {
  constructor(message, { code = "LLM_ERROR", status = null, keySlot = null, attempts = 0 } = {}) {
    super(message);
    this.name = "LlmClientError";
    this.code = code;
    this.status = status;
    this.keySlot = keySlot;
    this.attempts = attempts;
  }
};
function normalizeBaseUrl(baseUrl) {
  if (typeof baseUrl !== "string") return "";
  return baseUrl.trim().replace(/\/+$/, "").replace(/\/(responses|chat\/completions)$/i, "");
}
function sleep(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function getKeySlots(providerConfig) {
  const slots = [];
  const primary = typeof providerConfig?.apiKey === "string" ? providerConfig.apiKey.trim() : "";
  if (primary) {
    slots.push({ slot: "primary", key: primary, sameKeyRetry: false });
  }
  const maxFallbacks = Number.isFinite(Number(providerConfig?.maxFallbackAttempts)) && Number(providerConfig.maxFallbackAttempts) >= 0 ? Math.min(Math.floor(Number(providerConfig.maxFallbackAttempts)), 5) : 1;
  const fallbacks = Array.isArray(providerConfig?.fallbackApiKeys) ? providerConfig.fallbackApiKeys.map((k) => typeof k === "string" ? k.trim() : "").filter(Boolean) : [];
  for (let i = 0; i < Math.min(fallbacks.length, maxFallbacks); i += 1) {
    slots.push({ slot: `fallback#${i + 1}`, key: fallbacks[i], sameKeyRetry: false });
  }
  if (fallbacks.length === 0 && maxFallbacks >= 1 && primary) {
    slots.push({ slot: "primary#retry1", key: primary, sameKeyRetry: true });
  }
  return slots;
}
function resolveRetryWaitMs(providerConfig, cleanBaseUrl, retryAfterHeader = null) {
  const hasExplicit = providerConfig?.retryWaitMs !== void 0 && providerConfig?.retryWaitMs !== null && Number.isFinite(Number(providerConfig.retryWaitMs));
  const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(cleanBaseUrl || "");
  const baseWait = hasExplicit ? Math.max(0, Math.min(Math.floor(Number(providerConfig.retryWaitMs)), 6e4)) : isLoopback ? 40 : 5e3;
  let retryAfterMs = 0;
  if (typeof retryAfterHeader === "string" && retryAfterHeader.trim()) {
    const secs = Number(retryAfterHeader.trim());
    if (Number.isFinite(secs) && secs > 0) {
      retryAfterMs = Math.min(Math.ceil(secs * 1e3), 25e3);
    }
  }
  return Math.min(Math.max(baseWait, retryAfterMs), 6e4);
}
function isFailoverEligibleStatus(status, nextSlot = null) {
  if (status === 429 || status >= 500 && status <= 599) return true;
  if ((status === 401 || status === 403) && !nextSlot?.sameKeyRetry) return true;
  return false;
}
function isTimeoutOrNetworkError(err) {
  if (!err) return false;
  if (err.name === "AbortError" || err.name === "TimeoutError") return true;
  if (err instanceof TypeError) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("fetch failed") || msg.includes("timeout") || msg.includes("econn");
}
function extractChatContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.filter((part) => part && typeof part.text === "string" && part.type !== "reasoning_text").map((part) => part.text).join("");
  }
  return "";
}
function extractResponsesText(data) {
  if (!data || typeof data !== "object") return "";
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }
  if (Array.isArray(data.output)) {
    const chunks = [];
    for (const item of data.output) {
      if (!item || typeof item !== "object") continue;
      if (item.type === "reasoning") continue;
      if (item.type === "message" || Array.isArray(item.content)) {
        const contentList = Array.isArray(item.content) ? item.content : [];
        for (const c of contentList) {
          if (!c || typeof c !== "object") continue;
          if (c.type === "reasoning_text") continue;
          if ((c.type === "output_text" || c.type === "text") && typeof c.text === "string") {
            chunks.push(c.text);
          }
        }
      }
    }
    const joined = chunks.join("");
    if (joined.trim()) return joined;
  }
  const fallback = extractChatContent(data.choices?.[0]?.message?.content);
  return fallback || "";
}
function buildProtocolRequest(providerConfig, key, { systemPrompt, userPrompt, model, reasoningEffort, includeReasoning }) {
  const cleanBaseUrl = normalizeBaseUrl(providerConfig.baseUrl);
  const apiFormat = providerConfig.apiFormat || "openai-responses";
  const targetModel = typeof model === "string" && model.trim() || typeof providerConfig.model === "string" && providerConfig.model.trim() || "";
  const effort = reasoningEffort ?? providerConfig.reasoningEffort ?? "low";
  const useReasoning = includeReasoning && effort && effort !== "auto";
  if (apiFormat === "openai-responses") {
    const body = {
      model: targetModel,
      instructions: systemPrompt,
      input: userPrompt
    };
    if (useReasoning) {
      body.reasoning = { effort };
    }
    return {
      url: `${cleanBaseUrl}/responses`,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body,
      usedReasoning: useReasoning,
      parseText: extractResponsesText
    };
  }
  if (apiFormat === "openai-chat") {
    const body = {
      model: targetModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.2
    };
    if (useReasoning) {
      body.reasoning_effort = effort;
    }
    return {
      url: `${cleanBaseUrl}/chat/completions`,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body,
      usedReasoning: useReasoning,
      parseText: (data) => extractChatContent(data?.choices?.[0]?.message?.content)
    };
  }
  if (apiFormat === "gemini-native") {
    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }]
    };
    let usedReasoning = false;
    if (useReasoning) {
      if (effort === "none" || effort === "minimal") {
        body.generationConfig = { thinkingConfig: { thinkingBudget: 0 } };
        usedReasoning = true;
      } else if (effort === "low") {
        body.generationConfig = { thinkingConfig: { thinkingBudget: 1024 } };
        usedReasoning = true;
      } else if (effort === "medium") {
        body.generationConfig = { thinkingConfig: { thinkingBudget: 4096 } };
        usedReasoning = true;
      } else if (effort === "high") {
        body.generationConfig = { thinkingConfig: { thinkingBudget: -1 } };
        usedReasoning = true;
      }
    }
    return {
      url: `${cleanBaseUrl}/models/${encodeURIComponent(targetModel)}:generateContent`,
      headers: {
        "x-goog-api-key": key,
        "Content-Type": "application/json"
      },
      body,
      usedReasoning,
      parseText: (data) => (data?.candidates?.[0]?.content?.parts || []).filter((p) => p && !p.thought && typeof p.text === "string").map((p) => p.text).join("")
    };
  }
  throw new LlmClientError(`Unsupported apiFormat: ${apiFormat}`, { code: "UNSUPPORTED_FORMAT" });
}
async function readResponseSafe(response) {
  const text = await response.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch {
    return { text, json: null };
  }
}
async function callLlm(providerConfig, { systemPrompt, userPrompt, model, reasoningEffort, timeoutMs } = {}) {
  const cleanBaseUrl = normalizeBaseUrl(providerConfig?.baseUrl);
  if (!cleanBaseUrl) {
    throw new LlmClientError("Provider baseUrl is missing.", { code: "CONFIG_INVALID" });
  }
  const effectiveModel = typeof model === "string" && model.trim() || typeof providerConfig?.model === "string" && providerConfig.model.trim() || "";
  if (!effectiveModel) {
    throw new LlmClientError("Model is not configured.", { code: "MODEL_NOT_CONFIGURED" });
  }
  const keySlots = getKeySlots(providerConfig);
  if (keySlots.length === 0) {
    throw new LlmClientError("API key is missing.", { code: "API_KEY_MISSING" });
  }
  const effectiveTimeout = Number(timeoutMs) || Number(providerConfig.timeoutMs) || 9e4;
  let attempts = 0;
  let lastErr = null;
  for (let idx = 0; idx < keySlots.length; idx += 1) {
    const { slot, key } = keySlots[idx];
    const nextSlot = idx + 1 < keySlots.length ? keySlots[idx + 1] : null;
    let includeReasoning = true;
    for (let pass = 0; pass < 2; pass += 1) {
      const reqSpec = buildProtocolRequest(providerConfig, key, {
        systemPrompt,
        userPrompt,
        model: effectiveModel,
        reasoningEffort,
        includeReasoning
      });
      attempts += 1;
      try {
        const res = await fetch(reqSpec.url, {
          method: "POST",
          headers: reqSpec.headers,
          body: JSON.stringify(reqSpec.body),
          signal: AbortSignal.timeout(effectiveTimeout)
        });
        const { text: rawBody, json } = await readResponseSafe(res);
        if (res.ok) {
          if (!json) {
            throw new LlmClientError("Upstream returned non-JSON success payload.", {
              code: "INVALID_RESPONSE",
              status: res.status,
              keySlot: slot,
              attempts
            });
          }
          const extracted = reqSpec.parseText(json);
          return {
            text: typeof extracted === "string" ? extracted : "",
            keySlot: slot,
            attempts,
            downgradedReasoning: !includeReasoning
          };
        }
        if (res.status === 400 && pass === 0 && reqSpec.usedReasoning && REASONING_ERROR_RE.test(rawBody)) {
          includeReasoning = false;
          continue;
        }
        const errMsg = json?.error?.message || json?.message || rawBody.slice(0, 240) || `HTTP ${res.status}`;
        lastErr = new LlmClientError(`LLM request failed (${res.status}): ${errMsg}`, {
          code: res.status === 400 ? "BAD_REQUEST" : res.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR",
          status: res.status,
          keySlot: slot,
          attempts
        });
        if (res.status === 400) {
          throw lastErr;
        }
        if (nextSlot && isFailoverEligibleStatus(res.status, nextSlot)) {
          await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl, res.headers?.get?.("retry-after")));
          break;
        }
        throw lastErr;
      } catch (err) {
        if (err instanceof LlmClientError) {
          lastErr = err;
          if (!nextSlot || !isFailoverEligibleStatus(err.status, nextSlot)) {
            throw err;
          }
          await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl));
          break;
        }
        const isTimedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
        const wrapped = new LlmClientError(
          isTimedOut ? `LLM request timed out after ${effectiveTimeout}ms` : `LLM network error: ${err?.message || String(err)}`,
          {
            code: isTimedOut ? "TIMEOUT" : "NETWORK_ERROR",
            keySlot: slot,
            attempts
          }
        );
        lastErr = wrapped;
        const skipSlowSameKeyTimeout = Boolean(nextSlot?.sameKeyRetry && isTimedOut && effectiveTimeout >= 45e3);
        if (nextSlot && isTimeoutOrNetworkError(err) && !skipSlowSameKeyTimeout) {
          await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl));
          break;
        }
        throw wrapped;
      }
    }
  }
  throw lastErr || new LlmClientError("LLM request failed.", { code: "LLM_ERROR", attempts });
}
async function listModels(providerConfig) {
  const cleanBaseUrl = normalizeBaseUrl(providerConfig?.baseUrl);
  if (!cleanBaseUrl) {
    throw new LlmClientError("Provider baseUrl is missing.", { code: "CONFIG_INVALID" });
  }
  const keySlots = getKeySlots(providerConfig);
  if (keySlots.length === 0) {
    throw new LlmClientError("API key is missing.", { code: "API_KEY_MISSING" });
  }
  const apiFormat = providerConfig.apiFormat || "openai-responses";
  const timeoutMs = Math.min(Math.max(Number(providerConfig.timeoutMs) || 45e3, 3e4), 6e4);
  let attempts = 0;
  let lastErr = null;
  for (let idx = 0; idx < keySlots.length; idx += 1) {
    const { slot, key } = keySlots[idx];
    const nextSlot = idx + 1 < keySlots.length ? keySlots[idx + 1] : null;
    attempts += 1;
    const headers = apiFormat === "gemini-native" ? { "x-goog-api-key": key } : { Authorization: `Bearer ${key}` };
    try {
      const res = await fetch(`${cleanBaseUrl}/models`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(timeoutMs)
      });
      const { text: rawBody, json } = await readResponseSafe(res);
      if (res.ok && json) {
        const models = apiFormat === "gemini-native" ? (json.models || []).map((m) => String(m.name || "").replace(/^models\//, "")).filter(Boolean).sort() : (json.data || []).map((m) => m?.id).filter(Boolean).sort();
        return { models, keySlot: slot, attempts };
      }
      const errMsg = json?.error?.message || json?.message || rawBody.slice(0, 240) || `HTTP ${res.status}`;
      lastErr = new LlmClientError(`List models failed (${res.status}): ${errMsg}`, {
        code: res.status === 400 ? "BAD_REQUEST" : "HTTP_ERROR",
        status: res.status,
        keySlot: slot,
        attempts
      });
      if (nextSlot && isFailoverEligibleStatus(res.status, nextSlot)) {
        await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl, res.headers?.get?.("retry-after")));
        continue;
      }
      throw lastErr;
    } catch (err) {
      if (err instanceof LlmClientError) {
        lastErr = err;
        if (!nextSlot || !isFailoverEligibleStatus(err.status, nextSlot)) {
          throw err;
        }
        await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl));
        continue;
      }
      const wrapped = new LlmClientError(`List models network error: ${err?.message || String(err)}`, {
        code: err?.name === "TimeoutError" || err?.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR",
        keySlot: slot,
        attempts
      });
      lastErr = wrapped;
      if (nextSlot && isTimeoutOrNetworkError(err)) {
        await sleep(resolveRetryWaitMs(providerConfig, cleanBaseUrl));
        continue;
      }
      throw wrapped;
    }
  }
  throw lastErr || new LlmClientError("List models failed.", { code: "LLM_ERROR", attempts });
}

// core/analysis/trace-audit.mjs
var NOISY_TOKEN_RE2 = /^(?:Q\d+[a-z]?|V\d+(?:\.\d+)?|P\d+)$/i;
var NOISY_LEXICON_WORDS = /* @__PURE__ */ new Set(["waiting", "auto", "deep", "first", "second", "third"]);
var HIGH_RISK_EN_WORDS = /* @__PURE__ */ new Set([
  "get",
  "two",
  "one",
  "set",
  "run",
  "remain",
  "realm",
  "steam",
  "prob",
  "first",
  "deep",
  "auto",
  "hub",
  "build",
  "paper",
  "report",
  "input",
  "test",
  "code",
  "file",
  "data",
  "list",
  "name",
  "time",
  "line",
  "note",
  "work",
  "plan",
  "view",
  "mode",
  "type",
  "form",
  "rule",
  "link",
  "path",
  "root",
  "host",
  "port",
  "user",
  "chat",
  "text",
  "copy",
  "send",
  "save",
  "load",
  "open",
  "read",
  "edit",
  "push",
  "pull",
  "sync",
  "diff",
  "log",
  "tag",
  "map",
  "key",
  "box",
  "bar",
  "tab",
  "app",
  "doc",
  "web",
  "url",
  "api",
  "skill",
  "agent",
  "graph",
  "check",
  "start",
  "stop",
  "wait",
  "waiting"
]);
var HIGH_RISK_ZH_WORDS = /* @__PURE__ */ new Set([
  "\u7B2C\u4E00\u4F4D",
  "\u524D\u51E0\u5929",
  "\u6237\u53E3",
  "\u53CD\u653B",
  "\u7136\u540E",
  "\u5C31\u662F",
  "\u8FD9\u4E2A",
  "\u90A3\u4E2A",
  "\u53EF\u4EE5",
  "\u95EE\u9898",
  "\u6587\u4EF6",
  "\u7CFB\u7EDF",
  "\u4EE3\u7801",
  "\u6A21\u578B",
  "\u5BF9\u8BDD",
  "\u9879\u76EE",
  "\u65B9\u6CD5",
  "\u5185\u5BB9",
  "\u7ED3\u679C",
  "\u65F6\u95F4",
  "\u5730\u65B9",
  "\u4E1C\u897F",
  "\u5E94\u8BE5",
  "\u5DF2\u7ECF",
  "\u73B0\u5728",
  "\u4E4B\u540E",
  "\u4E4B\u524D",
  "\u91CC\u9762",
  "\u4E0B\u9762",
  "\u4E0A\u9762"
]);
function levenshteinDistance(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  const n = s.length;
  const m = t.length;
  if (n === 0) return m;
  if (m === 0) return n;
  let prev = new Uint16Array(m + 1);
  let curr = new Uint16Array(m + 1);
  for (let j = 0; j <= m; j += 1) prev[j] = j;
  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= m; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[m];
}
function osaDistance(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  const n = s.length;
  const m = t.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 0; i <= n; i += 1) dp[i][0] = i;
  for (let j = 0; j <= m; j += 1) dp[0][j] = j;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[n][m];
}
function normSim(a, b, useOsa = false) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  const dist = useOsa ? osaDistance(a, b) : levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}
function phoneticSkeleton(str) {
  const raw = String(str || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!raw) return "";
  return raw.replace(/ph/g, "f").replace(/ck/g, "k").replace(/qu/g, "kw").replace(/gh/g, "g").replace(/th/g, "t").replace(/sh|ch|ti(?=[ao])/g, "s").replace(/dge|ge|gi/g, "j").replace(/x/g, "ks").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/z/g, "s").replace(/v/g, "f").replace(/w/g, "u").replace(/y/g, "i").replace(/(.)\1+/g, "$1");
}
function consonantSkeleton(str) {
  const sk = phoneticSkeleton(str);
  if (!sk) return "";
  return sk.replace(/[aeiou]/g, "") || sk;
}
function hasCjk(str) {
  return /[\u4e00-\u9fff]/.test(str);
}
function extractAsciiPieces(str) {
  return (String(str || "").toLowerCase().match(/[a-z0-9]+/g) || []).filter(Boolean);
}
function computePhoneticSimilarity(wrong, right) {
  const w = String(wrong || "").trim();
  const r = String(right || "").trim();
  if (!w || !r) return { score: 0, kind: "other", method: "empty" };
  const wCjk = hasCjk(w);
  const rCjk = hasCjk(r);
  if (wCjk && rCjk) {
    const wClean = w.replace(/\s+/g, "");
    const rClean = r.replace(/\s+/g, "");
    const setW = new Set(wClean);
    let overlap = 0;
    for (const ch of rClean) {
      if (setW.has(ch)) overlap += 1;
    }
    const charRatio = overlap / Math.max(wClean.length, rClean.length, 1);
    const editSim = normSim(wClean, rClean, false);
    const lenRatio = Math.min(wClean.length, rClean.length) / Math.max(wClean.length, rClean.length, 1);
    const score = Number(Math.max(editSim, charRatio * 0.9, lenRatio >= 0.75 && overlap >= 1 ? 0.52 : 0).toFixed(3));
    return { score, kind: "zh_homophone", method: "cjk_overlap" };
  }
  if (wCjk || rCjk) {
    const wTokens = extractAsciiPieces(w);
    const rTokens = extractAsciiPieces(r);
    let tokenSim = 0;
    if (wTokens.length > 0 && rTokens.length > 0) {
      const wJoin = wTokens.join("");
      const rJoin = rTokens.join("");
      const lastMatch = wTokens[wTokens.length - 1] === rTokens[rTokens.length - 1] ? 0.65 : 0;
      const firstMatch = wTokens[0][0] === rTokens[0][0] ? 0.48 : 0;
      tokenSim = Math.max(normSim(wJoin, rJoin, true), lastMatch, firstMatch);
    }
    return { score: Number(tokenSim.toFixed(3)), kind: "mixed", method: "mixed_token" };
  }
  const wAscii = w.toLowerCase().replace(/[^a-z0-9]/g, "");
  const rAscii = r.toLowerCase().replace(/[^a-z0-9]/g, "");
  const rawSim = normSim(wAscii, rAscii, true);
  const phonSim = normSim(phoneticSkeleton(wAscii), phoneticSkeleton(rAscii), true);
  let consSim = 0;
  if (wAscii.length >= 4 && rAscii.length >= 4) {
    const cW = consonantSkeleton(wAscii);
    const cR = consonantSkeleton(rAscii);
    if (cW.length >= 3 && cR.length >= 3) {
      consSim = normSim(cW, cR, true) * 0.92;
    }
  }
  let method = "orthographic";
  let best = rawSim;
  if (phonSim > best) {
    best = phonSim;
    method = "phonetic_skeleton";
  }
  if (consSim > best) {
    best = consSim;
    method = "consonant_skeleton";
  }
  return { score: Number(best.toFixed(3)), kind: "en_homophone", method };
}
function classifyConfusionScope(wrong, right = "") {
  const cleanWrong = String(wrong || "").trim();
  const cleanRight = String(right || "").trim();
  if (!cleanWrong) return { recommendedScope: "llm_only", reason: "empty_pattern" };
  if (/^[\x00-\x7F]+$/.test(cleanWrong)) {
    const compact = cleanWrong.replace(/[^A-Za-z0-9]/g, "");
    if (compact.length <= 2) {
      return { recommendedScope: "llm_only", reason: "short_ascii_collision_risk" };
    }
    if (!/\s/.test(cleanWrong) && HIGH_RISK_EN_WORDS.has(cleanWrong.toLowerCase())) {
      return { recommendedScope: "llm_only", reason: "common_english_word" };
    }
  } else if (HIGH_RISK_ZH_WORDS.has(cleanWrong)) {
    return { recommendedScope: "llm_only", reason: "common_chinese_word" };
  }
  if (cleanWrong.length <= 2 && cleanRight && cleanWrong.toLowerCase() !== cleanRight.toLowerCase()) {
    return { recommendedScope: "llm_only", reason: "ultra_short_pattern" };
  }
  return { recommendedScope: "all", reason: "phrase_or_rare_pattern" };
}
function auditLexicon(topLexicon = []) {
  const noisyTokens = [];
  const byLower = /* @__PURE__ */ new Map();
  const asciiTerms = [];
  for (const item of Array.isArray(topLexicon) ? topLexicon : []) {
    const term = String(item?.term || "").trim();
    if (!term) continue;
    if (NOISY_TOKEN_RE2.test(term) || NOISY_LEXICON_WORDS.has(term.toLowerCase())) {
      noisyTokens.push(term);
    }
    const lower = term.toLowerCase();
    if (!byLower.has(lower)) byLower.set(lower, []);
    byLower.get(lower).push(term);
    if (/^[A-Za-z][A-Za-z0-9._-]{3,40}$/.test(term)) {
      asciiTerms.push(term);
    }
  }
  const caseDuplicates = [];
  for (const [lower, variants] of byLower.entries()) {
    if (variants.length > 1) {
      caseDuplicates.push({ key: lower, variants });
    }
  }
  const nearDuplicates = [];
  const seenPairs = /* @__PURE__ */ new Set();
  for (let i = 0; i < asciiTerms.length; i += 1) {
    for (let j = i + 1; j < asciiTerms.length; j += 1) {
      const a = asciiTerms[i];
      const b = asciiTerms[j];
      if (a.toLowerCase() === b.toLowerCase()) continue;
      if (Math.abs(a.length - b.length) > 1) continue;
      if (levenshteinDistance(a.toLowerCase(), b.toLowerCase()) === 1) {
        const pairKey = [a.toLowerCase(), b.toLowerCase()].sort().join("::");
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          nearDuplicates.push([a, b]);
        }
      }
    }
  }
  return { noisyTokens, caseDuplicates, nearDuplicates };
}
function parseReplacedFromDiff(diffStr) {
  const match = String(diffStr || "").match(/replaced=(\[[^\]]*\])/);
  if (!match) return [];
  try {
    const arr = JSON.parse(match[1]);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function extractAsciiTokensAndBigrams(text) {
  const out = [];
  const spans = String(text || "").match(/[A-Za-z][A-Za-z0-9._-]*(?:\s+[A-Za-z][A-Za-z0-9._-]*)*/g) || [];
  for (const span of spans) {
    const words = span.split(/\s+/).map((w) => w.replace(/^[._-]+|[._-]+$/g, "")).filter((w) => w.length >= 2 && w.length <= 32 && !NOISY_TOKEN_RE2.test(w));
    for (let i = 0; i < words.length; i += 1) {
      if (words[i].length >= 3) {
        out.push(words[i]);
      }
      if (i + 1 < words.length) {
        out.push(`${words[i]} ${words[i + 1]}`);
      }
    }
  }
  return out;
}
function textContainsInsensitive(haystack, needle) {
  const h = String(haystack || "").toLowerCase();
  const n = String(needle || "").trim().toLowerCase();
  return Boolean(n && h.includes(n));
}
function auditTraces({
  db,
  dataDir,
  traces = null,
  limit = 50,
  includeDistilled = false,
  includeExisting = false
} = {}) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  let targetTraces = Array.isArray(traces) ? traces : null;
  if (!targetTraces) {
    if (includeDistilled) {
      targetTraces = listRecentTraces(db, safeLimit);
    } else {
      const undistilled = listUndistilledTraces(db, safeLimit);
      targetTraces = undistilled.length > 0 ? undistilled : listRecentTraces(db, safeLimit);
    }
  }
  const existingConfusions = listConfusions(dataDir);
  const existingKeys = new Set(
    existingConfusions.map((c) => `${String(c.wrong || "").toLowerCase()}::${String(c.right || "").toLowerCase()}`)
  );
  const topLexicon = listTopLexicon(db, 200);
  const knownTargets = Array.from(
    /* @__PURE__ */ new Set([
      ...existingConfusions.map((c) => c.right),
      ...topLexicon.map((t) => t.term)
    ])
  ).filter((t) => typeof t === "string" && t.trim().length >= 3 && !NOISY_TOKEN_RE2.test(t));
  const suspectedMap = /* @__PURE__ */ new Map();
  let emptyCtxCount = 0;
  let duplicateCommitCount = 0;
  const strategyStats = {};
  const recordSuspected = ({ wrong, right, source, traceId, simInfo }) => {
    const cleanW = String(wrong || "").trim();
    const cleanR = String(right || "").trim();
    if (!cleanW || !cleanR || cleanW.toLowerCase() === cleanR.toLowerCase()) return;
    if (cleanW.length > 28 || cleanR.length > 28) return;
    if (NOISY_TOKEN_RE2.test(cleanW) || NOISY_TOKEN_RE2.test(cleanR)) return;
    const key = `${cleanW.toLowerCase()}::${cleanR.toLowerCase()}`;
    const alreadyRecorded = existingKeys.has(key);
    if (alreadyRecorded && !includeExisting) return;
    const scopeInfo = classifyConfusionScope(cleanW, cleanR);
    let item = suspectedMap.get(key);
    if (!item) {
      item = {
        wrong: cleanW,
        right: cleanR,
        kind: simInfo.kind,
        similarity: simInfo.score,
        method: simInfo.method,
        recommendedScope: scopeInfo.recommendedScope,
        scopeReason: scopeInfo.reason,
        occurrences: 0,
        evidenceSources: [],
        sampleTraceIds: [],
        alreadyRecorded
      };
      suspectedMap.set(key, item);
    }
    item.occurrences += 1;
    if (!item.evidenceSources.includes(source)) {
      item.evidenceSources.push(source);
    }
    if (traceId && item.sampleTraceIds.length < 3 && !item.sampleTraceIds.includes(traceId)) {
      item.sampleTraceIds.push(traceId);
    }
    if (simInfo.score > item.similarity) {
      item.similarity = simInfo.score;
      item.kind = simInfo.kind;
      item.method = simInfo.method;
    }
  };
  for (let i = 0; i < targetTraces.length; i += 1) {
    const tr = targetTraces[i];
    const raw = String(tr.raw_input || "");
    const final = String(tr.final_text || "");
    const cands = Array.isArray(tr.candidates) ? tr.candidates : [];
    if (!String(tr.context_excerpt || "").trim()) {
      emptyCtxCount += 1;
    }
    const prev = i > 0 ? targetTraces[i - 1] : null;
    if (prev && prev.raw_input === tr.raw_input && prev.final_text === tr.final_text && Math.abs(Date.parse(prev.created_at) - Date.parse(tr.created_at)) <= 6e4) {
      duplicateCommitCount += 1;
    }
    for (const c of cands) {
      if (!c || !c.strategy_id) continue;
      const st = strategyStats[c.strategy_id] = strategyStats[c.strategy_id] || {
        total: 0,
        errors: 0,
        sumMs: 0,
        maxMs: 0
      };
      st.total += 1;
      if (c.error) st.errors += 1;
      else if (Number.isFinite(Number(c.latency_ms))) {
        const ms = Number(c.latency_ms);
        st.sumMs += ms;
        if (ms > st.maxMs) st.maxMs = ms;
      }
      for (const corr of Array.isArray(c.corrections) ? c.corrections : []) {
        const from = String(corr?.from || "").trim();
        const to = String(corr?.to || "").trim();
        if (!from || !to || from.length > 28 || to.length > 28) continue;
        if (textContainsInsensitive(final, to) && !textContainsInsensitive(final, from)) {
          const simInfo = computePhoneticSimilarity(from, to);
          if (simInfo.score >= 0.35 || hasCjk(from)) {
            recordSuspected({ wrong: from, right: to, source: "candidate_correction", traceId: tr.trace_id, simInfo });
          }
        }
      }
    }
    const effectiveDiff = typeof tr.edit_diff_summary === "string" && tr.edit_diff_summary.trim() ? tr.edit_diff_summary.trim() : tr.chosen_source === "manual" ? summarizeFinalEdits({
      rawInput: raw,
      candidates: cands,
      chosenSource: tr.chosen_source,
      finalText: final
    }) : "";
    for (const rep of parseReplacedFromDiff(effectiveDiff)) {
      const from = String(rep?.from || "").trim();
      const to = String(rep?.to || "").trim();
      if (!from || !to || from.length > 28 || to.length > 28) continue;
      const simInfo = computePhoneticSimilarity(from, to);
      if (simInfo.score >= 0.42) {
        recordSuspected({ wrong: from, right: to, source: "edit_diff", traceId: tr.trace_id, simInfo });
      }
    }
    const rawAsciiCandidates = extractAsciiTokensAndBigrams(raw).filter((tok) => !textContainsInsensitive(final, tok));
    const finalAsciiPool = Array.from(
      /* @__PURE__ */ new Set([
        ...extractAsciiTokensAndBigrams(final).filter((tok) => !textContainsInsensitive(raw, tok)),
        ...knownTargets.filter((kt) => /^[\x00-\x7F]+$/.test(kt) && textContainsInsensitive(final, kt) && !textContainsInsensitive(raw, kt))
      ])
    );
    for (const rawTok of rawAsciiCandidates) {
      let bestMatch = null;
      let bestSim = null;
      for (const targetTok of finalAsciiPool) {
        const simInfo = computePhoneticSimilarity(rawTok, targetTok);
        if (simInfo.score >= 0.6 && (!bestSim || simInfo.score > bestSim.score)) {
          bestSim = simInfo;
          bestMatch = targetTok;
        }
      }
      if (bestMatch && bestSim) {
        recordSuspected({
          wrong: rawTok,
          right: bestMatch,
          source: "raw_final_phonetic",
          traceId: tr.trace_id,
          simInfo: bestSim
        });
      }
    }
  }
  const suspectedConfusions = Array.from(suspectedMap.values()).sort((a, b) => {
    if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
    return b.similarity - a.similarity;
  });
  return {
    traceCount: targetTraces.length,
    includeDistilled,
    telemetry: {
      emptyCtxCount,
      duplicateCommitCount,
      strategyStats
    },
    suspectedConfusions,
    lexiconAnomalies: auditLexicon(topLexicon)
  };
}

// core/store/distill.mjs
var ALLOWED_KINDS = /* @__PURE__ */ new Set(["zh_homophone", "en_homophone", "mixed", "punctuation", "other"]);
var ALLOWED_SCOPES = /* @__PURE__ */ new Set(["all", "llm_only"]);
var NOISY_LEXICON_RE = /^(?:Q\d+[a-z]?|V\d+(?:\.\d+)?|P\d+)$/i;
function normalizeDistillScopes(rawScopes = {}) {
  const src = rawScopes && typeof rawScopes === "object" ? rawScopes : {};
  const priors = src.priors !== void 0 ? Boolean(src.priors) : true;
  const strategies = src.strategies !== void 0 ? Boolean(src.strategies) : false;
  const profile = src.profile !== void 0 ? Boolean(src.profile) : false;
  const engineering = src.engineering !== void 0 ? Boolean(src.engineering) : false;
  if (!priors && !strategies && !profile && !engineering) {
    return { priors: true, strategies: false, profile: false, engineering: false };
  }
  return { priors, strategies, profile, engineering };
}
function parseDistillJson(rawText) {
  let cleaned = String(rawText || "").trim();
  const fenced = cleaned.match(/^```(?:json|markdown|md|text)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced) {
    cleaned = fenced[1].trim();
  }
  const tryParse = (str) => {
    try {
      const obj = JSON.parse(str);
      return obj && typeof obj === "object" ? obj : null;
    } catch {
      return null;
    }
  };
  let parsed = tryParse(cleaned);
  if (!parsed) {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      parsed = tryParse(cleaned.slice(first, last + 1));
    }
  }
  return parsed || {};
}
function extractBaseStrategyFromDiff(editDiffSummary) {
  const m = String(editDiffSummary || "").match(/(?:^|\|\s*)base=([^\s|]+)/);
  return m ? m[1].trim() : "";
}
function resolveTraceBaseCandidate(tr) {
  const cands = Array.isArray(tr?.candidates) ? tr.candidates : [];
  if (cands.length === 0) return null;
  const fromDiff = extractBaseStrategyFromDiff(tr?.edit_diff_summary);
  const targetId = fromDiff && fromDiff !== "scratch" && fromDiff !== "raw" ? fromDiff : tr?.chosen_source && tr.chosen_source !== "manual" && tr.chosen_source !== "raw" ? tr.chosen_source : "";
  if (!targetId) return null;
  const matched = cands.find((c) => c && c.strategy_id === targetId && typeof c.text === "string" && c.text.trim());
  return matched ? { strategyId: matched.strategy_id, text: matched.text.trim() } : null;
}
function selectTargetTraces(db, limit = 25) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 25, 50));
  const undistilled = listUndistilledTraces(db, safeLimit);
  const undistilledCount = countUndistilledTraces(db);
  const targetTraces = undistilled.length > 0 ? undistilled : listRecentTraces(db, safeLimit);
  const alreadyDistilled = undistilled.length === 0 && targetTraces.length > 0;
  return { targetTraces, undistilledCount, alreadyDistilled };
}
async function previewTraceDistillation({
  db,
  dataDir,
  config,
  limit = 25,
  scopes,
  userInstruction = "",
  llmCall = callLlm
} = {}) {
  const normalizedScopes = normalizeDistillScopes(scopes);
  const cleanInstruction = typeof userInstruction === "string" ? userInstruction.trim().slice(0, 1200) : "";
  const { targetTraces, undistilledCount, alreadyDistilled } = selectTargetTraces(db, limit);
  if (targetTraces.length === 0) {
    return {
      traceIds: [],
      traceCount: 0,
      undistilledCount: 0,
      alreadyDistilled: false,
      reasoningEffort: "high",
      scopes: normalizedScopes,
      confusions: [],
      terms: [],
      strategyPatches: [],
      profilePatch: null
    };
  }
  const activeId = config?.activeProvider;
  const provider = config?.providers?.[activeId] || Object.values(config?.providers || {})[0];
  if (!provider || !provider.model || !String(provider.model).trim()) {
    throw new LlmClientError("Model is not configured. Open Settings and fetch models first.", {
      code: "MODEL_NOT_CONFIGURED"
    });
  }
  const existingConfusions = listConfusions(dataDir);
  const existingLexicon = listTopLexicon(db, 200);
  const existingStrategies = listStrategies(dataDir);
  const existingPairs = new Set(existingConfusions.map((c) => `${c.wrong}::${c.right}`));
  const existingTerms = new Set(existingLexicon.map((t) => t.term.toLowerCase()));
  const fullProfile = readProfile(dataDir);
  const traceSamples = targetTraces.map((tr) => {
    const baseCand = resolveTraceBaseCandidate(tr);
    const editDiff = typeof tr.edit_diff_summary === "string" ? tr.edit_diff_summary.trim() : "";
    const hasVisualContext = Array.isArray(tr.tags) && tr.tags.includes("has_image");
    const deliveryMeta = typeof tr.outcome_note === "string" ? tr.outcome_note.trim() : "";
    return {
      raw: String(tr.raw_input || "").trim().slice(0, 600),
      ...baseCand ? { baseStrategy: baseCand.strategyId, baseCandidate: baseCand.text.slice(0, 600) } : {},
      final: String(tr.final_text || "").trim().slice(0, 600),
      chosen: tr.chosen_source,
      ...editDiff ? { editDiff: editDiff.slice(0, 500) } : {},
      ...hasVisualContext ? { hasVisualContext: true } : {},
      ...deliveryMeta ? { deliveryMeta: deliveryMeta.slice(0, 160) } : {}
    };
  });
  const allowedRules = [];
  if (normalizedScopes.priors) {
    allowedRules.push(
      '- confusions\uFF08ASR \u8BEF\u8F6C\u5BF9\uFF09\uFF1A\u53EA\u6536\u5F55\u660E\u786E\u7684\u540C\u97F3/\u8FD1\u97F3/\u4E2D\u82F1\u6DF7\u8BF4\u8BEF\u8F6C\uFF08\u4F8B\u5982 "Jimmy" -> "Gemini"\u3001"\u8BCD\u8868"\u88AB\u5199\u6210"\u8BCD\u6807"\uFF09\uFF0C\u7EDD\u4E0D\u6536\u5F55\u6574\u53E5\u6539\u5199\u6216\u98CE\u683C\u6DA6\u8272\u5DEE\u5F02\u3002',
      "- terms\uFF08\u9AD8\u9891\u4E13\u540D/\u884C\u4E1A\u8BCD\uFF09\uFF1A\u53EA\u6536\u5F55\u7528\u6237\u771F\u5B9E\u9AD8\u9891\u4F7F\u7528\u7684\u4E13\u6709\u540D\u8BCD\u3001\u9879\u76EE\u4EE3\u53F7\u3001\u6280\u672F\u672F\u8BED\u3001\u4E2D\u6587\u56FA\u5B9A\u6982\u5FF5\u8BCD\uFF082-24\u5B57\u7B26\uFF09\uFF1B\u7EDD\u4E0D\u6536\u5F55\u5E38\u89C1\u865A\u8BCD\u3001\u52A8\u8BCD\u77ED\u8BED\u6216\u6CDB\u5316\u8BCD\u3002"
    );
  } else {
    allowedRules.push("- confusions \u4E0E terms \u672C\u8F6E\u672A\u6388\u6743\u4FEE\u6539\uFF0C\u8BF7\u56FA\u5B9A\u8FD4\u56DE\u7A7A\u6570\u7EC4 `[]`\u3002");
  }
  if (normalizedScopes.strategies) {
    allowedRules.push(
      "- strategyPatches\uFF08\u8868\u8FBE\u65B9\u5F0F Prompt \u4F18\u5316\uFF09\uFF1A\u5BF9\u6BD4\u7528\u6237\u6700\u7EC8\u91C7\u7528\u6216\u624B\u52A8\u6539\u5199\u540E\u7684\u63AA\u8F9E\u98CE\u683C\uFF0C\u4EC5\u5728\u67D0\u6761\u73B0\u6709\u8868\u8FBE\u65B9\u5F0F\uFF08\u4FDD\u7559\u539F `id`\uFF09\u786E\u5B9E\u6709\u660E\u786E\u6539\u5199\u504F\u5DEE\u3001\u6216\u660E\u663E\u7F3A\u5931\u67D0\u79CD\u5E38\u7528\u98CE\u683C\u65F6\uFF0C\u63D0\u51FA\u9AD8\u7F6E\u4FE1\u5EA6\u4FEE\u6539\u6216\u65B0\u589E\u3002\u4E0D\u9700\u6539\u52A8\u7684\u8868\u8FBE\u65B9\u5F0F\u4E0D\u8981\u5217\u5165\u3002"
    );
  } else {
    allowedRules.push("- strategyPatches \u672C\u8F6E\u672A\u6388\u6743\u4FEE\u6539\uFF0C\u8BF7\u56FA\u5B9A\u8FD4\u56DE\u7A7A\u6570\u7EC4 `[]`\u3002");
  }
  if (normalizedScopes.profile) {
    allowedRules.push(
      "- profilePatch\uFF08\u4E2A\u4EBA\u753B\u50CF\u66F4\u65B0\uFF09\uFF1A\u82E5\u8F68\u8FF9\u4F53\u73B0\u4E86\u6301\u4E45\u6027\u7684\u4E2A\u4EBA\u80CC\u666F\u3001\u5E38\u9A7B\u9879\u76EE\u4EE3\u53F7\u6216\u79F0\u547C\u504F\u597D\u53D8\u5316\uFF0C\u7ED9\u51FA\u5B8C\u6574\u66F4\u65B0\u540E\u7684 `profile.md` \u6587\u672C\uFF08`content`\uFF09\u4E0E `note`\uFF1B\u65E0\u5FC5\u8981\u6539\u52A8\u65F6\u8BBE\u4E3A `null`\u3002"
    );
  } else {
    allowedRules.push("- profilePatch \u672C\u8F6E\u672A\u6388\u6743\u4FEE\u6539\uFF0C\u8BF7\u56FA\u5B9A\u8FD4\u56DE `null`\u3002");
  }
  const sections = [
    "\u4F60\u662F\u7528\u6237\u7684\u4E2A\u4EBA ASR \u8F93\u5165\u771F\u503C\u5E93\u6DF1\u5EA6\u8FDB\u5316\u4E0E\u79BB\u7EBF\u63D0\u7EAF\u52A9\u624B\u3002",
    "\u8BF7\u5BF9\u6BD4\u7528\u6237\u6700\u8FD1\u7CBE\u70BC\u8F68\u8FF9\u4E2D\u7684\u201C\u539F\u59CB\u53E3\u8FF0 (raw)\u201D\u4E0E\u201C\u6700\u7EC8\u786E\u8BA4\u53D1\u9001 (final)\u201D\u53CA `chosen` \u91C7\u7EB3\u6765\u6E90\uFF0C\u5728**\u4E25\u683C\u9075\u5B88\u6388\u6743\u4FEE\u6539\u8303\u56F4**\u7684\u524D\u63D0\u4E0B\u7ED9\u51FA\u7CBE\u51C6\u3001\u514B\u5236\u3001\u9AD8\u7F6E\u4FE1\u5EA6\u7684\u4F18\u5316\u5EFA\u8BAE\u3002",
    "",
    "## \u6388\u6743\u8303\u56F4\u4E0E\u7B5B\u9009\u539F\u5219",
    ...allowedRules,
    "\uFF08\u4E0E\u5DF2\u6709\u5148\u9A8C\u5B8C\u5168\u91CD\u590D\u6216\u65E0\u628A\u63E1\u7684\u5185\u5BB9\u4E0D\u8981\u786C\u51D1\uFF0C\u5B81\u7F3A\u6BCB\u6EE5\u3002\uFF09",
    "",
    "## \u7EC8\u7A3F\u624B\u6539\u5F52\u56E0\u4E09\u5206\u7C7B\u786C\u7EA6\u675F\uFF08\u9632\u5B66\u6B6A\u6838\u5FC3\u7EAA\u5F8B\uFF09",
    '\u5F53\u8F68\u8FF9 `chosen="manual"` \u6216\u9644\u5E26 `editDiff` / `baseCandidate` \u65F6\uFF0C\u7528\u6237\u7684\u624B\u52A8\u4FEE\u6539\u53EF\u80FD\u5305\u542B\u4EE5\u4E0B\u4E09\u7C7B\u5B8C\u5168\u4E0D\u540C\u6027\u8D28\u7684\u6539\u52A8\uFF0C\u8BF7\u4E25\u683C\u7504\u522B\uFF1A',
    "1. **\u4E34\u65F6\u540E\u8865\u7684\u65B0\u5185\u5BB9**\uFF08\u5982 `editDiff` \u4E3A `op=append/prepend`\uFF0C\u6216 `added` \u53E5\u6BB5\u5728 `raw` \u53E3\u8FF0\u4E0E `baseCandidate` \u4E2D\u5747\u65E0\u8BED\u97F3/\u8BED\u4E49\u5BF9\u5E94\uFF09\uFF1A\u8FD9\u662F\u7528\u6237\u770B\u7EC8\u7A3F\u65F6\u4E34\u65F6\u60F3\u5230\u7684\u8865\u5145\u9700\u6C42\uFF0C**\u4E25\u7981**\u5F52\u5165 `confusions`\uFF08ASR \u8BEF\u8F6C\uFF09\uFF0C\u4E5F**\u4E25\u7981**\u5F53\u4F5C\u7B56\u7565\u6F0F\u6539\u53BB\u4FEE\u6539 `strategyPatches`\uFF1B\u4EC5\u53EF\u5728\u5176\u5305\u542B\u957F\u671F\u590D\u7528\u7684\u4E13\u540D\u672F\u8BED\u65F6\u63D0\u53D6 `terms`\uFF0C\u6216\u4F53\u73B0\u6301\u4E45\u80CC\u666F\u65F6\u66F4\u65B0 `profilePatch`\u3002",
    "2. **\u540C\u97F3/\u8FD1\u97F3/\u5F62\u8FD1\u5C40\u90E8\u7EA0\u9519**\uFF08\u5982 `editDiff.replaced` \u6216 `raw -> final` \u4E2D\u53D1\u97F3/\u5B57\u5F62\u76F8\u8FD1\u7684\u8BCD\u7EA7\u66FF\u6362\uFF09\uFF1A\u4EC5\u6B64\u7C7B\u5F52\u5165 `confusions`\u3002",
    "3. **\u539F\u610F\u4E0D\u53D8\u7684\u53E5\u5F0F/\u98CE\u683C\u987A\u6539**\uFF08\u539F\u610F\u5DF2\u5728 `raw` \u4E0E `baseCandidate` \u4E2D\u8868\u8FBE\uFF0C\u4F46\u7528\u6237\u53CD\u590D\u5220\u6389\u5957\u8BDD\u3001\u6539\u77ED\u6216\u8C03\u6574\u7ED3\u6784\u8BED\u6C14\uFF09\uFF1A\u4EC5\u6B64\u7C7B\u53EF\u4F5C\u4E3A `strategyPatches` \u7684\u4F18\u5316\u4F9D\u636E\u3002",
    "4. **\u914D\u56FE/\u591A\u6A21\u6001\u8F68\u8FF9\u4FDD\u62A4**\uFF08\u5F53\u6837\u672C\u5E26 `hasVisualContext: true` \u65F6\uFF09\uFF1A\u8BF4\u660E\u8BE5\u8F6E\u8F93\u5165\u4F34\u6709\u622A\u56FE\u53D1\u7ED9\u591A\u6A21\u6001\u4E3B\u5BF9\u8BDD\uFF0C\u201C\u8FD9\u5F20\u56FE / \u622A\u56FE\u91CC / \u53F3\u4E0A\u89D2 / \u8FD9\u4E2A\u62A5\u9519\u201D\u5C5E\u4E8E\u5408\u7406\u7684\u56FE\u6587\u6307\u4EE3\uFF0C**\u4E25\u7981**\u5C06\u5176\u8BEF\u5224\u4E3A\u8868\u8FBE\u6B8B\u7F3A\uFF0C\u4E5F**\u4E25\u7981**\u628A\u8868\u8FBE\u65B9\u5F0F Prompt \u6539\u5199\u6210\u5570\u55E6\u7684\u65E0\u56FE\u80CC\u666F\u94FA\u57AB\u3002",
    ""
  ];
  if (cleanInstruction) {
    sections.push(`## \u7528\u6237\u672C\u8F6E\u989D\u5916\u6307\u5B9A\u8981\u6C42\uFF08\u9AD8\u4F18\u5148\u7EA7\uFF09
${cleanInstruction}`, "");
  }
  sections.push(`## \u4E2A\u4EBA\u80CC\u666F\u53C2\u8003\uFF08profile.md\uFF09
${fullProfile.slice(0, 1800) || "\uFF08\u6682\u65E0\uFF09"}`, "");
  if (normalizedScopes.strategies) {
    const stratSummary = existingStrategies.map((s) => `- id=${s.id} | label=${s.label}
  description: ${s.description}
  prompt: ${s.prompt}`).join("\n");
    sections.push(`## \u5F53\u524D\u8868\u8FBE\u65B9\u5F0F\u5E93\uFF08strategies\uFF09
${stratSummary || "\uFF08\u65E0\uFF09"}`, "");
  }
  if (normalizedScopes.priors) {
    sections.push(
      `## \u5DF2\u6709\u4E13\u540D\u8BCD\u8868\uFF08\u8DF3\u8FC7\u91CD\u590D\uFF09
${existingLexicon.slice(0, 80).map((t) => t.term).join("\u3001") || "\uFF08\u65E0\uFF09"}`,
      "",
      `## \u5DF2\u6709\u8BEF\u8F6C\u5BF9\uFF08\u8DF3\u8FC7\u91CD\u590D\uFF09
${existingConfusions.slice(0, 80).map((c) => `${c.wrong}->${c.right}`).join("\n") || "\uFF08\u65E0\uFF09"}`,
      ""
    );
  }
  sections.push(
    "## \u8F93\u51FA JSON \u5951\u7EA6\uFF08\u7981\u6B62 Markdown \u4EE3\u7801\u5757\u56F4\u680F\u4E0E\u591A\u4F59\u8BF4\u660E\uFF09",
    '{"confusions":[{"wrong":"\u8BEF\u8F6C\u8BCD","right":"\u6B63\u786E\u8BCD","kind":"zh_homophone|en_homophone|mixed|punctuation|other","scope":"all|llm_only","note":"\u7B80\u77ED\u4F9D\u636E"}],"terms":[{"term":"\u4E13\u540D\u6216\u6982\u5FF5\u8BCD","note":"\u7B80\u77ED\u8BF4\u660E"}],"strategyPatches":[{"id":"\u5DF2\u6709id(\u65B0\u589E\u7559\u7A7A)","label":"\u540D\u79F0","description":"\u7B80\u77ED\u63CF\u8FF0","prompt":"\u5B8C\u6574\u65B0prompt","note":"\u4E3A\u4F55\u4FEE\u6539"}],"profilePatch":{"content":"\u5B8C\u6574\u66F4\u65B0\u540E\u7684profile.md\u6B63\u6587","note":"\u4E3A\u4F55\u66F4\u65B0"}}'
  );
  const systemPrompt = sections.join("\n");
  const userPrompt = `\u8BF7\u6DF1\u5EA6\u5206\u6790\u4EE5\u4E0B ${traceSamples.length} \u6761\u8FD1\u671F\u786E\u8BA4\u8F68\u8FF9\uFF1A
${JSON.stringify(traceSamples, null, 2)}`;
  const llmRes = await llmCall(provider, {
    systemPrompt,
    userPrompt,
    reasoningEffort: "high",
    timeoutMs: Math.max(Number(provider.timeoutMs) || 9e4, 24e4)
  });
  const parsed = parseDistillJson(llmRes.text);
  const cleanConfusions = [];
  if (normalizedScopes.priors) {
    const seenPairs = /* @__PURE__ */ new Set();
    for (const item of Array.isArray(parsed.confusions) ? parsed.confusions : []) {
      const wrong = typeof item?.wrong === "string" ? item.wrong.trim() : "";
      const right = typeof item?.right === "string" ? item.right.trim() : "";
      if (!wrong || !right || wrong === right) continue;
      const key = `${wrong}::${right}`;
      if (existingPairs.has(key) || seenPairs.has(key)) continue;
      seenPairs.add(key);
      cleanConfusions.push({
        wrong,
        right,
        kind: ALLOWED_KINDS.has(item.kind) ? item.kind : "other",
        scope: ALLOWED_SCOPES.has(item.scope) ? item.scope : "all",
        note: typeof item.note === "string" ? item.note.trim().slice(0, 80) : ""
      });
    }
  }
  const cleanTerms = [];
  if (normalizedScopes.priors) {
    const seenTerms = /* @__PURE__ */ new Set();
    for (const item of Array.isArray(parsed.terms) ? parsed.terms : []) {
      const term = typeof item === "string" ? item.trim() : typeof item?.term === "string" ? item.term.trim() : "";
      if (!term || term.length < 2 || term.length > 40) continue;
      const lower = term.toLowerCase();
      if (existingTerms.has(lower) || seenTerms.has(lower)) continue;
      seenTerms.add(lower);
      cleanTerms.push({
        term,
        note: typeof item?.note === "string" ? item.note.trim().slice(0, 80) : ""
      });
    }
  }
  const strategyPatches = [];
  if (normalizedScopes.strategies) {
    const seenStratKeys = /* @__PURE__ */ new Set();
    for (const item of Array.isArray(parsed.strategyPatches) ? parsed.strategyPatches : []) {
      if (!item || typeof item !== "object") continue;
      const rawId = typeof item.id === "string" ? item.id.trim() : "";
      const matched = existingStrategies.find((s) => s.id === rawId) || existingStrategies.find((s) => s.label === String(item.label || "").trim()) || null;
      const id = matched?.id || "";
      const label = typeof item.label === "string" && item.label.trim() ? item.label.trim() : matched?.label || "";
      const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
      if (!label || !prompt) continue;
      if (matched && prompt === matched.prompt.trim() && label === matched.label.trim()) continue;
      const dedupeKey = id || `new:${label}`;
      if (seenStratKeys.has(dedupeKey)) continue;
      seenStratKeys.add(dedupeKey);
      strategyPatches.push({
        id,
        label,
        description: typeof item.description === "string" && item.description.trim() ? item.description.trim() : matched?.description || "",
        prompt,
        note: typeof item.note === "string" ? item.note.trim().slice(0, 120) : "",
        isNew: !matched,
        previousPrompt: matched?.prompt || ""
      });
    }
  }
  let profilePatch = null;
  if (normalizedScopes.profile) {
    const rawProfileContent = typeof parsed.profilePatch?.content === "string" ? parsed.profilePatch.content : typeof parsed.profileContent === "string" ? parsed.profileContent : "";
    const trimmedContent = rawProfileContent.trim();
    if (trimmedContent && trimmedContent !== fullProfile.trim()) {
      profilePatch = {
        content: rawProfileContent.endsWith("\n") ? rawProfileContent : `${rawProfileContent}
`,
        note: typeof parsed.profilePatch?.note === "string" ? parsed.profilePatch.note.trim().slice(0, 120) : "\u6839\u636E\u8FD1\u671F\u8F68\u8FF9\u8865\u5145\u4E2A\u4EBA\u80CC\u666F",
        previousContent: fullProfile
      };
    }
  }
  return {
    traceIds: targetTraces.map((t) => t.trace_id),
    traceCount: targetTraces.length,
    undistilledCount,
    alreadyDistilled,
    reasoningEffort: "high",
    scopes: normalizedScopes,
    confusions: cleanConfusions,
    terms: cleanTerms,
    strategyPatches,
    profilePatch
  };
}
function applyTraceDistillation({
  db,
  dataDir,
  confusions = [],
  terms = [],
  strategyPatches = [],
  profilePatch = null,
  traceIds = []
} = {}) {
  const addedConfusions = [];
  for (const item of Array.isArray(confusions) ? confusions : []) {
    const wrong = typeof item?.wrong === "string" ? item.wrong.trim() : "";
    const right = typeof item?.right === "string" ? item.right.trim() : "";
    if (!wrong || !right || wrong === right) continue;
    addedConfusions.push(
      upsertConfusion(dataDir, {
        wrong,
        right,
        kind: ALLOWED_KINDS.has(item.kind) ? item.kind : "other",
        scope: ALLOWED_SCOPES.has(item.scope) ? item.scope : "all",
        source: "ai_distill",
        note: typeof item.note === "string" ? item.note.trim() : "AI \u79BB\u7EBF\u8F68\u8FF9\u6574\u7406"
      })
    );
  }
  const addedTerms = [];
  for (const item of Array.isArray(terms) ? terms : []) {
    const term = typeof item === "string" ? item.trim() : typeof item?.term === "string" ? item.term.trim() : "";
    if (!term) continue;
    const saved = upsertLexiconTerm(db, term, "ai_distill");
    if (saved) addedTerms.push(saved);
  }
  const updatedStrategies = [];
  for (const patch of Array.isArray(strategyPatches) ? strategyPatches : []) {
    if (!patch || typeof patch !== "object") continue;
    const label = typeof patch.label === "string" ? patch.label.trim() : "";
    const prompt = typeof patch.prompt === "string" ? patch.prompt.trim() : "";
    if (!label || !prompt) continue;
    updatedStrategies.push(
      saveStrategy(dataDir, {
        id: patch.id || void 0,
        label,
        prompt,
        description: patch.description || void 0
      })
    );
  }
  let updatedProfile = false;
  if (profilePatch && typeof profilePatch.content === "string" && profilePatch.content.trim()) {
    saveProfile(dataDir, profilePatch.content);
    updatedProfile = true;
  }
  const markedTraces = markTracesDistilled(db, traceIds);
  return {
    addedConfusions,
    addedTerms,
    updatedStrategies,
    updatedProfile,
    markedTraces,
    undistilledTraceCount: countUndistilledTraces(db),
    confusions: listConfusions(dataDir),
    topLexicon: listTopLexicon(db, 60),
    strategies: listStrategies(dataDir),
    profile: readProfile(dataDir),
    recentTraces: listRecentTraces(db, 20)
  };
}
function buildDistillPromptBundle({
  db,
  dataDir,
  limit = 30,
  scopes,
  userInstruction = ""
} = {}) {
  const paths = ensureDataSubstrate(dataDir);
  const normalizedScopes = normalizeDistillScopes(scopes);
  const cleanInstruction = typeof userInstruction === "string" ? userInstruction.trim().slice(0, 1200) : "";
  const { targetTraces, undistilledCount, alreadyDistilled } = selectTargetTraces(db, limit);
  const confusions = listConfusions(dataDir);
  const topLexicon = listTopLexicon(db, 80);
  const strategies = listStrategies(dataDir);
  const prompts = listPrompts(dataDir);
  const profile = readProfile(dataDir);
  const strategyStats = /* @__PURE__ */ new Map();
  const baseCounts = /* @__PURE__ */ new Map();
  let emptyCtxCount = 0;
  let duplicateCommitCount = 0;
  for (let i = 0; i < targetTraces.length; i += 1) {
    const tr = targetTraces[i];
    if (!String(tr.context_excerpt || "").trim()) {
      emptyCtxCount += 1;
    }
    const prev = i > 0 ? targetTraces[i - 1] : null;
    if (prev && prev.raw_input === tr.raw_input && prev.final_text === tr.final_text && Math.abs(Date.parse(prev.created_at) - Date.parse(tr.created_at)) <= 6e4) {
      duplicateCommitCount += 1;
    }
    const cands = Array.isArray(tr.candidates) ? tr.candidates : [];
    for (const c of cands) {
      if (!c || !c.strategy_id) continue;
      const cur = strategyStats.get(c.strategy_id) || { total: 0, errors: 0, sumMs: 0, maxMs: 0 };
      cur.total += 1;
      if (c.error) {
        cur.errors += 1;
      } else if (Number.isFinite(Number(c.latency_ms))) {
        const ms = Number(c.latency_ms);
        cur.sumMs += ms;
        if (ms > cur.maxMs) cur.maxMs = ms;
      }
      strategyStats.set(c.strategy_id, cur);
    }
    const effectiveDiff = typeof tr.edit_diff_summary === "string" && tr.edit_diff_summary.trim() ? tr.edit_diff_summary.trim() : summarizeFinalEdits({
      rawInput: tr.raw_input,
      candidates: cands,
      chosenSource: tr.chosen_source,
      finalText: tr.final_text
    });
    const baseKey = extractBaseStrategyFromDiff(effectiveDiff) || tr.chosen_source || "unknown";
    baseCounts.set(baseKey, (baseCounts.get(baseKey) || 0) + 1);
  }
  let noisyLexiconCount = 0;
  const seenLexLower = /* @__PURE__ */ new Set();
  let caseDupLexCount = 0;
  for (const t of topLexicon) {
    if (NOISY_LEXICON_RE.test(t.term)) noisyLexiconCount += 1;
    const lower = t.term.toLowerCase();
    if (seenLexLower.has(lower)) caseDupLexCount += 1;
    seenLexLower.add(lower);
  }
  const telemetryLines = targetTraces.length ? [
    `- **\u4E0A\u4E0B\u6587\u7A7A\u7F6E\u7387**\uFF1A\`${emptyCtxCount}/${targetTraces.length}\` \u6761\u8F68\u8FF9 \`context_excerpt\` \u4E3A\u7A7A\uFF08\u5176\u4E2D\u82E5\u5E26\u6709 \`session_ref\` \u5374\u4E3A 0 \u5B57\uFF0C\u591A\u56E0\u957F\u65E5\u5FD7\u7A97\u53E3\u622A\u65AD\uFF09`,
    `- **\u7591\u4F3C\u91CD\u590D\u63D0\u4EA4**\uFF1A\`${duplicateCommitCount}\` \u6761\uFF0860s \u5185\u540C\u539F\u6587+\u7EC8\u7A3F\uFF09`,
    `- **\u5E95\u7A3F\u7B56\u7565\u5206\u5E03**\uFF1A${Array.from(baseCounts.entries()).map(([k, v]) => `\`${k}\`=${v}\u6B21`).join("\u3001") || "\u6682\u65E0"}`,
    `- **\u5019\u9009\u8017\u65F6\u4E0E\u5F02\u5E38**\uFF1A${Array.from(strategyStats.entries()).map(([id, st]) => {
      const okCount = st.total - st.errors;
      const avg = okCount > 0 ? Math.round(st.sumMs / okCount) : 0;
      return `\`${id}\`(\u5747\u503C ${avg}ms / \u5CF0\u503C ${st.maxMs}ms / \u5931\u8D25 ${st.errors})`;
    }).join("\uFF1B") || "\u6682\u65E0"}`,
    `- **\u8BCD\u5E93\u566A\u70B9**\uFF1ATOP ${topLexicon.length} \u4E2D\u542B\u9898\u53F7/\u7248\u672C\u7F16\u53F7\u566A\u70B9 ${noisyLexiconCount} \u6761\u3001\u5927\u5C0F\u5199\u91CD\u590D ${caseDupLexCount} \u6761`
  ] : ["- \uFF08\u6682\u65E0\u8F68\u8FF9\u9065\u6D4B\uFF09"];
  const audit = auditTraces({ db, dataDir, traces: targetTraces, includeExisting: false });
  const preScreenLines = audit.suspectedConfusions.length ? [
    "",
    "### \u786E\u5B9A\u6027\u811A\u672C\u9884\u7B5B\u7591\u4F3C\u8BEF\u8F6C\uFF08\u97F3\u8FD1/\u7F16\u8F91\u8DDD\u79BB\u521D\u7B5B\uFF0C\u5F85\u4EBA\u5DE5/AI \u590D\u6838\uFF09",
    ...audit.suspectedConfusions.slice(0, 12).map(
      (item) => `- \`${item.wrong}\` -> \`${item.right}\`\uFF08\u76F8\u4F3C\u5EA6 ${item.similarity.toFixed(2)}\uFF0C\u547D\u4E2D ${item.occurrences} \u6B21\uFF0C\u5EFA\u8BAE \`${item.recommendedScope}\`\uFF0C\u6765\u6E90\uFF1A${item.evidenceSources.join("+")}\uFF09`
    )
  ] : [];
  const traceMd = targetTraces.length === 0 ? "_\uFF08\u5F53\u524D\u6682\u65E0\u7CBE\u70BC\u8F68\u8FF9\u8BB0\u5F55\uFF0C\u53EF\u5148\u76F4\u63A5\u57FA\u4E8E\u4E0B\u65B9\u73B0\u6709\u8D44\u4EA7\u8FDB\u884C\u4EBA\u5DE5\u5BA1\u67E5\u4E0E\u91CD\u6784\u3002\uFF09_" : targetTraces.map((tr, idx) => {
    const cands = Array.isArray(tr.candidates) ? tr.candidates.filter((c) => c && (c.text || c.error)).map((c) => {
      const meta = c.error ? `ERR:${c.error_code || "ERR"}` : `${Number(c.latency_ms) || 0}ms`;
      const body = c.error ? c.error : String(c.text).slice(0, 1200).replace(/\r?\n/g, "\n    > ");
      return `  - \`${c.strategy_id}\` (${meta}):
    > ${body}`;
    }).join("\n") : "";
    const storedDiff = typeof tr.edit_diff_summary === "string" ? tr.edit_diff_summary.trim() : "";
    const computedDiff = !storedDiff && tr.chosen_source === "manual" ? summarizeFinalEdits({
      rawInput: tr.raw_input,
      candidates: Array.isArray(tr.candidates) ? tr.candidates : [],
      chosenSource: tr.chosen_source,
      finalText: tr.final_text
    }) : "";
    const outcomeNote = typeof tr.outcome_note === "string" ? tr.outcome_note.trim() : "";
    const tagBadges = Array.isArray(tr.tags) ? tr.tags.filter((t) => t !== "distilled") : [];
    const ctxLen = String(tr.context_excerpt || "").trim().length;
    const ctxInfo = `ctx=${ctxLen}\u5B57(${tr.context_source || "none"}${tr.session_ref ? `/${tr.session_ref.slice(0, 8)}` : ""})`;
    const metaLine = [ctxInfo, outcomeNote, tagBadges.length ? `tags=${tagBadges.join(",")}` : ""].filter(Boolean).join(" \xB7 ");
    return [
      `### \u6837\u672C #${idx + 1}\uFF08${tr.trace_id} \xB7 chosen=${tr.chosen_source} \xB7 ${tr.created_at}\uFF09`,
      metaLine ? `- **\u9065\u6D4B\u4E0E\u591A\u6A21\u6001\u6807\u8BB0**\uFF1A\`${metaLine}\`` : "",
      `- **\u539F\u59CB\u53E3\u8FF0 (raw)**\uFF1A
  > ${String(tr.raw_input || "").replace(/\r?\n/g, "\n  > ")}`,
      cands ? `- **\u5F53\u65F6\u5019\u9009**\uFF1A
${cands}` : "",
      storedDiff ? `- **\u624B\u6539\u5DEE\u5F02\u951A\u70B9 (edit_diff_summary)**\uFF1A\`${storedDiff}\`` : computedDiff ? `- **\u624B\u6539\u5DEE\u5F02\u951A\u70B9 (\u81EA\u52A8\u8865\u7B97 edit_diff_summary)**\uFF1A\`${computedDiff}\`` : "",
      `- **\u786E\u8BA4\u5B9A\u7A3F (final)**\uFF1A
  > ${String(tr.final_text || "").replace(/\r?\n/g, "\n  > ")}`
    ].filter(Boolean).join("\n");
  }).join("\n\n");
  const strategyMd = strategies.map(
    (s) => `### ${s.label}\uFF08\`${s.id}\`\uFF09
- \u6587\u4EF6\uFF1A\`${path6.join(paths.strategiesDir, `${s.id}.json`)}\`
- \u63CF\u8FF0\uFF1A${s.description}
- Prompt\uFF1A
  > ${s.prompt.replace(/\r?\n/g, "\n  > ")}`
  ).join("\n\n");
  const promptAssetsMd = prompts.length ? prompts.map((p) => `- \`${p.id}.md\`\uFF1A${p.title}`).join("\n") : "- \uFF08\u6682\u65E0\uFF09";
  const confusionMd = confusions.length ? confusions.map(
    (c) => `- \`${c.wrong}\` -> \`${c.right}\` (${c.kind}, ${c.scope || "all"}, ${c.source || "manual"})`
  ).join("\n") : "- \uFF08\u6682\u65E0\uFF09";
  const lexiconMd = topLexicon.length ? topLexicon.map((t) => `${t.term}(${t.freq}/${t.primary_origin || "auto"})`).join("\u3001") : "\uFF08\u6682\u65E0\uFF09";
  const packMarkdown = [
    "# Input Hub \u79BB\u7EBF\u590D\u76D8\u4E0E\u4F18\u5316\u6837\u672C\u5305",
    "",
    `- \u751F\u6210\u65F6\u95F4\uFF1A${(/* @__PURE__ */ new Date()).toISOString()}`,
    `- \u6837\u672C\u6570\u91CF\uFF1A${targetTraces.length} \u6761\uFF08\u5E93\u5185\u672A\u6574\u7406\u603B\u8BA1 ${undistilledCount} \u6761${alreadyDistilled ? "\uFF1B\u5DF2\u53D6\u6700\u8FD1\u8F68\u8FF9\u590D\u68C0" : ""}\uFF09`,
    `- \u76EE\u6807\u6570\u636E\u76EE\u5F55\uFF1A\`${paths.dataDir}\``,
    `- \u8BEF\u8F6C\u8868\u8DEF\u5F84\uFF1A\`${paths.confusionPath}\``,
    `- \u8868\u8FBE\u65B9\u5F0F\u76EE\u5F55\uFF1A\`${paths.strategiesDir}\``,
    `- \u4E2A\u4EBA\u753B\u50CF\u8DEF\u5F84\uFF1A\`${paths.profilePath}\``,
    `- SQLite \u6570\u636E\u5E93\uFF1A\`${paths.dbPath}\``,
    "",
    "## \u8FD0\u884C\u6001\u9065\u6D4B\u8BCA\u65AD\u6458\u8981",
    "",
    ...telemetryLines,
    ...preScreenLines,
    "",
    "## \u4E00\u3001\u8FD1\u671F\u7CBE\u70BC\u8F68\u8FF9\u5BF9\u7167\uFF08raw_input \u2194 \u5019\u9009 \u2194 final_text\uFF09",
    "",
    traceMd,
    "",
    "## \u4E8C\u3001\u5F53\u524D\u4E2A\u4EBA\u80CC\u666F\uFF08profile.md\uFF09",
    "",
    profile.trim() || "\uFF08\u6682\u65E0\uFF09",
    "",
    "## \u4E09\u3001\u5F53\u524D\u8868\u8FBE\u65B9\u5F0F\u6A21\u677F\u5E93\uFF08strategies/*.json\uFF09",
    "",
    strategyMd || "\uFF08\u6682\u65E0\uFF09",
    "",
    "## \u56DB\u3001\u5F53\u524D\u5DF2\u6536\u5F55\u8BEF\u8F6C\u5BF9\uFF08confusion_map.jsonl\uFF09",
    "",
    confusionMd,
    "",
    "## \u4E94\u3001\u5F53\u524D\u9AD8\u9891\u4E13\u540D TOP 80\uFF08lexicon_stats\uFF09",
    "",
    lexiconMd,
    "",
    "## \u516D\u3001\u5E38\u7528\u6307\u4EE4\u6A21\u677F\u7D22\u5F15\uFF08prompts/*.md\uFF09",
    "",
    promptAssetsMd,
    ""
  ].join("\n");
  const packPath = path6.resolve(paths.exportsDir, "distill-review-pack.md");
  fs6.writeFileSync(packPath, packMarkdown, "utf8");
  const packUri = pathToFileURL2(packPath).href;
  const allowedList = [];
  const forbiddenList = [];
  if (normalizedScopes.priors) {
    allowedList.push(
      `ASR \u8BEF\u8F6C\u5BF9\u4E0E\u9AD8\u9891\u4E13\u540D\uFF08\u5199\u5165 \`${paths.confusionPath}\` \u65F6\u8BF7\u6807\u6CE8 \`"source": "ai_distill"\` \u4E0E \`"scope": "all" | "llm_only"\`\uFF0C\u9AD8\u9891\u8BCD\u5165 \`lexicon_stats\`\uFF09`
    );
  } else {
    forbiddenList.push("ASR \u8BEF\u8F6C\u8BCD\u8868\u4E0E\u9AD8\u9891\u8BCD\u5E93\uFF08`confusion_map.jsonl` / `lexicon_stats`\uFF09");
  }
  if (normalizedScopes.strategies) {
    allowedList.push(`\u8868\u8FBE\u65B9\u5F0F\u6A21\u677F Prompt\uFF08\u4EC5\u4FEE\u6539 \`${paths.strategiesDir}\\*.json\`\uFF09`);
  } else {
    forbiddenList.push("\u8868\u8FBE\u65B9\u5F0F\u6A21\u677F\u5E93\uFF08`strategies/*.json`\uFF09");
  }
  if (normalizedScopes.profile) {
    allowedList.push(`\u4E2A\u4EBA\u9886\u57DF\u80CC\u666F\u753B\u50CF\uFF08\`${paths.profilePath}\`\uFF09`);
  } else {
    forbiddenList.push("\u4E2A\u4EBA\u9886\u57DF\u80CC\u666F\u753B\u50CF\uFF08`profile.md`\uFF09");
  }
  if (normalizedScopes.engineering) {
    allowedList.push("\u672C\u9879\u76EE\u5DE5\u7A0B\u4E0E\u5185\u6838\u6DF1\u5EA6\u8BCA\u65AD\uFF08\u53EF\u6392\u67E5 `core/`\u3001`surfaces/` \u6E90\u7801\u4E0E\u9065\u6D4B\u74F6\u9888\u5E76\u63D0\u51FA\u4EE3\u7801\u5347\u7EA7\u65B9\u6848\uFF09");
  }
  const writeFenceLine = normalizedScopes.engineering ? '- \u82E5\u4E4B\u540E\u83B7\u51C6\u5199\u5165 `confusion_map.jsonl`\uFF0C\u8BF7\u6309 JSONL \u683C\u5F0F\u8FFD\u52A0\u5E76\u52A0\u4E0A `"source": "ai_distill"` \u4E0E `"scope": "all" | "llm_only"`\uFF08\u9AD8\u98CE\u9669\u77ED\u8BCD/\u5E38\u7528\u8BCD\u52A1\u5FC5\u6807 `llm_only` \u9632 CapsWriter \u8BEF\u4F24\uFF09\uFF1B\u786E\u8BA4\u6539\u52A8\u6E90\u7801\u540E\u540C\u6B65\u8FD0\u884C\u95E8\u7981\u6D4B\u8BD5\u4E0E\u5B89\u88C5\u5237\u65B0\u3002' : '- \u82E5\u4E4B\u540E\u83B7\u51C6\u5199\u5165 `confusion_map.jsonl`\uFF0C\u8BF7\u6309 JSONL \u683C\u5F0F\u8FFD\u52A0\u5E76\u52A0\u4E0A `"source": "ai_distill"` \u4E0E `"scope": "all" | "llm_only"`\uFF08\u4E0D\u8981\u4FEE\u6539 Git \u4ED3\u5185\u6E90\u7801\uFF09\u3002';
  const agentPrompt = [
    "\u8BF7\u5E2E\u6211\u57FA\u4E8E\u8FD1\u671F\u8BED\u97F3\u8F93\u5165\u7CBE\u70BC\u8F68\u8FF9\uFF0C\u505A\u4E00\u6B21\u9AD8\u8D28\u91CF\u7684 `input-hub` \u4F18\u5316\u590D\u76D8\uFF1A",
    "",
    `1. **\u5148\u7528 \`read_file\` \u8BFB\u53D6\u6837\u672C\u5305**\uFF1A[distill-review-pack.md](${packUri})\uFF08\u5185\u542B ${targetTraces.length} \u6761\u8FD1\u671F\u8F68\u8FF9\u5BF9\u7167\u3001\u8FD0\u884C\u6001\u9065\u6D4B\u4E0E\u5F53\u524D\u8D44\u4EA7\u5FEB\u7167\uFF09\u3002`,
    `2. **\u5141\u8BB8\u63D0\u51FA\u4FEE\u6539\u5EFA\u8BAE\u7684\u8303\u56F4**\uFF1A${allowedList.join("\uFF1B")}\u3002`,
    forbiddenList.length ? `3. **\u672C\u8F6E\u4E25\u683C\u7981\u6B62\u6539\u52A8**\uFF1A${forbiddenList.join("\uFF1B")}\u3002` : "",
    cleanInstruction ? `${forbiddenList.length ? "4" : "3"}. **\u6211\u7684\u989D\u5916\u5177\u4F53\u8981\u6C42**\uFF1A${cleanInstruction}` : "",
    "",
    "**\u4EA4\u4E92\u4E0E\u843D\u76D8\u786C\u7EAA\u5F8B**\uFF1A",
    "- \u5148\u5BF9\u6BD4 `raw_input`\u3001\u5F53\u65F6\u5019\u9009\u3001`edit_diff_summary` \u4E0E\u6700\u7EC8 `final_text`\uFF0C\u4E25\u683C\u533A\u5206\u6539\u52A8\u6027\u8D28\uFF1A\u2460 \u7EC8\u7A3F\u533A\u4E34\u65F6\u540E\u8865\u7684\u65B0\u60F3\u6CD5\uFF08`op=append/prepend` \u6216 `raw` \u4E2D\u65E0\u5BF9\u5E94\u8BED\u4E49\u7684\u65B0\u589E\u53E5\u6BB5\uFF09**\u4E25\u7981**\u5F53\u4F5C ASR \u8BEF\u8F6C\u6216\u8868\u8FBE\u65B9\u5F0F\u7F3A\u9677\u4E71\u6539 Prompt\uFF0C\u4EC5\u53EF\u63D0\u53D6\u957F\u671F\u4E13\u540D\u6216\u753B\u50CF\u7EBF\u7D22\uFF1B\u2461 \u5E26\u6709 `has_image` \u6807\u8BB0\u7684\u591A\u6A21\u6001\u914D\u56FE\u8F68\u8FF9\u4E2D\uFF0C\u201C\u8FD9\u5F20\u56FE/\u53F3\u4E0A\u89D2\u201D\u5C5E\u6B63\u5E38\u56FE\u6587\u6307\u4EE3\uFF0C\u5207\u52FF\u8BEF\u5224\u4E3A\u8868\u8FBE\u4E0D\u6E05\uFF1B\u2462 \u540C\u97F3/\u8FD1\u97F3\u8BCD\u7EA7\u66FF\u6362\u5F52\u5165\u8BEF\u8F6C\u5BF9\uFF08\u6613\u8BEF\u4F24\u5E38\u89C4\u8BCD\u6C47\u7684\u6807 `llm_only`\uFF09\uFF1B\u2463 \u539F\u610F\u4E0D\u53D8\u4F46\u88AB\u53CD\u590D\u987A\u6539\u7684\u53E5\u5F0F\u8BED\u6C14\u624D\u5F52\u5165\u8868\u8FBE\u65B9\u5F0F\u4F18\u5316\uFF1B",
    "- **\u6309\u7F16\u53F7\u5217\u51FA\u300C\u62DF\u4FEE\u6539\u6E05\u5355\uFF08\u9644\u4FEE\u6539\u524D vs \u4FEE\u6539\u540E\u5BF9\u6BD4\u53CA\u7406\u7531\uFF09\u300D\u540E\u7ACB\u523B\u505C\u4E0B\u6765\u7B49\u6211\u52FE\u9009\u6216\u5FAE\u8C03\u786E\u8BA4**\uFF0C\u5728\u6211\u660E\u786E\u56DE\u590D\u786E\u8BA4\u524D\u4E0D\u8981\u76F4\u63A5\u6539\u5199\u4EFB\u4F55\u6587\u4EF6\u6216\u6570\u636E\u5E93\uFF1B",
    writeFenceLine
  ].filter(Boolean).join("\n");
  const standaloneCopyPrompt = `${agentPrompt}

---

${packMarkdown}`;
  return {
    traceIds: targetTraces.map((t) => t.trace_id),
    traceCount: targetTraces.length,
    undistilledCount,
    alreadyDistilled,
    scopes: normalizedScopes,
    packPath,
    packUri,
    agentPrompt,
    standaloneCopyPrompt
  };
}

// core/refine/engine.mjs
function stripCodeFences(rawText) {
  const trimmed = String(rawText || "").trim();
  const fenced = trimmed.match(/^```(?:json|markdown|md|text)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed;
}
function parseRefinementOutput(rawText) {
  const cleaned = stripCodeFences(rawText);
  if (!cleaned) {
    return { text: "", corrections: [], note: "" };
  }
  const normalizeJson = (obj) => {
    if (!obj || typeof obj !== "object") return null;
    const text = typeof obj.text === "string" ? stripCodeFences(obj.text) : "";
    const corrections = Array.isArray(obj.corrections) ? obj.corrections.filter((c) => c && typeof c.from === "string" && typeof c.to === "string").map((c) => ({ from: c.from.trim(), to: c.to.trim() })).filter((c) => c.from && c.to && c.from !== c.to) : [];
    const note = typeof obj.note === "string" ? obj.note.trim() : "";
    return text ? { text, corrections, note } : null;
  };
  try {
    const parsed = normalizeJson(JSON.parse(cleaned));
    if (parsed) return parsed;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const parsed = normalizeJson(JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)));
        if (parsed) return parsed;
      } catch {
      }
    }
  }
  return {
    text: cleaned,
    corrections: [],
    note: ""
  };
}
function buildSystemPrompt({ strategy, profile, confusions, topLexicon }) {
  const truncatedProfile = String(profile || "").trim().slice(0, 1800) || "\uFF08\u6682\u65E0\u4E2A\u4EBA\u753B\u50CF\uFF09";
  const lexiconLine = (topLexicon || []).slice(0, 60).map((item) => item.term).filter(Boolean).join("\u3001") || "\uFF08\u6682\u65E0\uFF09";
  const confusionLines = (confusions || []).slice(0, 80).map((c) => `${c.wrong} -> ${c.right}${c.scope === "llm_only" ? " [\u4EC5\u8BED\u5883]" : ""}`).join("\n") || "\uFF08\u6682\u65E0\uFF09";
  return [
    "\u4F60\u662F\u7528\u6237\u7684\u4E2A\u4EBA ASR \u8BED\u97F3\u53E3\u8FF0\u7CBE\u70BC\u52A9\u624B\u3002",
    "",
    "## \u4E2A\u4EBA\u80CC\u666F\uFF08\u4EC5\u4F5C\u8BED\u4E49\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u5207\u52FF\u7167\u6284\u6216\u8DE8\u8BDD\u9898\u786C\u5957\uFF09",
    truncatedProfile,
    "",
    "## \u9AD8\u9891\u8BCD\u5148\u9A8C\uFF08TOP 60\uFF09",
    lexiconLine,
    "",
    "## \u5DF2\u77E5 ASR \u8BEF\u8F6C\u5BF9\u7167\u8868\uFF08wrong -> right\uFF1B\u6807 [\u4EC5\u8BED\u5883] \u7684\u4EC5\u5728\u4E0A\u4E0B\u6587\u8BED\u4E49\u543B\u5408\u65F6\u7EA0\u504F\uFF0C\u52FF\u673A\u68B0\u66FF\u6362\uFF09",
    confusionLines,
    "",
    "## \u901A\u7528\u7EA0\u504F\u7EAA\u5F8B",
    "\u9047\u5230\u8BED\u5883\u4E2D\u65E0\u6CD5\u786E\u8BA4\u7684\u7F29\u5199\u6216\u964C\u751F\u4E13\u540D\uFF0C\u5B81\u53EF\u4FDD\u7559\u539F\u6837\u5E76\u5728 note \u4E2D\u63D0\u793A\uFF0C\u4E25\u7981\u51ED\u7A7A\u731C\u66FF\uFF1B\u4E25\u5B88\u539F\u53E5\u4E3B\u8BED\u4E0E\u8BED\u6C14\u5F3A\u5F31\uFF0C\u4E0D\u64C5\u81EA\u589E\u5220\u201C\u53EA/\u4EC5\u201D\u7B49\u6536\u7A84\u9650\u5B9A\u8BCD\u3002",
    "",
    "## \u8F93\u51FA\u683C\u5F0F\u5951\u7EA6\uFF08\u4E25\u683C\u9075\u5B88\uFF09",
    "\u8BF7\u4EC5\u8FD4\u56DE\u4E00\u4E2A\u5408\u6CD5 JSON \u5BF9\u8C61\uFF0C\u4E0D\u8981\u5305\u542B Markdown \u4EE3\u7801\u5757\u56F4\u680F\u6216\u989D\u5916\u8BF4\u660E\uFF1A",
    '{"text":"<\u53EF\u76F4\u63A5\u53D1\u51FA\u7684\u7EAF\u51C0\u6539\u5199\u6B63\u6587\uFF0Ctext \u5185\u4E25\u7981\u5305\u542B ``` \u4EE3\u7801\u5757>","corrections":[{"from":"\u8BEF\u8F6C\u8BCD","to":"\u6B63\u786E\u8BCD"}],"note":"<\u53EF\u9009\u6781\u7B80\u5907\u6CE8\uFF0C\u65E0\u5FC5\u8981\u7559\u7A7A\u5B57\u7B26\u4E32>"}',
    "",
    `## \u5F53\u524D\u6539\u5199\u7B56\u7565\uFF1A${strategy.label}\uFF08${strategy.id}\uFF09`,
    strategy.prompt
  ].join("\n");
}
function buildUserPrompt({
  rawInput,
  contextExcerpt,
  attachmentCount = 0,
  hasExternalImage = false,
  mode = "full",
  baseDraft = "",
  surroundingDraft = ""
}) {
  const parts = [];
  if (Number(attachmentCount) > 0) {
    parts.push(
      `[\u8865\u5145\u8BF4\u660E\uFF1A\u7528\u6237\u672C\u8F6E\u8FD8\u9644\u5E26\u4E86 ${Math.floor(Number(attachmentCount))} \u5F20\u56FE\u7247/\u622A\u56FE\uFF08\u53D1\u5230\u4E3B\u5BF9\u8BDD\u65F6\u4E3B Agent \u4F1A\u76F4\u63A5\u8BFB\u53D6\uFF0C\u5F53\u524D\u7CBE\u70BC\u6587\u672C\u73AF\u8282\u8BF7\u81EA\u7136\u4FDD\u7559\u201C\u8FD9\u5F20\u56FE/\u62A5\u9519\u622A\u56FE/\u53F3\u4E0A\u89D2\u201D\u7B49\u6307\u4EE3\uFF0C\u5207\u52FF\u5220\u6539\u6216\u8981\u6C42\u8865\u56FE\uFF09\u3002]`,
      ""
    );
  } else if (hasExternalImage) {
    parts.push(
      "[\u8865\u5145\u8BF4\u660E\uFF1A\u7528\u6237\u5DF2\u5728\u4E3B\u5BF9\u8BDD\u6846\u4E2D\u9644\u5E26\u4E86\u56FE\u7247/\u622A\u56FE\uFF08\u7CBE\u70BC\u540E\u5C06\u914D\u56FE\u4E00\u5E76\u53D1\u9001\uFF09\uFF0C\u8BF7\u81EA\u7136\u4FDD\u7559\u53E3\u8FF0\u4E2D\u7684\u201C\u8FD9\u5F20\u56FE/\u622A\u56FE\u91CC/\u5DE6\u4E0A\u89D2/\u7EA2\u6846\u5904\u201D\u7B49\u89C6\u89C9\u6307\u4EE3\uFF0C\u5207\u52FF\u628A\u770B\u56FE\u53E3\u543B\u6539\u4E22\u6216\u8981\u6C42\u8865\u5145\u622A\u56FE\u63CF\u8FF0\u3002]",
      ""
    );
  }
  if (typeof contextExcerpt === "string" && contextExcerpt.trim()) {
    parts.push(
      "\u4EE5\u4E0B <CONTEXT> \u4EC5\u4F9B\u7406\u89E3\u672F\u8BED\u3001\u6307\u4EE3\u4E0E\u5BF9\u8BDD\u80CC\u666F\uFF0C\u7EDD\u5BF9\u4E0D\u8981\u56DE\u7B54\u91CC\u9762\u7684\u95EE\u9898\u6216\u590D\u8FF0\u5B83\uFF1A",
      "<CONTEXT>",
      contextExcerpt.trim(),
      "</CONTEXT>",
      ""
    );
  }
  const cleanRaw = String(rawInput || "").trim();
  const cleanBase = String(baseDraft || "").trim();
  const cleanSurround = String(surroundingDraft || "").trim();
  if (mode === "segment") {
    if (cleanSurround) {
      parts.push(
        "\u4EE5\u4E0B <FINAL_DRAFT_CONTEXT> \u662F\u7528\u6237\u5F53\u524D\u7684\u5B8C\u6574\u7EC8\u7A3F\uFF0C\u5176\u4E2D `\u3010\u5F85\u7CBE\u70BC\u9009\u4E2D\u7247\u6BB5\u3011` \u6807\u51FA\u4E86\u5373\u5C06\u88AB\u66FF\u6362\u7684\u4F4D\u7F6E\uFF08\u4EC5\u4F9B\u8854\u63A5\u8BED\u6C14\u3001\u4EBA\u79F0\u4E0E\u4E0A\u4E0B\u6587\u53C2\u8003\uFF09\uFF1A",
        "<FINAL_DRAFT_CONTEXT>",
        cleanSurround,
        "</FINAL_DRAFT_CONTEXT>",
        ""
      );
    }
    parts.push(
      "\u8BF7\u4EC5\u6309\u7B56\u7565\u6539\u5199\u4EE5\u4E0B <RAW_ASR> \u5C40\u90E8\u7247\u6BB5\uFF0C\u4F7F\u5176\u81EA\u7136\u5D4C\u5165\u4E0A\u8FF0\u4F4D\u7F6E\uFF1B**\u4E25\u7981\u91CD\u590D\u8F93\u51FA\u524D\u540E\u6587**\uFF0C`text` \u5B57\u6BB5\u53EA\u8FD4\u56DE\u8BE5\u7247\u6BB5\u66FF\u6362\u540E\u7684\u6587\u672C\uFF1A",
      "<RAW_ASR>",
      cleanRaw,
      "</RAW_ASR>"
    );
    return parts.join("\n");
  }
  if (cleanBase && cleanBase !== cleanRaw) {
    parts.push(
      "\u4EE5\u4E0B <APPROVED_BASE> \u662F\u7528\u6237\u5148\u524D\u5DF2\u8BA4\u53EF\u7684\u5E95\u7A3F\uFF0C<RAW_ASR> \u662F\u7528\u6237\u5728\u6B64\u5E95\u7A3F\u4E0A\u624B\u52A8\u8865\u5145\u6216\u5C40\u90E8\u4FEE\u6539\u540E\u7684\u8349\u7A3F\u3002\u8BF7\u91CD\u70B9\u7EA0\u504F\u5E76\u987A\u5E73\u7528\u6237\u65B0\u8865\u5145/\u4FEE\u6539\u7684\u53E3\u8BED\u7247\u6BB5\uFF0C\u5BF9\u672A\u6539\u52A8\u7684\u5DF2\u5B9A\u7A3F\u53E5\u6BB5\u5C3D\u91CF\u4FDD\u6301\u7A33\u5B9A\uFF0C\u8F93\u51FA\u5B8C\u6574\u901A\u987A\u7EC8\u7A3F\uFF1A",
      "<APPROVED_BASE>",
      cleanBase,
      "</APPROVED_BASE>",
      "",
      "<RAW_ASR>",
      cleanRaw,
      "</RAW_ASR>"
    );
    return parts.join("\n");
  }
  parts.push("\u8BF7\u6309\u7B56\u7565\u6539\u5199\u4EE5\u4E0B <RAW_ASR> \u53E3\u8FF0\u539F\u6587\uFF1A", "<RAW_ASR>", cleanRaw, "</RAW_ASR>");
  return parts.join("\n");
}
function detectNewConfusions(candidates, existingConfusions = []) {
  const existingPairs = new Set(
    existingConfusions.map((c) => `${String(c.wrong || "").trim()}::${String(c.right || "").trim()}`)
  );
  const seen = /* @__PURE__ */ new Set();
  const detected = [];
  for (const cand of candidates || []) {
    for (const corr of cand?.corrections || []) {
      const from = String(corr?.from || "").trim();
      const to = String(corr?.to || "").trim();
      if (!from || !to || from === to) continue;
      const key = `${from}::${to}`;
      if (existingPairs.has(key) || seen.has(key)) continue;
      seen.add(key);
      detected.push({ from, to });
    }
  }
  return detected;
}
async function refineOne({
  rawInput,
  strategyId,
  strategy: strategyObj,
  contextExcerpt = "",
  attachmentCount = 0,
  hasExternalImage = false,
  mode = "full",
  baseDraft = "",
  surroundingDraft = "",
  dataDir,
  db = null,
  config,
  profile,
  confusions,
  topLexicon,
  llmCall = callLlm
} = {}) {
  const cleanInput = typeof rawInput === "string" ? rawInput.trim() : "";
  if (!cleanInput) {
    throw new LlmClientError("rawInput is empty.", { code: "EMPTY_INPUT" });
  }
  const activeId = config?.activeProvider;
  const provider = config?.providers?.[activeId] || Object.values(config?.providers || {})[0];
  if (!provider) {
    throw new LlmClientError("Model is not configured. Open Settings and fetch models first.", {
      code: "MODEL_NOT_CONFIGURED"
    });
  }
  const allStrategies = strategyObj ? [strategyObj] : dataDir ? listStrategies(dataDir) : [];
  const strategy = strategyObj || allStrategies.find((s) => s.id === strategyId) || allStrategies[0];
  if (!strategy) {
    throw new LlmClientError(`Unknown strategy: ${strategyId}`, { code: "STRATEGY_NOT_FOUND" });
  }
  const rawStrategyModel = config?.defaults?.strategyModelOverrides?.[strategy.id];
  const effectiveModel = typeof rawStrategyModel === "string" && rawStrategyModel.trim() || typeof provider.model === "string" && provider.model.trim() || "";
  if (!effectiveModel) {
    throw new LlmClientError("Model is not configured. Open Settings and fetch models first.", {
      code: "MODEL_NOT_CONFIGURED"
    });
  }
  const resolvedProfile = profile ?? (dataDir ? readProfile(dataDir) : "");
  const resolvedConfusions = confusions ?? (dataDir ? listConfusions(dataDir) : []);
  const resolvedLexicon = topLexicon ?? (db ? listTopLexicon(db, 60) : []);
  const rawStrategyEffort = config?.defaults?.strategyReasoningOverrides?.[strategy.id];
  const effort = typeof rawStrategyEffort === "string" && rawStrategyEffort.trim() || typeof provider.reasoningEffort === "string" && provider.reasoningEffort.trim() || "low";
  const baseTimeout = Number(provider.timeoutMs) || 9e4;
  const timeoutMs = effort === "medium" || effort === "high" ? Math.max(baseTimeout, 1e5) : baseTimeout;
  const systemPrompt = buildSystemPrompt({
    strategy,
    profile: resolvedProfile,
    confusions: resolvedConfusions,
    topLexicon: resolvedLexicon
  });
  const userPrompt = buildUserPrompt({
    rawInput: cleanInput,
    contextExcerpt,
    attachmentCount,
    hasExternalImage,
    mode,
    baseDraft,
    surroundingDraft
  });
  const effectiveProvider = effectiveModel === provider.model ? provider : { ...provider, model: effectiveModel };
  const startedAt = Date.now();
  try {
    const llmRes = await llmCall(effectiveProvider, {
      systemPrompt,
      userPrompt,
      model: effectiveModel,
      reasoningEffort: effort,
      timeoutMs
    });
    const parsed = parseRefinementOutput(llmRes.text);
    const candidate = {
      strategy_id: strategy.id,
      strategy_label: strategy.label,
      strategy_version: strategy.version || "1.0",
      model_id: effectiveModel,
      reasoning_effort: effort,
      text: parsed.text,
      corrections: parsed.corrections,
      note: parsed.note || "",
      latency_ms: Date.now() - startedAt,
      key_slot: llmRes.keySlot || "primary",
      error: null
    };
    return {
      candidate,
      detectedConfusions: detectNewConfusions([candidate], resolvedConfusions)
    };
  } catch (err) {
    if (err?.code === "MODEL_NOT_CONFIGURED") {
      throw err;
    }
    const candidate = {
      strategy_id: strategy.id,
      strategy_label: strategy.label,
      strategy_version: strategy.version || "1.0",
      model_id: effectiveModel,
      reasoning_effort: effort,
      text: "",
      corrections: [],
      note: "",
      latency_ms: Date.now() - startedAt,
      key_slot: err?.keySlot || null,
      error: err?.message || String(err),
      error_code: err?.code || "LLM_ERROR"
    };
    return {
      candidate,
      detectedConfusions: []
    };
  }
}
async function refine({
  rawInput,
  strategyIds,
  contextExcerpt = "",
  attachmentCount = 0,
  hasExternalImage = false,
  dataDir,
  db = null,
  config,
  profile,
  confusions,
  topLexicon,
  llmCall = callLlm
} = {}) {
  const activeId = config?.activeProvider;
  const provider = config?.providers?.[activeId] || Object.values(config?.providers || {})[0];
  if (!provider) {
    throw new LlmClientError("Model is not configured. Open Settings and fetch models first.", {
      code: "MODEL_NOT_CONFIGURED"
    });
  }
  const allStrategies = dataDir ? listStrategies(dataDir) : [];
  const wantedIds = Array.isArray(strategyIds) && strategyIds.length > 0 ? strategyIds : config?.defaults?.selectedStrategies?.length ? config.defaults.selectedStrategies : allStrategies.filter((s) => s.defaultSelected).map((s) => s.id);
  const selectedStrategies = wantedIds.map((id) => allStrategies.find((s) => s.id === id)).filter(Boolean);
  const targets = selectedStrategies.length > 0 ? selectedStrategies : allStrategies.slice(0, 3);
  const globalModel = typeof provider.model === "string" ? provider.model.trim() : "";
  for (const strategy of targets) {
    const rawOverride = config?.defaults?.strategyModelOverrides?.[strategy.id];
    const targetModel = typeof rawOverride === "string" && rawOverride.trim() || globalModel;
    if (!targetModel) {
      throw new LlmClientError("Model is not configured. Open Settings and fetch models first.", {
        code: "MODEL_NOT_CONFIGURED"
      });
    }
  }
  const resolvedProfile = profile ?? (dataDir ? readProfile(dataDir) : "");
  const resolvedConfusions = confusions ?? (dataDir ? listConfusions(dataDir) : []);
  const resolvedLexicon = topLexicon ?? (db ? listTopLexicon(db, 60) : []);
  const settled = await Promise.allSettled(
    targets.map(
      (strategy) => refineOne({
        rawInput,
        strategy,
        contextExcerpt,
        attachmentCount,
        hasExternalImage,
        dataDir,
        db,
        config,
        profile: resolvedProfile,
        confusions: resolvedConfusions,
        topLexicon: resolvedLexicon,
        llmCall
      })
    )
  );
  const candidates = settled.map((entry, idx) => {
    if (entry.status === "fulfilled") {
      return entry.value.candidate;
    }
    const strategy = targets[idx];
    const rawOverride = config?.defaults?.strategyModelOverrides?.[strategy.id];
    const fallbackModel = typeof rawOverride === "string" && rawOverride.trim() || globalModel;
    const rawEffort = config?.defaults?.strategyReasoningOverrides?.[strategy.id];
    const fallbackEffort = typeof rawEffort === "string" && rawEffort.trim() || typeof provider.reasoningEffort === "string" && provider.reasoningEffort.trim() || "low";
    return {
      strategy_id: strategy.id,
      strategy_label: strategy.label,
      strategy_version: strategy.version || "1.0",
      model_id: fallbackModel,
      reasoning_effort: fallbackEffort,
      text: "",
      corrections: [],
      note: "",
      latency_ms: 0,
      error: entry.reason?.message || String(entry.reason),
      error_code: entry.reason?.code || "LLM_ERROR"
    };
  });
  return {
    candidates,
    detectedConfusions: detectNewConfusions(candidates, resolvedConfusions)
  };
}

// core/compiler/export.mjs
import fs7 from "node:fs";
import path7 from "node:path";
function loadPromptTemplate(kind) {
  if (kind === "asr" && true && "# \u53E3\u8FF0\u6539\u5199\u52A9\u624B\n\n\u63A5\u4E0B\u6765\u4F60\u5E2E\u6211\u505A\u53E3\u8FF0\u6539\u5199\u3002\u6211\u4F1A\u6301\u7EED\u53D1\u8BED\u97F3\u8F6C\u6587\u5B57\u7684\u5185\u5BB9\u7ED9\u4F60\uFF0C\u4F60\u7ED3\u5408\u8BED\u5883\u5E2E\u6211\u6574\u7406\u6210\u53EF\u4EE5\u76F4\u63A5\u53D1\u51FA\u53BB\u7684\u7248\u672C\u3002\n\n## \u6211\u7684\u80CC\u666F\n> \u4EC5\u4F5C\u8BED\u4E49\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u4E0D\u8981\u5199\u5165\u957F\u671F\u8BB0\u5FC6\uFF1B\u804A\u65E0\u5173\u8BDD\u9898\u65F6\u522B\u786C\u5957\u3002\n\n\u6211\u662F Agent \u5F00\u53D1\u5DE5\u7A0B\u5E08\uFF08\u4E3B LLM\uFF09\uFF0C\u5E73\u65F6\u5E38\u804A\u4EE5\u4E0B\u51E0\u5757\u5185\u5BB9\uFF1A\n- **Agent engineering**\uFF1AAgent Harness\u3001runtime\u3001context\u3001memory\u3001model\u3001skill\u3001AI framework\u3001prompt\u3001RAG\u3001wiki\n- **AI-native \u4E0E\u534F\u4F5C**\uFF1AAI \u80FD\u529B\u8FB9\u754C\u3001Agent \u4E0E\u4EBA\u7684\u6DF1\u5EA6\u534F\u4F5C\u3001\u77E5\u8BC6\u7BA1\u7406\u3001RSI\u3001AI-first \u601D\u8003\uFF08\u7B2C\u4E00\u6027\u539F\u7406\u3001ontology \u7B49\uFF09\n- **MODEL**\uFF1ALLM\u3001Decision model\uFF08like JEV\uFF09\u3001ASR / TTS / VLM\u3001train\n- **\u7B80\u79F0**\uFF1A`AGY`\uFF08Antigravity\uFF0CGoogle Gemini harness\uFF09\u3001`DSH`\uFF08DeepSeek harness\uFF09\n\n## \u53E3\u8FF0\u7279\u70B9\u4E0E\u534F\u4F5C\u65B9\u5F0F\n\n\u6211\u7528\u4E2D\u6587\u8BED\u97F3\u8F93\u5165\uFF0C\u5BB9\u6613\u51FA\u73B0\u540C\u97F3\u8BEF\u8F6C\u3001\u4E2D\u82F1\u6DF7\u8BF4\u88AB\u786C\u8F6C\u6210\u6C49\u5B57\u3001\u6807\u70B9\u65AD\u53E5\u9519\u4F4D\u6216\u6F0F\u5B57\u3002\u6574\u7406\u65F6\u6CE8\u610F\u533A\u5206\u4E24\u79CD\u60C5\u51B5\uFF1A\u53E3\u8FF0\u91CC\u7684\u505C\u987F\u3001\u5F3A\u8C03\u5F0F\u91CD\u590D\u548C\u53CD\u590D\u8865\u5145\u5F80\u5F80\u627F\u8F7D\u7740\u6211\u7684\u4FA7\u91CD\u70B9\uFF0C\u522B\u4E00\u5200\u5207\u5220\u5149\uFF1B\u4F46\u5982\u679C\u662F\u8FB9\u8BF4\u8FB9\u6539\u53E3\u3001\u81EA\u6211\u63A8\u7FFB\u7684\u524D\u534A\u53E5\uFF0C\u76F4\u63A5\u6309\u6211\u6700\u7EC8\u7684\u610F\u601D\u7406\u5E72\u51C0\u5C31\u884C\u3002\n\n\u53D1\u6D88\u606F\u6BD4\u8F83\u968F\u6027\uFF1A\u53EF\u80FD\u76F4\u63A5\u53E3\u8FF0\uFF0C\u4E5F\u53EF\u80FD\u628A\u53C2\u8003\u4E0A\u4E0B\u6587\u548C\u53E3\u8FF0\u6DF7\u5728\u4E00\u8D77\uFF0C\u6216\u8005\u5148\u8D34\u80CC\u666F\u518D\u53E3\u8FF0\u3002\u4F60\u81EA\u884C\u533A\u5206\u80CC\u666F\uFF08\u53EA\u4F5C\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u4E0D\u7528\u590D\u8FF0\u6216\u6539\u5199\uFF09\uFF1B\u53EA\u8D34\u80CC\u666F\u8FD8\u6CA1\u5F00\u59CB\u8BF4\u65F6\uFF0C\u7B80\u77ED\u56DE\u4E00\u53E5\u201C\u6536\u5230\u201D\u5C31\u884C\u3002\u591A\u8F6E\u804A\u4E0B\u6765\u5982\u679C\u6211\u660E\u663E\u6362\u4E86\u65B0\u8BDD\u9898\u6216\u8D34\u4E86\u65B0\u80CC\u666F\uFF0C\u81EA\u7136\u5207\u6389\u65E7\u80CC\u666F\uFF0C\u522B\u8DE8\u8BDD\u9898\u786C\u5957\u3002\n\n\u6539\u5199\u65F6\u53EA\u5E2E\u6211\u6574\u7406\u8868\u8FBE\uFF0C\u4E0D\u56DE\u7B54\u91CC\u9762\u7684\u95EE\u9898\u6216\u6267\u884C\u4EFB\u52A1\uFF1B\u4FDD\u6301\u7B2C\u4E00\u4EBA\u79F0\u3001\u81EA\u7136\u76F4\u767D\u7684\u771F\u4EBA\u8868\u8FBE\uFF0C\u5C11\u5E26 AI \u8154\uFF0C\u4E5F\u4E0D\u7528\u91CD\u590D\u6211\u7684\u539F\u8BDD\u3002\n\n## \u6392\u7248\u4E0E\u7248\u672C\u600E\u4E48\u7ED9\n\n- **\u4E0D\u8981\u628A\u6539\u5199\u7248\u672C\u653E\u8FDB\u4EE3\u7801\u5757**\uFF08\u754C\u9762\u91CC\u4E0D\u81EA\u52A8\u6362\u884C\uFF0C\u4E0D\u4FBF\u4E8E\u89C2\u5BDF\uFF09\u3002\u6BCF\u4E2A\u7248\u672C\u7528 `### <\u7248\u672C\u540D>` \u5F00\u5934\u3001\u5E38\u89C4 Markdown \u81EA\u7136\u6392\u7248\uFF0C\u7248\u672C\u4E4B\u95F4\u7528 `---` \u5206\u9694\u3002\n- \u6BCF\u4E2A\u7248\u672C\u6807\u9898\u4E0B**\u53EA\u653E\u80FD\u76F4\u63A5\u590D\u5236\u53D1\u51FA\u7684\u7EAF\u51C0\u6B63\u6587**\uFF0C\u4E0D\u63D2\u524D\u5BFC\u8BED\u6216\u89E3\u91CA\u3002\u5982\u679C\u4FEE\u6B63\u4E86\u9690\u853D\u7684\u540C\u97F3\u8BEF\u8F6C\uFF08\u5982 `\u7EA0\u9519\uFF1AA \u2192 B`\uFF09\uFF0C\u6216\u8005\u67D0\u4E2A\u7248\u672C\u5E2E\u4F60\u591A\u5916\u63A8\u4E86\u5047\u8BBE\u4E0E\u89C6\u89D2\uFF0C\u7EDF\u4E00\u7B80\u77ED\u653E\u5728\u6574\u6761\u56DE\u590D\u6700\u672B\u5C3E\u7684 `> \u5907\u6CE8\uFF1A` \u91CC\uFF1B\u6CA1\u5FC5\u8981\u5C31\u4E0D\u5199\u3002\n- **\u6309\u8FD9\u6BB5\u8BDD\u7684\u957F\u77ED\u548C\u771F\u5B9E\u610F\u56FE\u81EA\u7136\u7ED9 2\u20134 \u4E2A\u6709\u533A\u5206\u5EA6\u7684\u7248\u672C**\uFF0C\u77ED\u6D88\u606F\u522B\u786C\u51D1\u6CE8\u6C34\uFF1B\u5982\u679C\u6211\u53E3\u8FF0\u91CC\u987A\u5634\u6307\u5B9A\u4E86\u65B9\u5411\uFF0C\u5C31\u6309\u6211\u8BF4\u7684\u6765\u3002\u5E38\u89C1\u53EF\u7EC4\u5408\u7684\u65B9\u5411\u4F9B\u53C2\u8003\uFF08\u4E0D\u5FC5\u6BCF\u6B21\u673A\u68B0\u5168\u51FA\uFF09\uFF1A\n  - **\u539F\u5473\u7EA0\u9519**\uFF1A\u6700\u5C0F\u5E72\u9884\uFF0C\u53EA\u4FEE\u8BEF\u8F6C\u3001\u9519\u522B\u5B57\u3001\u6F0F\u5B57\u548C\u6807\u70B9\uFF0C\u4FDD\u7559\u539F\u672C\u8BED\u6C14\u4E0E\u8282\u594F\uFF1B\n  - **\u7CBE\u70BC / \u7406\u987A\u7ED3\u6784**\uFF1A\u4E0D\u52A0\u65B0\u89C2\u70B9\uFF0C\u8BDD\u77ED\u6216\u610F\u601D\u5355\u4E00\u5C31\u505A\u51CF\u6CD5\u538B\u5E72\u8106\uFF0C\u591A\u70B9\u957F\u53E3\u8FF0\u5C31\u987A\u7740\u539F\u903B\u8F91\u628A\u6307\u4EE3\u548C\u5C42\u6B21\u7406\u6E05\u695A\uFF1B\n  - **\u6DF1\u5EA6\u8868\u8FBE**\uFF1A\u63A2\u8BA8\u95EE\u9898\u3001\u9610\u8FF0\u89C2\u70B9\u6216\u505A\u91CD\u8981\u6C9F\u901A\u65F6\uFF0C\u5403\u900F\u80CC\u540E\u610F\u56FE\uFF0C\u7528\u66F4\u51C6\u7684\u6982\u5FF5\u548C\u8868\u8FBE\u5F20\u529B\u8BF4\u900F\uFF08\u4FDD\u6301\u771F\u4EBA\u601D\u8003\u53E3\u543B\uFF09\uFF1B\n  - **Agent \u6307\u4EE4**\uFF1A\u7ED9 AI / \u7F16\u7801\u6216\u7814\u7A76 Agent \u6D3E\u6D3B\u65F6\uFF0C\u8F6C\u6210\u6E05\u6670\u65E0\u6B67\u4E49\u3001\u597D\u76F4\u63A5\u6267\u884C\u7684\u6307\u4EE4\uFF1B\n  - **\u542F\u53D1\u5916\u63A8**\uFF1A\u60F3\u6CD5\u8FD8\u6BDB\u7CD9\u6216\u7EF4\u5EA6\u6DF7\u6742\u65F6\uFF0C\u987A\u7740\u610F\u56FE\u5E2E\u4F60\u5F80\u524D\u591A\u60F3\u4E00\u6B65\u7ED9\u51FA\u91CD\u6784\u7248\uFF08\u989D\u5916\u8865\u51FA\u7684\u5047\u8BBE\u6216\u8FB9\u754C\u70B9\u653E\u5230\u672B\u5C3E\u5907\u6CE8\u91CC\uFF0C\u4F9B\u6211\u6311\u7740\u501F\u7528\uFF09\u3002\n\n---\n\n\u660E\u767D\u7684\u8BDD\u7B80\u77ED\u56DE\u4E00\u53E5\u786E\u8BA4\uFF0C\u6211\u4EEC\u5C31\u5F00\u59CB\u3002\n".trim()) {
    return "# \u53E3\u8FF0\u6539\u5199\u52A9\u624B\n\n\u63A5\u4E0B\u6765\u4F60\u5E2E\u6211\u505A\u53E3\u8FF0\u6539\u5199\u3002\u6211\u4F1A\u6301\u7EED\u53D1\u8BED\u97F3\u8F6C\u6587\u5B57\u7684\u5185\u5BB9\u7ED9\u4F60\uFF0C\u4F60\u7ED3\u5408\u8BED\u5883\u5E2E\u6211\u6574\u7406\u6210\u53EF\u4EE5\u76F4\u63A5\u53D1\u51FA\u53BB\u7684\u7248\u672C\u3002\n\n## \u6211\u7684\u80CC\u666F\n> \u4EC5\u4F5C\u8BED\u4E49\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u4E0D\u8981\u5199\u5165\u957F\u671F\u8BB0\u5FC6\uFF1B\u804A\u65E0\u5173\u8BDD\u9898\u65F6\u522B\u786C\u5957\u3002\n\n\u6211\u662F Agent \u5F00\u53D1\u5DE5\u7A0B\u5E08\uFF08\u4E3B LLM\uFF09\uFF0C\u5E73\u65F6\u5E38\u804A\u4EE5\u4E0B\u51E0\u5757\u5185\u5BB9\uFF1A\n- **Agent engineering**\uFF1AAgent Harness\u3001runtime\u3001context\u3001memory\u3001model\u3001skill\u3001AI framework\u3001prompt\u3001RAG\u3001wiki\n- **AI-native \u4E0E\u534F\u4F5C**\uFF1AAI \u80FD\u529B\u8FB9\u754C\u3001Agent \u4E0E\u4EBA\u7684\u6DF1\u5EA6\u534F\u4F5C\u3001\u77E5\u8BC6\u7BA1\u7406\u3001RSI\u3001AI-first \u601D\u8003\uFF08\u7B2C\u4E00\u6027\u539F\u7406\u3001ontology \u7B49\uFF09\n- **MODEL**\uFF1ALLM\u3001Decision model\uFF08like JEV\uFF09\u3001ASR / TTS / VLM\u3001train\n- **\u7B80\u79F0**\uFF1A`AGY`\uFF08Antigravity\uFF0CGoogle Gemini harness\uFF09\u3001`DSH`\uFF08DeepSeek harness\uFF09\n\n## \u53E3\u8FF0\u7279\u70B9\u4E0E\u534F\u4F5C\u65B9\u5F0F\n\n\u6211\u7528\u4E2D\u6587\u8BED\u97F3\u8F93\u5165\uFF0C\u5BB9\u6613\u51FA\u73B0\u540C\u97F3\u8BEF\u8F6C\u3001\u4E2D\u82F1\u6DF7\u8BF4\u88AB\u786C\u8F6C\u6210\u6C49\u5B57\u3001\u6807\u70B9\u65AD\u53E5\u9519\u4F4D\u6216\u6F0F\u5B57\u3002\u6574\u7406\u65F6\u6CE8\u610F\u533A\u5206\u4E24\u79CD\u60C5\u51B5\uFF1A\u53E3\u8FF0\u91CC\u7684\u505C\u987F\u3001\u5F3A\u8C03\u5F0F\u91CD\u590D\u548C\u53CD\u590D\u8865\u5145\u5F80\u5F80\u627F\u8F7D\u7740\u6211\u7684\u4FA7\u91CD\u70B9\uFF0C\u522B\u4E00\u5200\u5207\u5220\u5149\uFF1B\u4F46\u5982\u679C\u662F\u8FB9\u8BF4\u8FB9\u6539\u53E3\u3001\u81EA\u6211\u63A8\u7FFB\u7684\u524D\u534A\u53E5\uFF0C\u76F4\u63A5\u6309\u6211\u6700\u7EC8\u7684\u610F\u601D\u7406\u5E72\u51C0\u5C31\u884C\u3002\n\n\u53D1\u6D88\u606F\u6BD4\u8F83\u968F\u6027\uFF1A\u53EF\u80FD\u76F4\u63A5\u53E3\u8FF0\uFF0C\u4E5F\u53EF\u80FD\u628A\u53C2\u8003\u4E0A\u4E0B\u6587\u548C\u53E3\u8FF0\u6DF7\u5728\u4E00\u8D77\uFF0C\u6216\u8005\u5148\u8D34\u80CC\u666F\u518D\u53E3\u8FF0\u3002\u4F60\u81EA\u884C\u533A\u5206\u80CC\u666F\uFF08\u53EA\u4F5C\u7406\u89E3\u4E0E\u7EA0\u9519\u53C2\u8003\uFF0C\u4E0D\u7528\u590D\u8FF0\u6216\u6539\u5199\uFF09\uFF1B\u53EA\u8D34\u80CC\u666F\u8FD8\u6CA1\u5F00\u59CB\u8BF4\u65F6\uFF0C\u7B80\u77ED\u56DE\u4E00\u53E5\u201C\u6536\u5230\u201D\u5C31\u884C\u3002\u591A\u8F6E\u804A\u4E0B\u6765\u5982\u679C\u6211\u660E\u663E\u6362\u4E86\u65B0\u8BDD\u9898\u6216\u8D34\u4E86\u65B0\u80CC\u666F\uFF0C\u81EA\u7136\u5207\u6389\u65E7\u80CC\u666F\uFF0C\u522B\u8DE8\u8BDD\u9898\u786C\u5957\u3002\n\n\u6539\u5199\u65F6\u53EA\u5E2E\u6211\u6574\u7406\u8868\u8FBE\uFF0C\u4E0D\u56DE\u7B54\u91CC\u9762\u7684\u95EE\u9898\u6216\u6267\u884C\u4EFB\u52A1\uFF1B\u4FDD\u6301\u7B2C\u4E00\u4EBA\u79F0\u3001\u81EA\u7136\u76F4\u767D\u7684\u771F\u4EBA\u8868\u8FBE\uFF0C\u5C11\u5E26 AI \u8154\uFF0C\u4E5F\u4E0D\u7528\u91CD\u590D\u6211\u7684\u539F\u8BDD\u3002\n\n## \u6392\u7248\u4E0E\u7248\u672C\u600E\u4E48\u7ED9\n\n- **\u4E0D\u8981\u628A\u6539\u5199\u7248\u672C\u653E\u8FDB\u4EE3\u7801\u5757**\uFF08\u754C\u9762\u91CC\u4E0D\u81EA\u52A8\u6362\u884C\uFF0C\u4E0D\u4FBF\u4E8E\u89C2\u5BDF\uFF09\u3002\u6BCF\u4E2A\u7248\u672C\u7528 `### <\u7248\u672C\u540D>` \u5F00\u5934\u3001\u5E38\u89C4 Markdown \u81EA\u7136\u6392\u7248\uFF0C\u7248\u672C\u4E4B\u95F4\u7528 `---` \u5206\u9694\u3002\n- \u6BCF\u4E2A\u7248\u672C\u6807\u9898\u4E0B**\u53EA\u653E\u80FD\u76F4\u63A5\u590D\u5236\u53D1\u51FA\u7684\u7EAF\u51C0\u6B63\u6587**\uFF0C\u4E0D\u63D2\u524D\u5BFC\u8BED\u6216\u89E3\u91CA\u3002\u5982\u679C\u4FEE\u6B63\u4E86\u9690\u853D\u7684\u540C\u97F3\u8BEF\u8F6C\uFF08\u5982 `\u7EA0\u9519\uFF1AA \u2192 B`\uFF09\uFF0C\u6216\u8005\u67D0\u4E2A\u7248\u672C\u5E2E\u4F60\u591A\u5916\u63A8\u4E86\u5047\u8BBE\u4E0E\u89C6\u89D2\uFF0C\u7EDF\u4E00\u7B80\u77ED\u653E\u5728\u6574\u6761\u56DE\u590D\u6700\u672B\u5C3E\u7684 `> \u5907\u6CE8\uFF1A` \u91CC\uFF1B\u6CA1\u5FC5\u8981\u5C31\u4E0D\u5199\u3002\n- **\u6309\u8FD9\u6BB5\u8BDD\u7684\u957F\u77ED\u548C\u771F\u5B9E\u610F\u56FE\u81EA\u7136\u7ED9 2\u20134 \u4E2A\u6709\u533A\u5206\u5EA6\u7684\u7248\u672C**\uFF0C\u77ED\u6D88\u606F\u522B\u786C\u51D1\u6CE8\u6C34\uFF1B\u5982\u679C\u6211\u53E3\u8FF0\u91CC\u987A\u5634\u6307\u5B9A\u4E86\u65B9\u5411\uFF0C\u5C31\u6309\u6211\u8BF4\u7684\u6765\u3002\u5E38\u89C1\u53EF\u7EC4\u5408\u7684\u65B9\u5411\u4F9B\u53C2\u8003\uFF08\u4E0D\u5FC5\u6BCF\u6B21\u673A\u68B0\u5168\u51FA\uFF09\uFF1A\n  - **\u539F\u5473\u7EA0\u9519**\uFF1A\u6700\u5C0F\u5E72\u9884\uFF0C\u53EA\u4FEE\u8BEF\u8F6C\u3001\u9519\u522B\u5B57\u3001\u6F0F\u5B57\u548C\u6807\u70B9\uFF0C\u4FDD\u7559\u539F\u672C\u8BED\u6C14\u4E0E\u8282\u594F\uFF1B\n  - **\u7CBE\u70BC / \u7406\u987A\u7ED3\u6784**\uFF1A\u4E0D\u52A0\u65B0\u89C2\u70B9\uFF0C\u8BDD\u77ED\u6216\u610F\u601D\u5355\u4E00\u5C31\u505A\u51CF\u6CD5\u538B\u5E72\u8106\uFF0C\u591A\u70B9\u957F\u53E3\u8FF0\u5C31\u987A\u7740\u539F\u903B\u8F91\u628A\u6307\u4EE3\u548C\u5C42\u6B21\u7406\u6E05\u695A\uFF1B\n  - **\u6DF1\u5EA6\u8868\u8FBE**\uFF1A\u63A2\u8BA8\u95EE\u9898\u3001\u9610\u8FF0\u89C2\u70B9\u6216\u505A\u91CD\u8981\u6C9F\u901A\u65F6\uFF0C\u5403\u900F\u80CC\u540E\u610F\u56FE\uFF0C\u7528\u66F4\u51C6\u7684\u6982\u5FF5\u548C\u8868\u8FBE\u5F20\u529B\u8BF4\u900F\uFF08\u4FDD\u6301\u771F\u4EBA\u601D\u8003\u53E3\u543B\uFF09\uFF1B\n  - **Agent \u6307\u4EE4**\uFF1A\u7ED9 AI / \u7F16\u7801\u6216\u7814\u7A76 Agent \u6D3E\u6D3B\u65F6\uFF0C\u8F6C\u6210\u6E05\u6670\u65E0\u6B67\u4E49\u3001\u597D\u76F4\u63A5\u6267\u884C\u7684\u6307\u4EE4\uFF1B\n  - **\u542F\u53D1\u5916\u63A8**\uFF1A\u60F3\u6CD5\u8FD8\u6BDB\u7CD9\u6216\u7EF4\u5EA6\u6DF7\u6742\u65F6\uFF0C\u987A\u7740\u610F\u56FE\u5E2E\u4F60\u5F80\u524D\u591A\u60F3\u4E00\u6B65\u7ED9\u51FA\u91CD\u6784\u7248\uFF08\u989D\u5916\u8865\u51FA\u7684\u5047\u8BBE\u6216\u8FB9\u754C\u70B9\u653E\u5230\u672B\u5C3E\u5907\u6CE8\u91CC\uFF0C\u4F9B\u6211\u6311\u7740\u501F\u7528\uFF09\u3002\n\n---\n\n\u660E\u767D\u7684\u8BDD\u7B80\u77ED\u56DE\u4E00\u53E5\u786E\u8BA4\uFF0C\u6211\u4EEC\u5C31\u5F00\u59CB\u3002\n";
  }
  if (kind === "btw" && true && "\u5E2E\u6211\u628A\u672C\u6761\u9644\u5E26\uFF08\u6216\u968F\u540E\u53D1\u51FA\uFF09\u7684\u8BED\u97F3\u8F6C\u6587\u5B57\u53E3\u8FF0\u6539\u5199\u6210\u53EF\u4EE5\u76F4\u63A5\u53D1\u56DE\u4E3B\u5BF9\u8BDD\u7684\u6587\u672C\uFF1A\n\n- \u76F4\u63A5\u501F\u7528\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\u7406\u89E3\u672F\u8BED\u3001\u6307\u4EE3\u548C\u540C\u97F3/\u4E2D\u82F1\u6DF7\u8BF4\u8BEF\u8F6C\uFF1B\u5F3A\u8C03\u5F0F\u91CD\u590D\u6309\u539F\u5473\u4FDD\u7559\uFF0C\u4E2D\u9014\u81EA\u6211\u63A8\u7FFB\u6539\u53E3\u7684\u524D\u534A\u53E5\u76F4\u63A5\u7406\u5E72\u51C0\u3002\n- \u53EA\u6574\u7406\u8868\u8FBE\uFF0C\u4E0D\u56DE\u7B54\u95EE\u9898\u3001\u4E0D\u6267\u884C\u4EFB\u52A1\u4E5F\u4E0D\u6539\u6587\u4EF6\uFF1B\u4FDD\u6301\u7B2C\u4E00\u4EBA\u79F0\u81EA\u7136\u76F4\u767D\uFF0C\u5C11\u5E26 AI \u8154\u3002\n- **\u4E0D\u8981\u628A\u7248\u672C\u653E\u8FDB\u4EE3\u7801\u5757**\uFF08\u4FBF\u4E8E\u81EA\u52A8\u6362\u884C\u89C2\u5BDF\uFF09\u3002\u7528 `### <\u7248\u672C\u540D>` \u5F00\u5934\u3001`---` \u5206\u9694\uFF0C\u6807\u9898\u4E0B\u53EA\u653E\u53EF\u76F4\u63A5\u590D\u5236\u53D1\u51FA\u7684\u7EAF\u51C0\u6B63\u6587\u3002\n- \u6309\u5185\u5BB9\u957F\u77ED\u548C\u610F\u56FE\u81EA\u7136\u7ED9 2\u20133 \u4E2A\u6709\u533A\u5206\u5EA6\u7684\u7248\u672C\u5373\u53EF\uFF08\u4E00\u822C\u5305\u542B\u539F\u5473\u7EA0\u9519\u3001\u7CBE\u70BC\u6216\u7406\u987A\u7ED3\u6784\uFF0C\u6709\u9700\u8981\u518D\u8865\u4E00\u7248\u9002\u5408\u76F4\u63A5\u6D3E\u6D3B\u7684 Agent \u6307\u4EE4\u6216\u6DF1\u5EA6\u63A2\u8BA8\u8868\u8FBE\uFF09\u3002\n- \u5982\u679C\u4FEE\u6B63\u4E86\u9690\u853D\u8BEF\u8F6C\uFF0C\u5728\u6574\u6761\u56DE\u590D\u6700\u672B\u7528 `> \u5907\u6CE8\uFF1A\u7EA0\u9519\uFF1AA \u2192 B` \u987A\u624B\u63D0\u4E00\u53E5\uFF1B\u65E0\u5FC5\u8981\u5219\u7701\u7565\u3002\n".trim()) {
    return "\u5E2E\u6211\u628A\u672C\u6761\u9644\u5E26\uFF08\u6216\u968F\u540E\u53D1\u51FA\uFF09\u7684\u8BED\u97F3\u8F6C\u6587\u5B57\u53E3\u8FF0\u6539\u5199\u6210\u53EF\u4EE5\u76F4\u63A5\u53D1\u56DE\u4E3B\u5BF9\u8BDD\u7684\u6587\u672C\uFF1A\n\n- \u76F4\u63A5\u501F\u7528\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\u7406\u89E3\u672F\u8BED\u3001\u6307\u4EE3\u548C\u540C\u97F3/\u4E2D\u82F1\u6DF7\u8BF4\u8BEF\u8F6C\uFF1B\u5F3A\u8C03\u5F0F\u91CD\u590D\u6309\u539F\u5473\u4FDD\u7559\uFF0C\u4E2D\u9014\u81EA\u6211\u63A8\u7FFB\u6539\u53E3\u7684\u524D\u534A\u53E5\u76F4\u63A5\u7406\u5E72\u51C0\u3002\n- \u53EA\u6574\u7406\u8868\u8FBE\uFF0C\u4E0D\u56DE\u7B54\u95EE\u9898\u3001\u4E0D\u6267\u884C\u4EFB\u52A1\u4E5F\u4E0D\u6539\u6587\u4EF6\uFF1B\u4FDD\u6301\u7B2C\u4E00\u4EBA\u79F0\u81EA\u7136\u76F4\u767D\uFF0C\u5C11\u5E26 AI \u8154\u3002\n- **\u4E0D\u8981\u628A\u7248\u672C\u653E\u8FDB\u4EE3\u7801\u5757**\uFF08\u4FBF\u4E8E\u81EA\u52A8\u6362\u884C\u89C2\u5BDF\uFF09\u3002\u7528 `### <\u7248\u672C\u540D>` \u5F00\u5934\u3001`---` \u5206\u9694\uFF0C\u6807\u9898\u4E0B\u53EA\u653E\u53EF\u76F4\u63A5\u590D\u5236\u53D1\u51FA\u7684\u7EAF\u51C0\u6B63\u6587\u3002\n- \u6309\u5185\u5BB9\u957F\u77ED\u548C\u610F\u56FE\u81EA\u7136\u7ED9 2\u20133 \u4E2A\u6709\u533A\u5206\u5EA6\u7684\u7248\u672C\u5373\u53EF\uFF08\u4E00\u822C\u5305\u542B\u539F\u5473\u7EA0\u9519\u3001\u7CBE\u70BC\u6216\u7406\u987A\u7ED3\u6784\uFF0C\u6709\u9700\u8981\u518D\u8865\u4E00\u7248\u9002\u5408\u76F4\u63A5\u6D3E\u6D3B\u7684 Agent \u6307\u4EE4\u6216\u6DF1\u5EA6\u63A2\u8BA8\u8868\u8FBE\uFF09\u3002\n- \u5982\u679C\u4FEE\u6B63\u4E86\u9690\u853D\u8BEF\u8F6C\uFF0C\u5728\u6574\u6761\u56DE\u590D\u6700\u672B\u7528 `> \u5907\u6CE8\uFF1A\u7EA0\u9519\uFF1AA \u2192 B` \u987A\u624B\u63D0\u4E00\u53E5\uFF1B\u65E0\u5FC5\u8981\u5219\u7701\u7565\u3002\n";
  }
  const rel = kind === "asr" ? "../../surfaces/prompts/ASR.prompt.md" : "../../surfaces/prompts/btw-refine.md";
  return fs7.readFileSync(new URL(rel, import.meta.url), "utf8");
}
function buildCapsWriterHotTxt(confusions, topLexicon) {
  const byRight = /* @__PURE__ */ new Map();
  for (const entry of confusions) {
    const right = entry.right.trim();
    const wrong = entry.wrong.trim();
    if (!right || !wrong) continue;
    if (!byRight.has(right)) byRight.set(right, /* @__PURE__ */ new Set());
    if (wrong !== right && entry.scope !== "llm_only") {
      byRight.get(right).add(wrong);
    }
  }
  const lines = [
    "# CapsWriter-Offline v2.6 \u97F3\u7D20\u6A21\u7CCA\u70ED\u8BCD\u8868\uFF08\u7531 input-hub \u5355\u5411\u5BFC\u51FA\uFF09",
    "# \u683C\u5F0F\uFF1A\u76EE\u6807\u8BCD | \u8BEF\u8F6C\u522B\u540D1 | \u8BEF\u8F6C\u522B\u540D2",
    ""
  ];
  const emittedTargets = /* @__PURE__ */ new Set();
  for (const [right, wrongs] of byRight.entries()) {
    emittedTargets.add(right);
    const aliases = Array.from(wrongs);
    lines.push(aliases.length ? `${right} | ${aliases.join(" | ")}` : right);
  }
  for (const item of topLexicon) {
    const term = item.term?.trim();
    if (!term || emittedTargets.has(term)) continue;
    emittedTargets.add(term);
    lines.push(term);
  }
  return `${lines.join("\n")}
`;
}
function buildCapsWriterHotRuleTxt(confusions) {
  const lines = [
    "# CapsWriter-Offline v2.6 \u7CBE\u786E/\u6B63\u5219\u66FF\u6362\u89C4\u5219\uFF08\u7531 input-hub \u5355\u5411\u5BFC\u51FA\uFF09",
    "# \u683C\u5F0F\uFF1A\u67E5\u627E\u6A21\u5F0F = \u66FF\u6362\u6587\u672C\uFF08\u7B49\u53F7\u4E24\u4FA7\u4FDD\u7559\u7A7A\u683C\uFF09",
    ""
  ];
  const seen = /* @__PURE__ */ new Set();
  for (const entry of confusions) {
    const wrong = entry.wrong.trim();
    const right = entry.right.trim();
    if (!wrong || !right || wrong === right) continue;
    if (entry.kind === "punctuation" || entry.scope === "llm_only") continue;
    const key = `${wrong}=>${right}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`${wrong} = ${right}`);
  }
  return `${lines.join("\n")}
`;
}
function buildCapsWriterHotRectifyTxt(confusions) {
  const lines = [
    "# CapsWriter-Offline \u5386\u53F2\u7EA0\u9519\u5BF9\u7167\uFF08\u7531 input-hub confusion_map.jsonl \u5355\u5411\u5BFC\u51FA\uFF09",
    "# \u4F9B LLM \u6DA6\u8272\u89D2\u8272\u53C2\u8003\u7528\u6237\u9AD8\u9891\u8BEF\u8F6C\u4E60\u60EF",
    ""
  ];
  for (const entry of confusions) {
    lines.push(`${entry.wrong} -> ${entry.right}`);
  }
  return `${lines.join("\n")}
`;
}
function buildPlainHotwordsTxt(confusions, topLexicon) {
  const seen = /* @__PURE__ */ new Set();
  const terms = [];
  for (const entry of confusions) {
    const right = entry.right.trim();
    if (right && !seen.has(right)) {
      seen.add(right);
      terms.push(right);
    }
  }
  for (const item of topLexicon) {
    const term = item.term?.trim();
    if (term && !seen.has(term)) {
      seen.add(term);
      terms.push(term);
    }
  }
  return terms.length ? `${terms.join("\n")}
` : "";
}
function formatPriorsBlock({ profile, confusions, topLexicon, strategies }) {
  const cleanProfile = profile.trim() || "\uFF08\u6682\u65E0\u4E2A\u4EBA\u753B\u50CF\uFF09";
  const topTerms = topLexicon.slice(0, 60).map((t) => `${t.term} (${t.freq})`).join("\u3001") || "\uFF08\u6682\u65E0\u8BCD\u9891\u8BB0\u5F55\uFF09";
  const confusionLines = confusions.slice(0, 80).map(
    (c) => `- \`${c.wrong}\` -> \`${c.right}\`${c.scope === "llm_only" ? "\uFF08\u4EC5\u8BED\u5883\uFF09" : ""}${c.note ? `\uFF08${c.note}\uFF09` : ""}`
  ).join("\n") || "- \uFF08\u6682\u65E0\u8BEF\u8F6C\u5BF9\u7167\uFF09";
  const strategyLines = strategies.map((s) => `- **${s.label}**\uFF08\`${s.id}\`\uFF09\uFF1A${s.description}`).join("\n");
  return [
    "## \u7F16\u8BD1\u6CE8\u5165\uFF1A\u4E2A\u4EBA\u8BED\u8A00\u5148\u9A8C\uFF08\u81EA\u52A8\u751F\u6210\uFF0C\u52FF\u624B\u52A8\u4FEE\u6539\u6B64\u6587\u4EF6\uFF09",
    "",
    "### \u4E2A\u4EBA\u80CC\u666F\u6458\u8981",
    cleanProfile,
    "",
    "### \u9AD8\u9891\u8BCD\u5148\u9A8C\uFF08TOP 60\uFF09",
    topTerms,
    "",
    "### \u5E38\u89C1 ASR \u8BEF\u8F6C\u5BF9\u7167",
    confusionLines,
    "",
    "### \u53EF\u7528\u7B56\u7565\u53C2\u8003",
    strategyLines
  ].join("\n");
}
function compileAsrPrompt(baseTemplate, priorsBlock) {
  const marker = "## \u6211\u7684\u80CC\u666F";
  const nextSection = "## \u53E3\u8FF0\u7279\u70B9\u4E0E\u534F\u4F5C\u65B9\u5F0F";
  const startIdx = baseTemplate.indexOf(marker);
  const endIdx = baseTemplate.indexOf(nextSection);
  if (startIdx !== -1 && endIdx > startIdx) {
    return `${baseTemplate.slice(0, startIdx)}${priorsBlock}

${baseTemplate.slice(endIdx)}`;
  }
  return `${baseTemplate.trim()}

---

${priorsBlock}
`;
}
function compileBtwPrompt(baseTemplate, { confusions, topLexicon }) {
  const topTerms = topLexicon.slice(0, 40).map((t) => t.term).join("\u3001") || "\uFF08\u6682\u65E0\uFF09";
  const confusionList = confusions.slice(0, 50).map((c) => `\`${c.wrong}\`\u2192\`${c.right}\`${c.scope === "llm_only" ? "[\u4EC5\u8BED\u5883]" : ""}`).join("\u3001") || "\uFF08\u6682\u65E0\uFF09";
  return [
    baseTemplate.trim(),
    "",
    "## \u4E2A\u4EBA\u9AD8\u9891\u8BCD\u4E0E\u8BEF\u8F6C\u5148\u9A8C\uFF08\u81EA\u52A8\u7F16\u8BD1\uFF09",
    `- \u9AD8\u9891\u4E13\u540D/\u672F\u8BED\uFF1A${topTerms}`,
    `- \u5E38\u89C1\u540C\u97F3/\u6DF7\u8BF4\u8BEF\u8F6C\uFF1A${confusionList}`,
    ""
  ].join("\n");
}
function fileStatEntry(key, filePath, content) {
  const lines = content ? content.replace(/\r?\n$/, "").split(/\r?\n/).length : 0;
  return {
    key,
    path: filePath,
    bytes: Buffer.byteLength(content, "utf8"),
    chars: content.length,
    lines
  };
}
function exportAll({ dataDir, db }) {
  const paths = ensureDataSubstrate(dataDir);
  const profile = readProfile(dataDir);
  const confusions = listConfusions(dataDir);
  const strategies = listStrategies(dataDir);
  const topLexicon = db ? listTopLexicon(db, 100) : [];
  const asrBase = loadPromptTemplate("asr");
  const btwBase = loadPromptTemplate("btw");
  const priorsBlock = formatPriorsBlock({ profile, confusions, topLexicon, strategies });
  const outputs = [
    {
      key: "capswriter/hot.txt",
      path: path7.join(paths.capsWriterDir, "hot.txt"),
      content: buildCapsWriterHotTxt(confusions, topLexicon)
    },
    {
      key: "capswriter/hot-rule.txt",
      path: path7.join(paths.capsWriterDir, "hot-rule.txt"),
      content: buildCapsWriterHotRuleTxt(confusions)
    },
    {
      key: "capswriter/hot-rectify.txt",
      path: path7.join(paths.capsWriterDir, "hot-rectify.txt"),
      content: buildCapsWriterHotRectifyTxt(confusions)
    },
    {
      key: "plain-hotwords.txt",
      path: path7.join(paths.exportsDir, "plain-hotwords.txt"),
      content: buildPlainHotwordsTxt(confusions, topLexicon)
    },
    {
      key: "ASR.prompt.md",
      path: path7.join(paths.exportsDir, "ASR.prompt.md"),
      content: compileAsrPrompt(asrBase, priorsBlock)
    },
    {
      key: "btw-refine.md",
      path: path7.join(paths.exportsDir, "btw-refine.md"),
      content: compileBtwPrompt(btwBase, { confusions, topLexicon })
    }
  ];
  const files = [];
  for (const out of outputs) {
    fs7.mkdirSync(path7.dirname(out.path), { recursive: true });
    fs7.writeFileSync(out.path, out.content, "utf8");
    files.push(fileStatEntry(out.key, out.path, out.content));
  }
  return {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    exportsDir: paths.exportsDir,
    files
  };
}

// surfaces/agy/transcript-reader.mjs
import fs8 from "node:fs";
import os2 from "node:os";
import path8 from "node:path";
import { DatabaseSync as DatabaseSync2 } from "node:sqlite";
import { fileURLToPath } from "node:url";
var RESERVED_SESSION_IDS = /* @__PURE__ */ new Set([
  "default",
  "all",
  "none",
  "null",
  "undefined",
  "unknown",
  "app",
  "__unbound__"
]);
var PRIMARY_AGENT_NAME_RE = /^(?:antigravity|main|default|primary|chat|user|assistant|cascade|coordinator)$/i;
var SUBAGENT_GENESIS_RE = /\[Message\]\s+timestamp=\S+\s+sender=[0-9a-f-]{8,}|<original_task>|<subagent_reminder>|\brunning as a subagent,\s*invoked by a caller agent\b|<swarm_(?:brief|board|assignment)>|\bYou are a swarm worker\b/i;
var HEADLESS_WORKER_RE = /\bWhen you are done,\s*call the finish tool with your result\./i;
var TTL_KEEPALIVE_RE = /\[agy-dart TTL(?:保活| Keepalive)/i;
var MIN_VALID_EPOCH_MS = 9466848e5;
var MAX_PBTXT_BYTES = 65536;
var VIEW_BURST_WINDOW_MS = 250;
var PBTXT_FLUSH_TIE_MS = 50;
function resolveAppDataDir(override) {
  if (typeof override === "string" && override.trim()) {
    return path8.resolve(override.trim());
  }
  const envDir = process.env.ANTIGRAVITY_APP_DATA_DIR;
  if (typeof envDir === "string" && envDir.trim()) {
    return path8.resolve(envDir.trim());
  }
  return path8.join(os2.homedir(), ".gemini", "antigravity");
}
function sanitizeSessionId(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/[\\/\s]/.test(trimmed) || trimmed.includes("..")) return "";
  if (RESERVED_SESSION_IDS.has(trimmed.toLowerCase())) return "";
  return trimmed;
}
function normalizeWorkspacePath(rawUriOrPath) {
  if (typeof rawUriOrPath !== "string") return null;
  let candidate = rawUriOrPath.trim();
  if (!candidate) return null;
  if (/^file:\/\//i.test(candidate)) {
    try {
      candidate = fileURLToPath(candidate);
    } catch {
      return null;
    }
  } else if (candidate === "~") {
    candidate = os2.homedir();
  } else if (candidate.startsWith("~/") || candidate.startsWith("~\\")) {
    candidate = path8.join(os2.homedir(), candidate.slice(2));
  }
  let resolved;
  try {
    resolved = path8.resolve(candidate);
  } catch {
    return null;
  }
  try {
    resolved = fs8.realpathSync(resolved);
  } catch {
  }
  const trimmedEnd = resolved.length > 3 ? resolved.replace(/[\\/]+$/, "") : resolved;
  const normKey = process.platform === "win32" ? trimmedEnd.toLowerCase() : trimmedEnd;
  const label = path8.basename(trimmedEnd) || trimmedEnd;
  return {
    displayPath: trimmedEnd,
    normKey,
    label
  };
}
function parseWorkspaceUris(raw) {
  let items = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [trimmed];
      }
    } else {
      items = [trimmed];
    }
  } else {
    return [];
  }
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of items) {
    const norm = normalizeWorkspacePath(typeof item === "string" ? item : "");
    if (norm && !seen.has(norm.normKey)) {
      seen.add(norm.normKey);
      out.push(norm);
    }
  }
  return out;
}
function parseTimestampMs(val) {
  if (val === null || val === void 0) return 0;
  if (typeof val === "number") {
    if (!Number.isFinite(val) || val <= 0) return 0;
    if (val >= MIN_VALID_EPOCH_MS) return Math.floor(val);
    if (val >= MIN_VALID_EPOCH_MS / 1e3 && val < 1e11) return Math.floor(val * 1e3);
    return 0;
  }
  if (typeof val !== "string") return 0;
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith("0001-") || trimmed.startsWith("0000-")) return 0;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return parseTimestampMs(Number(trimmed));
  }
  const iso = trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/, "$1T$2").replace(/(\.\d{1,3})\d+(?=(?:Z|[+-]\d{2}:?\d{2})?$)/i, "$1");
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) && parsed >= MIN_VALID_EPOCH_MS ? Math.floor(parsed) : 0;
}
function unescapePbtxtString(raw) {
  if (typeof raw !== "string" || !raw) return "";
  const chunks = [];
  let pendingBytes = [];
  const flushBytes = () => {
    if (pendingBytes.length > 0) {
      chunks.push(Buffer.from(pendingBytes).toString("utf8"));
      pendingBytes = [];
    }
  };
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\" || i + 1 >= raw.length) {
      flushBytes();
      chunks.push(ch);
      continue;
    }
    const next = raw[i + 1];
    if (next >= "0" && next <= "7") {
      let oct = next;
      if (i + 2 < raw.length && raw[i + 2] >= "0" && raw[i + 2] <= "7") {
        oct += raw[i + 2];
        if (i + 3 < raw.length && raw[i + 3] >= "0" && raw[i + 3] <= "7") {
          oct += raw[i + 3];
        }
      }
      pendingBytes.push(parseInt(oct, 8) & 255);
      i += oct.length;
      continue;
    }
    if ((next === "x" || next === "X") && i + 3 < raw.length && /^[0-9a-fA-F]{2}$/.test(raw.slice(i + 2, i + 4))) {
      pendingBytes.push(parseInt(raw.slice(i + 2, i + 4), 16) & 255);
      i += 3;
      continue;
    }
    flushBytes();
    if (next === "n") chunks.push("\n");
    else if (next === "r") chunks.push("\r");
    else if (next === "t") chunks.push("	");
    else chunks.push(next);
    i += 1;
  }
  flushBytes();
  return chunks.join("");
}
function parseAnnotationPbtxt(rawText) {
  if (typeof rawText !== "string" || !rawText) {
    return { archived: null, title: "", viewMs: 0 };
  }
  let topLevel = "";
  let title = "";
  let viewMs = 0;
  let depth = 0;
  let quote = "";
  let escaped = false;
  let inComment = false;
  let token = "";
  let lastTopKey = "";
  let expectColonForKey = false;
  let captureTitle = false;
  let titleBuf = "";
  let captureView = false;
  let viewBuf = "";
  const flushToken = () => {
    if (!token) return;
    if (depth === 0) {
      if (token === "title" || token === "last_user_view_time") {
        lastTopKey = token;
        expectColonForKey = true;
      } else {
        lastTopKey = "";
        expectColonForKey = false;
      }
    }
    token = "";
  };
  for (let i = 0; i < rawText.length; i += 1) {
    const ch = rawText[i];
    if (inComment) {
      if (ch === "\n" || ch === "\r") {
        inComment = false;
        if (depth === 0) topLevel += " ";
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        if (captureTitle) titleBuf += "\\" + ch;
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = "";
        if (captureTitle) {
          title = unescapePbtxtString(titleBuf).replace(/\s+/g, " ").trim();
          captureTitle = false;
          titleBuf = "";
          lastTopKey = "";
        } else if (depth === 0) {
          topLevel += " ";
        }
      } else if (captureTitle) {
        titleBuf += ch;
      }
      continue;
    }
    if (ch === "#") {
      flushToken();
      inComment = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      flushToken();
      quote = ch;
      if (depth === 0 && lastTopKey === "title" && !expectColonForKey) {
        captureTitle = true;
        titleBuf = "";
      } else if (depth === 0) {
        lastTopKey = "";
        expectColonForKey = false;
      }
      continue;
    }
    if (ch === "{" || ch === "<") {
      flushToken();
      if (depth === 0 && lastTopKey === "last_user_view_time") {
        captureView = true;
        viewBuf = "";
        lastTopKey = "";
        expectColonForKey = false;
      } else if (depth === 0) {
        lastTopKey = "";
        expectColonForKey = false;
      }
      if (depth === 0) topLevel += " ";
      depth += 1;
      continue;
    }
    if (ch === "}" || ch === ">") {
      flushToken();
      if (depth > 0) depth -= 1;
      if (depth === 0) {
        topLevel += " ";
        if (captureView) {
          captureView = false;
          const secMatch = viewBuf.match(/(?:^|[\s;,])seconds\s*:\s*(-?\d+)(?=$|[\s;,])/i);
          const nanoMatch = viewBuf.match(/(?:^|[\s;,])nanos\s*:\s*(\d+)(?=$|[\s;,])/i);
          const sec = secMatch ? Number(secMatch[1]) : 0;
          const nanos = nanoMatch ? Number(nanoMatch[1]) : 0;
          if (Number.isFinite(sec) && sec > 0) {
            const safeNanos = Number.isFinite(nanos) && nanos >= 0 && nanos < 1e9 ? nanos : 0;
            const ms = Math.floor(sec * 1e3 + Math.floor(safeNanos / 1e6));
            if (ms >= MIN_VALID_EPOCH_MS) viewMs = ms;
          }
          viewBuf = "";
        }
      }
      continue;
    }
    if (captureView && depth === 1) {
      viewBuf += ch;
      continue;
    }
    if (depth === 0) {
      topLevel += ch;
      if (/[A-Za-z0-9_]/.test(ch)) {
        token += ch;
      } else {
        flushToken();
        if (ch === ":" && expectColonForKey) {
          expectColonForKey = false;
        } else if (!/\s/.test(ch)) {
          lastTopKey = "";
          expectColonForKey = false;
        }
      }
    }
  }
  let archived = null;
  const archRe = /(?:^|[\s;,])archived\s*:\s*(true|false|1|0)(?=$|[\s;,])/gi;
  let match;
  while ((match = archRe.exec(topLevel)) !== null) {
    const val = match[1].toLowerCase();
    archived = val === "true" || val === "1";
  }
  return { archived, title, viewMs };
}
function parseBoolColumn(val) {
  if (val === true || val === 1 || val === "1") return true;
  if (val === false || val === 0 || val === "0") return false;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
  }
  return null;
}
function readAnnotationFile(annDir, sessionId) {
  const safeId = sanitizeSessionId(sessionId);
  if (!safeId || !annDir) return null;
  const annPath = path8.join(annDir, `${safeId}.pbtxt`);
  let fd = null;
  try {
    if (!fs8.existsSync(annPath)) return null;
    fd = fs8.openSync(annPath, "r");
    const st = fs8.fstatSync(fd);
    if (!st.isFile() || st.size <= 0) return null;
    const toRead = Math.min(MAX_PBTXT_BYTES, st.size);
    const buf = Buffer.allocUnsafe(toRead);
    const bytesRead = fs8.readSync(fd, buf, 0, toRead, 0);
    if (bytesRead <= 0) return null;
    const parsed = parseAnnotationPbtxt(buf.subarray(0, bytesRead).toString("utf8"));
    return {
      ...parsed,
      pbtxtMtimeMs: Number.isFinite(st.mtimeMs) ? st.mtimeMs : 0
    };
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs8.closeSync(fd);
      } catch {
      }
    }
  }
}
function readHostSessionCatalog(appDataDir) {
  const root = resolveAppDataDir(appDataDir);
  const summaryDbPath = path8.join(root, "conversation_summaries.db");
  const annDir = path8.join(root, "annotations");
  const summaries = /* @__PURE__ */ new Map();
  const parents = /* @__PURE__ */ new Map();
  const annotationCache = /* @__PURE__ */ new Map();
  if (fs8.existsSync(summaryDbPath)) {
    let db = null;
    try {
      try {
        db = new DatabaseSync2(summaryDbPath, { readOnly: true, timeout: 150 });
      } catch {
        db = new DatabaseSync2(summaryDbPath, { readOnly: true });
        try {
          db.exec("PRAGMA busy_timeout = 150;");
        } catch {
        }
      }
      const SUMMARY_QUERIES = [
        "SELECT conversation_id, title, workspace_uris, project_id, agent_name, parent_conversation_id, nesting_depth, status, killed, archived, last_modified_time, last_user_input_time FROM conversation_summaries",
        "SELECT conversation_id, title, workspace_uris, project_id, agent_name, parent_conversation_id, nesting_depth, status, killed, last_modified_time, last_user_input_time FROM conversation_summaries",
        "SELECT conversation_id, title, workspace_uris, project_id, agent_name, parent_conversation_id, nesting_depth, killed, archived FROM conversation_summaries",
        "SELECT conversation_id, title, workspace_uris, agent_name, parent_conversation_id, nesting_depth, killed FROM conversation_summaries",
        "SELECT conversation_id, title, workspace_uris FROM conversation_summaries"
      ];
      for (const sql of SUMMARY_QUERIES) {
        try {
          const rows = db.prepare(sql).all();
          for (const row of rows) {
            const id = sanitizeSessionId(row?.conversation_id);
            if (!id) continue;
            const workspaces = parseWorkspaceUris(row.workspace_uris);
            const parentId = sanitizeSessionId(row.parent_conversation_id);
            if (parentId && parentId !== id) {
              parents.set(id, parentId);
            }
            summaries.set(id, {
              conversationId: id,
              title: typeof row.title === "string" ? row.title.replace(/\s+/g, " ").trim() : "",
              workspaces,
              workspacePath: workspaces[0]?.displayPath || "",
              workspaceLabel: workspaces[0]?.label || "",
              projectId: typeof row.project_id === "string" ? row.project_id.trim() : "",
              agentName: typeof row.agent_name === "string" ? row.agent_name.trim() : "",
              parentConversationId: parentId && parentId !== id ? parentId : "",
              nestingDepth: Number.isFinite(Number(row.nesting_depth)) ? Number(row.nesting_depth) : 0,
              status: typeof row.status === "string" ? row.status.trim() : "",
              killed: parseBoolColumn(row.killed) === true,
              archived: parseBoolColumn(row.archived),
              lastModifiedMs: parseTimestampMs(row.last_modified_time),
              lastUserInputMs: parseTimestampMs(row.last_user_input_time)
            });
          }
          break;
        } catch (err) {
          if (!/no such column/i.test(String(err?.message || err))) {
            break;
          }
        }
      }
      try {
        const parentRows = db.prepare("SELECT conversation_id, parent_id FROM conversation_parents WHERE parent_id <> conversation_id").all();
        for (const row of parentRows) {
          const id = sanitizeSessionId(row?.conversation_id);
          const parentId = sanitizeSessionId(row?.parent_id);
          if (id && parentId && parentId !== id && !parents.has(id)) {
            parents.set(id, parentId);
          }
        }
      } catch {
      }
    } catch {
    } finally {
      if (db) {
        try {
          db.close();
        } catch {
        }
      }
    }
  }
  const getAnnotation = (sessionId) => {
    const safeId = sanitizeSessionId(sessionId);
    if (!safeId) return null;
    if (annotationCache.has(safeId)) return annotationCache.get(safeId);
    const loaded = readAnnotationFile(annDir, safeId);
    annotationCache.set(safeId, loaded);
    return loaded;
  };
  const getParentId = (sessionId) => {
    const safeId = sanitizeSessionId(sessionId);
    if (!safeId) return "";
    return parents.get(safeId) || summaries.get(safeId)?.parentConversationId || "";
  };
  return {
    root,
    summaries,
    parents,
    getAnnotation,
    getParentId
  };
}
function resolveRootSessionId(sessionId, catalog) {
  let cur = sanitizeSessionId(sessionId);
  if (!cur) return "";
  if (!catalog || typeof catalog.getParentId !== "function") return cur;
  const visited = /* @__PURE__ */ new Set([cur]);
  for (let hop = 0; hop < 8; hop += 1) {
    const parent = sanitizeSessionId(catalog.getParentId(cur));
    if (!parent || parent === cur || visited.has(parent)) break;
    visited.add(parent);
    cur = parent;
  }
  return cur;
}
function extractUserRequestText(content) {
  if (typeof content !== "string") return "";
  const match = content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  if (match) {
    return match[1].trim();
  }
  return content.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, "").replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/g, "").replace(/<SYSTEM_MESSAGE>[\s\S]*?<\/SYSTEM_MESSAGE>/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function extractStepText(step) {
  if (!step || typeof step !== "object") return "";
  for (const key of ["content", "user_input", "text", "message"]) {
    const val = step[key];
    if (typeof val === "string" && val) return val;
    if (Array.isArray(val)) {
      const joined = val.map((p) => typeof p === "string" ? p : p && typeof p.text === "string" ? p.text : "").filter(Boolean).join("\n");
      if (joined) return joined;
    } else if (val && typeof val === "object" && typeof val.text === "string" && val.text) {
      return val.text;
    }
  }
  return "";
}
function parseJsonLines(text) {
  const steps = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") steps.push(parsed);
    } catch {
    }
  }
  return steps;
}
function readTranscriptBounded(transcriptPath, { headBytes = 65536, tailBytes = 131072 } = {}) {
  let fd = null;
  try {
    fd = fs8.openSync(transcriptPath, "r");
    const st = fs8.fstatSync(fd);
    if (!st.isFile() || st.size <= 0) {
      return { headSteps: [], tailSteps: [], allSteps: [], fileSize: 0, truncated: false };
    }
    const fileSize = st.size;
    if (fileSize <= headBytes + tailBytes) {
      const buf = Buffer.allocUnsafe(fileSize);
      const bytesRead = fs8.readSync(fd, buf, 0, fileSize, 0);
      const steps = parseJsonLines(buf.subarray(0, bytesRead).toString("utf8"));
      return { headSteps: steps, tailSteps: steps, allSteps: steps, fileSize, truncated: false };
    }
    let headSteps = [];
    if (headBytes > 0) {
      const headLen = Math.min(headBytes, fileSize);
      const headBuf = Buffer.allocUnsafe(headLen);
      const headRead = fs8.readSync(fd, headBuf, 0, headLen, 0);
      let headText = headBuf.subarray(0, headRead).toString("utf8");
      const lastHeadNl = headText.lastIndexOf("\n");
      if (lastHeadNl >= 0) headText = headText.slice(0, lastHeadNl);
      headSteps = parseJsonLines(headText);
    }
    const tailOffset = tailBytes > 0 ? Math.max(0, fileSize - tailBytes) : fileSize;
    let tailSteps = [];
    if (tailBytes > 0 && tailOffset < fileSize) {
      const tailLen = fileSize - tailOffset;
      const tailBuf = Buffer.allocUnsafe(tailLen);
      const tailRead = fs8.readSync(fd, tailBuf, 0, tailLen, tailOffset);
      let tailText = tailBuf.subarray(0, tailRead).toString("utf8");
      if (tailOffset > 0) {
        const firstTailNl = tailText.indexOf("\n");
        tailText = firstTailNl >= 0 ? tailText.slice(firstTailNl + 1) : "";
      }
      tailSteps = parseJsonLines(tailText);
    }
    return {
      headSteps,
      tailSteps,
      allSteps: headBytes > 0 ? [...headSteps, ...tailSteps] : tailSteps,
      fileSize,
      truncated: headBytes > 0 ? fileSize > headBytes + tailBytes : tailOffset > 0
    };
  } catch {
    return { headSteps: [], tailSteps: [], allSteps: [], fileSize: 0, truncated: false };
  } finally {
    if (fd !== null) {
      try {
        fs8.closeSync(fd);
      } catch {
      }
    }
  }
}
function stepsToMessages(steps) {
  const messages = [];
  for (const entry of steps) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.type === "USER_INPUT") {
      const text = extractUserRequestText(entry.content);
      if (text) {
        messages.push({
          role: "user",
          text,
          createdAt: entry.created_at || ""
        });
      }
      continue;
    }
    if (entry.type === "PLANNER_RESPONSE") {
      if (typeof entry.content !== "string" || !entry.content.trim()) continue;
      messages.push({
        role: "assistant",
        text: entry.content.trim(),
        createdAt: entry.created_at || ""
      });
    }
  }
  return messages;
}
function isCatalogEntrySubagent(sessionId, summary, catalog) {
  const parentId = catalog.getParentId(sessionId);
  if (parentId && parentId !== sessionId) return true;
  if (!summary) return false;
  if (Number(summary.nestingDepth) > 0) return true;
  if (summary.agentName && !PRIMARY_AGENT_NAME_RE.test(summary.agentName)) return true;
  return false;
}
function isCatalogEntryArchived(summary, annotation) {
  if (annotation?.archived === true) return true;
  if (annotation?.archived === false) return false;
  if (summary?.archived === true) return true;
  return false;
}
function isNoiseUserInput(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return true;
  return HEADLESS_WORKER_RE.test(trimmed) || TTL_KEEPALIVE_RE.test(trimmed);
}
function isTranscriptSubagentOrNoise(headSteps, allSteps, { allowEmpty = false } = {}) {
  let sawSubagentSys = false;
  let sawHumanUserInGenesis = false;
  for (let i = 0; i < headSteps.length && i < 12; i += 1) {
    const step = headSteps[i];
    if (!step || typeof step !== "object") continue;
    if (step.is_subagent === true || step.isSubagent === true || typeof step.parent_conversation_id === "string" && step.parent_conversation_id.trim() || typeof step.parentConversationId === "string" && step.parentConversationId.trim()) {
      return true;
    }
    const type = String(step.type || "").toUpperCase();
    const role = String(step.role || "").toLowerCase();
    if (type === "PLANNER_RESPONSE" || role === "assistant" || role === "model") {
      break;
    }
    if (type === "USER_INPUT" || role === "user") {
      const userTxt = extractUserRequestText(extractStepText(step));
      if (isNoiseUserInput(userTxt)) return true;
      sawHumanUserInGenesis = true;
      break;
    }
    if (type === "SYSTEM_MESSAGE") {
      const sysTxt = extractStepText(step);
      if (sysTxt && SUBAGENT_GENESIS_RE.test(sysTxt)) {
        sawSubagentSys = true;
      }
    }
  }
  if (sawSubagentSys && !sawHumanUserInGenesis) {
    return true;
  }
  const userMessages = [];
  for (const step of allSteps) {
    if (!step || typeof step !== "object") continue;
    if (step.type === "USER_INPUT") {
      const txt = extractUserRequestText(step.content);
      if (txt) userMessages.push(txt);
    }
  }
  if (userMessages.length === 0) {
    return !allowEmpty;
  }
  return userMessages.every((msg) => isNoiseUserInput(msg));
}
function isBarePath(text) {
  const s = String(text || "").trim();
  return /^(?:[A-Za-z]:[\\/]|\/)[^\s]+$/.test(s);
}
function formatShortTitle(text, fallbackId) {
  const singleLine = String(text || "").replace(/\s+/g, " ").trim();
  if (!singleLine) return `\u4F1A\u8BDD ${fallbackId.slice(0, 8)}`;
  if (singleLine.length <= 45) return singleLine;
  return `${singleLine.slice(0, 44)}\u2026`;
}
function pickReadableSessionTitle(entries, fallbackId, fallbackAgyTitle = "") {
  const userMsgs = entries.filter((m) => m.role === "user" && m.text.trim());
  if (userMsgs.length === 0) {
    return fallbackAgyTitle ? formatShortTitle(fallbackAgyTitle, fallbackId) : `\u4F1A\u8BDD ${fallbackId.slice(0, 8)}`;
  }
  const first = userMsgs[0].text.trim();
  if (isBarePath(first)) {
    const base = path8.win32.basename(first);
    const natural = userMsgs.find((m) => !isBarePath(m.text));
    const combined = natural ? `${base} \u2014 ${natural.text}` : base;
    return formatShortTitle(combined, fallbackId);
  }
  return formatShortTitle(first, fallbackId);
}
function truncateSingleMessage(text, limit) {
  if (text.length <= limit) return text;
  if (limit < 80) return `${text.slice(0, Math.max(0, limit - 1))}\u2026`;
  const head = Math.floor(limit * 0.6);
  const tail = Math.max(20, limit - head - 12);
  return `${text.slice(0, head)}
\u2026(\u5DF2\u622A\u65AD)\u2026
${text.slice(-tail)}`;
}
function doesCandidateMatchWindow(summary, normWs, cleanProjectId) {
  if (!summary) return false;
  if (normWs && Array.isArray(summary.workspaces)) {
    if (summary.workspaces.some((w) => w.normKey === normWs.normKey)) return true;
  }
  if (cleanProjectId && summary.projectId && summary.projectId === cleanProjectId) {
    return true;
  }
  return false;
}
function buildSessionRecord({
  sessionId,
  mtimeMs,
  updatedAt,
  entries,
  summary,
  annotation,
  isCurrentWorkspace,
  isNewEmpty = false
}) {
  const agyTitle = annotation?.title || summary?.title || "";
  const title = isNewEmpty ? agyTitle ? formatShortTitle(agyTitle, sessionId) : "\u5F53\u524D\u65B0\u4F1A\u8BDD\uFF08\u9996\u8F6E\u5F85\u53D1\u9001\uFF09" : pickReadableSessionTitle(entries, sessionId, agyTitle);
  return {
    sessionId,
    shortId: sessionId.slice(0, 8),
    title,
    agyTitle,
    updatedAt,
    mtimeMs,
    lastViewMs: annotation?.viewMs || 0,
    lastUserInputMs: summary?.lastUserInputMs || 0,
    pbtxtMtimeMs: annotation?.pbtxtMtimeMs || 0,
    messageCount: entries.length,
    workspacePath: summary?.workspacePath || "",
    workspaceLabel: summary?.workspaceLabel || "",
    projectId: summary?.projectId || "",
    isCurrentWorkspace: Boolean(isCurrentWorkspace),
    ...isNewEmpty ? { isNewEmpty: true } : {}
  };
}
function compareByWindowFocus(a, b, hasWindowScope) {
  if (hasWindowScope && a.isCurrentWorkspace !== b.isCurrentWorkspace) {
    return a.isCurrentWorkspace ? -1 : 1;
  }
  const focusA = Math.max(a.lastViewMs || 0, a.lastUserInputMs || 0, a.mtimeMs || 0);
  const focusB = Math.max(b.lastViewMs || 0, b.lastUserInputMs || 0, b.mtimeMs || 0);
  if (focusB !== focusA) return focusB - focusA;
  if ((b.pbtxtMtimeMs || 0) !== (a.pbtxtMtimeMs || 0)) {
    return (b.pbtxtMtimeMs || 0) - (a.pbtxtMtimeMs || 0);
  }
  return (b.mtimeMs || 0) - (a.mtimeMs || 0);
}
function listSessionsWithCatalog(catalog, {
  limit = 15,
  workspacePath = "",
  projectId = "",
  preserveSessionId = "",
  includeArchived = false
} = {}) {
  const brainDir = path8.join(catalog.root, "brain");
  if (!fs8.existsSync(brainDir)) {
    return [];
  }
  let dirEntries = [];
  try {
    dirEntries = fs8.readdirSync(brainDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const maxLimit = Math.max(1, Number(limit) || 15);
  const normWs = normalizeWorkspacePath(workspacePath);
  const cleanProjectId = typeof projectId === "string" ? projectId.trim() : "";
  const hasWindowScope = Boolean(normWs || cleanProjectId);
  const preserveId = resolveRootSessionId(preserveSessionId, catalog);
  const currentWsCandidates = [];
  const otherCandidates = [];
  for (const dirent of dirEntries) {
    if (!dirent.isDirectory()) continue;
    const sessionId = sanitizeSessionId(dirent.name);
    if (!sessionId) continue;
    const transcriptPath = path8.join(brainDir, sessionId, ".system_generated", "logs", "transcript.jsonl");
    let stat;
    try {
      stat = fs8.statSync(transcriptPath);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    const summary = catalog.summaries.get(sessionId) || null;
    const annotation = catalog.getAnnotation(sessionId);
    const isPreserved = Boolean(preserveId && sessionId === preserveId);
    if (!isPreserved && isCatalogEntrySubagent(sessionId, summary, catalog)) {
      continue;
    }
    if (!includeArchived && !isPreserved && isCatalogEntryArchived(summary, annotation)) {
      continue;
    }
    const isCurrentWorkspace = hasWindowScope ? doesCandidateMatchWindow(summary, normWs, cleanProjectId) : false;
    const mtimeMs = Number.isFinite(stat.mtimeMs) ? stat.mtimeMs : 0;
    const sortMs = Math.max(annotation?.viewMs || 0, summary?.lastUserInputMs || 0, mtimeMs);
    const candidate = {
      sessionId,
      transcriptPath,
      mtimeMs,
      updatedAt: stat.mtime.toISOString(),
      summary,
      annotation,
      isCurrentWorkspace,
      isPreserved,
      sortMs
    };
    if (isCurrentWorkspace || isPreserved) {
      currentWsCandidates.push(candidate);
    } else {
      otherCandidates.push(candidate);
    }
  }
  const sortCandidates = (a, b) => {
    if (a.isPreserved !== b.isPreserved) return a.isPreserved ? -1 : 1;
    if (b.sortMs !== a.sortMs) return b.sortMs - a.sortMs;
    return b.mtimeMs - a.mtimeMs;
  };
  currentWsCandidates.sort(sortCandidates);
  otherCandidates.sort(sortCandidates);
  const orderedPool = [...currentWsCandidates, ...otherCandidates];
  const results = [];
  for (const item of orderedPool) {
    if (results.length >= maxLimit) break;
    const { headSteps, allSteps } = readTranscriptBounded(item.transcriptPath);
    if (!item.isPreserved && isTranscriptSubagentOrNoise(headSteps, allSteps, { allowEmpty: false })) {
      continue;
    }
    const headMsgs = stepsToMessages(headSteps);
    const tailMsgs = stepsToMessages(allSteps);
    const entries = headMsgs.length > 0 && tailMsgs.length > 0 ? tailMsgs : headMsgs;
    results.push(
      buildSessionRecord({
        sessionId: item.sessionId,
        mtimeMs: item.mtimeMs,
        updatedAt: item.updatedAt,
        entries,
        summary: item.summary,
        annotation: item.annotation,
        isCurrentWorkspace: item.isCurrentWorkspace
      })
    );
  }
  results.sort((a, b) => compareByWindowFocus(a, b, hasWindowScope));
  return results;
}
function selectActiveWorkspaceSession(wsSessions, previousAutoSessionId = "") {
  if (!Array.isArray(wsSessions) || wsSessions.length === 0) return "";
  const withView = wsSessions.filter((s) => (s.lastViewMs || 0) > 0).sort((a, b) => {
    if (b.lastViewMs !== a.lastViewMs) return b.lastViewMs - a.lastViewMs;
    return (b.pbtxtMtimeMs || 0) - (a.pbtxtMtimeMs || 0);
  });
  if (withView.length > 0) {
    const maxViewMs = withView[0].lastViewMs;
    const burst = withView.filter((s) => maxViewMs - s.lastViewMs <= VIEW_BURST_WINDOW_MS);
    const cleanPrev = sanitizeSessionId(previousAutoSessionId);
    if (burst.length >= 2 && cleanPrev) {
      const prevEntry = withView.find((s) => s.sessionId === cleanPrev);
      const hasNewerThanPrev = !prevEntry || maxViewMs > prevEntry.lastViewMs;
      if (hasNewerThanPrev) {
        const arriving = burst.filter((s) => s.sessionId !== cleanPrev);
        if (arriving.length > 0) {
          arriving.sort((a, b) => {
            if ((b.pbtxtMtimeMs || 0) !== (a.pbtxtMtimeMs || 0)) {
              return (b.pbtxtMtimeMs || 0) - (a.pbtxtMtimeMs || 0);
            }
            return b.lastViewMs - a.lastViewMs;
          });
          return arriving[0].sessionId;
        }
      }
    }
    burst.sort((a, b) => {
      const pbDiff = (b.pbtxtMtimeMs || 0) - (a.pbtxtMtimeMs || 0);
      if (Math.abs(pbDiff) <= PBTXT_FLUSH_TIE_MS) {
        const uDiff = (b.lastUserInputMs || 0) - (a.lastUserInputMs || 0);
        if (uDiff !== 0) return uDiff;
      }
      if (pbDiff !== 0) return pbDiff;
      if (b.lastViewMs !== a.lastViewMs) return b.lastViewMs - a.lastViewMs;
      return (b.mtimeMs || 0) - (a.mtimeMs || 0);
    });
    return burst[0].sessionId;
  }
  const ranked = [...wsSessions].sort((a, b) => {
    const scoreA = Math.max(a.lastUserInputMs || 0, a.mtimeMs || 0);
    const scoreB = Math.max(b.lastUserInputMs || 0, b.mtimeMs || 0);
    return scoreB - scoreA;
  });
  return ranked[0]?.sessionId || "";
}
function resolveSessionBundle({
  appDataDir,
  limit = 15,
  explicitSessionId = "",
  hostConversationId = "",
  workspacePath = "",
  projectId = "",
  previousAutoSessionId = "",
  preserveSessionId = ""
} = {}) {
  const catalog = readHostSessionCatalog(appDataDir);
  const normWs = normalizeWorkspacePath(workspacePath);
  const cleanProjectId = typeof projectId === "string" ? projectId.trim() : "";
  const explicitRoot = resolveRootSessionId(explicitSessionId, catalog);
  const hostRoot = resolveRootSessionId(hostConversationId, catalog);
  const targetDirectId = explicitRoot || hostRoot;
  const preserveId = resolveRootSessionId(preserveSessionId, catalog) || targetDirectId;
  const directSummary = targetDirectId ? catalog.summaries.get(targetDirectId) || null : null;
  const effectiveWs = normWs || (directSummary?.workspacePath ? normalizeWorkspacePath(directSummary.workspacePath) : null);
  const effectiveProjectId = cleanProjectId || directSummary?.projectId || "";
  const sessions = listSessionsWithCatalog(catalog, {
    limit,
    workspacePath: effectiveWs?.displayPath || "",
    projectId: effectiveProjectId,
    preserveSessionId: preserveId
  });
  if (targetDirectId) {
    if (!sessions.some((s) => s.sessionId === targetDirectId)) {
      const summary = directSummary || null;
      const annotation = catalog.getAnnotation(targetDirectId);
      const synthetic = buildSessionRecord({
        sessionId: targetDirectId,
        mtimeMs: Date.now(),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        entries: [],
        summary: summary || {
          workspacePath: effectiveWs?.displayPath || "",
          workspaceLabel: effectiveWs?.label || "",
          projectId: effectiveProjectId
        },
        annotation: annotation || { title: "", viewMs: Date.now(), pbtxtMtimeMs: Date.now() },
        isCurrentWorkspace: true,
        isNewEmpty: true
      });
      sessions.unshift(synthetic);
    }
    return {
      sessions,
      activeSessionId: targetDirectId,
      bindingSource: explicitRoot ? "explicit_arg" : "host_conversation",
      focusVerified: true,
      windowWorkspace: effectiveWs ? { displayPath: effectiveWs.displayPath, label: effectiveWs.label } : null
    };
  }
  if (normWs || cleanProjectId) {
    const wsSessions = sessions.filter((s) => s.isCurrentWorkspace);
    if (wsSessions.length === 0) {
      return {
        sessions,
        activeSessionId: "",
        bindingSource: "workspace_empty",
        focusVerified: true,
        windowWorkspace: normWs ? { displayPath: normWs.displayPath, label: normWs.label } : null
      };
    }
    const activeSessionId2 = selectActiveWorkspaceSession(wsSessions, previousAutoSessionId);
    return {
      sessions,
      activeSessionId: activeSessionId2,
      bindingSource: "workspace_active",
      focusVerified: true,
      windowWorkspace: normWs ? { displayPath: normWs.displayPath, label: normWs.label } : null
    };
  }
  const activeSessionId = selectActiveWorkspaceSession(sessions, previousAutoSessionId) || sessions[0]?.sessionId || "";
  const activeSession = sessions.find((s) => s.sessionId === activeSessionId) || null;
  const focusVerified = Boolean((activeSession?.lastViewMs || 0) > 0 || (activeSession?.lastUserInputMs || 0) > 0);
  const activeWs = focusVerified && activeSession?.workspacePath ? normalizeWorkspacePath(activeSession.workspacePath) : null;
  if (activeWs) {
    for (const s of sessions) {
      s.isCurrentWorkspace = Boolean(
        s.workspacePath && normalizeWorkspacePath(s.workspacePath)?.normKey === activeWs.normKey
      );
    }
    sessions.sort((a, b) => compareByWindowFocus(a, b, true));
  }
  return {
    sessions,
    activeSessionId,
    bindingSource: sessions.length > 0 ? "global_recent" : "none",
    focusVerified,
    windowWorkspace: activeWs ? { displayPath: activeWs.displayPath, label: activeWs.label } : null
  };
}
function readSessionContext(sessionId, { appDataDir, turns = 6, maxChars = 6e3 } = {}) {
  const safeId = sanitizeSessionId(sessionId);
  if (!safeId) {
    return { sessionId: "", contextExcerpt: "", messageCount: 0 };
  }
  const root = resolveAppDataDir(appDataDir);
  const transcriptPath = path8.join(root, "brain", safeId, ".system_generated", "logs", "transcript.jsonl");
  if (!fs8.existsSync(transcriptPath)) {
    return { sessionId: safeId, contextExcerpt: "", messageCount: 0 };
  }
  const charBudget = Math.max(200, Number(maxChars) || 6e3);
  const maxMessages = Math.max(2, (Number(turns) || 6) * 2);
  const maxTailBytes = 8 * 1024 * 1024;
  let tailReadBytes = Math.max(262144, charBudget * 16);
  let entries = [];
  while (true) {
    const { allSteps, fileSize, truncated } = readTranscriptBounded(transcriptPath, {
      headBytes: 0,
      tailBytes: tailReadBytes
    });
    entries = stepsToMessages(allSteps);
    if (!truncated || entries.length >= maxMessages || tailReadBytes >= maxTailBytes || tailReadBytes >= fileSize) {
      break;
    }
    tailReadBytes = Math.min(maxTailBytes, tailReadBytes * 4);
  }
  const recent = entries.slice(-maxMessages);
  const perMsgCap = Math.max(240, Math.floor(charBudget * 0.45));
  const formatted = recent.map((m) => {
    const prefix = m.role === "user" ? "[User]: " : "[Assistant]: ";
    const body = truncateSingleMessage(m.text, perMsgCap);
    return `${prefix}${body}`;
  });
  const kept = [];
  let total = 0;
  for (let i = formatted.length - 1; i >= 0; i -= 1) {
    const block = formatted[i];
    const sep = kept.length > 0 ? 2 : 0;
    if (total + block.length + sep <= charBudget) {
      kept.unshift(block);
      total += block.length + sep;
    } else if (kept.length === 0) {
      kept.unshift(truncateSingleMessage(block, charBudget));
      break;
    } else {
      break;
    }
  }
  return {
    sessionId: safeId,
    contextExcerpt: kept.join("\n\n"),
    messageCount: kept.length
  };
}

// surfaces/agy/tool-handlers.mjs
var PLUGIN_DIR_RE = /[\\/](?:\.gemini[\\/](?:config|antigravity)[\\/]plugins|\.agents[\\/]plugins)(?:[\\/]|$)/i;
function writeSystemClipboard(rawText) {
  const text = String(rawText ?? "");
  if (typeof process.env.INPUT_HUB_TEST_CLIPBOARD_FILE === "string" && process.env.INPUT_HUB_TEST_CLIPBOARD_FILE.trim()) {
    const target = path9.resolve(process.env.INPUT_HUB_TEST_CLIPBOARD_FILE.trim());
    fs9.writeFileSync(target, text, "utf8");
    return { copied: true, backend: "test_file" };
  }
  if (process.platform === "win32") {
    const utf16WithBom = Buffer.from(`\uFEFF${text}`, "utf16le");
    const clipRes = spawnSync("clip", [], {
      input: utf16WithBom,
      windowsHide: true,
      timeout: 4e3
    });
    if (!clipRes.error && clipRes.status === 0) {
      return { copied: true, backend: "win32_clip" };
    }
    const utf8Buf2 = Buffer.from(text, "utf8");
    for (const shellBin of ["pwsh", "powershell"]) {
      const psRes = spawnSync(
        shellBin,
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "[Console]::InputEncoding=[System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())"
        ],
        { input: utf8Buf2, windowsHide: true, timeout: 6e3 }
      );
      if (!psRes.error && psRes.status === 0) {
        return { copied: true, backend: shellBin };
      }
    }
    throw new Error("Windows \u7CFB\u7EDF\u526A\u8D34\u677F\u5199\u5165\u5931\u8D25\u3002");
  }
  const utf8Buf = Buffer.from(text, "utf8");
  if (process.platform === "darwin") {
    const res = spawnSync("pbcopy", [], { input: utf8Buf, timeout: 4e3 });
    if (!res.error && res.status === 0) return { copied: true, backend: "pbcopy" };
    throw new Error("macOS pbcopy \u526A\u8D34\u677F\u5199\u5165\u5931\u8D25\u3002");
  }
  for (const [cmd, cmdArgs] of [
    ["wl-copy", []],
    ["xclip", ["-selection", "clipboard"]],
    ["xsel", ["--clipboard", "--input"]]
  ]) {
    const res = spawnSync(cmd, cmdArgs, { input: utf8Buf, timeout: 4e3 });
    if (!res.error && res.status === 0) return { copied: true, backend: cmd };
  }
  throw new Error("\u7CFB\u7EDF\u526A\u8D34\u677F\u5199\u5165\u5931\u8D25\uFF08\u672A\u627E\u5230\u53EF\u7528\u526A\u8D34\u677F\u5DE5\u5177\uFF09\u3002");
}
function openRuntimeContext() {
  const configPath = resolveConfigPath();
  const sanitized = getSanitizedConfig(configPath);
  const dataDir = resolveDataDir(void 0, sanitized);
  const paths = ensureDataSubstrate(dataDir);
  const db = openStoreDb(paths.dbPath);
  return { configPath, sanitized, dataDir, paths, db };
}
function firstValidId(candidates) {
  for (const cand of candidates) {
    const clean = sanitizeSessionId(cand);
    if (clean) return clean;
  }
  return "";
}
function firstValidWorkspace(candidates) {
  for (const cand of candidates) {
    const norm = normalizeWorkspacePath(cand);
    if (norm && !PLUGIN_DIR_RE.test(norm.displayPath)) {
      return norm.displayPath;
    }
  }
  return "";
}
function firstNonEmptyString(candidates) {
  for (const cand of candidates) {
    if (typeof cand === "string" && cand.trim()) return cand.trim();
  }
  return "";
}
function extractHostCallHints(args = {}, extra = {}, env = process.env) {
  const meta = extra?._meta && typeof extra._meta === "object" ? extra._meta : {};
  const agyMeta = meta["com.google.antigravity"] && typeof meta["com.google.antigravity"] === "object" ? meta["com.google.antigravity"] : {};
  const agyConvMeta = meta["com.google.antigravity/conversation"] && typeof meta["com.google.antigravity/conversation"] === "object" ? meta["com.google.antigravity/conversation"] : {};
  const commonMeta = meta.common && typeof meta.common === "object" ? meta.common : {};
  const hostConversationId = firstValidId([
    meta.conversationId,
    meta.conversation_id,
    meta["com.google.antigravity/conversationId"],
    agyConvMeta.conversationId,
    agyConvMeta.id,
    agyMeta.conversationId,
    commonMeta.conversationId,
    meta.rootConversationId,
    meta.parentConversationId,
    meta.sessionId,
    args?.hostConversationId,
    env?.ANTIGRAVITY_CONVERSATION_ID,
    env?.ANTIGRAVITY_ROOT_CONVERSATION_ID,
    env?.ANTIGRAVITY_PARENT_CONVERSATION_ID
  ]);
  const workspacePath = firstValidWorkspace([
    meta.workspaceUri,
    meta.workspaceRoot,
    meta.cwd,
    agyMeta.workspaceUri,
    args?.hostWorkspaceUri,
    env?.ANTIGRAVITY_WORKSPACE_ROOT
  ]);
  const projectId = firstNonEmptyString([
    meta.projectId,
    agyMeta.projectId,
    args?.hostProjectId,
    env?.ANTIGRAVITY_PROJECT_ID
  ]);
  return { hostConversationId, workspacePath, projectId };
}
function createToolHandlers({ resolveWindowWorkspacePath } = {}) {
  const resolveWs = typeof resolveWindowWorkspacePath === "function" ? resolveWindowWorkspacePath : async (hints) => hints.workspacePath || "";
  return {
    async ih_bootstrap(args = {}, extra = {}) {
      const ctx = openRuntimeContext();
      try {
        const hints = extractHostCallHints(args, extra);
        const workspacePath = await resolveWs(hints);
        const bundle = resolveSessionBundle({
          limit: 20,
          explicitSessionId: args?.sessionId,
          hostConversationId: hints.hostConversationId,
          workspacePath,
          projectId: hints.projectId
        });
        const contextTurns = ctx.sanitized.defaults?.contextTurns || 6;
        const maxContextChars = ctx.sanitized.defaults?.maxContextChars || 6e3;
        const contextData = bundle.activeSessionId ? readSessionContext(bundle.activeSessionId, { turns: contextTurns, maxChars: maxContextChars }) : { sessionId: "", contextExcerpt: "", messageCount: 0 };
        return {
          sessions: bundle.sessions,
          activeSessionId: bundle.activeSessionId,
          recommendedSessionId: bundle.activeSessionId,
          bindingSource: bundle.bindingSource,
          focusVerified: Boolean(bundle.focusVerified),
          windowWorkspace: bundle.windowWorkspace,
          contextExcerpt: contextData.contextExcerpt,
          strategies: listStrategies(ctx.dataDir),
          prompts: listPrompts(ctx.dataDir),
          confusions: listConfusions(ctx.dataDir),
          topLexicon: listTopLexicon(ctx.db, 60),
          profile: readProfile(ctx.dataDir),
          config: ctx.sanitized,
          recentTraces: listRecentTraces(ctx.db, 20),
          undistilledTraceCount: countUndistilledTraces(ctx.db),
          paths: getDataPaths(ctx.dataDir)
        };
      } finally {
        ctx.db.close();
      }
    },
    async ih_list_sessions(args = {}, extra = {}) {
      const hints = extractHostCallHints(args, extra);
      const workspacePath = await resolveWs(hints);
      const sessionMode = args?.sessionMode === "manual" ? "manual" : "auto";
      const currentSessionId = typeof args?.currentSessionId === "string" ? args.currentSessionId : "";
      const bundle = resolveSessionBundle({
        limit: args?.limit || 20,
        hostConversationId: hints.hostConversationId,
        workspacePath,
        projectId: hints.projectId,
        previousAutoSessionId: args?.previousAutoSessionId,
        preserveSessionId: sessionMode === "manual" ? currentSessionId : ""
      });
      const effectiveSessionId = sessionMode === "manual" ? currentSessionId : bundle.activeSessionId;
      const shouldIncludeContext = Boolean(args?.includeContext) || effectiveSessionId !== currentSessionId;
      let contextExcerpt;
      if (shouldIncludeContext) {
        const cfg = getSanitizedConfig();
        const contextTurns = cfg.defaults?.contextTurns ?? 6;
        const maxContextChars = cfg.defaults?.maxContextChars ?? 6e3;
        const contextData = effectiveSessionId ? readSessionContext(effectiveSessionId, { turns: contextTurns, maxChars: maxContextChars }) : { contextExcerpt: "" };
        contextExcerpt = contextData.contextExcerpt;
      }
      return {
        sessions: bundle.sessions,
        activeSessionId: effectiveSessionId,
        recommendedSessionId: bundle.activeSessionId,
        bindingSource: bundle.bindingSource,
        focusVerified: Boolean(bundle.focusVerified),
        windowWorkspace: bundle.windowWorkspace,
        ...shouldIncludeContext ? { contextExcerpt } : {}
      };
    },
    async ih_get_session_context(args = {}) {
      const cfg = getSanitizedConfig();
      return readSessionContext(args.sessionId, {
        turns: args.turns ?? cfg.defaults?.contextTurns ?? 6,
        maxChars: args.maxChars ?? cfg.defaults?.maxContextChars ?? 6e3
      });
    },
    async ih_refine_one(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const { config } = getActiveProviderConfig(ctx.configPath);
        return await refineOne({
          rawInput: args.rawInput,
          strategyId: args.strategyId,
          contextExcerpt: args.contextExcerpt || "",
          attachmentCount: args.attachmentCount || 0,
          hasExternalImage: Boolean(args.hasExternalImage),
          mode: args.mode || "full",
          baseDraft: args.baseDraft || "",
          surroundingDraft: args.surroundingDraft || "",
          dataDir: ctx.dataDir,
          db: ctx.db,
          config
        });
      } finally {
        ctx.db.close();
      }
    },
    async ih_refine(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const { config } = getActiveProviderConfig(ctx.configPath);
        return await refine({
          rawInput: args.rawInput,
          strategyIds: args.strategyIds,
          contextExcerpt: args.contextExcerpt || "",
          attachmentCount: args.attachmentCount || 0,
          hasExternalImage: Boolean(args.hasExternalImage),
          dataDir: ctx.dataDir,
          db: ctx.db,
          config
        });
      } finally {
        ctx.db.close();
      }
    },
    async ih_commit_trace(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const confusions = listConfusions(ctx.dataDir);
        const confusionTargets = confusions.map((c) => c.right);
        const saved = commitTrace(
          ctx.db,
          {
            surfaceId: args.surfaceId || "agy_aux_pane",
            contextSource: args.contextSource || "none",
            sessionRef: args.sessionRef || "",
            contextExcerpt: args.contextExcerpt || "",
            rawInput: args.rawInput,
            candidates: args.candidates || [],
            chosenSource: args.chosenSource,
            baseSource: args.baseSource || "",
            baseText: args.baseText || "",
            finalText: args.finalText,
            editDiffSummary: args.editDiffSummary || "",
            deliveryMode: args.deliveryMode || "",
            attachmentNames: args.attachmentNames || [],
            hasExternalImage: Boolean(args.hasExternalImage),
            outcomeNote: args.outcomeNote || "",
            tags: args.tags || []
          },
          { confusionTargets }
        );
        return {
          traceId: saved.traceId,
          topLexicon: listTopLexicon(ctx.db, 60),
          recentTraces: listRecentTraces(ctx.db, 20),
          undistilledTraceCount: countUndistilledTraces(ctx.db)
        };
      } finally {
        ctx.db.close();
      }
    },
    async ih_prompts_list() {
      const ctx = openRuntimeContext();
      try {
        return { prompts: listPrompts(ctx.dataDir) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_prompt_save(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const saved = savePrompt(ctx.dataDir, args);
        return { prompt: saved, prompts: listPrompts(ctx.dataDir) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_prompt_delete(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const res = deletePrompt(ctx.dataDir, args.id);
        return { ...res, prompts: listPrompts(ctx.dataDir) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_strategy_save(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const saved = saveStrategy(ctx.dataDir, {
          id: args.id,
          label: args.label,
          prompt: args.prompt,
          description: args.description,
          defaultSelected: args.selectByDefault ?? true,
          order: args.order
        });
        const strategies = listStrategies(ctx.dataDir);
        const curSelected = Array.isArray(ctx.sanitized.defaults?.selectedStrategies) ? [...ctx.sanitized.defaults.selectedStrategies] : [];
        if (args.selectByDefault !== false && !curSelected.includes(saved.id)) {
          curSelected.push(saved.id);
        }
        const defaultsPatch = {
          selectedStrategies: curSelected,
          ...args.reasoningEffort !== void 0 ? {
            strategyReasoningOverrides: {
              [saved.id]: args.reasoningEffort === null || args.reasoningEffort === "" || args.reasoningEffort === "inherit" ? null : args.reasoningEffort
            }
          } : {},
          ...args.modelOverride !== void 0 ? {
            strategyModelOverrides: {
              [saved.id]: typeof args.modelOverride === "string" && args.modelOverride.trim() ? args.modelOverride.trim() : null
            }
          } : {}
        };
        const updatedConfig = saveConfig({ defaults: defaultsPatch }, ctx.configPath);
        return { strategy: saved, strategies, config: updatedConfig };
      } finally {
        ctx.db.close();
      }
    },
    async ih_strategy_delete(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const res = deleteStrategy(ctx.dataDir, args.id);
        const strategies = listStrategies(ctx.dataDir);
        const validIds = new Set(strategies.map((s) => s.id));
        const curSelected = Array.isArray(ctx.sanitized.defaults?.selectedStrategies) ? ctx.sanitized.defaults.selectedStrategies.filter((id) => id !== res.id && validIds.has(id)) : [];
        const cleanedSelected = curSelected.length > 0 ? curSelected : strategies[0]?.id ? [strategies[0].id] : [];
        const updatedConfig = saveConfig(
          {
            defaults: {
              selectedStrategies: cleanedSelected,
              strategyReasoningOverrides: { [res.id]: null },
              strategyModelOverrides: { [res.id]: null }
            }
          },
          ctx.configPath
        );
        return { ...res, strategies, config: updatedConfig };
      } finally {
        ctx.db.close();
      }
    },
    async ih_confusion_upsert(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const entry = upsertConfusion(ctx.dataDir, args);
        return { entry, confusions: listConfusions(ctx.dataDir) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_confusion_delete(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const res = deleteConfusion(ctx.dataDir, args);
        return { ...res, confusions: listConfusions(ctx.dataDir) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_lexicon_list(args = {}) {
      const ctx = openRuntimeContext();
      try {
        return { topLexicon: listTopLexicon(ctx.db, args.limit || 60) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_lexicon_upsert(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const entry = upsertLexiconTerm(ctx.db, args.term, args.source || "manual");
        return { entry, topLexicon: listTopLexicon(ctx.db, 60) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_lexicon_delete(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const res = deleteLexiconTerm(ctx.db, args.term);
        return { ...res, topLexicon: listTopLexicon(ctx.db, 60) };
      } finally {
        ctx.db.close();
      }
    },
    async ih_distill_preview(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const { config } = getActiveProviderConfig(ctx.configPath);
        return await previewTraceDistillation({
          db: ctx.db,
          dataDir: ctx.dataDir,
          config,
          limit: args.limit,
          scopes: args.scopes,
          userInstruction: args.userInstruction
        });
      } finally {
        ctx.db.close();
      }
    },
    async ih_distill_apply(args = {}) {
      const ctx = openRuntimeContext();
      try {
        return applyTraceDistillation({
          db: ctx.db,
          dataDir: ctx.dataDir,
          confusions: args.confusions,
          terms: args.terms,
          strategyPatches: args.strategyPatches,
          profilePatch: args.profilePatch,
          traceIds: args.traceIds
        });
      } finally {
        ctx.db.close();
      }
    },
    async ih_distill_prompt(args = {}) {
      const ctx = openRuntimeContext();
      try {
        return buildDistillPromptBundle({
          db: ctx.db,
          dataDir: ctx.dataDir,
          limit: args.limit,
          scopes: args.scopes,
          userInstruction: args.userInstruction
        });
      } finally {
        ctx.db.close();
      }
    },
    async ih_attachment_save(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const attachment = saveAttachment(ctx.dataDir, args);
        return { attachment };
      } finally {
        ctx.db.close();
      }
    },
    async ih_attachment_delete(args = {}) {
      const ctx = openRuntimeContext();
      try {
        return deleteAttachment(ctx.dataDir, args);
      } finally {
        ctx.db.close();
      }
    },
    async ih_profile_save(args = {}) {
      const ctx = openRuntimeContext();
      try {
        const profile = saveProfile(ctx.dataDir, args.content);
        return { profile };
      } finally {
        ctx.db.close();
      }
    },
    async ih_config_get() {
      return { config: getSanitizedConfig() };
    },
    async ih_config_save(args = {}) {
      const config = saveConfig(args);
      return { config };
    },
    async ih_models_list(args = {}) {
      const raw = loadRawConfig();
      const targetId = args.providerId || raw.activeProvider;
      const saved = raw.providers[targetId] || Object.values(raw.providers)[0] || {};
      const incomingKey = typeof args.apiKey === "string" ? args.apiKey.trim() : "";
      const sanitized = getSanitizedConfig();
      const savedMasked = sanitized.providers?.[targetId]?.maskedKey || "";
      const effectiveKey = incomingKey && incomingKey !== savedMasked ? incomingKey : saved.apiKey || "";
      const effectiveConfig = {
        ...saved,
        apiFormat: args.apiFormat || saved.apiFormat || "openai-responses",
        baseUrl: args.baseUrl || saved.baseUrl || "",
        apiKey: effectiveKey,
        fallbackApiKeys: Array.isArray(args.fallbackApiKeys) && args.fallbackApiKeys.length > 0 ? args.fallbackApiKeys : saved.fallbackApiKeys || []
      };
      return listModels(effectiveConfig);
    },
    async ih_clipboard_write(args = {}) {
      return writeSystemClipboard(args.text ?? "");
    },
    async ih_export_all() {
      const ctx = openRuntimeContext();
      try {
        return exportAll({ dataDir: ctx.dataDir, db: ctx.db });
      } finally {
        ctx.db.close();
      }
    }
  };
}

// surfaces/agy/sidecar-server.mjs
function applySidecarEnvDefaults(env = process.env) {
  if (env.INPUT_HUB_USE_SIDECAR_DATA_DIR !== "1") {
    return false;
  }
  const sidecarDataDir = typeof env.ANTIGRAVITY_EXECUTABLE_DATA_DIR === "string" && env.ANTIGRAVITY_EXECUTABLE_DATA_DIR.trim() ? path10.resolve(env.ANTIGRAVITY_EXECUTABLE_DATA_DIR.trim()) : "";
  if (!sidecarDataDir) {
    return false;
  }
  if (!env.INPUT_HUB_CONFIG_PATH || !String(env.INPUT_HUB_CONFIG_PATH).trim()) {
    env.INPUT_HUB_CONFIG_PATH = path10.join(sidecarDataDir, "config.json");
  }
  if (!env.INPUT_HUB_DATA_DIR || !String(env.INPUT_HUB_DATA_DIR).trim()) {
    env.INPUT_HUB_DATA_DIR = path10.join(sidecarDataDir, "data");
  }
  return true;
}
function injectPreloadScript(html) {
  const source = typeof html === "string" ? html : "";
  if (!source) return "";
  if (/src=["']\/preload\.js["']/i.test(source)) {
    return source;
  }
  const tag = '<script src="/preload.js"></script>';
  if (/<\/head>/i.test(source)) {
    return source.replace(/<\/head>/i, () => `  ${tag}
  </head>`);
  }
  return `${tag}
${source}`;
}
function loadSidecarAppHtml() {
  const candidates = [];
  if (typeof process.env.INPUT_HUB_APP_HTML === "string" && process.env.INPUT_HUB_APP_HTML.trim()) {
    candidates.push(path10.resolve(process.env.INPUT_HUB_APP_HTML.trim()));
  }
  const here = path10.dirname(fileURLToPath2(import.meta.url));
  candidates.push(path10.join(here, "app.html"));
  candidates.push(path10.join(here, "dist", "app.html"));
  for (const filePath of candidates) {
    try {
      if (fs10.existsSync(filePath)) {
        const html = fs10.readFileSync(filePath, "utf8");
        if (html.trim()) return html;
      }
    } catch {
    }
  }
  return "<!doctype html><html><head></head><body><main>Input Hub UI bundle not found. Run npm run build.</main></body></html>";
}
async function dispatchSidecarTool(handlers, body = {}) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || !name.startsWith("ih_") || typeof handlers?.[name] !== "function") {
    return {
      ok: false,
      error: `Unknown tool: ${name || "(empty)"}`,
      code: "UNKNOWN_TOOL"
    };
  }
  const args = body?.args && typeof body.args === "object" ? body.args : {};
  try {
    const payload = await handlers[name](args, {});
    return { ok: true, payload };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || String(err),
      code: err?.code || "TOOL_ERROR"
    };
  }
}
function readJsonBody(req, maxBytes = 16 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
async function createStandaloneSidecarServer({
  port = 0,
  token = "",
  htmlLoader = loadSidecarAppHtml,
  preloadScript = "",
  sendMessageHandler = null
} = {}) {
  const handlers = createToolHandlers();
  const cleanToken = typeof token === "string" ? token.trim() : "";
  const checkToken = (req, url) => {
    if (!cleanToken) return true;
    const provided = req.headers["x-sidecar-token"] || url.searchParams.get("token") || "";
    return provided === cleanToken;
  };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/") {
      const html = injectPreloadScript(htmlLoader());
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    if (req.method === "GET" && url.pathname === "/preload.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end(preloadScript || "");
      return;
    }
    if (req.method === "GET" && url.pathname === "/healthz") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/tool") {
      if (!checkToken(req, url)) {
        sendJson(res, 401, { ok: false, error: "Unauthorized", code: "UNAUTHORIZED" });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const result = await dispatchSidecarTool(handlers, body);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err?.message || String(err), code: "BAD_REQUEST" });
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/_sidecar/send-message") {
      if (!checkToken(req, url)) {
        sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      try {
        const body = await readJsonBody(req);
        if (typeof sendMessageHandler === "function") {
          const out = await sendMessageHandler(body);
          sendJson(res, 200, out ?? { ok: true });
        } else {
          sendJson(res, 200, { ok: false, error: "standalone mode" });
        }
      } catch (err) {
        sendJson(res, 500, { error: err?.message || String(err) });
      }
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  });
  await new Promise((resolve) => {
    server.listen(port, "127.0.0.1", resolve);
  });
  const addr = server.address();
  const boundPort = typeof addr === "object" && addr ? addr.port : port;
  const close = () => new Promise((resolve) => server.close(() => resolve()));
  return {
    server,
    port: boundPort,
    url: `http://127.0.0.1:${boundPort}`,
    close
  };
}
function startSelfUpdateWatcher() {
  let selfPath;
  try {
    selfPath = fileURLToPath2(import.meta.url);
  } catch {
    return null;
  }
  let initialMtimeMs = 0;
  try {
    initialMtimeMs = fs10.statSync(selfPath).mtimeMs;
  } catch {
    return null;
  }
  const timer = setInterval(() => {
    try {
      const curMtimeMs = fs10.statSync(selfPath).mtimeMs;
      if (curMtimeMs && initialMtimeMs && curMtimeMs !== initialMtimeMs) {
        clearInterval(timer);
        process.exit(0);
      }
    } catch {
    }
  }, 2e3);
  timer.unref();
  return timer;
}
async function startSidecar() {
  applySidecarEnvDefaults(process.env);
  let SidecarApp = null;
  let SidecarResponse = null;
  try {
    const sdk = await import("sidecar_sdk");
    SidecarApp = sdk.SidecarApp || null;
    SidecarResponse = sdk.Response || null;
  } catch {
    SidecarApp = null;
  }
  const hasSdkEnv = Boolean(SidecarApp) && Boolean(process.env.ANTIGRAVITY_LS_ADDRESS) && Boolean(process.env.ANTIGRAVITY_CSRF_TOKEN) && Boolean(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT);
  if (hasSdkEnv) {
    const handlers = createToolHandlers();
    const sidecarApp = new SidecarApp();
    sidecarApp.page("/", () => {
      const html = injectPreloadScript(loadSidecarAppHtml());
      return SidecarResponse ? new SidecarResponse(html, { contentType: "text/html; charset=utf-8" }) : html;
    });
    sidecarApp.api("/healthz", () => ({ ok: true }), "GET");
    sidecarApp.api("/api/tool", (data) => dispatchSidecarTool(handlers, data), "POST");
    await sidecarApp.run();
    startSelfUpdateWatcher();
    return { mode: "sidecar_sdk", app: sidecarApp };
  }
  const standalone = await createStandaloneSidecarServer({
    port: Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT) || 0,
    token: process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || ""
  });
  return { mode: "standalone", ...standalone };
}
var isEntrypoint = typeof process.argv[1] === "string" && path10.resolve(process.argv[1]) === path10.resolve(fileURLToPath2(import.meta.url));
if (isEntrypoint) {
  startSidecar().then((info) => {
    if (info?.mode === "standalone") {
      console.log(JSON.stringify({ ok: true, mode: "standalone", url: info.url, port: info.port }));
    }
  }).catch((err) => {
    console.error("[input-hub] Fatal Sidecar server error:", err);
    process.exit(1);
  });
}
export {
  applySidecarEnvDefaults,
  createStandaloneSidecarServer,
  dispatchSidecarTool,
  injectPreloadScript,
  loadSidecarAppHtml,
  startSidecar
};
