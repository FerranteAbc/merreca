import type { SQLiteDatabase } from 'expo-sqlite';
import { CATEGORIAS_PADRAO, CONTAS_PADRAO, SERVICOS_PADRAO, type TipoTransacao } from '../constants/categorias';

export const NOME_BANCO = 'despesas.db';

// ---------- Tipos ----------

export type Categoria = {
  id: number;
  nome: string;
  icone: string;
  cor: string;
  tipo: TipoTransacao;
  ativa: number;
};

export type Conta = {
  id: number;
  nome: string;
  icone: string;
  cor: string;
  saldo_inicial_centavos: number;
  ativa: number;
  saldo_centavos: number; // calculado: inicial + rendas − despesas ± transferências
  tipo: 'conta' | 'cartao';
  limite_centavos: number;
  dia_fechamento: number;
  dia_vencimento: number;
  final_cartao: string | null; // só os 4 últimos dígitos
};

export type Transacao = {
  id: number;
  tipo: TipoTransacao;
  valor_centavos: number;
  categoria_id: number;
  conta_id: number;
  data: string; // AAAA-MM-DD
  comentario: string | null;
  categoria_nome: string;
  categoria_icone: string;
  categoria_cor: string;
  conta_nome: string;
  servico_id: number | null;
  servico_nome: string | null;
  servico_icone: string | null;
  servico_cor: string | null;
  parcela_grupo: string | null;
  parcela_num: number | null;
  parcela_total: number | null;
  recorrente_id: number | null;
  conta_tipo: 'conta' | 'cartao' | null;
  evento_id: number | null;
  evento_nome: string | null;
  comprovante: string | null; // foto na pasta privada do app
};

export type Servico = {
  id: number;
  nome: string;
  icone: string;
  cor: string;
  categoria_id: number;
  ativa: number;
};

export type DadosTransacao = {
  tipo: TipoTransacao;
  valorCentavos: number;
  categoriaId: number;
  contaId: number;
  servicoId?: number | null;
  data: string;
  comentario?: string;
  eventoId?: number | null;
  comprovante?: string | null;
};

export type GastoCategoria = { id: number; nome: string; icone: string; cor: string; total: number };

export type ResumoMes = { renda: number; despesa: number; porCategoria: GastoCategoria[] };

export type Orcamento = {
  categoria_id: number;
  nome: string;
  icone: string;
  cor: string;
  limite_centavos: number;
  gasto_centavos: number;
};

// ---------- Migrações ----------
// PRAGMA user_version guarda em que versão o banco está. Cada bloco "if (versao < N)"
// roda uma vez só, então quem já tem dados não perde nada ao atualizar o app.

export const VERSAO_ATUAL = 12;

