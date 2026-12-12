import { OS } from "./app.js";
import { previewMeleeSelection, supportsMeleeEffort, usesMeleeSelection } from "./rules/effortRules.js";

function sheetCombatantInfo() {
  const edit = OS.activeMesaState?.gmEditingSheet;
  const scene = edit?.mode === "scene" && OS.getSceneCreatureById?.(edit.instanceId);
  const npc = edit?.mode === "mesa-npc" && OS.getMesaNpcById?.(edit.mesaNpcId);
  const data = scene || npc || { ...OS.activeCharacterState, tipo_ficha: OS.activeSheetTipo || OS.activeCharacterState?.tipo_ficha,
    freeEdit: !!OS.freeEdit, isCriatura: OS.isCriatura };
  return OS.resolveCombatantOperationalInfo?.(data);
}

export function sheetUsesMeleeSelection(slot) {
  return usesMeleeSelection(sheetCombatantInfo(), slot);
}

// Fichas antigas de jogadores podem não ter tipo_ficha. A origem da ficha é verificada pelo chamador.
export function isPlayerCharacterSheet(data, sheetClass) {
  if (!data || data.isBestiaryCustom || ["npc", "monstro"].includes(sheetClass)) return false;
  return data.tipo_ficha ? data.tipo_ficha === "jogador" : data.freeEdit !== true;
}

export function snapshotPreview(snapshot, indices, source, actor) {
  if (source === "instancia" && (!snapshot?.enabled || snapshot.instanceId !== actor ||
      snapshot.mesaId !== OS.activeMesaState?.mesaId)) return previewMeleeSelection(null, indices);
  return previewMeleeSelection(snapshot && {
    source, room: OS.activeMesaState?.mesaId, actor, version: snapshot.versao,
    results: snapshot.resultados, unavailable: snapshot.usados
  }, indices);
}

export function sheetMeleeSelection(indices) {
  const mesa = OS.activeMesaState || {};
  const edit = mesa.gmEditingSheet;
  const actor = edit?.instanceId || edit?.mesaNpcId || edit?.customId || mesa.playerFichaId || (!mesa.mesaId && OS.activeCharacterFilename);
  if (OS.isReadOnlySheet || (mesa.mesaId && (!mesa.currentUserId ||
      (edit ? !mesa.isMestre || edit.mode === "player-readonly" : !actor)))) {
    return { valid: false, reason: "Esta ficha não está disponível para o ataque." };
  }
  const scene = edit?.mode === "scene" && OS.getSceneCreatureById?.(edit.instanceId);
  if (edit?.mode === "scene" && !scene) return previewMeleeSelection(null, indices);
  if (scene && OS.entityHasOwn6B(scene)) {
    return snapshotPreview(mesa.instance6BStates?.[actor], indices, "instancia", actor);
  }
  if (mesa.mesaId && edit && OS.freeEdit && !(OS.hasOwn6B && OS._own6BExplicit)) {
    const snapshot = OS.isXerife6BAvailable?.() && OS.getXerife6BSnapshot("aberto");
    return snapshotPreview(snapshot, indices, "aberto", actor);
  }
  const results = Array.from({ length: 6 }, (_, i) => OS.chamberValueAt(i));
  const unavailable = [...(OS.usedChambers || []), ...(OS.damagedChambers || []), ...(OS.fatigueZeroedChambers || [])];
  results.forEach((v, i) => {
    if (OS.$("chamber-" + i)?.disabled) unavailable.push(i);
  });
  const playerSheet = !edit && isPlayerCharacterSheet({
    tipo_ficha: OS.activeSheetTipo || OS.activeCharacterState?.tipo_ficha,
    isBestiaryCustom: OS.activeCharacterState?.isBestiaryCustom,
    freeEdit: OS.freeEdit
  }, OS.activeCharacterState?.classe) &&
    supportsMeleeEffort(sheetCombatantInfo(), "corpo_a_corpo");
  return previewMeleeSelection({ source: "ficha", room: mesa.mesaId, actor, results, unavailable,
    version: JSON.stringify([results, unavailable, mesa.currentUserId, mesa._ownPlayerSheetDados?.versao6B]) }, indices, playerSheet);
}

export function sameMeleeSelection(prior, next) {
  return prior?.valid && next?.valid && prior.source === next.source && prior.actor === next.actor &&
    Boolean(prior.effortPreview) === Boolean(next.effortPreview) &&
    prior.room === next.room && prior.version === next.version && prior.indices.length === next.indices.length &&
    prior.indices.every((index, i) => index === next.indices[i] && prior.values[i] === next.values[i]);
}

export async function consumeInstanceSelection(preview) {
  const mesa = OS.activeMesaState;
  if (!preview.valid || !mesa?.isMestre || mesa.mesaId !== preview.room || mesa.instance6BBusy?.[preview.actor]) return false;
  const receipt = await OS.consumeInstanceOwn6B(preview.actor, preview.indices, {
    expectedVersion: preview.version, requireRemote: !!mesa.mesaId
  });
  return receipt?.ok && !receipt.idempotentReplay && OS.activeMesaState === mesa && mesa.mesaId === preview.room &&
    Array.isArray(receipt.consumedIndices) && receipt.consumedIndices.length === preview.indices.length &&
    receipt.consumedIndices.every((index, i) => index === preview.indices[i] && receipt.consumedValues?.[i] === preview.values[i]);
}
