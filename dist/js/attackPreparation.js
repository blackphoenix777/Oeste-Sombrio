import { OS } from "./app.js";
import { isPlayerCharacterSheet } from "./meleeEffort.js";
import { computeGridDistanceBetweenTokens, DEFAULT_MELEE_REACH_METERS, evaluateContextualBarCommands,
  normalizeCombatantAimState, classifyWeaponForAim, getEquippedRangedWeaponsForAim, previewMeleeSelection,
  GRID_SQUARE_METERS, supportsMeleeEffort, inspectCombatConditionsForActions } from "./rules/index.js";

const melee = "corpo_a_corpo";
const labels = { corpo_a_corpo: "Corpo a corpo", arma_curta: "Arma curta", arma_longa: "Arma longa" };
import { skillDice } from "./rules/skill-progression.js";
const dieFor = (sheet, slot) => skillDice(sheet, "combate-" + slot.replaceAll("_", "-")).reverse().join(" + ") || "d4-2";

function equippedOptions(sheet, player, info, instance, ammunition, model, holderId) {
  const options = [];
  function add(weapon, slot, kind, damage, skill = dieFor(sheet, slot)) {
    const range = String(weapon.attrs?.alcance ?? "").trim();
    const units = range.match(/^(\d+(?:[.,]\d+)?)\s*m(?:\s*\/\s*(\d+(?:[.,]\d+)?)\s*q)?$/i);
    const meters = units && Number(units[1].replace(",", "."));
    const squares = units?.[2] && Number(units[2].replace(",", "."));
    const rangedReach = meters > 0 && (!squares || squares * GRID_SQUARE_METERS === meters) ? meters : null;
    const ammo = slot !== melee && (weapon.ammoCurrent != null || weapon.ammoMax > 0 || parseInt(weapon.attrs?.tambor, 10) > 0 || parseInt(weapon.attrs?.municao, 10) > 0);
    const relic=ammo && ammunition?.find(r=>r.instancia===holderId && r.arma===weapon.id);
    options.push({ key: JSON.stringify([kind,weapon.id,slot]), weaponId: weapon.id, label: weapon.name,
      slot, kind, weaponKind:kind === "arma" && slot !== melee ? classifyWeaponForAim(weapon).weaponKind : kind, skill: labels[slot] || slot, skillDie: skill, weaponDie: damage,
      range: slot === melee ? DEFAULT_MELEE_REACH_METERS : rangedReach,
      modifiers:(sheet.activeBuffs || []).flatMap(b => {
        if (!b || b.isNext6BRoll) return [];
        const attack = {isUnarmed:kind==="desarmado",isMelee:slot===melee,isProjectile:slot!==melee};
        const extra = b.tipo_efeito==="buff_pericia" && b.additionalAttackDice;
        if (!extra && !["buff_geral","buff_ataque","bonus_proximo_ataque"].includes(b.tipo_efeito)) return [];
        const restriction = extra ? b.additionalAttackRestriction : b.restricao;
        if (b.tipo_efeito!=="buff_geral" && restriction && !OS.matchesAttackRestriction?.(restriction,attack)) return [];
        const value = extra || b.diceExpr || b.flatValue;
        return value ? [{name:b.nome, value}] : [];
      }),
      usesAmmo: ammo, inexhaustible:relic?.inesgotavel===true, ammo: ammo && Number.isInteger(weapon.ammoCurrent) ? Math.min(weapon.ammoMax ?? weapon.ammoCurrent,weapon.ammoCurrent+(Number(relic?.recuperadas)||0)) : null });
  }
  if (player || info?.effectiveMode === "full_sheet") add(OS.unarmedPseudoWeapon || {id:"__unarmed__",name:"Ataque desarmado"}, melee, "desarmado", null);
  const fixed=!player ? OS.parseEquipmentAttackLines?.(sheet.equipamentos || "", sheet) || [] : [];
  for (const item of sheet.inventoryItems || []) {
    if (!item?.id || item.group !== "armas" || !item.equipped || (item.storageLocation && item.storageLocation !== "solto") || (item.qty != null && !(Number(item.qty) > 0))) continue;
    for (const slot of OS.getEquippedCategories(item)) {
      const profile=slot!==melee && ["inebriados","jebediah_jeb_cale"].includes(model) &&
        fixed.find(a=>a.name===sheet[slot.replaceAll("_","-")+"-arma"]);
      add(item,slot,"arma",profile?.damageExpr||item.attrs?.dano||null,profile?.naturalSkillDie||dieFor(sheet,slot));
    }
  }
  if (!player) {
    // O parser de ataques naturais reconhece a linha de equipamento. O slot tem de ter vínculo na ficha.
    for (const attack of fixed) {
      let slot = Object.keys(labels).find(s => sheet[s.replaceAll("_","-")+"-arma"]?.trim().toLowerCase() === attack.name.toLowerCase());
      if (!slot && model==="verme_do_carvao" && attack.name==="Agarrão") slot=melee;
      if (slot!==melee && ["inebriados","jebediah_jeb_cale"].includes(model)) slot=null;
      const reachSuffix = /[,;]\s*alcance[\s:]+(\d+(?:[.,]\d+)?\s*m(?:\s*\/\s*\d+(?:[.,]\d+)?\s*q)?)\s*$/i;
      const reach = attack.rawLine?.match(reachSuffix)?.[1];
      const line = attack.rawLine?.replace(reachSuffix, "");
      const simple = !line || /^⚙?\s*.+?\s+(?:—|–|-)\s*per[íi]cia[:\s]*d(?:4|6|8|10|12)\s*\+\s*dano[:\s]*[0-9d+\s-]+$/i.test(line);
      if (!slot || !simple) {
        options.push({key:attack.naturalKey+"/pendente", label:attack.name, kind:"fixo_pendente", slot:null,
          skillDie:attack.naturalSkillDie || null, weaponDie:attack.damageExpr});
        continue;
      }
      if (options.some(o => o.label === attack.name && o.slot === slot)) continue;
      add({id:attack.naturalKey, name:attack.name, attrs:{...attack.attrs, alcance:reach}}, slot, "fixo", attack.damageExpr, attack.naturalSkillDie || dieFor(sheet,slot));
    }
    for (const match of String(sheet.notas || "").matchAll(/^Habilidade\s*[—–-]\s*([^:\n]+):/gmi)) {
      options.push({key:"especial/"+match[1], label:match[1], kind:"especial", slot:null});
    }
  }
  return options;
}