export async function migrarBanco(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const linha = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const versao = linha?.user_version ?? 0;
  if (versao >= VERSAO_ATUAL) return;

  if (versao < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS categorias (
        id     INTEGER PRIMARY KEY AUTOINCREMENT,
        nome   TEXT NOT NULL,
        icone  TEXT NOT NULL,
        tipo   TEXT NOT NULL CHECK (tipo IN ('despesa', 'renda')),
        ativa  INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS transacoes (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        tipo           TEXT NOT NULL CHECK (tipo IN ('despesa', 'renda')),
        valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
        categoria_id   INTEGER NOT NULL REFERENCES categorias(id),
        data           TEXT NOT NULL,
        comentario     TEXT,
        criado_em      TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_transacoes_data ON transacoes(data);
    `);
  }

  if (versao < 2) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE categorias ADD COLUMN cor TEXT NOT NULL DEFAULT '#9DB3AA';

        CREATE TABLE IF NOT EXISTS contas (
          id                     INTEGER PRIMARY KEY AUTOINCREMENT,
          nome                   TEXT NOT NULL,
          icone                  TEXT NOT NULL,
          cor                    TEXT NOT NULL,
          saldo_inicial_centavos INTEGER NOT NULL DEFAULT 0,
          ativa                  INTEGER NOT NULL DEFAULT 1
        );

        ALTER TABLE transacoes ADD COLUMN conta_id INTEGER REFERENCES contas(id);

        CREATE TABLE IF NOT EXISTS orcamentos (
          categoria_id    INTEGER PRIMARY KEY REFERENCES categorias(id) ON DELETE CASCADE,
          limite_centavos INTEGER NOT NULL CHECK (limite_centavos > 0)
        );
      `);

      for (const c of CONTAS_PADRAO) {
        await db.runAsync('INSERT INTO contas (nome, icone, cor) VALUES (?, ?, ?)', [c.nome, c.icone, c.cor]);
      }

      const existentes = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categorias');
      if (!existentes?.n) {
        // instalação nova: cria as categorias padrão já com cor
        for (const c of CATEGORIAS_PADRAO) {
          await db.runAsync('INSERT INTO categorias (nome, icone, cor, tipo) VALUES (?, ?, ?, ?)', [
            c.nome, c.icone, c.cor, c.tipo,
          ]);
        }
      } else {
        // quem veio da versão 1: pinta as categorias padrão que já existem
        for (const c of CATEGORIAS_PADRAO) {
          await db.runAsync('UPDATE categorias SET cor = ? WHERE nome = ? AND tipo = ?', [c.cor, c.nome, c.tipo]);
        }
      }

      // transações antigas vão para a primeira conta (Carteira)
      await db.execAsync('UPDATE transacoes SET conta_id = (SELECT MIN(id) FROM contas) WHERE conta_id IS NULL');
      await db.execAsync(`PRAGMA user_version = 2`);
    });
  }

  if (versao < 3) {
    // preferências do app (nome, tema, ocultar valores...)
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
      PRAGMA user_version = 3;
    `);
  }

  if (versao < 4) {
    // serviços/lugares dentro de cada categoria (Spotify em Assinaturas, Bilhete Único em Transporte...)
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS servicos (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          nome         TEXT NOT NULL,
          icone        TEXT NOT NULL,
          cor          TEXT NOT NULL,
          categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
          ativa        INTEGER NOT NULL DEFAULT 1
        );
        ALTER TABLE transacoes ADD COLUMN servico_id INTEGER REFERENCES servicos(id);
      `);
      for (const [categoria, lista] of Object.entries(SERVICOS_PADRAO)) {
        const cat = await db.getFirstAsync<{ id: number }>(
          "SELECT id FROM categorias WHERE nome = ? AND tipo = 'despesa' ORDER BY id LIMIT 1",
          [categoria],
        );
        if (!cat) continue; // categoria renomeada ou apagada: pula
        for (const s of lista) {
          await db.runAsync('INSERT INTO servicos (nome, icone, cor, categoria_id) VALUES (?, ?, ?, ?)', [
            s.nome, s.icone, s.cor, cat.id,
          ]);
        }
      }
      await db.execAsync('PRAGMA user_version = 4');
    });
  }

  if (versao < 5) {
    // cartão de crédito, parcelas, transferências, gastos fixos, caixinhas e "quem me deve"
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE contas ADD COLUMN tipo TEXT NOT NULL DEFAULT 'conta';
        ALTER TABLE contas ADD COLUMN limite_centavos INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE contas ADD COLUMN dia_fechamento INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE contas ADD COLUMN dia_vencimento INTEGER NOT NULL DEFAULT 10;

        ALTER TABLE transacoes ADD COLUMN parcela_grupo TEXT;
        ALTER TABLE transacoes ADD COLUMN parcela_num INTEGER;
        ALTER TABLE transacoes ADD COLUMN parcela_total INTEGER;
        ALTER TABLE transacoes ADD COLUMN recorrente_id INTEGER;

        CREATE TABLE IF NOT EXISTS transferencias (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          de_conta_id    INTEGER NOT NULL REFERENCES contas(id),
          para_conta_id  INTEGER NOT NULL REFERENCES contas(id),
          valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
          data           TEXT NOT NULL,
          fatura         TEXT,           -- AAAA-MM quando é pagamento de fatura
          descricao      TEXT
        );

        CREATE TABLE IF NOT EXISTS recorrentes (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          tipo           TEXT NOT NULL CHECK (tipo IN ('despesa', 'renda')),
          valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
          categoria_id   INTEGER NOT NULL REFERENCES categorias(id),
          servico_id     INTEGER REFERENCES servicos(id),
          conta_id       INTEGER NOT NULL REFERENCES contas(id),
          dia            INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
          descricao      TEXT,
          inicio         TEXT NOT NULL,  -- AAAA-MM do primeiro mês
          ultimo_mes     TEXT,           -- último mês já lançado
          ativa          INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS caixinhas (
          id            INTEGER PRIMARY KEY AUTOINCREMENT,
          nome          TEXT NOT NULL,
          icone         TEXT NOT NULL,
          cor           TEXT NOT NULL,
          meta_centavos INTEGER NOT NULL CHECK (meta_centavos > 0),
          prazo         TEXT,
          criado_em     TEXT NOT NULL,
          ativa         INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS caixinha_movimentos (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          caixinha_id    INTEGER NOT NULL REFERENCES caixinhas(id) ON DELETE CASCADE,
          valor_centavos INTEGER NOT NULL,  -- positivo guardou, negativo retirou
          data           TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS dividas (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          pessoa         TEXT NOT NULL,
          valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
          descricao      TEXT,
          transacao_id   INTEGER REFERENCES transacoes(id) ON DELETE SET NULL,
          recebido       INTEGER NOT NULL DEFAULT 0,
          data           TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transacoes_conta ON transacoes(conta_id);
        PRAGMA user_version = 5;
      `);
    });
  }

  if (versao < 6) {
    // v1.4: eventos/viagens e foto do comprovante
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS eventos (
          id        INTEGER PRIMARY KEY AUTOINCREMENT,
          nome      TEXT NOT NULL,
          icone     TEXT NOT NULL DEFAULT 'airplane',
          cor       TEXT NOT NULL DEFAULT '#4F9DFF',
          ativo     INTEGER NOT NULL DEFAULT 1,
          criado_em TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        );
        ALTER TABLE transacoes ADD COLUMN evento_id INTEGER REFERENCES eventos(id) ON DELETE SET NULL;
        ALTER TABLE transacoes ADD COLUMN comprovante TEXT;
        CREATE INDEX IF NOT EXISTS idx_transacoes_evento ON transacoes(evento_id);
        PRAGMA user_version = 6;
      `);
    });
  }

  if (versao < 7) {
    // v1.5: patrimônio (bens, investimentos, dívidas) e viagens com orçamento e datas
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS patrimonio (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          nome           TEXT NOT NULL,
          tipo           TEXT NOT NULL CHECK (tipo IN ('investimento', 'bem', 'divida')),
          icone          TEXT NOT NULL,
          cor            TEXT NOT NULL,
          valor_centavos INTEGER NOT NULL DEFAULT 0 CHECK (valor_centavos >= 0),
          taxa_anual     REAL,               -- % ao ano, só para projeções de investimento
          atualizado_em  TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        );
        -- foto do patrimônio líquido de cada mês, para o gráfico de evolução
        CREATE TABLE IF NOT EXISTS patrimonio_historico (
          mes            TEXT PRIMARY KEY,   -- AAAA-MM
          total_centavos INTEGER NOT NULL
        );
        ALTER TABLE eventos ADD COLUMN orcamento_centavos INTEGER;
        ALTER TABLE eventos ADD COLUMN data_inicio TEXT;
        ALTER TABLE eventos ADD COLUMN data_fim TEXT;
        PRAGMA user_version = 7;
      `);
    });
  }

  if (versao < 8) {
    // v1.6: dinheiro guardado para uma viagem (positivo guarda, negativo retira)
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS evento_reservas (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          evento_id      INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
          valor_centavos INTEGER NOT NULL,
          data           TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_reservas_evento ON evento_reservas(evento_id);
        PRAGMA user_version = 8;
      `);
    });
  }

  if (versao < 9) {
    // v1.6.1: 4 últimos dígitos do cartão, para ligar a notificação à conta certa
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE contas ADD COLUMN final_cartao TEXT;
        PRAGMA user_version = 9;
      `);
    });
  }

  if (versao < 10) {
    // v1.8: agenda (boletos e lembretes com data)
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS agenda (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          tipo           TEXT NOT NULL CHECK (tipo IN ('boleto', 'lembrete')),
          titulo         TEXT NOT NULL,
          data           TEXT NOT NULL,            -- AAAA-MM-DD do vencimento
          valor_centavos INTEGER CHECK (valor_centavos IS NULL OR valor_centavos > 0),
          observacao     TEXT,
          pago           INTEGER NOT NULL DEFAULT 0,
          pago_tid       INTEGER REFERENCES transacoes(id) ON DELETE SET NULL,
          origem         TEXT NOT NULL DEFAULT 'manual', -- manual | notificacao | calendario
          origem_id      TEXT,                     -- id da notificação ou do evento lido (não importa duas vezes)
          descartado     INTEGER NOT NULL DEFAULT 0,
          criado_em      TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        );
        CREATE INDEX IF NOT EXISTS idx_agenda_data ON agenda(data);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_agenda_origem ON agenda(origem, origem_id) WHERE origem_id IS NOT NULL;
        PRAGMA user_version = 10;
      `);
    });
  }

  if (versao < 11) {
    // v1.10: telefone de quem te deve (escolhido nos contatos), para cobrar no WhatsApp
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS pessoas (
          nome     TEXT PRIMARY KEY COLLATE NOCASE,
          telefone TEXT
        );
        PRAGMA user_version = 11;
      `);
    });
  }

  if (versao < 12) {
    // v1.11: foto da caixinha, lista de compras, desafios semanais e gastos do casal
    await db.withTransactionAsync(async () => {
      const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(caixinhas)');
      if (!cols.some((c) => c.name === 'foto')) await db.execAsync('ALTER TABLE caixinhas ADD COLUMN foto TEXT;');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS lista_compras (
          id             INTEGER PRIMARY KEY AUTOINCREMENT,
          nome           TEXT NOT NULL,
          quantidade     INTEGER NOT NULL DEFAULT 1 CHECK (quantidade > 0),
          preco_centavos INTEGER CHECK (preco_centavos IS NULL OR preco_centavos >= 0),
          comprado       INTEGER NOT NULL DEFAULT 0,
          criado_em      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        CREATE TABLE IF NOT EXISTS desafios (
          id      INTEGER PRIMARY KEY AUTOINCREMENT,
          tipo    TEXT NOT NULL,
          alvo    TEXT,            -- categoria (id) ou teto em centavos, conforme o tipo
          inicio  TEXT NOT NULL,   -- AAAA-MM-DD
          fim     TEXT NOT NULL,
          status  TEXT NOT NULL DEFAULT 'andamento' CHECK (status IN ('andamento', 'ganhou', 'perdeu', 'desistiu'))
        );
        CREATE TABLE IF NOT EXISTS casal_gastos (
          uid            TEXT PRIMARY KEY,   -- igual nos dois celulares (para não duplicar ao importar)
          data           TEXT NOT NULL,
          valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
          descricao      TEXT NOT NULL,
          categoria      TEXT,
          pagou          TEXT NOT NULL CHECK (pagou IN ('eu', 'parceiro')),
          transacao_id   INTEGER REFERENCES transacoes(id) ON DELETE SET NULL,
          acertado       INTEGER NOT NULL DEFAULT 0,
          criado_em      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        PRAGMA user_version = 12;
      `);
    });
  }
}

