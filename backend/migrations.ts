export interface Migration {
  version: number;
  name: string;
  sql: string;
}

/**
 * Ordered schema migrations. Applied migrations are tracked in the
 * `_migrations` table by the database initializer. Append-only:
 * never edit a shipped migration, add the next version instead.
 * Column names follow architecture.md Database Design (snake_case);
 * the repository maps them to the camelCase Opportunity type.
 */
export const migrations: Migration[] = [
  {
    version: 1,
    name: 'create_opportunities',
    sql: `
      CREATE TABLE IF NOT EXISTS opportunities (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Other',
        reward REAL NOT NULL DEFAULT 0 CHECK (reward >= 0),
        reward_type TEXT NOT NULL DEFAULT 'cash',
        estimated_minutes REAL NOT NULL DEFAULT 0 CHECK (estimated_minutes >= 0),
        difficulty REAL NOT NULL DEFAULT 0 CHECK (difficulty >= 0),
        risk REAL NOT NULL DEFAULT 0 CHECK (risk >= 0),
        country TEXT NOT NULL DEFAULT '',
        requirements TEXT NOT NULL DEFAULT '',
        expiration TEXT,
        url TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        score REAL,
        status TEXT NOT NULL DEFAULT 'open'
          CHECK (status IN ('open', 'completed', 'ignored', 'favorite')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        dedup_url TEXT NOT NULL DEFAULT '',
        source_key TEXT NOT NULL,
        title_key TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_opportunities_dedup_url
        ON opportunities (dedup_url) WHERE dedup_url <> '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_opportunities_source_title
        ON opportunities (source_key, title_key);
      CREATE INDEX IF NOT EXISTS idx_opportunities_category
        ON opportunities (category);
      CREATE INDEX IF NOT EXISTS idx_opportunities_status
        ON opportunities (status);
      CREATE INDEX IF NOT EXISTS idx_opportunities_expiration
        ON opportunities (expiration);
      CREATE INDEX IF NOT EXISTS idx_opportunities_score
        ON opportunities (score DESC);
    `,
  },
  {
    version: 2,
    name: 'create_scraper_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS scraper_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_id TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        fetched INTEGER NOT NULL DEFAULT 0,
        inserted INTEGER NOT NULL DEFAULT 0,
        duplicates INTEGER NOT NULL DEFAULT 0,
        failures TEXT NOT NULL DEFAULT '[]',
        not_modified INTEGER NOT NULL DEFAULT 0 CHECK (not_modified IN (0, 1)),
        error TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_scraper_logs_source_started
        ON scraper_logs (source_id, started_at DESC);
    `,
  },
  {
    version: 3,
    name: 'dedup_url_primary',
    // Sprint 3 live evidence: distinct documents share generic titles
    // (e.g. Federal Register republications), so source+title must not
    // hard-block when a canonical URL exists. URL is the primary key;
    // source+title only dedups URL-less items (enforced in repository).
    sql: `
      DROP INDEX IF EXISTS idx_opportunities_source_title;
      CREATE INDEX IF NOT EXISTS idx_opportunities_source_title
        ON opportunities (source_key, title_key);
    `,
  },
  {
    version: 4,
    name: 'create_settings',
    sql: `
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 5,
    name: 'create_notifications_log',
    sql: `
      CREATE TABLE IF NOT EXISTS notifications_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fingerprint TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL,
        opportunity_id TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_log_created
        ON notifications_log (created_at DESC);
    `,
  },
  {
    version: 6,
    name: 'add_opportunity_probability',
    sql: `
      ALTER TABLE opportunities ADD COLUMN probability REAL
        CHECK (probability IS NULL OR (probability > 0 AND probability <= 1));
    `,
  },
  {
    version: 7,
    name: 'create_status_history',
    sql: `
      CREATE TABLE IF NOT EXISTS status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        opportunity_id TEXT NOT NULL,
        from_status TEXT,
        to_status TEXT NOT NULL,
        changed_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_status_history_opportunity
        ON status_history (opportunity_id, changed_at);
    `,
  },
  {
    version: 8,
    name: 'create_marketplace_items',
    sql: `
      CREATE TABLE IF NOT EXISTS marketplace_items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        platform TEXT NOT NULL,
        url TEXT NOT NULL DEFAULT '',
        asking_price REAL NOT NULL CHECK (asking_price >= 0),
        market_price REAL CHECK (market_price IS NULL OR market_price >= 0),
        buy_shipping REAL NOT NULL DEFAULT 0 CHECK (buy_shipping >= 0),
        sell_shipping REAL NOT NULL DEFAULT 0 CHECK (sell_shipping >= 0),
        fee_percent REAL NOT NULL CHECK (fee_percent >= 0 AND fee_percent <= 100),
        fixed_fee REAL NOT NULL DEFAULT 0 CHECK (fixed_fee >= 0),
        other_costs REAL NOT NULL DEFAULT 0 CHECK (other_costs >= 0),
        expires_at TEXT,
        status TEXT NOT NULL DEFAULT 'watching'
          CHECK (status IN ('watching', 'bought', 'passed', 'sold')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_marketplace_status
        ON marketplace_items (status, updated_at DESC);
    `,
  },
  {
    version: 9,
    name: 'create_market_watches_snapshots',
    sql: `
      CREATE TABLE IF NOT EXISTS market_watches (
        id TEXT PRIMARY KEY,
        symbol TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('stock', 'crypto', 'series')),
        label TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE (symbol, kind)
      );
      CREATE TABLE IF NOT EXISTS market_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        watch_id TEXT NOT NULL,
        symbol TEXT NOT NULL,
        kind TEXT NOT NULL,
        value REAL NOT NULL,
        unit TEXT NOT NULL DEFAULT '',
        observed_at TEXT NOT NULL,
        source TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_market_snapshots_watch_observed
        ON market_snapshots (watch_id, observed_at DESC, id DESC);
    `,
  },
  {
    version: 10,
    name: 'create_paper_positions_dividends',
    sql: `
      CREATE TABLE IF NOT EXISTS paper_positions (
        id TEXT PRIMARY KEY,
        watch_id TEXT NOT NULL UNIQUE,
        quantity REAL NOT NULL CHECK (quantity > 0),
        avg_cost REAL NOT NULL CHECK (avg_cost >= 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dividend_events (
        id TEXT PRIMARY KEY,
        symbol TEXT NOT NULL,
        ex_date TEXT NOT NULL,
        pay_date TEXT NOT NULL,
        amount_per_share REAL NOT NULL CHECK (amount_per_share >= 0),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_dividend_events_ex_date
        ON dividend_events (ex_date);
    `,
  },
  {
    version: 11,
    name: 'create_income_entries',
    sql: `
      CREATE TABLE IF NOT EXISTS income_entries (
        id TEXT PRIMARY KEY,
        amount REAL NOT NULL CHECK (amount > 0),
        currency TEXT NOT NULL DEFAULT 'USD',
        label TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Other',
        opportunity_id TEXT,
        occurred_at TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_income_occurred
        ON income_entries (occurred_at DESC);
    `,
  },
];
