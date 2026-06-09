import { db, processosTable, syncLogTable } from "@workspace/db";
import { logger } from "./logger";

const DATAJUD_API_KEY =
  "APIKey cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

const ENDPOINTS: Record<string, string> = {
  SC: "https://api-publica.datajud.cnj.jus.br/api_publica_tjsc/_search",
  PR: "https://api-publica.datajud.cnj.jus.br/api_publica_tjpr/_search",
  SP: "https://api-publica.datajud.cnj.jus.br/api_publica_tjsp/_search",
  RS: "https://api-publica.datajud.cnj.jus.br/api_publica_tjrs/_search",
};

const PAYLOAD = {
  size: 50,
  query: {
    bool: {
      must: [
        { range: { dataAjuizamento: { gte: "now-30d/d" } } },
        { match_phrase: { "classe.nome": "Busca e Apreensão" } },
      ],
    },
  },
  sort: [{ dataAjuizamento: { order: "desc" } }],
};

interface DataJudHit {
  _source: {
    numeroProcesso?: string;
    dataAjuizamento?: string;
    // "tribunal" is a plain string code like "TJSC" in the real API
    tribunal?: string;
    classeProcessual?: { nome?: string };
    classe?: { nome?: string };
    assuntos?: Array<{ nome?: string }>;
    // orgaoJulgador.nome is the specific court section name
    orgaoJulgador?: { nome?: string; codigo?: number | string; codigoMunicipioIBGE?: number };
    // NOTE: "envolvidos" and "partes" are NOT returned by the DataJud public API
  };
}

export let syncInProgress = false;
export let lastSyncTime: string | null = null;

export async function syncUF(uf: string): Promise<number> {
  const endpoint = ENDPOINTS[uf];
  if (!endpoint) throw new Error(`Unknown UF: ${uf}`);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: DATAJUD_API_KEY,
    },
    body: JSON.stringify(PAYLOAD),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`DataJud responded ${response.status} for ${uf}`);
  }

  const data = (await response.json()) as { hits?: { hits?: DataJudHit[] } };
  const hits = data?.hits?.hits ?? [];

  let novos = 0;

  for (const hit of hits) {
    const src = hit._source;
    const numero = src.numeroProcesso;
    if (!numero) continue;

    // The DataJud public API does not expose participant names (envolvidos/partes)
    const poloAtivo: string | null = null;
    const poloPassivo: string | null = null;

    const assunto = src.assuntos?.[0]?.nome ?? null;

    // orgaoJulgador.nome = specific court section; tribunal = plain string code ("TJSC")
    const orgao = src.orgaoJulgador?.nome ?? null;
    const tribunalCode = src.tribunal ?? null;
    const tribunal = orgao
      ? tribunalCode ? `${tribunalCode} — ${orgao}` : orgao
      : tribunalCode;

    const classe = src.classe?.nome ?? src.classeProcessual?.nome ?? null;

    try {
      const inserted = await db
        .insert(processosTable)
        .values({
          numero,
          uf,
          dataAjuizamento: src.dataAjuizamento ?? null,
          poloAtivo,
          poloPassivo,
          assunto,
          tribunal,
          classe,
        })
        // Update existing records so stale null values get corrected
        .onConflictDoUpdate({
          target: processosTable.numero,
          set: {
            poloAtivo,
            poloPassivo,
            assunto,
            tribunal,
            classe,
            dataAjuizamento: src.dataAjuizamento ?? null,
          },
        })
        .returning({ id: processosTable.id });

      if (inserted.length > 0) novos++;
    } catch (err) {
      logger.warn({ err, numero }, "Failed to insert/update processo");
    }
  }

  await db.insert(syncLogTable).values({
    uf,
    novosProcessos: novos,
    status: "ok",
  });

  logger.info({ uf, novos }, "DataJud sync completed for UF");
  return novos;
}

export async function syncAll(): Promise<number> {
  if (syncInProgress) {
    logger.info("Sync already in progress, skipping");
    return 0;
  }

  syncInProgress = true;
  let totalNovos = 0;

  try {
    const ufs = Object.keys(ENDPOINTS);
    for (const uf of ufs) {
      try {
        const novos = await syncUF(uf);
        totalNovos += novos;
      } catch (err) {
        logger.error({ err, uf }, "Error syncing UF");
        await db.insert(syncLogTable).values({
          uf,
          novosProcessos: 0,
          status: "error",
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    lastSyncTime = new Date().toISOString();
    logger.info({ totalNovos }, "Full DataJud sync completed");
  } finally {
    syncInProgress = false;
  }

  return totalNovos;
}