// ---------- Ajustes ----------

export async function obterAjustes(db: SQLiteDatabase): Promise<Record<string, string>> {
  const linhas = await db.getAllAsync<{ chave: string; valor: string }>('SELECT chave, valor FROM ajustes');
  return Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
}

export function definirAjuste(db: SQLiteDatabase, chave: string, valor: string) {
  return db.runAsync(
    'INSERT INTO ajustes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor',
    [chave, valor],
  );
}

// ---------- Categorias ----------

export function listarCategorias(db: SQLiteDatabase, tipo: TipoTransacao, incluirArquivadas = false) {
  return db.getAllAsync<Categoria>(
    `SELECT id, nome, icone, cor, tipo, ativa FROM categorias
      WHERE tipo = ? ${incluirArquivadas ? '' : 'AND ativa = 1'}
      ORDER BY ativa DESC, id`,
    [tipo],
  );
}

export function obterCategoria(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Categoria>('SELECT * FROM categorias WHERE id = ?', [id]);
}

export function salvarCategoria(
  db: SQLiteDatabase,
  c: { id?: number; nome: string; icone: string; cor: string; tipo: TipoTransacao; ativa: boolean },
) {
  if (c.id) {
    return db.runAsync('UPDATE categorias SET nome = ?, icone = ?, cor = ?, ativa = ? WHERE id = ?', [
      c.nome.trim(), c.icone, c.cor, c.ativa ? 1 : 0, c.id,
    ]);
  }
  return db.runAsync('INSERT INTO categorias (nome, icone, cor, tipo) VALUES (?, ?, ?, ?)', [
    c.nome.trim(), c.icone, c.cor, c.tipo,
  ]);
}