function visibleToken(st, combat, item) {
  if (!item?.token_id || !item.owner_ref) return null;
  const token = st.mesaTokens?.find(t => t.id === item.token_id && t.mesa_id === st.mesaId &&
    t.mapa_id === combat.mapa_id && t.owner_ref && t.owner_ref === item.owner_ref && t.owner_type === item.owner_type);
  if (!token || !["player","creature"].includes(token.owner_type)) return null;
  return st.isMestre || (token.visible_to_players === true && item.visible_to_players !== false) ||
    (token.owner_type === "player" && (token.owner_user_id === st.currentUserId || (!token.owner_user_id && token.is_own === true))) ? token : null;
}

function poolFor(st, actor, sheet) {
  if (actor.owner_type === "player") {
    const results = Array.from({length:6}, (_,i) => Number(sheet["chamber-"+i]) || 0);
    return { source:"ficha", actor:actor.owner_ref, room:st.mesaId, results,
      unavailable:[...new Set([...(sheet.usedChambers || []), ...(OS.getRealDamagedChambers?.(sheet,6) || sheet.damagedChambers || []), ...(sheet.fatigueZeroedChambers || [])])],
      version:sheet.versao6B ?? null };
  }
  const own = OS.entityHasOwn6B({data:sheet});
  const snapshot = own ? st.instance6BStates?.[actor.owner_ref] : OS.isXerife6BAvailable?.() && OS.getXerife6BForNpc?.(actor.owner_ref);
  if (!snapshot || (own && (!snapshot.enabled || snapshot.mesaId !== st.mesaId || snapshot.instanceId !== actor.owner_ref))) return null;
  return {source:own ? "instancia" : "aberto", actor:actor.owner_ref, room:st.mesaId,
    results:(snapshot.resultados || []).slice(), unavailable:[...(snapshot.usados || []), ...(snapshot.bloqueados || [])], version:snapshot.versao};
}

const publicToken = t => ({tokenId:t.id, entityId:t.owner_ref, type:t.owner_type, name:t.display_name || "Combatente",
  x:t.grid_x, y:t.grid_y, mapa_id:t.mapa_id});

