import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const processosTable = pgTable("processos", {
  id: serial("id").primaryKey(),
  numero: text("numero").notNull().unique(),
  uf: text("uf").notNull(),
  dataAjuizamento: text("data_ajuizamento"),
  poloAtivo: text("polo_ativo"),
  poloPassivo: text("polo_passivo"),
  assunto: text("assunto"),
  tribunal: text("tribunal"),
  classe: text("classe"),
  financeira: text("financeira"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const syncLogTable = pgTable("sync_log", {
  id: serial("id").primaryKey(),
  uf: text("uf").notNull(),
  novosProcessos: integer("novos_processos").notNull().default(0),
  status: text("status").notNull().default("ok"),
  error: text("error"),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
});

export const insertProcessoSchema = createInsertSchema(processosTable).omit({ id: true, createdAt: true });
export type InsertProcesso = z.infer<typeof insertProcessoSchema>;
export type Processo = typeof processosTable.$inferSelect;
export type SyncLog = typeof syncLogTable.$inferSelect;
