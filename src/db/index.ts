import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  inaiSql?: postgres.Sql;
};

function getSqlClient(): postgres.Sql {
  if (globalForDb.inaiSql) {
    return globalForDb.inaiSql;
  }

  const client = postgres(getEnv().DATABASE_URL, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.inaiSql = client;
  }

  return client;
}

export function getDb() {
  return drizzle(getSqlClient(), { schema });
}
