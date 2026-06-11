import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useListProcessos, useGetProcessosStats, getListProcessosQueryKey, getGetProcessosStatsQueryKey, useTriggerSync } from "@workspace/api-client-react";
import type { ListProcessosUf } from "@workspace/api-client-react/src/generated/api.schemas";
import { ProcessCard } from "@/components/process-card";
import { ProcessSheet } from "@/components/process-sheet";
import { RadarEmpty } from "@/components/radar-empty";
import { Activity, RefreshCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

const UFS: { label: string; value: ListProcessosUf | "" }[] = [
  { label: "Todos", value: "" },
  { label: "SC", value: "SC" },
  { label: "PR", value: "PR" },
  { label: "SP", value: "SP" },
  { label: "RS", value: "RS" },
];

export default function Home() {
  const [selectedUf, setSelectedUf] = useState<ListProcessosUf | "">("");
  const [selectedProcessoId, setSelectedProcessoId] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch stats for total counter
  const { data: stats } = useGetProcessosStats({
    query: {
      refetchInterval: 60000,
      queryKey: getGetProcessosStatsQueryKey()
    }
  });

  // Fetch processes list
  const params = selectedUf ? { uf: selectedUf } : {};
  const { data: listData, isLoading } = useListProcessos(params, {
    query: {
      refetchInterval: 60000,
      queryKey: getListProcessosQueryKey(params)
    }
  });

  const syncMutation = useTriggerSync({
    mutation: {
      onSuccess: (data) => {
        toast({
          title: "Sincronização iniciada",
          description: data.message,
        });
        queryClient.invalidateQueries({ queryKey: getGetProcessosStatsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListProcessosQueryKey() });
      },
      onError: () => {
        toast({
          title: "Erro",
          description: "Falha ao disparar sincronização.",
          variant: "destructive"
        });
      }
    }
  });

  return (
    <div className="flex flex-col h-full bg-background relative">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-20 bg-background/90 backdrop-blur-md border-b border-border w-full max-w-[430px] mx-auto">
        <div className="flex items-center justify-between p-4 pb-2">
          <div className="flex items-center gap-2">
            <Activity className="text-primary h-5 w-5" />
            <h1 className="font-mono font-bold tracking-tighter text-foreground text-lg">
              RADAR<span className="text-primary">.VEIC</span>
            </h1>
          </div>
          
          <div className="flex items-center gap-4">
            <button 
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending || stats?.sincronizacaoEmAndamento}
              className="text-muted-foreground hover:text-primary transition-colors disabled:opacity-50"
              title="Sincronizar"
            >
              <RefreshCcw className={`w-4 h-4 ${syncMutation.isPending || stats?.sincronizacaoEmAndamento ? 'animate-spin' : ''}`} />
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
                    {(stats?.total ?? 0).toLocaleString('pt-BR')}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="px-4 pb-3 overflow-x-auto no-scrollbar">
          <div className="flex gap-2">
            {UFS.map(uf => (
              <button
                key={uf.label}
                onClick={() => setSelectedUf(uf.value)}
                className={`
                  whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-wider transition-all
                  ${selectedUf === uf.value 
                    ? 'bg-primary text-primary-foreground shadow-[0_0_10px_rgba(0,255,100,0.3)]' 
                    : 'bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80'}
                `}
              >
                {uf.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content Scroll Area */}
      <main className="flex-1 overflow-y-auto pt-[104px] pb-6 px-4">
        {isLoading ? (
          <RadarEmpty loading={true} />
        ) : listData?.processos && listData.processos.length > 0 ? (
          <div className="flex flex-col gap-3">
            <AnimatePresence>
              {listData.processos.map((processo, index) => (
                <motion.div
                  key={processo.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(index * 0.04, 0.4) }}
                >
                  <ProcessCard 
                    processo={processo} 
                    onClick={setSelectedProcessoId} 
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <RadarEmpty loading={false} />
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
