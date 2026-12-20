import { skillKeys, skillDice, validateSkillWrite } from "./rules/skill-progression.js";

// Igualdade JSONB estrutural. Ausência, null, [] e a ordem de arrays são distintos.
export function sameJson(a,b) {
  if (a===b) return true;
  if (!a || !b || typeof a!=="object" || typeof b!=="object" || Array.isArray(a)!==Array.isArray(b)) return false;
  return Object.keys(a).length===Object.keys(b).length &&
    Object.keys(a).every(k=>Object.hasOwn(b,k) && sameJson(a[k],b[k]));
}

export function sheetConflict() {
  return Error("Alteração concorrente ou gravação sem confirmação. Confira o rascunho.");
}

// O formulário hidrata campos ausentes. Apenas diferenças desde a abertura
// são intenções. Omitir uma chave não a remove do documento.
export function changedFields(form, draft) {
  return Object.fromEntries(Object.entries(draft).filter(([k,v])=>v!==undefined && !sameJson(form[k],v)));
}

export function mergeSheet(base, changes, latest, remove=[]) {
  const wanted={...base,...changes}, next={...latest};
  for(const key of skillKeys(base,wanted,latest)){
    const vector=d=>[skillDice(d,key),d[key+"-ret01"]];
    if(!sameJson(vector(base),vector(wanted)) && !sameJson(vector(base),vector(latest)) &&
       !sameJson(vector(wanted),vector(latest)))throw sheetConflict();
  }
  for(const k of new Set([...Object.keys(changes),...remove])){
    const deleting=remove.includes(k);
    if(!deleting && (changes[k]===undefined || sameJson(changes[k],base[k])))continue;
    if(!sameJson(latest[k],base[k]) && (deleting ? Object.hasOwn(latest,k) : !sameJson(latest[k],changes[k])))
      throw sheetConflict();
    if(deleting)delete next[k];
    else Object.defineProperty(next,k,{value:changes[k],enumerable:true,writable:true,configurable:true});
  }
  validateSkillWrite(next,latest);
  return next;
}

// PostgreSQL preserva microssegundos. Date recebe apenas os segundos inteiros.
function instantKey(value) {
  const parts=typeof value==="string" && /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d(?::?\d\d)?)$/.exec(value);
  if(!parts)return null;
  const [,day,time,fraction="",zone]=parts;
  const whole=day+"T"+time;
  const local=new Date(whole+"Z");
  if(!Number.isFinite(local.getTime()) || local.toISOString().slice(0,19)!==whole)return null;
  const utc=Date.parse(whole+(zone.length===3?zone+":00":zone));
  return Number.isFinite(utc) ? utc/1000+"_"+fraction.padEnd(6,"0") : null;
}

export function sameStamp(a,b) {
  const key=instantKey(a);
  return key!==null && key===instantKey(b);
}

export function sheetOrigin(row) {
  if(!row?.id || !row.usuario_id || row.mesa_id===undefined || !instantKey(row.created_at))
    throw sheetConflict();
  const {id,usuario_id,mesa_id,created_at}=row;
  return Object.freeze({id,usuario_id,mesa_id,created_at});
}

export function sameCreation(row,target) {
  return !!target?.id && row?.id===target.id && row.usuario_id===target.usuario_id &&
    row.mesa_id===target.mesa_id && sameStamp(row.created_at,target.created_at);
}

// A chave de storage.js separa conta, mesa, UUID, criação e visita.
// Abertura deliberada ou INSERT confirmado são as únicas origens possíveis.
export function openPlayerOrigin(room,row,visit) {
  const origin=sheetOrigin(row);
  if(!visit || origin.usuario_id!==room.currentUserId || origin.mesa_id!==room.mesaId ||
     origin.id!==room.playerFichaId || room.isMestre)throw sheetConflict();
  room._playerOrigin=origin;
  room._draftVisit=visit;
  room._draftId=instantKey(origin.created_at)+"-"+crypto.randomUUID();
}

function scoped(q, target) {
  const origin=sheetOrigin(target);
  q=q.eq("id",origin.id).eq("usuario_id",origin.usuario_id).eq("created_at",origin.created_at);
  return origin.mesa_id===null ? q.is("mesa_id",null) : q.eq("mesa_id",origin.mesa_id);
}
export function confirmedSheet(row,target,data) {
  return sameCreation(row,target) && sameJson(row.dados,data);
}
export function confirmedInsert(row,target,data) {
  return !!instantKey(row?.created_at) && confirmedSheet(row,{...target,created_at:row.created_at},data);
}
export async function latestSheet(client, target) {
  const {data,error}=await scoped(client.from("fichas").select("*"),target).maybeSingle();
  if(!error && (!data || !sameCreation(data,target)))
    throw Object.assign(sheetConflict(),{missingCreation:true});
  if(error || !data?.dados || Array.isArray(data.dados) || typeof data.dados!=="object" ||
      !confirmedSheet(data,target,data.dados) || !Object.hasOwn(data,"updated_at"))throw sheetConflict();
  return data;
}

// O filtro evita corridas. Na troca de inventário, o gatilho também exige
// a revisão no próprio pedido e a compara com a linha bloqueada.
export function writeSheet(client, row, dados, columns={}, origin=row) {
  if(!sameCreation(row,origin) || ["id","usuario_id","mesa_id","created_at"].some(k=>Object.hasOwn(columns,k)))
    throw sheetConflict();
  const stamp=row.updated_at;
  if(stamp!==null && (typeof stamp!=="string" || !stamp))throw sheetConflict();
  const patch={...columns,dados,updated_at:new Date().toISOString()};
  let q=scoped(client.from("fichas").update(patch),origin);
  q=stamp===null ? q.is("updated_at",null) : q.eq("updated_at",stamp);
  if(row.mesa_id && ["inventoryItems","inventario","equipamentos","receivedDeliveryIds"].some(k=>!sameJson(row.dados[k],dados[k])))
    q=q.setHeader("x-plat02-revision",row.id+"/"+(stamp??"null"));
  return q.select("*").maybeSingle();
}

export function sheetColumns(before, after) {
  const columns={};
  if(after.nome!==before.nome)columns.nome_personagem=after.nome || "Personagem";
  if(after.nivel!==before.nivel)columns.nivel=parseInt(String(after.nivel),10)||1;
  return columns;
}
