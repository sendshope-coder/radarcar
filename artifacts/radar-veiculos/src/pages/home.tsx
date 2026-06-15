import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useListProcessos, useGetProcessosStats, getListProcessosQueryKey, getGetProcessosStatsQueryKey, useTriggerSync } from "@workspace/api-client-react";
import type { ListProcessosUf, Processo } from "@workspace/api-client-react/src/generated/api.schemas";
import { ProcessCard } from "@/components/process-card";
import { ProcessSheet } from "@/components/process-sheet";
import { RadarEmpty } from "@/components/radar-empty";
import { Activity, RefreshCcw, Search, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

const UFS: { label: string; value: ListProcessosUf | "" }[] = [
  { label: "Todos", value: "" },
  { label: "SC", value: "SC" },
  { label: "PR", value: "PR" },
  { label: "SP", value: "SP" },
  { label: "RS", value: "RS" },
];

function matchesSearch(p: Processo, term: string): boolean {
  if (!term) return true;
  const t = term.toLowerCase();
  return (
    p.numero.includes(t) ||
    (p.assunto?.toLowerCase().includes(t) ?? false) ||
    (p.financeira?.toLowerCase().includes(t) ?? false) ||
    (p.classe?.toLowerCase().includes(t) ?? false) ||
    (p.tribunal?.toLowerCase().includes(t) ?? false)
  );
}

// Extract year from raw dataAjuizamento string (compact 14-digit or ISO)
function extractYear(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  const year = parseInt(digits.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

function isValidYear(year: number | null): boolean {
  return year !== null && year >= 1990 && year <= 2030;
}

export default function Home() {
  const [selectedUf, setSelectedUf] = useState<ListProcessosUf | "">("");
  const [selectedProcessoId, setSelectedProcessoId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stats } = useGetProcessosStats({
    query: { refetchInterval: 60000, queryKey: getGetProcessosStatsQueryKey() }
  });

  const params = selectedUf ? { uf: selectedUf } : {};
  const { data: listData, isLoading } = useListProcessos(params, {
    query: { refetchInterval: 60000, queryKey: getListProcessosQueryKey(params) }
  });

  const filtered = useMemo(() => {
    if (!listData?.processos) return [];

    const matched = listData.processos.filter((p) => matchesSearch(p, searchTerm));

    // Sort: valid recent dates first (desc), invalid/future dates at the bottom
    return [...matched].sort((a, b) => {
      const yearA = extractYear(a.dataAjuizamento);
      const yearB = extractYear(b.dataAjuizamento);
      const validA = isValidYear(yearA);
      const validB = isValidYear(yearB);
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;
      // Both valid or both invalid — sort by raw string desc (lexicographic works for compact YYYY... format)
      return (b.dataAjuizamento ?? "").localeCompare(a.dataAjuizamento ?? "");
    });
  }, [listData?.processos, searchTerm]);

  const syncMutation = useTriggerSync({
    mutation: {
      onSuccess: (data) => {
        toast({ title: "Sincronização concluída", description: data.message });
        queryClient.invalidateQueries({ queryKey: getGetProcessosStatsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListProcessosQueryKey() });
      },
      onError: () => {
        toast({ title: "Erro", description: "Falha ao disparar sincronização.", variant: "destructive" });
      }
    }
  });

  const isSyncing = syncMutation.isPending || (stats?.sincronizacaoEmAndamento ?? false);

  return (
    <div className="flex flex-col h-full bg-background relative">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-20 bg-background/90 backdrop-blur-md border-b border-border w-full max-w-[430px] mx-auto">
        {/* Title row */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <Activity className="text-primary h-5 w-5" />
            <h1 className="font-mono font-bold tracking-tighter text-foreground text-lg">
              RADAR<span className="text-primary">.VEIC</span>
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => syncMutation.mutate()}
              disabled={isSyncing}
              className="text-muted-foreground hover:text-primary transition-colors disabled:opacity-40"
              title="Sincronizar agora"
            >
              <RefreshCcw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
            </button>
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider leading-none">Total</span>
              <div className="font-mono text-2xl font-bold text-primary leading-none tabular-nums relative overflow-hidden h-6 min-w-[60px] text-right">
                <AnimatePresence mode="popLayout">
                  <motion.span
                    key={stats?.total ?? 0}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -20, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="absolute right-0"
                  >
                    {(stats?.total ?? 0).toLocaleString("pt-BR")}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* UF filter pills */}
        <div className="px-4 pb-2 overflow-x-auto no-scrollbar">
          <div className="flex gap-2">
            {UFS.map((uf) => (
              <button
                key={uf.label}
                onClick={() => setSelectedUf(uf.value)}
                className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-wider transition-all ${
                  selectedUf === uf.value
                    ? "bg-primary text-primary-foreground shadow-[0_0_10px_rgba(0,255,100,0.3)]"
                    : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                }`}
              >
                {uf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search bar */}
        <div className="px-4 pb-3">
          <div className="flex items-center gap-2 bg-secondary/60 border border-border rounded-lg px-3 py-2">
            <Search size={14} className="text-muted-foreground shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por número, assunto, financeira..."
              className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 outline-none w-full font-mono"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm("")} className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main scroll area — pt accounts for taller header */}
      <main className="flex-1 overflow-y-auto pt-[164px] pb-6 px-4">
        {isLoading ? (
          <RadarEmpty loading={true} />
        ) : filtered.length > 0 ? (
          <div className="flex flex-col gap-3">
            {searchTerm && (
              <p className="text-xs text-muted-foreground font-mono px-1">
                {filtered.length} resultado{filtered.length !== 1 ? "s" : ""} para "{searchTerm}"
              </p>
            )}
            <AnimatePresence>
              {filtered.map((processo, index) => (
                <motion.div
                  key={processo.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(index * 0.04, 0.4) }}
                >
                  <ProcessCard processo={processo} onClick={setSelectedProcessoId} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center pt-16 gap-3">
            {searchTerm ? (
              <>
                <Search size={32} className="text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground text-center">
                  Nenhum resultado para<br />
                  <span className="text-foreground font-mono">"{searchTerm}"</span>
                </p>
                <button
                  onClick={() => setSearchTerm("")}
                  className="text-xs text-primary underline underline-offset-2"
                >
                  Limpar busca
                </button>
              </>
            ) : (
              <RadarEmpty loading={false} />
            )}
          </div>
        )}
      </main>

      <ProcessSheet
        processoId={selectedProcessoId}
        open={selectedProcessoId !== null}
        onOpenChange={(open) => !open && setSelectedProcessoId(null)}
      />
    </div>
  );
}
