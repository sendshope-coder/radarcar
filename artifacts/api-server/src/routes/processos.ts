import { Router } from "express";
import { db, processosTable, syncLogTable } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import { syncAll, syncInProgress, lastSyncTime } from "../lib/datajud";
import {
  ListProcessosQueryParams,
  GetProcessoParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/processos", async (req, res) => {
  try {
    const parsed = ListProcessosQueryParams.safeParse(req.query);
    const uf = parsed.success ? parsed.data.uf : undefined;
    const page = parsed.success ? (parsed.data.page ?? 1) : 1;
    const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
    const offset = (page - 1) * limit;

    const whereClause = uf ? eq(processosTable.uf, uf) : undefined;

    const [processos, totalResult] = await Promise.all([
      db
        .select()
        .from(processosTable)
        .where(whereClause)
        .orderBy(desc(processosTable.dataAjuizamento), desc(processosTable.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(processosTable)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return res.json({ processos, total, page, limit });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/processos/stats", async (_req, res) => {
  try {
    const [totalResult, byUF, lastSync] = await Promise.all([
      db.select({ count: count() }).from(processosTable),
      db
        .select({ uf: processosTable.uf, count: count() })
        .from(processosTable)
        .groupBy(processosTable.uf),
      db
        .select({ syncedAt: syncLogTable.syncedAt })
        .from(syncLogTable)
        .where(eq(syncLogTable.status, "ok"))
        .orderBy(desc(syncLogTable.syncedAt))
        .limit(1),
    ]);

    const total = totalResult[0]?.count ?? 0;
    const porUF: Record<string, number> = {};
    for (const row of byUF) {
      porUF[row.uf] = row.count;
    }

    return res.json({
      total,
      porUF,
      ultimaSincronizacao: lastSync[0]?.syncedAt?.toISOString() ?? null,
      sincronizacaoEmAndamento: syncInProgress,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/processos/sync", async (_req, res) => {
  try {
    const novosProcessos = await syncAll();
    return res.json({ message: "Sincronização concluída", novosProcessos });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Erro ao sincronizar" });
  }
});

router.get("/processos/:id", async (req, res) => {
  try {
    const parsed = GetProcessoParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const [processo] = await db
      .select()
      .from(processosTable)
      .where(eq(processosTable.id, parsed.data.id))
      .limit(1);

    if (!processo) {
      return res.status(404).json({ error: "Processo não encontrado" });
    }

    return res.json(processo);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