// ---------- Contas ----------

// Saldo = inicial + receitas − despesas + transferências recebidas − enviadas.
// Para cartão o saldo fica negativo: é o quanto está devendo.
// Lançamentos com data futura (parcelas, fixos) só contam quando chega o dia.
const SQL_CONTAS = `
  SELECT c.*, c.saldo_inicial_centavos
    + COALESCE((SELECT SUM(CASE WHEN t.tipo = 'renda' THEN t.valor_centavos ELSE -t.valor_centavos END)
        FROM transacoes t WHERE t.conta_id = c.id AND (c.tipo = 'cartao' OR t.data <= date('now', 'localtime'))), 0)
    + COALESCE((SELECT SUM(valor_centavos) FROM transferencias WHERE para_conta_id = c.id), 0)
    - COALESCE((SELECT SUM(valor_centavos) FROM transferencias WHERE de_conta_id = c.id), 0) AS saldo_centavos
  FROM contas c`;

export function listarContas(db: SQLiteDatabase, incluirArquivadas = false) {
  return db.getAllAsync<Conta>(
    `${SQL_CONTAS} ${incluirArquivadas ? '' : 'WHERE c.ativa = 1'} ORDER BY c.ativa DESC, c.id`,
  );
}

export function obterConta(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Conta>(`${SQL_CONTAS} WHERE c.id = ?`, [id]);
}

