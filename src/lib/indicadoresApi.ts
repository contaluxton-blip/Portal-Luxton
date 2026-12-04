import { supabase } from "./supabase";

// Indicadores de performance das integrações (Vista + RealMate) e log de erros.

export type Base = "contatos" | "sessoes" | "mensagens" | "notas" | "clientes" | "negocios" | "imoveis";

export const BASES: { base: Base; titulo: string; origem: "realmate" | "vista" }[] = [
  { base: "contatos", titulo: "Contatos (leads)", origem: "realmate" },
  { base: "sessoes", titulo: "Atendimentos", origem: "realmate" },
  { base: "mensagens", titulo: "Mensagens computadas", origem: "realmate" },
  { base: "notas", titulo: "Notas", origem: "realmate" },
  { base: "clientes", titulo: "Clientes", origem: "vista" },
  { base: "negocios", titulo: "Negócios", origem: "vista" },
  { base: "imoveis", titulo: "Imóveis", origem: "vista" },
];

export type PontoDia = { base: Base; dia: string; novos: number; atualizados: number; estimado: boolean };

export type Etapa = {
  job: string;
  rotulo: string;
  status: string;
  atualizado_em: string;
  sincronizados: number | null;
  erro: string | null;
};

export type Painel = {
  de: string;
  ate: string;
  medido_desde: string | null; // primeiro dia com atualizações medidas de fato (antes é estimativa)
  dias: PontoDia[];
  etapas: Etapa[];
};

export type ErroIntegracao = {
  id: number;
  ocorrido_em: string;
  atualizado_em: string;
  origem: "vista" | "realmate" | "webhook" | "sistema";
  job: string | null;
  tipo: "erro" | "falha_parcial" | "travado" | "agendamento" | "chamada";
  mensagem: string;
  ocorrencias: number;
  resolvido_em: string | null;
};

export async function buscarPainel(dias: number): Promise<Painel> {
  const { data, error } = await supabase.rpc("indicadores_painel", { p_dias: dias });
  if (error) throw new Error(error.message);
  return data as Painel;
}

export async function buscarErros(dias = 30): Promise<ErroIntegracao[]> {
  const desde = new Date(Date.now() - dias * 86400000).toISOString();
  const { data, error } = await supabase
    .from("integracao_erros")
    .select("id, ocorrido_em, atualizado_em, origem, job, tipo, mensagem, ocorrencias, resolvido_em")
    .gte("atualizado_em", desde)
    .order("atualizado_em", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as ErroIntegracao[];
}

// Notificação de erro novo: cada administrador tem a própria lista de erros já abertos.
export async function contarErrosNovos(): Promise<number> {
  const { data, error } = await supabase.rpc("integracao_erros_novos");
  if (error) throw new Error(error.message);
  return (data as number) ?? 0;
}

export async function buscarVistos(): Promise<number[]> {
  const { data, error } = await supabase.from("integracao_erros_vistos").select("erro_id").limit(1000).order("visto_em", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((v) => Number(v.erro_id));
}

export async function marcarVistos(ids: number[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase
    .from("integracao_erros_vistos")
    .upsert(ids.map((erro_id) => ({ erro_id })), { onConflict: "usuario_id,erro_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}
