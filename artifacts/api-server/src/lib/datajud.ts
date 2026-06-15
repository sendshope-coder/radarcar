import { db, processosTable, syncLogTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { logger } from "./logger";

const DATAJUD_API_KEY =
  "APIKey cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

const ENDPOINTS: Record<string, string> = {
  SC: "https://api-publica.datajud.cnj.jus.br/api_publica_tjsc/_search",
  PR: "https://api-publica.datajud.cnj.jus.br/api_publica_tjpr/_search",
  SP: "https://api-publica.datajud.cnj.jus.br/api_publica_tjsp/_search",
  RS: "https://api-publica.datajud.cnj.jus.br/api_publica_tjrs/_search",
};

// Target financeiras for heavy vehicles — searched via partes.nome in DataJud
export const FINANCEIRAS = [
  { nome: "Scania",        termos: ["BANCO SCANIA", "SCANIA S.A.", "SCANIA"] },
  { nome: "Mercedes-Benz", termos: ["BANCO MERCEDES-BENZ", "MERCEDES-BENZ DO BRASIL"] },
  { nome: "Volvo",         termos: ["BANCO VOLVO", "VOLVO ADMINISTRADORA", "VOLVO DO BRASIL"] },
  { nome: "Volkswagen",    termos: ["BANCO VOLKSWAGEN", "VW BANK"] },
  { nome: "Iveco/CNH",     termos: ["BANCO CNH INDUSTRIAL", "CNH INDUSTRIAL CAPITAL", "IVECO"] },
  { nome: "Daycoval",      termos: ["BANCO DAYCOVAL", "DAYCOVAL"] },
  { nome: "Santander",     termos: ["SANTANDER FINANCIAMENTOS", "AYMORÉ CRÉDITO"] },
  { nome: "Bradesco",      termos: ["BANCO BRADESCO FINANCIAMENTOS", "BRADESCO FINANCIAMENTOS"] },
  { nome: "Safra",         termos: ["BANCO SAFRA"] },
  { nome: "Itaú",          termos: ["BANCO ITAUCARD", "ITAUCARD", "ITAÚ UNIBANCO"] },
];

// Classes judiciais relevantes para veículos pesados: busca/apreensão, fiduciária,
// bloqueio Renajud, restrição de circulação e alienação fiduciária
const classeFilter = {
  bool: {
    should: [
      { match_phrase: { "classe.nome": "Busca e Apreensão" } },
      { match_phrase: { "classe.nome": "Busca e Apreensão em Alienação Fiduciária" } },
      { match_phrase: { "classe.nome": "Alienação Fiduciária" } },
      { match_phrase: { "classe.nome": "Restrição de Circulação" } },
      { match_phrase: { "classe.nome": "Bloqueio" } },
      { match_phrase: { "classe.nome": "Ação de Depósito" } },
    ],
    minimum_should_match: 1,
  },
};

// Assuntos relevantes: fiduciária, Renajud, veículos, bloqueio judicial
const assuntoFilter = {
  bool: {
    should: [
      { match_phrase: { "assuntos.nome": "Alienação Fiduciária" } },
      { match_phrase: { "assuntos.nome": "Busca e Apreensão" } },
      { match_phrase: { "assuntos.nome": "Renajud" } },
      { match_phrase: { "assuntos.nome": "Veículos" } },
      { match_phrase: { "assuntos.nome": "Restrição Judicial" } },
      { match_phrase: { "assuntos.nome": "Contratos Bancários" } },
      { match_phrase: { "assuntos.nome": "Espécies de Títulos de Crédito" } },
    ],
    minimum_should_match: 1,
  },
};

// General payload — últimos 60 dias, classes relevantes OU assuntos relevantes
// size 100 por UF para maximizar cobertura
const MAIN_PAYLOAD = {
  size: 100,
  query: {
    bool: {
      must: [
        { range: { dataAjuizamento: { gte: "now-60d/d" } } },
      ],
      should: [
        classeFilter,
        assuntoFilter,
      ],
      minimum_should_match: 1,
    },
  },
  sort: [{ dataAjuizamento: { order: "desc" } }],
};

// Per-financeira payload — identifies processes involving specific lenders via partes.nome
function buildFinanceiraPayload(financeira: (typeof FINANCEIRAS)[number]) {
  return {
    size: 100,
    _source: ["numeroProcesso"],
    query: {
      bool: {
        must: [
          { range: { dataAjuizamento: { gte: "now-30d/d" } } },
          classeFilter,
          {
            bool: {
              should: financeira.termos.map((t) => ({
                match_phrase: { "partes.nome": t },
              })),
              minimum_should_match: 1,
            },
          },
        ],
      },
    },
  };
}

interface DataJudHit {
  _source: {
    numeroProcesso?: string;
    dataAjuizamento?: string;
    tribunal?: string;
    classeProcessual?: { nome?: string };
    classe?: { nome?: string };
    assuntos?: Array<{ nome?: string }>;
    orgaoJulgador?: { nome?: string; codigo?: number | string; codigoMunicipioIBGE?: number };
  };
}

async function datajudPost(endpoint: string, payload: object, timeoutMs = 30_000): Promise<DataJudHit[]> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: DATAJUD_API_KEY,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) throw new Error(`DataJud ${response.status}`);

  const data = (await response.json()) as { hits?: { hits?: DataJudHit[] } };
  return data?.hits?.hits ?? [];
}

