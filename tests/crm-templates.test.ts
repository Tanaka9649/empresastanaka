import { test } from "node:test";
import assert from "node:assert/strict";
import { CRM_TEMPLATES, findStage, getCrmTemplate, normalizeStage, waMessage } from "../src/lib/crm-templates";

test("estética mantém ids, nomes e eventos já usados com a Nathália", () => {
  assert.deepEqual(
    CRM_TEMPLATES.estetica.stages.map((s) => [s.id, s.label, s.metaEvent]),
    [
      ["novo", "Novo", "Lead"],
      ["em_contato", "Em contato", "Em contato"],
      ["pre_orcamento", "Pré-orçamento enviado", "Pre-orcamento enviado"],
      ["avaliacao_agendada", "Avaliação agendada", "Avaliacao agendada"],
      ["fechou", "Fechou", "Fechou"],
      ["perdido", "Perdido", null],
    ],
  );
  assert.equal(getCrmTemplate(null).id, "estetica");
  assert.equal(normalizeStage(CRM_TEMPLATES.estetica, "agendado"), "avaliacao_agendada");
});

test("solar: etapas aprovadas e otimização em Orçamento enviado", () => {
  const t = getCrmTemplate("solar");
  assert.deepEqual(t.stages.map((s) => s.label), ["Novo", "Em contato", "Orçamento enviado", "Visita técnica", "Fechou", "Perdido"]);
  assert.equal(findStage(t, t.optimizedStage)?.metaEvent, "Orcamento enviado");
  assert.equal(findStage(t, "pre_orcamento"), undefined);
  assert.equal(t.lostReasons.length, 7);
  assert.equal(t.clientCanMove, false);
  assert.equal(CRM_TEMPLATES.estetica.clientCanMove, true);
});

test("mensagem do WhatsApp", () => {
  const solar = CRM_TEMPLATES.solar;
  assert.equal(waMessage(solar, null, "Ana Souza", "E-Sol"), null);
  assert.equal(waMessage(solar, "Olá, {nome}! Aqui é a {cliente}.", "Ana Souza", "E-Sol"), "Olá, Ana! Aqui é a E-Sol.");
  assert.equal(waMessage(solar, "Olá, {nome}! Aqui é a {cliente}.", null, "E-Sol"), "Olá! Aqui é a E-Sol.");
  assert.match(waMessage(CRM_TEMPLATES.estetica, null, "Bia", "Nathália Fernandes")!, /^Olá, Bia! Aqui é Nathália Fernandes 😊 Vi que você se interessou pela rinomodelação\./);
});
