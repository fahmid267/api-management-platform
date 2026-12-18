import crypto from "node:crypto";

function clone(val) {
  return val === undefined ? undefined : structuredClone(val);
}

function matchesCondition(value, condition) {
  if (condition === undefined) return true;
  if (condition === null || typeof condition !== "object" || condition instanceof Date) {
    if (value instanceof Date && condition instanceof Date) {
      return value.getTime() === condition.getTime();
    }
    return value === condition;
  }

  if ("equals" in condition) {
    if (condition.mode === "insensitive") {
      return String(value || "").toLowerCase() === String(condition.equals || "").toLowerCase();
    }
    return value === condition.equals;
  }
  if ("contains" in condition) {
    if (condition.mode === "insensitive") {
      return String(value || "").toLowerCase().includes(String(condition.contains || "").toLowerCase());
    }
    return String(value || "").includes(String(condition.contains || ""));
  }
  if ("in" in condition) {
    return condition.in.includes(value);
  }
  if ("not" in condition) {
    return value !== condition.not;
  }
  if ("gt" in condition) {
    return new Date(value).getTime() > new Date(condition.gt).getTime();
  }
  if ("gte" in condition) {
    return new Date(value).getTime() >= new Date(condition.gte).getTime();
  }
  return false;
}

function matchesWhere(row, where, db) {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === "OR") {
      if (!cond.some((sub) => matchesWhere(row, sub, db))) return false;
      continue;
    }
    if (key === "AND") {
      if (!cond.every((sub) => matchesWhere(row, sub, db))) return false;
      continue;
    }
    if (key === "userId_name") {
      if (row.userId !== cond.userId || row.name !== cond.name) return false;
      continue;
    }
    if (key === "tags" && cond?.some) {
      const links = db.credentialTags.filter((ct) => ct.credentialId === row.id);
      const tagMatches = links.some((ct) => {
        const tag = db.tags.find((t) => t.id === ct.tagId);
        return tag && matchesWhere(tag, cond.some.tag, db);
      });
      if (!tagMatches) return false;
      continue;
    }
    if (!matchesCondition(row[key], cond)) return false;
  }
  return true;
}

function applySelectAndInclude(row, { select, include }, tableName, db) {
  if (!row) return null;
  const enriched = { ...row };

  if (tableName === "credential" && (include?.tags || select?.tags)) {
    const links = db.credentialTags.filter((ct) => ct.credentialId === row.id);
    enriched.tags = links
      .map((ct) => ({
        credentialId: ct.credentialId,
        tagId: ct.tagId,
        tag: clone(db.tags.find((t) => t.id === ct.tagId)),
      }))
      .filter((l) => l.tag);
  }

  if (tableName === "session" && include?.user) {
    const u = db.users.find((user) => user.id === row.userId);
    enriched.user = u
      ? applySelectAndInclude(u, { select: include.user.select }, "user", db)
      : null;
  }

  if (tableName === "passwordReset" && include?.user) {
    const u = db.users.find((user) => user.id === row.userId);
    enriched.user = u
      ? applySelectAndInclude(u, { select: include.user.select }, "user", db)
      : null;
  }

  if (tableName === "tag" && (select?._count || include?._count)) {
    enriched._count = {
      credentials: db.credentialTags.filter((ct) => ct.tagId === row.id).length,
    };
  }

  if (select) {
    const out = {};
    for (const [k, v] of Object.entries(select)) {
      if (v) out[k] = clone(enriched[k]);
    }
    return out;
  }

  return clone(enriched);
}

