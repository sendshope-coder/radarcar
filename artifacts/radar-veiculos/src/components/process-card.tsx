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
    let normalized = raw;
    // DataJud compact format: "20260430234522" → "2026-04-30T23:45:22"
    if (/^\d{14}$/.test(raw)) {
      normalized = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    } else {
      normalized = raw.split("T")[0];
    }
    const parsed = parseISO(normalized);
    return isValid(parsed)
      ? format(parsed, "dd MMM yyyy", { locale: ptBR })
      : "Data indisponível";
  } catch {
    return "Data indisponível";
  }
}

export function ProcessCard({ processo, onClick }: ProcessCardProps) {
  const dateStr = formatDate(processo.dataAjuizamento);

  return (
    <button
      onClick={() => onClick(processo.id)}
      className="w-full text-left bg-card hover:bg-accent border border-border rounded-xl p-4 transition-colors flex flex-col gap-3 group relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity" />
      
      <div className="flex justify-between items-start w-full relative z-10">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{dateStr}</span>
          <span className="font-mono text-sm font-semibold text-foreground tracking-tight">{processo.numero}</span>
        </div>
        <div className="bg-secondary px-2 py-1 rounded text-xs font-bold text-foreground border border-border">
          {processo.uf}
        </div>
      </div>

      <div className="relative z-10 flex items-center">
        <div className="bg-primary/10 text-primary border border-primary/20 px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider">
          Busca e Apreensão
        </div>
      </div>
    </button>
  );
}
