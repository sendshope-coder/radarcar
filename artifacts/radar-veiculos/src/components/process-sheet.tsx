import { useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerClose } from "@/components/ui/drawer";
import { useGetProcesso, getGetProcessoQueryKey } from "@workspace/api-client-react";
import { X, Scale, Gavel, Calendar, ExternalLink, Copy, Check } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatDate(raw: string | null | undefined, pattern = "dd 'de' MMMM 'de' yyyy"): string {
  if (!raw) return "Data indisponível";
  try {
    const normalized = /^\d{14}$/.test(raw)
      ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      : raw.split("T")[0];
    const parsed = parseISO(normalized);
    return isValid(parsed) ? format(parsed, pattern, { locale: ptBR }) : "Data indisponível";
  } catch {
    return "Data indisponível";
  }
}

// CNJ unified number: NNNNNNN-DD.AAAA.J.TT.OOOO (20 digits)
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
  if (!meta) {
    return {
      url: `https://www.cnj.jus.br/pje/`,
      label: "CNJ PJe",
      system: "Portal CNJ",
    };
  }
  return { url: meta.url(raw, fmt), label: meta.label, system: meta.system };
}

interface ProcessSheetProps {
  processoId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProcessSheet({ processoId, open, onOpenChange }: ProcessSheetProps) {
  const [copied, setCopied] = useState(false);

  const { data: processo, isLoading } = useGetProcesso(processoId ?? 0, {
    query: {
      enabled: !!processoId && open,
      queryKey: getGetProcessoQueryKey(processoId ?? 0),
    },
  });

  function copyNumber() {
    if (!processo) return;
    navigator.clipboard.writeText(formatCNJ(processo.numero)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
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
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => window.open(court.url, "_blank", "noopener,noreferrer")}
                    className="flex items-center justify-between w-full gap-4 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 active:bg-primary/30 px-5 py-4 transition-colors group cursor-pointer"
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
                  </button>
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
