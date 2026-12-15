import { test } from "node:test";
import assert from "node:assert/strict";
import { lerNome } from "../src/lib/esteira/nome";

const agora = new Date("2026-12-15T13:00:00Z");

test("vídeo com data e hora", () => {
  const r = lerNome("Vídeo Reforma tributária 18.12 18h.mp4", agora);
  assert.equal(r.papel, "principal");
  assert.equal(r.titulo, "Reforma tributária");
  assert.equal(r.agendado?.toISOString(), "2026-12-18T21:00:00.000Z");
});

test("viral e react pareiam pela mesma chave", () => {
  const a = lerNome("Viral Reforma tributária 18.12 18h.mp4", agora);
  const b = lerNome("react Reforma Tributaria 18.12 18h.mov", agora);
  assert.equal(a.papel, "viral");
  assert.equal(b.papel, "reacao");
  assert.equal(a.chave, b.chave);
});

test("minutos e virada de ano", () => {
  const r = lerNome("Vídeo Holding familiar 05.01 9h30.mp4", agora);
  assert.equal(r.agendado?.toISOString(), "2027-01-05T12:30:00.000Z");
});

test("sem data", () => {
  const r = lerNome("Live sucessão patrimonial.mp4", agora);
  assert.equal(r.titulo, "sucessão patrimonial");
  assert.equal(r.agendado, null);
});