export type DadosConta = {
  id?: number;
  nome: string;
  icone: string;
  cor: string;
  saldoInicial: number;
  ativa: boolean;
  tipo?: 'conta' | 'cartao';
  limite?: number;
  diaFechamento?: number;
  diaVencimento?: number;
  finalCartao?: string | null;
};

/** Aceita só 4 dígitos (nunca o número inteiro do cartão). */
export function normalizarFinal(f?: string | null) {
  const d = (f ?? '').replace(/\D/g, '');
  return d.length === 4 ? d : null;
}

export function salvarConta(db: SQLiteDatabase, c: DadosConta) {
  const extras = [c.tipo ?? 'conta', c.limite ?? 0, c.diaFechamento ?? 1, c.diaVencimento ?? 10, normalizarFinal(c.finalCartao)];
  if (c.id) {
    return db.runAsync(
      `UPDATE contas SET nome = ?, icone = ?, cor = ?, saldo_inicial_centavos = ?, ativa = ?,
              tipo = ?, limite_centavos = ?, dia_fechamento = ?, dia_vencimento = ?, final_cartao = ? WHERE id = ?`,
      [c.nome.trim(), c.icone, c.cor, c.saldoInicial, c.ativa ? 1 : 0, ...extras, c.id],
    );
  }
  return db.runAsync(
    `INSERT INTO contas (nome, icone, cor, saldo_inicial_centavos, tipo, limite_centavos, dia_fechamento, dia_vencimento, final_cartao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [c.nome.trim(), c.icone, c.cor, c.saldoInicial, ...extras],
  );
}

/** Saldo geral = só contas (cartão de crédito não entra, ele aparece como fatura). */
export async function saldoTotal(db: SQLiteDatabase) {
  const contas = await listarContas(db);
  return contas.filter((c) => c.tipo !== 'cartao').reduce((s, c) => s + c.saldo_centavos, 0);
}

// ---------- Transações ----------
// Sempre com parâmetros (?) e nunca concatenando texto do usuário no SQL.

const SQL_TRANSACOES = `
  SELECT t.*, c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor,
         ct.nome AS conta_nome, ct.tipo AS conta_tipo, s.nome AS servico_nome, s.icone AS servico_icone, s.cor AS servico_cor,
         e.nome AS evento_nome
    FROM transacoes t
    JOIN categorias c ON c.id = t.categoria_id
    LEFT JOIN contas ct ON ct.id = t.conta_id
    LEFT JOIN servicos s ON s.id = t.servico_id
    LEFT JOIN eventos e ON e.id = t.evento_id`;

export function adicionarTransacao(db: SQLiteDatabase, t: DadosTransacao) {
  return db.runAsync(
    'INSERT INTO transacoes (tipo, valor_centavos, categoria_id, conta_id, servico_id, data, comentario, evento_id, comprovante) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [t.tipo, t.valorCentavos, t.categoriaId, t.contaId, t.servicoId ?? null, t.data, t.comentario?.trim() || null, t.eventoId ?? null, t.comprovante ?? null],
  );
}

export function atualizarTransacao(db: SQLiteDatabase, id: number, t: DadosTransacao) {
  return db.runAsync(
    `UPDATE transacoes SET tipo = ?, valor_centavos = ?, categoria_id = ?, conta_id = ?, servico_id = ?, data = ?, comentario = ?,
            evento_id = ?, comprovante = ?
      WHERE id = ?`,
    [t.tipo, t.valorCentavos, t.categoriaId, t.contaId, t.servicoId ?? null, t.data, t.comentario?.trim() || null, t.eventoId ?? null, t.comprovante ?? null, id],
  );
}

/** Exclui a transação e as dívidas ainda não recebidas que vieram dela (conta dividida). */
export async function excluirTransacao(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM dividas WHERE transacao_id = ? AND recebido = 0', [id]);
  return db.runAsync('DELETE FROM transacoes WHERE id = ?', [id]);
}

export function obterTransacao(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Transacao>(`${SQL_TRANSACOES} WHERE t.id = ?`, [id]);
}

export function listarTransacoesDoMes(db: SQLiteDatabase, anoMes: string) {
  return db.getAllAsync<Transacao>(
    `${SQL_TRANSACOES} WHERE substr(t.data, 1, 7) = ? ORDER BY t.data DESC, t.id DESC`,
    [anoMes],
  );
}

export function listarTransacoesDoEvento(db: SQLiteDatabase, eventoId: number) {
  return db.getAllAsync<Transacao>(`${SQL_TRANSACOES} WHERE t.evento_id = ? ORDER BY t.data DESC, t.id DESC`, [eventoId]);
}

export function ultimasTransacoes(db: SQLiteDatabase, limite = 5) {
  return db.getAllAsync<Transacao>(
    `${SQL_TRANSACOES} WHERE t.data <= date('now', 'localtime') ORDER BY t.data DESC, t.id DESC LIMIT ?`,
    [limite],
  );
}

export function todasTransacoes(db: SQLiteDatabase) {
  return db.getAllAsync<Transacao>(`${SQL_TRANSACOES} ORDER BY t.data, t.id`);
}

// ---------- Resumos ----------

export async function resumoDoMes(db: SQLiteDatabase, anoMes: string): Promise<ResumoMes> {
  const totais = await db.getAllAsync<{ tipo: TipoTransacao; total: number }>(
    `SELECT tipo, SUM(valor_centavos) AS total
       FROM transacoes WHERE substr(data, 1, 7) = ? GROUP BY tipo`,
    [anoMes],
  );
  const porCategoria = await db.getAllAsync<GastoCategoria>(
    `SELECT c.id, c.nome, c.icone, c.cor, SUM(t.valor_centavos) AS total
       FROM transacoes t JOIN categorias c ON c.id = t.categoria_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, 7) = ?
      GROUP BY c.id ORDER BY total DESC`,
    [anoMes],
  );
  return {
    renda: totais.find((x) => x.tipo === 'renda')?.total ?? 0,
    despesa: totais.find((x) => x.tipo === 'despesa')?.total ?? 0,
    porCategoria,
  };
}

/** Maior despesa individual do mês (para o resumo inteligente). */
export function maiorGastoDoMes(db: SQLiteDatabase, anoMes: string) {
  return db.getFirstAsync<Transacao>(
    `${SQL_TRANSACOES} WHERE t.tipo = 'despesa' AND substr(t.data, 1, 7) = ? ORDER BY t.valor_centavos DESC LIMIT 1`,
    [anoMes],
  );
}

// ---------- Orçamentos (limite mensal por categoria) ----------

export function listarOrcamentos(db: SQLiteDatabase, anoMes: string) {
  return db.getAllAsync<Orcamento>(
    `SELECT o.categoria_id, c.nome, c.icone, c.cor, o.limite_centavos,
            COALESCE((SELECT SUM(t.valor_centavos) FROM transacoes t
                       WHERE t.categoria_id = o.categoria_id AND t.tipo = 'despesa'
                         AND substr(t.data, 1, 7) = ?), 0) AS gasto_centavos
       FROM orcamentos o JOIN categorias c ON c.id = o.categoria_id
      WHERE c.ativa = 1
      ORDER BY (CAST(gasto_centavos AS REAL) / o.limite_centavos) DESC`,
    [anoMes],
  );
}

export function definirOrcamento(db: SQLiteDatabase, categoriaId: number, limiteCentavos: number | null) {
  if (limiteCentavos === null) {
    return db.runAsync('DELETE FROM orcamentos WHERE categoria_id = ?', [categoriaId]);
  }
  return db.runAsync(
    `INSERT INTO orcamentos (categoria_id, limite_centavos) VALUES (?, ?)
       ON CONFLICT(categoria_id) DO UPDATE SET limite_centavos = excluded.limite_centavos`,
    [categoriaId, limiteCentavos],
  );
}

// ---------- Serviços (dentro das categorias) ----------

export function listarServicos(db: SQLiteDatabase, categoriaId: number, incluirArquivados = false) {
  // os mais usados aparecem primeiro
  return db.getAllAsync<Servico>(
    `SELECT s.* FROM servicos s
      WHERE s.categoria_id = ? ${incluirArquivados ? '' : 'AND s.ativa = 1'}
      ORDER BY s.ativa DESC, (SELECT COUNT(*) FROM transacoes t WHERE t.servico_id = s.id) DESC, s.id`,
    [categoriaId],
  );
}

export function obterServico(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Servico>('SELECT * FROM servicos WHERE id = ?', [id]);
}

export function salvarServico(
  db: SQLiteDatabase,
  s: { id?: number; nome: string; icone: string; cor: string; categoriaId: number; ativa: boolean },
) {
  if (s.id) {
    return db.runAsync('UPDATE servicos SET nome = ?, icone = ?, cor = ?, ativa = ? WHERE id = ?', [
      s.nome.trim(), s.icone, s.cor, s.ativa ? 1 : 0, s.id,
    ]);
  }
  return db.runAsync('INSERT INTO servicos (nome, icone, cor, categoria_id) VALUES (?, ?, ?, ?)', [
    s.nome.trim(), s.icone, s.cor, s.categoriaId,
  ]);
}

/** Último valor pago num serviço (para já preencher, ex.: Spotify sempre o mesmo valor). */
export async function ultimoValorDoServico(db: SQLiteDatabase, servicoId: number) {
  const r = await db.getFirstAsync<{ valor_centavos: number }>(
    'SELECT valor_centavos FROM transacoes WHERE servico_id = ? ORDER BY data DESC, id DESC LIMIT 1',
    [servicoId],
  );
  return r?.valor_centavos ?? null;
}

export function gastosPorServico(db: SQLiteDatabase, anoMes: string) {
  return db.getAllAsync<{ nome: string; total: number }>(
    `SELECT s.nome, SUM(t.valor_centavos) AS total FROM transacoes t JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, 7) = ? GROUP BY s.id ORDER BY total DESC LIMIT 8`,
    [anoMes],
  );
}

// ---------- Sair / apagar ----------

/** Apaga transações e limites, zera saldos iniciais e esquece o nome. Categorias, serviços e contas continuam. */
export async function apagarDados(db: SQLiteDatabase) {
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM dividas;
      DELETE FROM transacoes;
      DELETE FROM orcamentos;
      DELETE FROM transferencias;
      DELETE FROM recorrentes;
      DELETE FROM caixinhas;
      DELETE FROM evento_reservas;
      DELETE FROM eventos;
      DELETE FROM patrimonio;
      DELETE FROM patrimonio_historico;
      DELETE FROM agenda;
      DELETE FROM pessoas;
      DELETE FROM lista_compras;
      DELETE FROM desafios;
      DELETE FROM casal_gastos;
      UPDATE contas SET saldo_inicial_centavos = 0;
      DELETE FROM ajustes WHERE chave IN ('nome', 'bloqueio', 'ocultarValores', 'fotoPerfil', 'alertasLidos', 'importadosBanco', 'convidouLeitor', 'tratamento', 'leitorAutomatico', 'avisoRetrospectiva', 'agendaSincronizar', 'agendaCalendario', 'agendaCalendarioNome', 'agendaEventos', 'agendaLerCelular', 'avisadasConfirmar', 'limpouCotacao', 'conquistas', 'moldura', 'testador', 'sessaoEncerrada', 'pediuAvisos', 'assinaturasIgnoradas', 'alertasPadrao', 'ultimoBackup', 'casalNome', 'casalCodigo', 'casalUltimoEnvio');
    `);
  });
}

