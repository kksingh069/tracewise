import { test } from "node:test";
import assert from "node:assert/strict";
import { costUsd, priceFor } from "../src/lib/pricing.js";

test("finds the price however the name is written", () => {
  const mini = { input: 0.75, output: 4.5 };
  for (const name of ["gpt-5.4-mini", "GPT-5.4 mini", "openai/gpt-5.4-mini", "gpt-5.4-mini-2026-03-17", "gpt-5.4-mini-latest"]) {
    assert.deepEqual(priceFor(name), mini, name);
  }
  assert.ok(Math.abs(costUsd("gpt-5.4-mini", 1_000_000, 1_000_000) - 5.25) < 1e-9);
});

test("an unknown version gets no price, never its bigger brother's", () => {
  assert.equal(priceFor("gpt-5.4-tiny"), null);
  assert.equal(priceFor("my-own-model"), null);
  assert.equal(priceFor("constructor"), null);
  assert.equal(priceFor(""), null);
});

test("the models people use most all have a price", () => {
  for (const m of ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash", "claude-opus-5-6", "claude-haiku-5-5", "openai/gpt-oss-120b", "groq/llama-3.3-70b-versatile", "gpt-4o-mini", "deepseek-chat", "mistral-large-latest"]) {
    assert.ok(priceFor(m), m);
  }
});
