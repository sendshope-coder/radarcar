import { format, parseISO, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { Processo } from "@workspace/api-client-react/src/generated/api.schemas";

interface ProcessCardProps {
  processo: Processo;
  onClick: (id: number) => void;
}

function formatDate(raw: string | null | undefined): string {
  if (!raw) return "Data indisponível";
  try {
    const normalized = /^\d{14}$/.test(raw)
      ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      : raw.split("T")[0];
    const parsed = parseISO(normalized);
    const year = parsed.getFullYear();
    if (!isValid(parsed) || year < 1990 || year > 2030) return "Data inválida";
    return format(parsed, "dd MMM yyyy", { locale: ptBR });
  } catch {
    return "Data indisponível";
  }
}

export function ProcessCard({ processo, onClick }: ProcessCardProps) {
  const dateStr = formatDate(processo.dataAjuizamento);
  const isHeavy = !!processo.financeira;

  return (
    <button
      onClick={() => onClick(processo.id)}
      className={`w-full text-left rounded-xl p-4 transition-colors flex flex-col gap-3 group relative overflow-hidden border ${
        isHeavy
          ? "bg-amber-950/20 border-amber-500/25 hover:bg-amber-950/30"
          : "bg-card border-border hover:bg-accent"
      }`}
    >
      <div className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity ${isHeavy ? "bg-amber-400/5" : "bg-primary/5"}`} />

      <div className="flex justify-between items-start w-full relative z-10">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{dateStr}</span>
          <span className="font-mono text-sm font-semibold text-foreground tracking-tight">{processo.numero}</span>
        </div>
        <div className="bg-secondary px-2 py-1 rounded text-xs font-bold text-foreground border border-border shrink-0">
          {processo.uf}
        </div>
      </div>

      <div className="relative z-10 flex items-center flex-wrap gap-2">
        <div className="bg-primary/10 text-primary border border-primary/20 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider">
          Busca e Apreensão
        </div>

        {isHeavy && (
          <div className="bg-amber-500/15 text-amber-400 border border-amber-500/25 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider">
            Pesado — {processo.financeira}
          </div>
        )}
      </div>
    </button>
  );
}
