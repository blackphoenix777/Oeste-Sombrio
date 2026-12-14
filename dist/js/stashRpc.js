import { OS } from "./app.js";

// Preservar os inteiros antes do JSON.parse do supabase-js. Não tocar em
// strings JSON (datas, nomes, cursores e conteúdo livre) ou em decimais.
export async function inventoryResponse(input, request) {
  const response = await request;
  const url = new URL(input?.url || input, location.href);
  if (!response.ok || url.origin !== new URL(OS.SUPABASE_URL).origin ||
      !/^\/rest\/v1\/rpc\/(?:plat02_[a-z_]+|painel_equipamento)$/.test(url.pathname)) return response;
  const raw = await response.text();
  const body = raw.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, token =>
    /^-?\d{16,}$/.test(token) ? JSON.stringify(token) : token);
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response(body, {status:response.status, statusText:response.statusText, headers});
}

export function version(value) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw Error("Versão imprecisa. Releia o inventário.");
  if (!/^[1-9]\d*$/.test(String(value))) throw Error("Versão ausente. Atualize o inventário.");
  return String(value);
}

export const unknown = "Resultado desconhecido. Consulte a operação antes de tentar novamente.";
export const stale = "A ficha ou o estoque mudou. Confira os dados atualizados antes de confirmar.";
export const revoked = "Acesso revogado. Reabra a mesa com uma conta autorizada.";
export const offline = "Sem conexão. As movimentações exigem confirmação online.";
export function message(error) {
  if (error.code === "42501") return revoked;
  if (error.code === "PT409" || error.code === "55P03") return ({
    COMBATE_ATIVO:"Ação suspensa durante o combate.", OCUPADO:"Mesa ocupada. Atualize antes de tentar novamente.",
    OFERTA_VIGENTE:"Cancele a oferta antes de movimentar este item.",
    SALDO_INSUFICIENTE:"Saldo insuficiente.", ACESSO_BLOQUEADO:"O Xerife bloqueou as transferências.",
    EQUIPAMENTO_INDISPONIVEL:"Confira a carga, as reservas e os vínculos do equipamento.",
    CONCILIE_MONTARIA:"Confira o cavalo, a unidade, o equipamento anterior e o conteúdo do alforje.",
    INTENCAO_INDISPONIVEL:"O pedido mudou. Releia as solicitações antes de decidir.",
    DESCONTO_NAO_CONCILIADO:"Concilie o desconto de primeira compra antes de alterar o inventário.",
    CONCILIE_EQUIPAMENTO:"Separe o item no inventário solto e confira os vínculos."
  })[error.reason] || stale;
  if (error.code === "22023") return "Confira a quantidade, o modelo e os termos do pedido.";
  if (error.code === "55000") return "Operação indisponível neste regime de mesa.";
  return error instanceof Error ? error.message : "Não foi possível confirmar o estado da mesa.";
}

const names = new Set(["ler_stash","inventario","pessoal","movimentar","historico","acesso","recibo"]);
export async function rpc(c, name, args = {}) {
  c.check();
  if (!names.has(name)) throw Error("Contrato indisponível.");
  if (!navigator.onLine) throw Error(offline);
  const result = await OS.getSupabaseClient().rpc("plat02_"+name, {p_mesa:c.room,...args});
  c.check();
  if (result.error) {
    const {code, message:reason} = result.error;
    const missing = code === "PGRST202" && result.status === 404 &&
      String(reason).includes("public.plat02_"+name);
    const rejected = ["PT409","55P03","42501","55000","22023","23514","23505","40001"].includes(code);
    throw Object.assign(Error(result.status ? "Não foi possível consultar o servidor." : offline),
      {code, reason, missing, rejected});
  }
  if (!result.data || typeof result.data !== "object") throw Error("Resposta incompleta. Atualize a mesa.");
  return result.data;
}

export const personal = (sheet, action, date, args) =>
  ({name:"pessoal", args:{p_ficha:sheet,p_acao:action,p_atualizada:date,p_args:args}});
export const access = (action, state) =>
  ({name:"acesso", args:{p_acao:action,p_versao:version(state.versaoAcesso)}});
export function movement(c, state, direction, item, quantity) {
  if (!state.acessoEfetivo || !c.sheet || !state.fichaAtualizada || !Number.isSafeInteger(quantity) || quantity<1)
    throw Error("Confira o acesso, a ficha e a quantidade.");
  return {name:"movimentar", args:{
    p_direcao:direction,p_ficha:c.sheet,p_item:item.id,p_quantidade:quantity,
    p_versao_item:version(item.versao),p_versao_acesso:version(state.versaoAcesso),
    p_ficha_atualizada:state.fichaAtualizada,p_fundir:null,p_versao_destino:null
  }};
}
export function receipt(c, ref, close=false) {
  return ref.name === "pessoal"
    ? rpc(c,"pessoal",{p_op:ref.op,p_ficha:ref.sheet,p_acao:close?"encerrar":"consultar",p_atualizada:null,p_args:{}})
    : rpc(c,"recibo",{p_op:ref.op,p_encerrar:close});
}