/** Gastos do mês agrupados por serviço (para o relatório). Inclui uma linha "Sem serviço". */
export function gastosPorServicoDetalhado(db: SQLiteDatabase, anoMes: string) {
  return db.getAllAsync<GastoCategoria>(
    `SELECT COALESCE(s.id, -c.id) AS id,
            COALESCE(s.nome, c.nome || ' (outros)') AS nome,
            COALESCE(s.icone, c.icone) AS icone,
            COALESCE(s.cor, c.cor) AS cor,
            SUM(t.valor_centavos) AS total
       FROM transacoes t
       JOIN categorias c ON c.id = t.categoria_id
       LEFT JOIN servicos s ON s.id = t.servico_id
      WHERE t.tipo = 'despesa' AND substr(t.data, 1, 7) = ?
      GROUP BY COALESCE(s.id, -c.id) ORDER BY total DESC`,
    [anoMes],
  );
}

/** Todos os serviços ativos com o tipo da categoria (usado pelo assistente para entender mensagens). */
export function listarTodosServicos(db: SQLiteDatabase) {
  return db.getAllAsync<Servico & { tipo: TipoTransacao }>(
    `SELECT s.*, c.tipo FROM servicos s JOIN categorias c ON c.id = s.categoria_id
      WHERE s.ativa = 1 AND c.ativa = 1`,
  );
}

export async function listarTodasCategorias(db: SQLiteDatabase) {
  return [...(await listarCategorias(db, 'despesa')), ...(await listarCategorias(db, 'renda'))];
}
