import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { LuxtonMark } from "../components/Logo";
import { FonteFlags } from "../components/MultiSelect";
import { num, dataBR } from "../lib/format";
import {
  BASES,
  buscarErros,
  buscarPainel,
  buscarVistos,
  marcarVistos,
  type ErroIntegracao,
  type Etapa,
  type Painel,
  type PontoDia,
} from "../lib/indicadoresApi";

// Mesmas cores de fonte das outras telas: Vista laranja, RealMate azul.
const CORES = {
  vista: { novos: "#c2410c", atualizados: "#fdba74", fundo: "#fff7ed" },
  realmate: { novos: "#1d4ed8", atualizados: "#93c5fd", fundo: "#eff6ff" },
} as const;
const COR_OUTROS = "#737373";
const flag = (origem: "vista" | "realmate") => (origem === "vista" ? "vista" : "realmente");

const ORIGEM_LABEL = { vista: "Vista", realmate: "RealMate", webhook: "Webhook", sistema: "Sistema" } as const;
const TIPO_LABEL = {
  erro: "Erro na etapa",
  falha_parcial: "Falha parcial",
  travado: "Atualização travada",
  agendamento: "Tarefa agendada",
  chamada: "Chamada com falha",
} as const;
const STATUS_ETAPA: Record<string, { label: string; cor: string }> = {
  done: { label: "Concluída", cor: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  running: { label: "Rodando", cor: "bg-blue-50 text-blue-700 ring-blue-600/20" },
  pending: { label: "Na fila", cor: "bg-neutral-100 text-neutral-600 ring-neutral-500/20" },
  error: { label: "Erro", cor: "bg-red-50 text-red-700 ring-red-600/20" },
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const diaCurto = (iso: string) => dataBR(iso).slice(0, 5);

function listaDias(de: string, ate: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(de + "T12:00:00Z"); t <= Date.parse(ate + "T12:00:00Z"); t += 86400000)
    out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

type StatusErro = "aberto" | "resolvido" | "pontual";
function statusDoErro(e: ErroIntegracao): StatusErro {
  if (e.resolvido_em) return "resolvido";
  return e.tipo === "agendamento" || e.tipo === "chamada" ? "pontual" : "aberto";
}

// Traduz a mensagem técnica em uma orientação de onde olhar.
function orientacao(e: ErroIntegracao): string {
  const m = e.mensagem;
  if (/401|Permiss/i.test(m))
    return "Chave recusada pela origem. Avise o responsável técnico para conferir a chave de acesso da integração.";
  if (/429/.test(m)) return "A origem limitou o volume de chamadas. Normalmente se resolve na próxima rodada.";
  if (/timeout|timed out/i.test(m)) return "A operação demorou demais. Se repetir, avise o responsável técnico.";
  if (/HTTP 5\d\d/.test(m)) return "O servidor da origem falhou. Se persistir, acione o suporte do sistema de origem.";
  if (/Invalid URL/i.test(m)) return "Endereço da API inválido. Avise o responsável técnico.";
  if (e.tipo === "falha_parcial") return "A etapa terminou, mas alguns registros não foram lidos. Os códigos estão na mensagem.";
  if (e.tipo === "travado" || e.tipo === "agendamento") return "Veja o andamento das etapas abaixo. Se continuar, avise o responsável técnico.";
  return "Se o erro se repetir, envie esta mensagem ao responsável técnico.";
}

function Grafico({ titulo, origem, dias, pontos }: { titulo: string; origem: "vista" | "realmate"; dias: string[]; pontos: Map<string, PontoDia> }) {
  const cor = CORES[origem];
  const [foco, setFoco] = useState<string | null>(null);
  const valores = dias.map((d) => {
    const p = pontos.get(d);
    return { dia: d, novos: p?.novos ?? 0, atualizados: p?.atualizados ?? 0, estimado: p?.estimado ?? false };
  });
  const max = Math.max(1, ...valores.map((v) => Math.max(v.novos, v.atualizados)));
  const totalNovos = valores.reduce((s, v) => s + v.novos, 0);
  const totalAtual = valores.reduce((s, v) => s + v.atualizados, 0);
  const sel = foco ? valores.find((v) => v.dia === foco) : null;
  const larg = 600 / dias.length;
  const alt = (n: number) => (n === 0 ? 0 : Math.max(2, (n / max) * 120));

  return (
    <section className="border border-line-strong bg-white p-4" style={{ borderTop: `4px solid ${cor.novos}` }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-title text-base font-semibold text-forest-900">
            {titulo} <FonteFlags flags={[flag(origem)]} />
          </h3>
        </div>
        <div className="flex gap-4 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5" style={{ background: cor.novos }} />
            Novos <strong className="text-neutral-900">{num(sel ? sel.novos : totalNovos)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5" style={{ background: cor.atualizados }} />
            Atualizados <strong className="text-neutral-900">{num(sel ? sel.atualizados : totalAtual)}</strong>
          </span>
        </div>
      </div>
      <div className="mt-1 text-xs text-neutral-500">
        {sel ? `${dataBR(sel.dia)}${sel.estimado ? " · atualizações estimadas" : ""}` : `Total do período · pico do eixo: ${num(max)}`}
      </div>
      <svg viewBox="0 0 600 122" preserveAspectRatio="none" className="mt-2 h-32 w-full" role="img" aria-label={`${titulo}: novos e atualizados por dia`} onMouseLeave={() => setFoco(null)}>
        <line x1="0" x2="600" y1="121" y2="121" stroke="#bcd6c6" />
        {valores.map((v, i) => (
          <g key={v.dia} onMouseEnter={() => setFoco(v.dia)} onClick={() => setFoco(v.dia)}>
            <rect x={i * larg} y="0" width={larg} height="121" fill={foco === v.dia ? cor.fundo : "transparent"} />
            <rect x={i * larg + larg * 0.1} y={121 - alt(v.novos)} width={larg * 0.4} height={alt(v.novos)} fill={cor.novos} />
            <rect x={i * larg + larg * 0.5} y={121 - alt(v.atualizados)} width={larg * 0.4} height={alt(v.atualizados)} fill={cor.atualizados} opacity={v.estimado ? 0.6 : 1} />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-neutral-500">
        <span>{diaCurto(dias[0])}</span>
        <span>{diaCurto(dias[Math.floor(dias.length / 2)])}</span>
        <span>{diaCurto(dias[dias.length - 1])}</span>
      </div>
    </section>
  );
}

const diaLocal = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function LinhaDoTempoErros({ dias, erros, onEscolher }: { dias: string[]; erros: ErroIntegracao[]; onEscolher: (dia: string) => void }) {
  const [foco, setFoco] = useState<string | null>(null);
  const series = [
    { chave: "vista", label: "Vista", cor: CORES.vista.novos },
    { chave: "realmate", label: "RealMate", cor: CORES.realmate.novos },
    { chave: "outros", label: "Webhook e sistema", cor: COR_OUTROS },
  ] as const;
  const porDia = new Map(dias.map((d) => [d, { vista: 0, realmate: 0, outros: 0 }]));
  for (const e of erros) {
    const c = porDia.get(diaLocal(e.ocorrido_em));
    if (c) c[e.origem === "vista" || e.origem === "realmate" ? e.origem : "outros"] += 1;
  }
  const valores = dias.map((d) => ({ dia: d, ...porDia.get(d)! }));
  const total = (v: (typeof valores)[number]) => v.vista + v.realmate + v.outros;
  const max = Math.max(1, ...valores.map(total));
  const sel = foco ? valores.find((v) => v.dia === foco) : null;
  const larg = 600 / dias.length;

  return (
    <section className="mt-3 border border-line-strong bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm text-neutral-700">
          {sel ? dataBR(sel.dia) : "Erros no período"}:{" "}
          <strong className="text-neutral-900">{num(sel ? total(sel) : valores.reduce((s, v) => s + total(v), 0))}</strong>
          <span className="text-neutral-500"> · pico do eixo: {num(max)}</span>
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-neutral-600">
          {series.map((s) => (
            <span key={s.chave} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5" style={{ background: s.cor }} />
              {s.label} <strong className="text-neutral-900">{num(sel ? sel[s.chave] : valores.reduce((t, v) => t + v[s.chave], 0))}</strong>
            </span>
          ))}
        </div>
      </div>
      <svg viewBox="0 0 600 122" preserveAspectRatio="none" className="mt-3 h-32 w-full" role="img" aria-label="Erros por dia" onMouseLeave={() => setFoco(null)}>
        <line x1="0" x2="600" y1="121" y2="121" stroke="#bcd6c6" />
        {valores.map((v, i) => {
          let base = 121;
          return (
            <g
              key={v.dia}
              className={total(v) ? "cursor-pointer" : undefined}
              onMouseEnter={() => setFoco(v.dia)}
              onClick={() => {
                setFoco(v.dia);
                if (total(v)) onEscolher(v.dia);
              }}
            >
              <rect x={i * larg} y="0" width={larg} height="121" fill={foco === v.dia ? "#e6efe9" : "transparent"} />
              {series.map((s) => {
                const h = (v[s.chave] / max) * 120;
                base -= h;
                return <rect key={s.chave} x={i * larg + larg * 0.2} y={base} width={larg * 0.6} height={h} fill={s.cor} />;
              })}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-neutral-500">
        <span>{diaCurto(dias[0])}</span>
        <span>{diaCurto(dias[Math.floor(dias.length / 2)])}</span>
        <span>{diaCurto(dias[dias.length - 1])}</span>
      </div>
    </section>
  );
}

function Segmentos<T extends string | number>({ valor, opcoes, onChange }: { valor: T; opcoes: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex border border-line-strong bg-white">
      {opcoes.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          aria-pressed={valor === o.v}
          className={`px-3 py-1.5 text-sm transition ${valor === o.v ? "bg-forest-900 text-white" : "text-neutral-700 hover:bg-green-soft"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function Indicadores() {
  const [periodo, setPeriodo] = useState(30);
  const [fonte, setFonte] = useState<"todas" | "realmate" | "vista">("todas");
  const [painel, setPainel] = useState<Painel | null>(null);
  const [erros, setErros] = useState<ErroIntegracao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState<string | null>(null);
  const [soAbertos, setSoAbertos] = useState<"todos" | "abertos">("todos");
  const [expandido, setExpandido] = useState<number | null>(null);
  const [verTabela, setVerTabela] = useState(false);
  const [vistos, setVistos] = useState<Set<number>>(new Set());
  const [diaFiltro, setDiaFiltro] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<{ id: number } | null>(null); // erro para onde a tela deve rolar
  const [params, setParams] = useSearchParams();
  const abriuPeloAviso = useRef(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalha(null);
    try {
      const [p, e, v] = await Promise.all([buscarPainel(periodo), buscarErros(periodo), buscarVistos()]);
      setPainel(p);
      setErros(e);
      setVistos((atual) => new Set([...atual, ...v])); // soma: não desfaz o que acabou de ser aberto
    } catch (e) {
      setFalha(e instanceof Error ? e.message : "Falha ao carregar os indicadores.");
    } finally {
      setCarregando(false);
    }
  }, [periodo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const dias = useMemo(() => (painel ? listaDias(painel.de, painel.ate) : []), [painel]);
  const porBase = useMemo(() => {
    const m = new Map<string, Map<string, PontoDia>>();
    for (const p of painel?.dias ?? []) {
      if (!m.has(p.base)) m.set(p.base, new Map());
      m.get(p.base)!.set(p.dia, p);
    }
    return m;
  }, [painel]);

  const bases = BASES.filter((b) => fonte === "todas" || b.origem === fonte);
  const errosFonte = erros.filter((e) => fonte === "todas" || e.origem === fonte);
  const errosNoPeriodo = errosFonte.filter((e) => dias.includes(diaLocal(e.ocorrido_em)));
  const abertos = errosFonte.filter((e) => statusDoErro(e) === "aberto");
  const errosVisiveis = (soAbertos === "abertos" ? abertos : errosFonte).filter((e) => !diaFiltro || diaLocal(e.ocorrido_em) === diaFiltro);
  const novos = errosFonte.filter((e) => !vistos.has(e.id));
  const etapas = painel?.etapas ?? [];
  const etapaDoJob = new Map<string, Etapa>(etapas.map((e) => [e.job, e]));

  const marcar = useCallback((ids: number[]) => {
    setVistos((atual) => new Set([...atual, ...ids]));
    marcarVistos(ids).catch((e) => setFalha(e instanceof Error ? e.message : "Não foi possível marcar como visto."));
  }, []);

  // Abre o detalhe de um erro e leva a tela até ele.
  const irPara = useCallback(
    (id: number) => {
      setSoAbertos("todos");
      setExpandido(id);
      setAlvo({ id });
      marcar([id]);
    },
    [marcar],
  );

  useEffect(() => {
    if (alvo) document.getElementById(`erro-${alvo.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [alvo]);

  // Quem chega pelo número vermelho da home vai direto para o erro novo mais recente.
  useEffect(() => {
    if (abriuPeloAviso.current || carregando || !painel || params.get("erros") !== "novos") return;
    abriuPeloAviso.current = true;
    const primeiro = erros.find((e) => !vistos.has(e.id));
    if (primeiro) irPara(primeiro.id);
    setParams({}, { replace: true });
  }, [carregando, painel, erros, vistos, params, setParams, irPara]);

  return (
    <div className="min-h-full bg-sand">
      <div className="border-b border-line-strong bg-white">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 transition hover:opacity-80" title="Voltar ao portal">
            <LuxtonMark size={36} />
            <div>
              <div className="text-xs uppercase tracking-widest text-neutral-500">Portal Luxton</div>
              <h1 className="font-title text-xl font-semibold text-forest-900">Indicadores do sistema</h1>
            </div>
          </Link>
          <Link to="/" className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-neutral-600 transition hover:bg-neutral-100">
            <ArrowLeft size={16} /> Voltar
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Segmentos valor={periodo} onChange={setPeriodo} opcoes={[{ v: 7, label: "7 dias" }, { v: 30, label: "30 dias" }, { v: 90, label: "90 dias" }]} />
          <Segmentos valor={fonte} onChange={setFonte} opcoes={[{ v: "todas", label: "Tudo" }, { v: "realmate", label: "RealMate" }, { v: "vista", label: "Vista" }]} />
          <button onClick={carregar} disabled={carregando} className="inline-flex items-center gap-2 border border-line-strong bg-white px-3 py-1.5 text-sm text-neutral-700 transition hover:bg-green-soft disabled:opacity-50">
            {carregando ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Recarregar
          </button>
          {painel && (
            <button
              onClick={() => {
                setDiaFiltro(null);
                const primeiro = novos[0] ?? abertos[0];
                if (primeiro) irPara(primeiro.id);
                else document.getElementById("erros")?.scrollIntoView({ behavior: "smooth" });
              }}
              className={`ml-auto inline-flex items-center gap-2 border px-3 py-1.5 text-sm ${novos.length || abertos.length ? "border-red-300 bg-red-50 text-red-700" : "border-line-strong bg-white text-forest-900"}`}
            >
              {novos.length || abertos.length ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
              {novos.length ? (
                <>
                  <span className="flex h-5 min-w-5 items-center justify-center bg-red-600 px-1 text-xs font-bold text-white">{num(novos.length)}</span>
                  erro(s) novo(s) · ver
                </>
              ) : abertos.length ? (
                `${num(abertos.length)} erro(s) em aberto · ver`
              ) : (
                "Nenhum erro novo"
              )}
            </button>
          )}
        </div>

        {falha && (
          <div className="mt-6 flex items-center gap-2 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle size={16} /> {falha}
          </div>
        )}

        {!painel && carregando && (
          <div className="py-24 text-center text-neutral-400">
            <Loader2 size={24} className="mx-auto mb-2 animate-spin" /> Carregando indicadores...
          </div>
        )}

        {painel && (
          <>
            <h2 className="font-title mt-8 text-lg font-semibold text-forest-900">Novos e atualizados por dia</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Novos usam a data de cadastro na origem (contagem refeita a cada 10 minutos). Atualizados são registros cujo conteúdo mudou na sincronização, medidos a partir de 04/12/2026.
              Antes disso as barras claras são uma estimativa (só a última alteração de cada registro, sem Clientes do Vista). O dia de hoje é parcial.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {bases.map((b) => (
                <Grafico key={b.base} titulo={b.titulo} origem={b.origem} dias={dias} pontos={porBase.get(b.base) ?? new Map()} />
              ))}
            </div>

            <button onClick={() => setVerTabela((v) => !v)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-700">
              {verTabela ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Ver números em tabela (novos / atualizados)
            </button>
            {verTabela && (
              <div className="mt-2 max-h-96 overflow-auto border border-line-strong bg-white">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="sticky top-0 bg-neutral-50 text-xs uppercase tracking-wider text-neutral-500">
                    <tr className="border-b border-line-strong">
                      <th className="px-4 py-2 text-left font-medium">Dia</th>
                      {bases.map((b) => (
                        <th key={b.base} className="px-3 py-2 text-right font-medium">{b.titulo}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...dias].reverse().map((d) => (
                      <tr key={d} className="border-b border-line last:border-0">
                        <td className="px-4 py-2 text-neutral-600">{dataBR(d)}</td>
                        {bases.map((b) => {
                          const p = porBase.get(b.base)?.get(d);
                          return (
                            <td key={b.base} className="px-3 py-2 text-right tabular-nums">
                              {num(p?.novos ?? 0)} <span className="text-neutral-400">/ {num(p?.atualizados ?? 0)}</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div id="erros" className="mt-10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-title text-lg font-semibold text-forest-900">Log de erros · últimos {periodo} dias</h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Os erros de sincronização passaram a ser guardados em 04/12/2026. Clique em um erro, ou em uma barra do gráfico, para ver o que aconteceu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {novos.length > 0 && (
                  <button onClick={() => marcar(novos.map((e) => e.id))} className="text-sm font-semibold text-forest-700">
                    Marcar todos como vistos
                  </button>
                )}
                <Segmentos valor={soAbertos} onChange={setSoAbertos} opcoes={[{ v: "todos", label: `Todos (${errosFonte.length})` }, { v: "abertos", label: `Em aberto (${abertos.length})` }]} />
              </div>
            </div>

            <LinhaDoTempoErros
              dias={dias}
              erros={errosNoPeriodo}
              onEscolher={(dia) => {
                setDiaFiltro(dia);
                const primeiro = errosNoPeriodo.find((e) => diaLocal(e.ocorrido_em) === dia);
                if (primeiro) irPara(primeiro.id);
              }}
            />

            {diaFiltro && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-neutral-700">
                Mostrando só os erros de <strong>{dataBR(diaFiltro)}</strong>
                <button onClick={() => setDiaFiltro(null)} className="font-semibold text-forest-700">Ver todos</button>
              </div>
            )}

            <div className="mt-3 overflow-x-auto border border-line-strong bg-white">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line-strong bg-neutral-50 text-xs uppercase tracking-wider text-neutral-500">
                    <th className="px-4 py-2 font-medium">Quando</th>
                    <th className="px-3 py-2 font-medium">Integração</th>
                    <th className="px-3 py-2 font-medium">Onde</th>
                    <th className="px-3 py-2 font-medium">Tipo</th>
                    <th className="px-4 py-2 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {errosVisiveis.map((e) => {
                    const st = statusDoErro(e);
                    const etapa = e.job ? etapaDoJob.get(e.job) : undefined;
                    const aberto = expandido === e.id;
                    return (
                      <Fragment key={e.id}>
                        <tr
                          id={`erro-${e.id}`}
                          onClick={() => (aberto ? setExpandido(null) : irPara(e.id))}
                          className={`cursor-pointer border-b border-line hover:bg-neutral-50 ${aberto ? "bg-red-50" : ""}`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 text-neutral-600">
                            <button className="inline-flex items-center gap-1.5" aria-expanded={aberto}>
                              {aberto ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {dataHora(e.ocorrido_em)}
                            </button>
                            {!vistos.has(e.id) && <span className="ml-2 bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Novo</span>}
                          </td>
                          <td className="px-3 py-3">
                            {e.origem === "vista" || e.origem === "realmate" ? <FonteFlags flags={[flag(e.origem)]} /> : ORIGEM_LABEL[e.origem]}
                          </td>
                          <td className="px-3 py-3">{etapa?.rotulo ?? e.job ?? "Geral"}</td>
                          <td className="px-3 py-3">
                            {TIPO_LABEL[e.tipo]}
                            {e.ocorrencias > 1 && <span className="text-neutral-500"> · {num(e.ocorrencias)}x</span>}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${st === "aberto" ? STATUS_ETAPA.error.cor : st === "resolvido" ? STATUS_ETAPA.done.cor : STATUS_ETAPA.pending.cor}`}>
                              {st === "aberto" ? "Em aberto" : st === "resolvido" ? `Resolvido em ${dataHora(e.resolvido_em!)}` : "Pontual"}
                            </span>
                          </td>
                        </tr>
                        {aberto && (
                          <tr className="border-b border-line bg-neutral-50">
                            <td colSpan={5} className="px-4 py-4">
                              <h3 className="font-title text-base font-semibold text-forest-900">
                                {TIPO_LABEL[e.tipo]} · {etapa?.rotulo ?? e.job ?? "Geral"}
                              </h3>
                              <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                                {[
                                  ["Integração", ORIGEM_LABEL[e.origem]],
                                  ["Aconteceu em", dataHora(e.ocorrido_em)],
                                  ["Última atualização", dataHora(e.atualizado_em)],
                                  ["Vezes", num(e.ocorrencias)],
                                  ["Situação", st === "aberto" ? "Em aberto" : st === "resolvido" ? `Resolvido em ${dataHora(e.resolvido_em!)}` : "Pontual (não se repete sozinho)"],
                                ].map(([rotulo, valor]) => (
                                  <div key={rotulo}>
                                    <dt className="text-xs uppercase tracking-wider text-neutral-500">{rotulo}</dt>
                                    <dd className="text-neutral-800">{valor}</dd>
                                  </div>
                                ))}
                              </dl>
                              <div className="mt-3 text-sm font-medium text-neutral-800">O que fazer: {orientacao(e)}</div>
                              <div className="mt-3 text-xs uppercase tracking-wider text-neutral-500">Erro registrado</div>
                              <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-all border border-line bg-white p-3 text-xs text-neutral-700">{e.mensagem}</pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {errosVisiveis.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum erro registrado.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <h2 className="font-title mt-10 text-lg font-semibold text-forest-900">Etapas da sincronização</h2>
            <p className="mt-1 text-sm text-neutral-600">Situação da rodada mais recente (agendada para 06h, 12h e 18h).</p>
            <div className="mt-3 overflow-x-auto border border-line-strong bg-white">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line-strong bg-neutral-50 text-xs uppercase tracking-wider text-neutral-500">
                    <th className="px-4 py-2 font-medium">Etapa</th>
                    <th className="px-3 py-2 font-medium">Situação</th>
                    <th className="px-3 py-2 font-medium">Última execução</th>
                    <th className="px-3 py-2 text-right font-medium">Registros lidos</th>
                  </tr>
                </thead>
                <tbody>
                  {etapas
                    .filter((e) => fonte === "todas" || e.job.includes("realmate") === (fonte === "realmate"))
                    .map((e) => {
                      const st = e.status === "done" && e.erro ? { label: "Com falhas", cor: "bg-amber-50 text-amber-700 ring-amber-600/20" } : STATUS_ETAPA[e.status] ?? STATUS_ETAPA.pending;
                      return (
                        <tr key={e.job} className="border-b border-line last:border-0">
                          <td className="px-4 py-2.5">
                            {e.rotulo.replace(/ \((Vista|RealMate)\)$/, "")} <FonteFlags flags={[e.job.includes("realmate") ? "realmente" : "vista"]} />
                          </td>
                          <td className="px-3 py-2.5">
                            <span title={e.erro ?? undefined} className={`inline-flex px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${st.cor}`}>{st.label}</span>
                          </td>
                          <td className="px-3 py-2.5 text-neutral-600">{dataHora(e.atualizado_em)}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{num(e.sincronizados ?? 0)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
