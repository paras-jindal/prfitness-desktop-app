const { log } = require("../logger");
const { createAutoBackup } = require("./backup");
const { DEFAULT_GYM_ID, DEFAULT_GYM_PROFILE, DEFAULT_PLANS } = require("../services/constants");
const { newId, nowIso } = require("../services/helpers");

/**
 * Forward-only versioned database migrations.
 * NEVER modify or reorder an already-released migration — always append a new one.
 */
const MIGRATIONS = [
  {
    version: 1,
    name: "initial_schema",
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS gyms (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          owner_name TEXT NOT NULL,
          owner_email TEXT NOT NULL DEFAULT '',
          phone TEXT DEFAULT '',
          address TEXT DEFAULT '',
          status TEXT DEFAULT 'active',
          created_at TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS gym_settings (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL UNIQUE,
          currency TEXT DEFAULT '₹',
          timezone TEXT DEFAULT 'Asia/Kolkata',
          receipt_prefix TEXT DEFAULT 'PRF-',
          default_freeze_days INTEGER DEFAULT 14,
          subscription_plans TEXT DEFAULT '[]',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS members (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          name TEXT NOT NULL,
          email TEXT DEFAULT '',
          phone TEXT DEFAULT '',
          status TEXT DEFAULT 'active',
          join_date TEXT DEFAULT '',
          gender TEXT DEFAULT '',
          age INTEGER DEFAULT 0,
          address TEXT DEFAULT '',
          emergency_contact TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          lead_source TEXT DEFAULT '',
          is_referred INTEGER DEFAULT 0,
          referred_by_member_id TEXT DEFAULT '',
          referred_by_name TEXT DEFAULT '',
          referred_by_phone TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS subscriptions (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          member_name TEXT DEFAULT '',
          plan_name TEXT NOT NULL,
          amount REAL DEFAULT 0.0,
          cash_amount REAL DEFAULT 0.0,
          online_amount REAL DEFAULT 0.0,
          online_mode TEXT DEFAULT '',
          paid_amount REAL DEFAULT 0.0,
          payment_status TEXT DEFAULT 'pending',
          payment_mode TEXT DEFAULT 'Cash',
          start_date TEXT DEFAULT '',
          expiry_date TEXT DEFAULT '',
          paid_date TEXT DEFAULT '',
          due_date TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          status TEXT DEFAULT 'active',
          FOREIGN KEY (gym_id) REFERENCES gyms(id),
          FOREIGN KEY (member_id) REFERENCES members(id)
        );

        CREATE TABLE IF NOT EXISTS attendance (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          member_name TEXT DEFAULT '',
          date TEXT NOT NULL,
          check_in_time TEXT DEFAULT '',
          check_out_time TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS trainers (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          name TEXT NOT NULL,
          specialization TEXT DEFAULT '',
          email TEXT DEFAULT '',
          phone TEXT DEFAULT '',
          status TEXT DEFAULT 'active',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS workout_plans (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          trainer_id TEXT NOT NULL,
          member_id TEXT DEFAULT '',
          plan_name TEXT NOT NULL,
          exercises TEXT DEFAULT '[]',
          duration TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id),
          FOREIGN KEY (trainer_id) REFERENCES trainers(id)
        );

        CREATE TABLE IF NOT EXISTS diet_plans (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          trainer_id TEXT NOT NULL,
          member_id TEXT DEFAULT '',
          plan_name TEXT NOT NULL,
          meals TEXT DEFAULT '[]',
          notes TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id),
          FOREIGN KEY (trainer_id) REFERENCES trainers(id)
        );

        CREATE TABLE IF NOT EXISTS classes (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          class_name TEXT NOT NULL,
          trainer_id TEXT DEFAULT '',
          trainer_name TEXT DEFAULT '',
          schedule TEXT DEFAULT '[]',
          capacity INTEGER DEFAULT 20,
          enrolled_members TEXT DEFAULT '[]',
          status TEXT DEFAULT 'active',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Other Adhoc',
          title TEXT NOT NULL,
          amount REAL DEFAULT 0.0,
          payment_mode TEXT DEFAULT 'Cash',
          date TEXT NOT NULL,
          notes TEXT DEFAULT '',
          created_at TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id)
        );

        CREATE TABLE IF NOT EXISTS payment_installments (
          id TEXT PRIMARY KEY,
          gym_id TEXT NOT NULL,
          sub_id TEXT NOT NULL,
          amount REAL DEFAULT 0.0,
          cash_amount REAL DEFAULT 0.0,
          online_amount REAL DEFAULT 0.0,
          payment_mode TEXT DEFAULT 'Cash',
          online_mode TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          paid_at TEXT DEFAULT '',
          FOREIGN KEY (gym_id) REFERENCES gyms(id),
          FOREIGN KEY (sub_id) REFERENCES subscriptions(id)
        );
      `);
    },
  },
  {
    version: 2,
    name: "ensure_referral_columns_and_seed_pr_fitness",
    up(db) {
      // Ensure referral columns exist even when restoring from an older database snapshot
      const memberCols = new Set(
        db
          .prepare("PRAGMA table_info(members)")
          .all()
          .map((c) => c.name)
      );
      const colStatements = [
        ["is_referred", "ALTER TABLE members ADD COLUMN is_referred INTEGER DEFAULT 0"],
        ["referred_by_member_id", "ALTER TABLE members ADD COLUMN referred_by_member_id TEXT DEFAULT ''"],
        ["referred_by_name", "ALTER TABLE members ADD COLUMN referred_by_name TEXT DEFAULT ''"],
        ["referred_by_phone", "ALTER TABLE members ADD COLUMN referred_by_phone TEXT DEFAULT ''"],
      ];
      for (const [col, sql] of colStatements) {
        if (!memberCols.has(col)) {
          db.exec(sql);
        }
      }

      // Seed single-tenant PR Fitness Gym profile if missing
      const existingGym = db.prepare("SELECT id FROM gyms WHERE id = ?").get(DEFAULT_GYM_ID);
      if (!existingGym) {
        db.prepare(
          `INSERT INTO gyms (id, name, owner_name, owner_email, phone, address, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          DEFAULT_GYM_PROFILE.id,
          DEFAULT_GYM_PROFILE.name,
          DEFAULT_GYM_PROFILE.owner_name,
          DEFAULT_GYM_PROFILE.owner_email,
          DEFAULT_GYM_PROFILE.phone,
          DEFAULT_GYM_PROFILE.address,
          DEFAULT_GYM_PROFILE.status,
          nowIso()
        );
      }

      const existingSettings = db
        .prepare("SELECT id FROM gym_settings WHERE gym_id = ?")
        .get(DEFAULT_GYM_ID);
      if (!existingSettings) {
        db.prepare(
          `INSERT INTO gym_settings (id, gym_id, currency, timezone, receipt_prefix, default_freeze_days, subscription_plans)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          newId(),
          DEFAULT_GYM_ID,
          "₹",
          "Asia/Kolkata",
          "PRF-",
          14,
          JSON.stringify(DEFAULT_PLANS)
        );
      }
    },
  },
  {
    version: 3,
    name: "add_performance_indexes",
    up(db) {
      db.exec(`
        CREATE INDEX IF NOT EXISTS ix_members_gym_id ON members(gym_id);
        CREATE INDEX IF NOT EXISTS ix_members_phone ON members(gym_id, phone);
        CREATE INDEX IF NOT EXISTS ix_subscriptions_gym_id ON subscriptions(gym_id);
        CREATE INDEX IF NOT EXISTS ix_subscriptions_member_id ON subscriptions(member_id);
        CREATE INDEX IF NOT EXISTS ix_subscriptions_expiry ON subscriptions(gym_id, expiry_date);
        CREATE INDEX IF NOT EXISTS ix_attendance_gym_date ON attendance(gym_id, date);
        CREATE INDEX IF NOT EXISTS ix_trainers_gym_id ON trainers(gym_id);
        CREATE INDEX IF NOT EXISTS ix_classes_gym_id ON classes(gym_id);
        CREATE INDEX IF NOT EXISTS ix_expenses_gym_date ON expenses(gym_id, date);
        CREATE INDEX IF NOT EXISTS ix_installments_sub ON payment_installments(gym_id, sub_id);
      `);
    },
  },
  {
    version: 4,
    name: "add_gym_services_and_pr_fitness_details",
    up(db) {
      const gymCols = new Set(
        db
          .prepare("PRAGMA table_info(gyms)")
          .all()
          .map((c) => c.name)
      );
      if (!gymCols.has("services")) {
        db.exec("ALTER TABLE gyms ADD COLUMN services TEXT DEFAULT ''");
      }

      // Fill empty PR Fitness profile fields with official Bengaluru branch details
      const existing = db.prepare("SELECT * FROM gyms WHERE id = ?").get(DEFAULT_GYM_ID);
      if (existing) {
        db.prepare(
          `UPDATE gyms
           SET phone = CASE WHEN COALESCE(TRIM(phone), '') = '' THEN ? ELSE phone END,
               address = CASE WHEN COALESCE(TRIM(address), '') = '' THEN ? ELSE address END,
               services = CASE WHEN COALESCE(TRIM(services), '') = '' THEN ? ELSE services END
           WHERE id = ?`
        ).run(
          DEFAULT_GYM_PROFILE.phone,
          DEFAULT_GYM_PROFILE.address,
          DEFAULT_GYM_PROFILE.services,
          DEFAULT_GYM_ID
        );
      }
    },
  },
  {
    version: 5,
    name: "add_member_photo_column",
    up(db) {
      const memberCols = new Set(
        db
          .prepare("PRAGMA table_info(members)")
          .all()
          .map((c) => c.name)
      );
      if (!memberCols.has("photo_filename")) {
        db.exec("ALTER TABLE members ADD COLUMN photo_filename TEXT DEFAULT ''");
      }
    },
  },
];

function ensureMigrationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
}

function getAppliedVersions(db) {
  ensureMigrationsTable(db);
  return new Set(
    db
      .prepare("SELECT version FROM schema_migrations ORDER BY version ASC")
      .all()
      .map((row) => row.version)
  );
}

async function runMigrations({ app, db, dbPath }) {
  const applied = getAppliedVersions(db);
  const pending = MIGRATIONS.filter((m) => !applied.has(m.version));

  if (pending.length === 0) {
    const currentVersion = Math.max(0, ...MIGRATIONS.map((m) => m.version));
    log.info(`Database schema up to date (v${currentVersion})`);
    return { appliedCount: 0, currentVersion };
  }

  // Always create a timestamped backup before applying migrations to an existing DB
  const hasExistingUserTables = db
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name != 'schema_migrations' AND name NOT LIKE 'sqlite_%'"
    )
    .get().count > 0;

  if (hasExistingUserTables) {
    const targetVersion = pending[pending.length - 1].version;
    await createAutoBackup({
      app,
      db,
      dbPath,
      reason: `pre-migration-v${targetVersion}`,
    });
  }

  for (const migration of pending) {
    log.info(`Applying migration v${migration.version}: ${migration.name}`);
    const runTx = db.transaction(() => {
      migration.up(db);
      db.prepare(
        "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)"
      ).run(migration.version, migration.name, nowIso());
    });
    runTx();
  }

  const currentVersion = pending[pending.length - 1].version;
  log.info(`Applied ${pending.length} migration(s); schema now at v${currentVersion}`);
  return { appliedCount: pending.length, currentVersion };
}

module.exports = {
  MIGRATIONS,
  runMigrations,
  getAppliedVersions,
};
