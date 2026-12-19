import test from "node:test";
import assert from "node:assert/strict";
import { chatOnce, listOllamaModels, streamChat } from "../src/os/ai";
import type { AISettings, ChatMessage } from "../src/os/types";

const cfg: AISettings = { provider: "ollama", ollamaUrl: "http://localhost:11434", ollamaModel: "local-model", openaiModel: "remote-model", baseUrl: "https://example.test/v1", apiKey: "", puterModel: "", temperature: .7, tts: false };
const messages: ChatMessage[] = [{ role: "user", content: "merhaba" }];
const originalFetch = globalThis.fetch;
function respond(parts: string[], status = 200) {
  return new Response(new ReadableStream({ start(controller) { for (const part of parts) controller.enqueue(new TextEncoder().encode(part)); controller.close(); } }), { status });
}

test("Ollama parses split chunks and final line without newline", async () => {
  globalThis.fetch = async (_url, options) => {
    assert.equal(JSON.parse(String(options?.body)).model, "local-model");
    return respond(['{"message":{"content":"Mer', 'haba"}}\r\n{"message":{"content":"!"}}']);
  };
  try { const result = await chatOnce(cfg, messages); assert.equal(result.text, "Merhaba!"); assert.equal(result.provider, "ollama"); assert.equal(result.error, undefined); }
  finally { globalThis.fetch = originalFetch; }
});

test("compatible endpoint uses its own model and parses SSE", async () => {
  globalThis.fetch = async (_url, options) => {
    assert.equal(JSON.parse(String(options?.body)).model, "remote-model");
    return respond(['data: {"choices":[{"delta":{"content":"Hi"}}]}\n', 'data: [DONE]']);
  };
  try { const result = await chatOnce({ ...cfg, provider: "openai" }, messages); assert.equal(result.text, "Hi"); assert.equal(result.model, "remote-model"); }
  finally { globalThis.fetch = originalFetch; }
});

test("initial provider failure is reported and falls back to Nucleus", async () => {
  globalThis.fetch = async () => respond(['{"error":"model missing"}']);
  try { const result = await chatOnce(cfg, messages); assert.match(result.error!, /model missing/); assert.equal(result.provider, "local"); assert.match(result.text, /Nucleus/); }
  finally { globalThis.fetch = originalFetch; }
});

test("partial answer is not silently mixed with fallback", async () => {
  globalThis.fetch = async () => respond(['{"message":{"content":"partial"}}\n{"error":"failed"}\n']);
  try {
    const parts = []; for await (const part of streamChat(cfg, messages)) parts.push(part);
    assert.equal(parts.map(p => p.delta ?? "").join(""), "partial");
    assert.match(parts.at(-1)?.error ?? "", /failed/);
    assert.ok(!parts.some(p => p.provider === "local"));
  } finally { globalThis.fetch = originalFetch; }
});


test("strict local-only AI mode never contacts configured cloud or remote Ollama endpoints", async () => {
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error("network must not be used"); };
  try {
    const parts = [];
    for await (const part of streamChat({ ...cfg, provider: "openai", localOnly: true, ollamaUrl: "https://remote.example/ollama", baseUrl: "https://api.example/v1" }, messages)) parts.push(part);
    assert.equal(requests, 0);
    assert.ok(parts.every(part => !["openai", "ollama", "puter"].includes(part.provider ?? "")));
    assert.equal(parts[0]?.provider, "local");
    assert.match(parts.map(part => part.delta ?? "").join(""), /Nucleus/);
  } finally { globalThis.fetch = originalFetch; }
});

test("strict local-only mode accepts only loopback Ollama URLs", async () => {
  const urls: string[] = [];
  globalThis.fetch = async url => { urls.push(String(url)); return Response.json({ models: [] }); };
  try {
    const result = await chatOnce({ ...cfg, provider: "openai", localOnly: true, ollamaUrl: "http://127.0.0.1:11434" }, messages);
    assert.equal(result.provider, "local");
    assert.deepEqual(urls, ["http://127.0.0.1:11434/api/tags", "http://127.0.0.1:11434/api/tags", "http://127.0.0.1:11434/api/chat"]);
    assert.ok(urls.every(url => new URL(url).hostname === "127.0.0.1"));
  } finally { globalThis.fetch = originalFetch; }
});

test("Ollama discovery validates names, reports errors and does not download models", async () => {
  try {
    const urls: string[] = [];
    globalThis.fetch = async (url, init) => {
      urls.push(String(url));
      assert.equal(init?.method, undefined);
      return Response.json({ models: [{ name: "small:latest" }, { name: "small:latest" }, { name: "other:1b" }, { name: "" }, { name: 4 }, null] });
    };
    await assert.rejects(listOllamaModels({ ...cfg, localOnly: true, ollamaUrl: "https://remote.example" }), /loopback/);
    assert.deepEqual(await listOllamaModels(cfg), ["small:latest", "other:1b"]);
    assert.deepEqual(urls, ["http://localhost:11434/api/tags"]);
    globalThis.fetch = async () => Response.json({ unexpected: [] });
    await assert.rejects(listOllamaModels(cfg), /geçersiz/);
    globalThis.fetch = async () => new Response("", { status: 503 });
    await assert.rejects(listOllamaModels(cfg), /503/);
    globalThis.fetch = async () => { throw new Error("offline"); };
    await assert.rejects(listOllamaModels(cfg), /offline/);
  } finally { globalThis.fetch = originalFetch; }
});