// O chamador fornece somente a ficha do atacante depois de confirmar o controle do token.
export function attackContext(st, item, readSheet, opportunities, requests, busy) {
  const combat = st?.combateAtivo;
  if (!st?.currentUserId || !combat?.ativo || !combat.id || !st.mesaId || st.activeMapId !== combat.mapa_id ||
      st.realtimeStatus !== "live" || (combat.mesa_id && combat.mesa_id !== st.mesaId)) return null;
  const actor = visibleToken(st,combat,item);
  if (!actor || !combat.ordem.some(i=>i.token_id===actor.id)) return null;
  const own = actor.owner_type === "player";
  const row = own && st.playerSheets?.find(f => f.id === actor.owner_ref);
  if (own) {
    if (actor.owner_user_id && actor.owner_user_id !== st.currentUserId) return null;
    if (row?.mesa_id && row.mesa_id !== st.mesaId) return null;
    if (row?.usuario_id && row.usuario_id !== st.currentUserId) return null;
    const ownedRow = row?.usuario_id === st.currentUserId && row?.mesa_id === st.mesaId;
    if (!ownedRow && !(actor.owner_ref === st.playerFichaId && (actor.owner_user_id === st.currentUserId || actor.is_own === true))) return null;
  } else if (!st.isMestre) return null;
  const sheet = readSheet();
  if (!sheet) return null;
  const player = own && isPlayerCharacterSheet(sheet,row?.classe);
  const instance = !own && st.sceneCreatures?.find(c => c.instanceId === actor.owner_ref);
  const template = instance && st.npcsMesa?.find(n => n.mesaNpcId === instance.sourceId && n.sourceType === "oficial");
  const model = instance?.sourceType === "oficial" && !sheet.isBestiaryCustom
    ? instance.bestiaryId || template?.sourceId || instance.sourceId : null;
  const info = OS.resolveCombatantOperationalInfo(own ? sheet : {data:sheet,instanceId:actor.owner_ref,
    sourceType:instance?.sourceType}, {isPlayer:player});
  const vm = evaluateContextualBarCommands({combatState:combat,selectedItem:item,isMestre:st.isMestre,
    currentUserId:st.currentUserId,canOperateCombatant:true,selectedActionType:"atacar",opportunities,requests,busy});
  const opportunitiesForActor = vm.openOpportunities.filter(o=>o.canExecuteDirectly && o.actionType==="ataque_oportunidade")
    .map(o=>({...o,targetId:vm.summary.openOpportunities.find(r=>r.opportunityId===o.opportunityId)?.targetTokenId}));
  const targets = combat.ordem.map(i=>visibleToken(st,combat,i)).filter(t=>t && t.id!==actor.id && t.owner_ref!==actor.owner_ref &&
    t.owner_type!==actor.owner_type).map(t => {
      const token = publicToken(t);
      const bars = (st.isMestre || t.owner_type === "player") && st.tokenStatus?.[t.id];
      if (bars && bars.mesa_id === st.mesaId && bars.mapa_id === combat.mapa_id && bars.owner_ref === t.owner_ref)
        token.visibleWounds = bars.danos_bloqueados;
      return token;
    });
  const reservations = combat.ordem[combat.turno_atual_idx]?.token_id===actor.id
    ? vm.summary.pendingReservations.filter(r=>r.actionType==="atacar" && !r.isReaction && !r.resultRevealed)
      .map(r=>({opportunityId:"reserva/"+r.reservationId,reservationId:r.reservationId,cost:r.cost})) : [];
  const rawAim = (item.actionState || item.action_state)?.aimState;
  const paid = (OS.attackReview?.intents() || []).filter(i=>i.combate===combat.id && i.rodada===combat.round && i.token===actor.id && targets.some(t=>t.tokenId===i.alvo))
    .map(i=>({opportunityId:"paga/"+i.intencao,intentId:i.intencao,targetId:i.alvo,cost:i.custo,meleeOnly:i.oportunidade}));
  const aim = normalizeCombatantAimState(rawAim || {});
  const conditions = inspectCombatConditionsForActions(sheet.activeConditions || []);
  return { mesaId:st.mesaId, mapId:combat.mapa_id, combatId:combat.id, round:combat.round,
    turn:visibleToken(st,combat,combat.ordem[combat.turno_atual_idx])?.id || null, actor:publicToken(actor), targets,
    player, kind:info?.kind, options:equippedOptions(sheet,player,info,instance,st.supernaturalAmmo,model,actor.owner_ref), pool:poolFor(st,actor,sheet),
    canAttack:vm.canReserveOrdinary, reason:vm.reserveBlockedReason, opportunities:opportunitiesForActor.filter(o=>targets.some(t=>t.tokenId===o.targetId)).concat(reservations,paid),
    cost:vm.selectedAction.cost, available:vm.summary.availableActions, busy:!!busy,
    conditions, conditionNames:(sheet.activeConditions || []).map(c=>[c?.nome || c?.name || String(c), c?.grau || 1]),
    wounds:(sheet.damagedChambers || []).slice(), sceneVersion:!own && !st.sceneVersionConflict && !st.sceneSaveTimer && !st._isFlushingSceneRemote ? st.sceneBaseVersion : null, combatVersion:combat.versao, actionVersion:vm.summary.actionStateVersion,
    aim:{status:aim.status,die:aim.aimDie,actions:aim.actionsInvested,weaponId:aim.weaponId,category:aim.weaponCategory,
      targetId:targets.some(t=>t.tokenId===aim.targetTokenId) ? aim.targetTokenId : null,
      targetUnavailable:!!aim.targetTokenId && !targets.some(t=>t.tokenId===aim.targetTokenId),
      requiresScope:aim.hasScope, elevation:aim.elevationBonus,generation:aim.generation,interruption:aim.interruptionReason},
    scopes:getEquippedRangedWeaponsForAim(sheet).filter(w=>w.hasVerifiedScope).map(w=>w.id) };
}