export let syncInProgress = false;

export async function syncUF(uf: string): Promise<number> {
  const endpoint = ENDPOINTS[uf];
  if (!endpoint) throw new Error(`Unknown UF: ${uf}`);

  const hits = await datajudPost(endpoint, MAIN_PAYLOAD);
  let novos = 0;

  for (const hit of hits) {
    const src = hit._source;
    const numero = src.numeroProcesso;
    if (!numero) continue;

    const assunto = src.assuntos?.[0]?.nome ?? null;
    const orgao = src.orgaoJulgador?.nome ?? null;
    const tribunalCode = src.tribunal ?? null;
    const tribunal = orgao
      ? tribunalCode ? `${tribunalCode} — ${orgao}` : orgao
      : tribunalCode;
    const classe = src.classe?.nome ?? src.classeProcessual?.nome ?? null;

    try {
      const inserted = await db
        .insert(processosTable)
        .values({ numero, uf, dataAjuizamento: src.dataAjuizamento ?? null, assunto, tribunal, classe })
        .onConflictDoUpdate({
          target: processosTable.numero,
          set: { assunto, tribunal, classe, dataAjuizamento: src.dataAjuizamento ?? null },
          // Note: financeira is intentionally NOT overwritten here — set by syncFinanceiras()
        })
        .returning({ id: processosTable.id });

      if (inserted.length > 0) novos++;
    } catch (err) {
      logger.warn({ err, numero }, "Failed to insert processo");
    }
  }

  await db.insert(syncLogTable).values({ uf, novosProcessos: novos, status: "ok" });
  logger.info({ uf, novos }, "General sync completed for UF");
  return novos;
}

// Tag processes by financeira using targeted partes.nome queries
// Runs all financeiras for a UF in parallel with a short timeout
async function syncFinanceirasUF(uf: string): Promise<void> {
  const endpoint = ENDPOINTS[uf];
  if (!endpoint) return;

  await Promise.allSettled(
    FINANCEIRAS.map(async (financeira) => {
      try {
        // Short 12s timeout — financeira queries are best-effort
        const hits = await datajudPost(endpoint, buildFinanceiraPayload(financeira), 12_000);
        if (!hits.length) return;

        const numeros = hits
          .map((h) => h._source?.numeroProcesso)
          .filter((n): n is string => !!n);

        if (!numeros.length) return;

        await db
          .update(processosTable)
          .set({ financeira: financeira.nome })
          .where(inArray(processosTable.numero, numeros));

        logger.info({ uf, financeira: financeira.nome, tagged: numeros.length }, "Tagged financeira");
      } catch (err) {
        // Non-fatal — log at debug level to reduce noise for expected timeouts
        logger.debug({ uf, financeira: financeira.nome }, "Financeira tag query skipped (timeout/no data)");
      }
    })
  );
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

    // General sync — fetch all Busca e Apreensão / Alienação Fiduciária processes
    for (const uf of ufs) {
      try {
        totalNovos += await syncUF(uf);
      } catch (err) {
        logger.error({ err, uf }, "Error in general sync for UF");
        await db.insert(syncLogTable).values({
          uf, novosProcessos: 0, status: "error",
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // NOTE: Financeira tagging via DataJud public API is not possible.
    // The public API (api-publica.datajud.cnj.jus.br) does NOT index partes.nome
    // or any participant data — confirmed by direct testing.
    // The FINANCEIRAS list and syncFinanceirasUF() are preserved for future use
    // with an authenticated DataJud source or court-specific enrichment.
    logger.info({ totalNovos }, "Full sync completed");
  } finally {
    syncInProgress = false;
  }

  return totalNovos;
}

// Exported for future use — tags processes by querying partes.nome per financeira.
// Currently no-op on the DataJud public API (partes is not indexed).
export { syncFinanceirasUF };
