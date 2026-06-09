import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerClose } from "@/components/ui/drawer";
import { useGetProcesso, getGetProcessoQueryKey } from "@workspace/api-client-react";
import { X, Building2, User, Scale, Gavel, Calendar } from "lucide-react";
import { format, parseISO, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatDate(raw: string | null | undefined, pattern = "dd 'de' MMMM 'de' yyyy"): string {
  if (!raw) return "Data indisponível";
  try {
    // DataJud compact format: "20260430234522" → "2026-04-30"
    const normalized = /^\d{14}$/.test(raw)
      ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
      : raw.split("T")[0];
    const parsed = parseISO(normalized);
    return isValid(parsed) ? format(parsed, pattern, { locale: ptBR }) : "Data indisponível";
  } catch {
    return "Data indisponível";
  }
}

interface ProcessSheetProps {
  processoId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProcessSheet({ processoId, open, onOpenChange }: ProcessSheetProps) {
  const { data: processo, isLoading } = useGetProcesso(processoId ?? 0, {
    query: {
      enabled: !!processoId && open,
      queryKey: getGetProcessoQueryKey(processoId ?? 0)
    }
  });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="bg-card border-border h-[90vh]">
        <DrawerHeader className="border-b border-border pb-4 relative text-left">
          <DrawerTitle className="text-sm font-mono text-muted-foreground uppercase tracking-wider">
            Detalhes do Processo
          </DrawerTitle>
          {processo && (
            <div className="text-lg font-mono font-bold text-foreground mt-1">
              {processo.numero}
            </div>
          )}
          <DrawerClose className="absolute right-4 top-4 p-2 text-muted-foreground hover:text-foreground transition-colors rounded-full bg-secondary">
            <X size={16} />
          </DrawerClose>
        </DrawerHeader>

        <div className="p-4 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="h-4 w-24 bg-secondary rounded" />
                  <div className="h-10 w-full bg-secondary rounded" />
                </div>
              ))}
            </div>
          ) : processo ? (
            <div className="space-y-6">
              
              <div className="flex items-center gap-3 bg-secondary/50 p-4 rounded-xl border border-border">
                <div className="p-2 bg-primary/10 rounded-lg text-primary">
                  <Building2 size={20} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Polo Ativo (Credor)</span>
                  <span className="text-sm font-medium">{processo.poloAtivo || "Não informado"}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-secondary/50 p-4 rounded-xl border border-border">
                <div className="p-2 bg-destructive/10 rounded-lg text-destructive">
                  <User size={20} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Polo Passivo (Devedor)</span>
                  <span className="text-sm font-medium">{processo.poloPassivo || "Não informado"}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1 p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Scale size={14} />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Assunto</span>
                  </div>
                  <span className="text-sm font-medium leading-tight">{processo.assunto || "Não informado"}</span>
                </div>

                <div className="flex flex-col gap-1 p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Gavel size={14} />
                    <span className="text-[10px] uppercase font-bold tracking-wider">Tribunal</span>
                  </div>
                  <span className="text-sm font-medium leading-tight">{processo.tribunal || "Não informado"}</span>
                  <span className="text-xs text-primary font-bold">{processo.uf}</span>
                </div>
              </div>

              {processo.dataAjuizamento && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Calendar size={14} />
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