export function prepareAttack(ctx, choice) {
  if (!ctx) return {valid:false,reasons:["Combatente ou conexão indisponível."]};
  const reasons = [];
  const target = ctx.targets.find(t=>t.tokenId===choice.targetId);
  const mode = ctx.options.find(w=>w.key===choice.option);
  const opportunity = choice.opportunityId && ctx.opportunities.find(o=>o.opportunityId===choice.opportunityId && (o.reservationId ? !!target : o.targetId===target?.tokenId));
  if (ctx.conditions.incapacitated || ctx.conditions.mustFlee) reasons.push("A condição do atacante impede o ataque.");
  if (ctx.busy) reasons.push("Aguarde a operação de combate em andamento.");
  if (!opportunity && (!ctx.canAttack || choice.opportunityId)) reasons.push(ctx.reason || "Reação sem autorização vigente para esse alvo.");
  if (opportunity && !opportunity.reservationId && (!opportunity.intentId || opportunity.meleeOnly) && mode?.slot!==melee) reasons.push("Oportunidade exige ataque corpo a corpo.");
  if (!mode) reasons.push("Escolha a modalidade de ataque.");
  if (mode?.kind==="fixo_pendente") reasons.push("Ataque fixo exige avaliação do Xerife.");
  if (mode?.kind==="especial") reasons.push("Habilidade especial aguarda contrato de resolução.");
  if (!target) reasons.push("Escolha um alvo visível deste combate.");
  const coords = t=>({grid_x:t.x,grid_y:t.y,mapa_id:t.mapa_id});
  const distance = target ? computeGridDistanceBetweenTokens(coords(ctx.actor),coords(target)) : null;
  if (!distance?.valid || mode?.range == null) reasons.push("Alcance depende de avaliação do Xerife.");
  else if (distance.meters > mode.range) reasons.push("Alvo fora do alcance.");
  if (mode?.usesAmmo && !mode.inexhaustible && !(mode.ammo > 0)) reasons.push(mode.ammo===0 ? "Sem munição." : "Munição não confirmada.");
  const selection = previewMeleeSelection(ctx.pool,choice.indices,ctx.player && supportsMeleeEffort({kind:ctx.kind},mode?.slot));
  if (!selection.valid) reasons.push(selection.reason);
  const aim = ctx.aim;
  const compatible = !!mode && aim.status==="active" && aim.weaponId===mode.weaponId && aim.category===mode.slot &&
    mode.slot!==melee && (!aim.requiresScope || ctx.scopes.includes(mode.weaponId)) && !aim.targetUnavailable && (!aim.targetId || aim.targetId===target?.tokenId);
  return {valid:!reasons.length,reasons,mesaId:ctx.mesaId,mapId:ctx.mapId,combatId:ctx.combatId,round:ctx.round,
    turn:ctx.turn,attacker:{...ctx.actor},target:target ? {...target} : null,mode:mode ? {...mode} : null,
    opportunityId:opportunity?.reservationId || opportunity?.intentId ? null : opportunity?.opportunityId || null, intentId:opportunity?.intentId || null,
    reservationId:opportunity?.reservationId || null,cost:opportunity?.cost || ctx.cost,available:ctx.available,
    pool:ctx.pool?.source,indices:selection.indices || [],values:selection.values || [],bonus:selection.bonus ?? null,
    effort:selection.effortPreview || null,aim:{status:aim.status,actions:aim.actions,weaponId:aim.weaponId,
      compatible,die:compatible ? aim.die : null,elevation:compatible ? aim.elevation : 0,
      scope:!!mode && ctx.scopes.includes(mode.weaponId),interruption:aim.interruption},
    meters:distance?.valid ? distance.meters : null,
    versions:{scene:ctx.sceneVersion,combat:ctx.combatVersion,action:ctx.actionVersion,pool:ctx.pool?.version ?? null}};
}
