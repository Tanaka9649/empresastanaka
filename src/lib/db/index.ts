import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

type DB = ReturnType<typeof drizzle<typeof schema>>;
let _db: DB | null = null;

/** Conexão preguiçosa: o build não precisa do DATABASE_URL, só o runtime. */
export function getDb(): DB {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada. Defina a variável de ambiente na Vercel.");
  _db = drizzle(neon(url), { schema });
  return _db;
}

export { schema };
