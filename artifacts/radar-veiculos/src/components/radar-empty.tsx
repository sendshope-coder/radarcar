import { motion } from "framer-motion";

export function RadarEmpty({ loading = false }: { loading?: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-4 h-full">
      <div className="relative w-32 h-32 mb-8">
        <div className="absolute inset-0 border-2 border-primary/20 rounded-full" />
        <div className="absolute inset-4 border border-primary/30 rounded-full" />
        <div className="absolute inset-8 border border-primary/40 rounded-full" />
        <div className="absolute inset-[45%] bg-primary rounded-full shadow-[0_0_15px_rgba(0,255,100,0.8)]" />
        
        <motion.div 
          className="absolute top-1/2 left-1/2 w-1/2 h-[2px] bg-gradient-to-r from-primary to-transparent origin-left"
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
        />
        
        {/* Radar blips */}
        {!loading && (
          <>
            <motion.div 
              className="absolute w-2 h-2 bg-primary rounded-full top-8 left-8"
              animate={{ opacity: [0, 1, 0] }}
              transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
            />
            <motion.div 
              className="absolute w-1.5 h-1.5 bg-primary rounded-full bottom-10 right-6"
              animate={{ opacity: [0, 1, 0] }}
              transition={{ duration: 2, repeat: Infinity, delay: 1.2 }}
            />
          </>
        )}
      </div>

      <h3 className="text-lg font-mono font-bold text-foreground mb-2 text-center tracking-tight">
        {loading ? "ESCANEANDO TRIBUNAIS" : "NENHUM ALVO DETECTADO"}
      </h3>
      <p className="text-sm text-muted-foreground text-center max-w-[250px]">
        {loading 
          ? "Aguarde enquanto sincronizamos os dados do DataJud..." 
          : "Nenhum processo de busca e apreensão encontrado para os filtros atuais."}
      </p>
    </div>
  );
}
