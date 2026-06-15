import { useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerClose } from "@/components/ui/drawer";
import { useGetProcesso, useTagProcessoFinanceira, getGetProcessoQueryKey, getListProcessosQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { X, Scale, Gavel, Calendar, ExternalLink, Copy, Check, Truck, Tag, XCircle } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";

const FINANCEIRAS_OPCOES = [
  "Scania",
  "Mercedes-Benz",
  "Volvo",
  "Volkswagen",
  "Iveco/CNH",
  "Daycoval",
  "Santander",
  "Bradesco",
  "Safra",
  "Itaú",
];

function formatDate(raw: string | null | undefined, pattern = "dd 'de' MMMM 'de' yyyy"): string {
  if (!raw) return "Data indisponível";
  try {
    const normalized = /^\d{14}$/.test(raw)
      ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      : raw.split("T")[0];
    const parsed = parseISO(normalized);
    const year = parsed.getFullYear();
    if (!isValid(parsed) || year < 1990 || year > 2030) return "Data inválida";
    return format(parsed, pattern, { locale: ptBR });
  } catch {
    return "Data indisponível";
  }
}

function formatCNJ(numero: string): string {
  const n = numero.replace(/\D/g, "");
  if (n.length !== 20) return numero;
  return `${n.slice(0, 7)}-${n.slice(7, 9)}.${n.slice(9, 13)}.${n.slice(13, 14)}.${n.slice(14, 16)}.${n.slice(16, 20)}`;
}

const COURT_META: Record<string, { label: string; system: string; url: (raw: string, fmt: string) => string }> = {
  SC: {
    label: "eProc TJSC",
    system: "Tribunal de Justiça de Santa Catarina",
    url: (raw) =>
      `https://eproc.tjsc.jus.br/eproc/externo_controlador.php?acao=processo_seleciona_publica&num_processo=${raw}`,
  },
  RS: {
    label: "eProc TJRS",
    system: "Tribunal de Justiça do Rio Grande do Sul",
    url: (raw) =>
      `https://eproc.tjrs.jus.br/eproc/externo_controlador.php?acao=processo_seleciona_publica&num_processo=${raw}`,
  },
  SP: {
    label: "eSAJ TJSP",
    system: "Tribunal de Justiça de São Paulo",
    url: (_, fmt) =>
      `https://esaj.tjsp.jus.br/cpopg/show.do?processo.numero=${encodeURIComponent(fmt)}`,
  },
  PR: {
    label: "Projudi TJPR",
    system: "Tribunal de Justiça do Paraná",
    url: (_, fmt) =>
      `https://projudi.tjpr.jus.br/projudi/processo/buscaProcesso.do?_method=pesquisar&numeroProcesso=${encodeURIComponent(fmt)}`,
  },
};

function getCourtUrl(uf: string, numero: string): { url: string; label: string; system: string } {
  const raw = numero.replace(/\D/g, "");
  const fmt = formatCNJ(numero);
  const meta = COURT_META[uf];
  if (!meta) return { url: `https://www.cnj.jus.br/pje/`, label: "CNJ PJe", system: "Portal CNJ" };
  return { url: meta.url(raw, fmt), label: meta.label, system: meta.system };
}

interface ProcessSheetProps {
  processoId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProcessSheet({ processoId, open, onOpenChange }: ProcessSheetProps) {
  const [copied, setCopied] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: processo, isLoading } = useGetProcesso(processoId ?? 0, {
    query: {
      enabled: !!processoId && open,
      queryKey: getGetProcessoQueryKey(processoId ?? 0),
    },
  });

  const tagMutation = useTagProcessoFinanceira({
    mutation: {
      onSuccess: (updated) => {
        // Refresh this process in cache
        queryClient.setQueryData(getGetProcessoQueryKey(updated.id), updated);
        // Invalidate all list queries so cards update
        queryClient.invalidateQueries({ queryKey: getListProcessosQueryKey() });
        setPickerOpen(false);
      },
    },
  });

  function copyNumber() {
    if (!processo) return;
    navigator.clipboard.writeText(formatCNJ(processo.numero)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function selectFinanceira(nome: string) {
    if (!processo) return;
    tagMutation.mutate({ id: processo.id, data: { financeira: nome } });
  }

  function removeTag() {
    if (!processo) return;
    tagMutation.mutate({ id: processo.id, data: { financeira: null } });
  }

  const isTagging = tagMutation.isPending;

  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) setPickerOpen(false); onOpenChange(o); }}>
      <DrawerContent className="bg-card border-border h-[90vh]">
        <DrawerHeader className="border-b border-border pb-4 relative text-left">
          <DrawerTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider">
            Detalhes do Processo
          </DrawerTitle>
          {processo && (
            <button
              onClick={copyNumber}
              className="flex items-center gap-2 mt-1 pr-10 group text-left"
              title="Toque para copiar"
            >
              <span className="text-lg font-mono font-bold text-foreground group-active:text-primary transition-colors">
                {formatCNJ(processo.numero)}
              </span>
              <span className={`shrink-0 transition-all duration-200 ${copied ? "text-primary scale-110" : "text-muted-foreground/50 group-hover:text-muted-foreground"}`}>
                {copied ? <Check size={15} strokeWidth={2.5} /> : <Copy size={15} />}
              </span>
              {copied && (
                <span className="text-[10px] font-bold text-primary uppercase tracking-wider animate-in fade-in slide-in-from-bottom-1 duration-150">
                  Copiado!
                </span>
              )}
            </button>
          )}
          <DrawerClose className="absolute right-4 top-4 p-2 text-muted-foreground hover:text-foreground transition-colors rounded-full bg-secondary">
            <X size={16} />
          </DrawerClose>
        </DrawerHeader>

        <div className="p-4 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="h-4 w-24 bg-secondary rounded" />
                  <div className="h-10 w-full bg-secondary rounded" />
                </div>
              ))}
            </div>
          ) : processo ? (
            <div className="space-y-4">

              {/* Primary action — open in official court portal */}
              {(() => {
                const court = getCourtUrl(processo.uf, processo.numero);
                return (
                  <a
                    href={court.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onPointerDown={(e) => e.stopPropagation()}
                    className="flex items-center justify-between w-full gap-4 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 active:bg-primary/30 px-5 py-4 transition-colors group cursor-pointer no-underline"
                  >
                    <div className="flex flex-col gap-0.5 text-left">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-primary/70">
                        Consultar processo completo
                      </span>
                      <span className="text-base font-bold text-primary leading-tight">
                        {court.label}
                      </span>
                      <span className="text-xs text-muted-foreground leading-snug">
                        {court.system}
                      </span>
                    </div>
                    <div className="shrink-0 p-2.5 rounded-lg bg-primary/20 text-primary group-hover:bg-primary/30 transition-colors">
                      <ExternalLink size={20} strokeWidth={2.5} />
                    </div>
                  </a>
                );
              })()}

              {/* Assunto + Tribunal */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1 p-3 rounded-lg border border-border bg-secondary/30">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Scale size={13} />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Assunto</span>
                  </div>
                  <span className="text-sm font-medium leading-tight">
                    {processo.assunto || "Não informado"}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-lg border border-border bg-secondary/30">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Gavel size={13} />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Vara / Órgão</span>
                  </div>
                  <span className="text-sm font-medium leading-tight">
                    {processo.tribunal
                      ? processo.tribunal.includes("—")
                        ? processo.tribunal.split("—")[1].trim()
                        : processo.tribunal
                      : "Não informado"}
                  </span>
                  <span className="text-xs text-primary font-bold">{processo.uf}</span>
                </div>
              </div>

              {/* Financeira / Classe badges */}
              <div className="flex flex-wrap gap-2">
                {processo.financeira && (
                  <div className="inline-flex items-center bg-amber-500/15 text-amber-400 border border-amber-500/25 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider">
                    Pesado — {processo.financeira}
                  </div>
                )}
                {processo.classe && (
                  <div className="inline-flex items-center px-3 py-1.5 rounded-lg border border-border bg-secondary/30 text-xs font-semibold text-foreground">
                    {processo.classe}
                  </div>
                )}
              </div>

              {/* Date */}
              {processo.dataAjuizamento && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                  <Calendar size={13} />
                  <span>Ajuizado em {formatDate(processo.dataAjuizamento)}</span>
                </div>
              )}

              {/* ── Manual financeira tagging ── */}
              <div className="border-t border-border pt-4 mt-2">
                {processo.financeira ? (
                  // Already tagged — show remove button
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Tag size={13} className="text-amber-400" />
                      <span>Tag manual aplicada</span>
                    </div>
                    <button
                      onClick={removeTag}
                      disabled={isTagging}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-red-400 transition-colors disabled:opacity-40"
                    >
                      <XCircle size={14} />
                      Remover tag
                    </button>
                  </div>
                ) : (
                  // Not tagged — show tag button + picker
                  <>
                    <button
                      onClick={() => setPickerOpen((v) => !v)}
                      disabled={isTagging}
                      className={`flex items-center justify-between w-full gap-3 rounded-xl border px-4 py-3 transition-colors disabled:opacity-40 ${
                        pickerOpen
                          ? "border-amber-500/40 bg-amber-950/20 text-amber-300"
                          : "border-dashed border-border bg-secondary/20 hover:border-amber-500/30 hover:bg-amber-950/10 text-muted-foreground hover:text-amber-300"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Truck size={15} />
                        <span className="text-xs font-bold uppercase tracking-wider">
                          Marcar como Pesado
                        </span>
                      </div>
                      <span className="text-[10px] opacity-60">{pickerOpen ? "▲ fechar" : "▼ selecionar"}</span>
                    </button>

                    {pickerOpen && (
                      <div className="mt-3 grid grid-cols-2 gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
                        {FINANCEIRAS_OPCOES.map((nome) => (
                          <button
                            key={nome}
                            onClick={() => selectFinanceira(nome)}
                            disabled={isTagging}
                            className="flex items-center justify-center px-3 py-2.5 rounded-lg border border-amber-500/20 bg-amber-950/10 hover:bg-amber-950/30 hover:border-amber-500/40 text-amber-300/80 hover:text-amber-300 text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-40"
                          >
                            {isTagging ? "..." : nome}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

            </div>
          ) : (
            <div className="text-center py-10 text-muted-foreground">
              Erro ao carregar detalhes.
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