export function createMockPrisma() {
  const db = {
    users: [],
    emailVerifications: [],
    passwordResets: [],
    sessions: [],
    credentials: [],
    tags: [],
    credentialTags: [],
    auditLogs: [],
    rateLimitBuckets: [],
  };

  function makeRepo(tableName, collectionKey) {
    const rows = () => db[collectionKey];

    return {
      async findUnique({ where, select, include }) {
        const found = rows().find((r) => matchesWhere(r, where, db));
        return applySelectAndInclude(found, { select, include }, tableName, db);
      },
      async findFirst({ where, orderBy, select, include }) {
        let list = rows().filter((r) => matchesWhere(r, where, db));
        if (orderBy) {
          const entries = Array.isArray(orderBy) ? orderBy : [orderBy];
          list = [...list].sort((a, b) => {
            for (const rule of entries) {
              const [field, dir] = Object.entries(rule)[0];
              if (a[field] < b[field]) return dir === "desc" ? 1 : -1;
              if (a[field] > b[field]) return dir === "desc" ? -1 : 1;
            }
            return 0;
          });
        }
        return applySelectAndInclude(list[0], { select, include }, tableName, db);
      },
      async findMany({ where, orderBy, skip = 0, take, select, include } = {}) {
        let list = rows().filter((r) => matchesWhere(r, where, db));
        if (orderBy) {
          const entries = Array.isArray(orderBy) ? orderBy : [orderBy];
          list = [...list].sort((a, b) => {
            for (const rule of entries) {
              const [field, dir] = Object.entries(rule)[0];
              if (a[field] < b[field]) return dir === "desc" ? 1 : -1;
              if (a[field] > b[field]) return dir === "desc" ? -1 : 1;
            }
            return 0;
          });
        }
        if (take !== undefined) {
          list = list.slice(skip, skip + take);
        }
        return list.map((r) => applySelectAndInclude(r, { select, include }, tableName, db));
      },
      async count({ where } = {}) {
        return rows().filter((r) => matchesWhere(r, where, db)).length;
      },
      async create({ data, select, include }) {
        const now = new Date();
        const nestedTags = data.tags?.create;
        const cleanData = { ...data };
        delete cleanData.tags;

        const record = {
          id: cleanData.id || crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
          ...cleanData,
        };
        if (tableName === "session") {
          record.lastActiveAt = record.lastActiveAt ?? now;
          record.revokedAt = record.revokedAt ?? null;
          record.rememberMe = record.rememberMe ?? false;
        }
        if (tableName === "emailVerification") {
          record.consumedAt = record.consumedAt ?? null;
          record.attempts = record.attempts ?? 0;
        }
        if (tableName === "passwordReset") {
          record.consumedAt = record.consumedAt ?? null;
        }
        if (tableName === "credential") {
          record.isFavorite = record.isFavorite ?? false;
          record.expiresAt = record.expiresAt ?? null;
          record.description = record.description ?? null;
          record.presentFields = record.presentFields ?? [];
        }
        if (tableName === "user") {
          record.name = record.name ?? null;
          record.emailVerifiedAt = record.emailVerifiedAt ?? null;
          record.tokenVersion = record.tokenVersion ?? 1;
          record.securityNotifications = record.securityNotifications ?? true;
          record.emailVerified = record.emailVerified ?? false;
        }
        rows().push(record);

        if (tableName === "credential" && Array.isArray(nestedTags)) {
          for (const item of nestedTags) {
            db.credentialTags.push({ credentialId: record.id, tagId: item.tagId });
          }
        }
        return applySelectAndInclude(record, { select, include }, tableName, db);
      },
      async createMany({ data }) {
        for (const row of data) {
          rows().push({ ...row });
        }
        return { count: data.length };
      },
      async update({ where, data, select, include }) {
        const idx = rows().findIndex((r) => matchesWhere(r, where, db));
        if (idx === -1) throw new Error(`${tableName} not found`);
        const current = rows()[idx];
        const next = { ...current, updatedAt: new Date() };
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === "object" && "increment" in v) {
            next[k] = (next[k] || 0) + v.increment;
          } else {
            next[k] = v;
          }
        }
        rows()[idx] = next;
        return applySelectAndInclude(next, { select, include }, tableName, db);
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (let i = 0; i < rows().length; i++) {
          if (matchesWhere(rows()[i], where, db)) {
            rows()[i] = { ...rows()[i], ...data };
            count += 1;
          }
        }
        return { count };
      },
      async upsert({ where, create, update }) {
        const existing = rows().find((r) => matchesWhere(r, where, db));
        if (existing) {
          return this.update({ where, data: update });
        }
        return this.create({ data: create });
      },
      async delete({ where }) {
        const idx = rows().findIndex((r) => matchesWhere(r, where, db));
        if (idx === -1) throw new Error(`${tableName} not found`);
        const [removed] = rows().splice(idx, 1);
        if (tableName === "credential") {
          db.credentialTags = db.credentialTags.filter((ct) => ct.credentialId !== removed.id);
        }
        if (tableName === "tag") {
          db.credentialTags = db.credentialTags.filter((ct) => ct.tagId !== removed.id);
        }
        if (tableName === "user") {
          db.sessions = db.sessions.filter((s) => s.userId !== removed.id);
          db.credentials = db.credentials.filter((c) => c.userId !== removed.id);
          db.tags = db.tags.filter((t) => t.userId !== removed.id);
          db.auditLogs = db.auditLogs.filter((a) => a.userId !== removed.id);
        }
        return removed;
      },
      async deleteMany({ where }) {
        const before = rows().length;
        db[collectionKey] = rows().filter((r) => !matchesWhere(r, where, db));
        return { count: before - db[collectionKey].length };
      },
      async groupBy({ by, where }) {
        const field = by[0];
        const filtered = rows().filter((r) => matchesWhere(r, where, db));
        const counts = new Map();
        for (const r of filtered) {
          counts.set(r[field], (counts.get(r[field]) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([val, count]) => ({
          [field]: val,
          _count: { [field]: count },
        }));
      },
    };
  }

  const client = {
    __db: db,
    user: makeRepo("user", "users"),
    emailVerification: makeRepo("emailVerification", "emailVerifications"),
    passwordReset: makeRepo("passwordReset", "passwordResets"),
    session: makeRepo("session", "sessions"),
    credential: makeRepo("credential", "credentials"),
    tag: makeRepo("tag", "tags"),
    credentialTag: makeRepo("credentialTag", "credentialTags"),
    auditLog: makeRepo("auditLog", "auditLogs"),
    rateLimitBucket: makeRepo("rateLimitBucket", "rateLimitBuckets"),
    async $transaction(fn) {
      return fn(client);
    },
    reset() {
      for (const key of Object.keys(db)) {
        db[key] = [];
      }
    },
  };

  return client;
}
