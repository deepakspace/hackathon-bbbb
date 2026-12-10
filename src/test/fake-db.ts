// In-memory stand-in for the admin database client, used by the recovery flow test.
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null; count: number | null };

const DEFAULTS: Record<string, Row> = {
  found_items: { status: "available" },
  lost_reports: { status: "open" },
  matches: { status: "pending", attempts: 0, handover: null },
};

const tables = new Map<string, Row[]>();

export function rowsOf(table: string): Row[] {
  let rows = tables.get(table);
  if (!rows) {
    rows = [];
    tables.set(table, rows);
  }
  return rows;
}

export function resetDb() {
  tables.clear();
}

/** `found_items.created_at` on a secrets row reads the parent found item. */
function valueOf(row: Row, column: string): unknown {
  const [parent, field] = column.split(".");
  if (!field || !parent) return row[column];
  return rowsOf(parent).find((p) => p["id"] === row["found_item_id"])?.[field];
}

class Query implements PromiseLike<Result> {
  private filters: ((row: Row) => boolean)[] = [];
  private action: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] = {};
  private countOnly = false;
  private max = Infinity;
  private sort: { column: string; ascending: boolean } | null = null;
  private one: "single" | "maybe" | null = null;

  constructor(private table: string) {}

  select(_columns?: string, options?: { head?: boolean }) {
    if (options?.head) this.countOnly = true;
    return this;
  }
  insert(payload: Row | Row[]) {
    this.action = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Row) {
    this.action = "update";
    this.payload = payload;
    return this;
  }
  delete() {
    this.action = "delete";
    return this;
  }
  private where(test: (value: unknown) => boolean, column: string) {
    this.filters.push((row) => test(valueOf(row, column)));
    return this;
  }
  eq(column: string, value: unknown) {
    return this.where((v) => v === value, column);
  }
  neq(column: string, value: unknown) {
    return this.where((v) => v !== value, column);
  }
  gt(column: string, value: number | string) {
    return this.where((v) => (v as number | string) > value, column);
  }
  gte(column: string, value: number | string) {
    return this.where((v) => (v as number | string) >= value, column);
  }
  in(column: string, values: unknown[]) {
    return this.where((v) => values.includes(v), column);
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.sort = { column, ascending: options?.ascending ?? true };
    return this;
  }
  limit(max: number) {
    this.max = max;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  private run(): Result {
    const rows = rowsOf(this.table);
    const matches = (row: Row) => this.filters.every((f) => f(row));
    let data: Row[];
    if (this.action === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      data = list.map((row) => ({
        id: crypto.randomUUID(),
        created_at: new Date().toISOString(),
        ...DEFAULTS[this.table],
        ...row,
      }));
      rows.push(...data);
    } else if (this.action === "update") {
      data = rows.filter(matches);
      data.forEach((row) => Object.assign(row, this.payload));
    } else if (this.action === "delete") {
      data = rows.filter(matches);
      tables.set(
        this.table,
        rows.filter((row) => !matches(row)),
      );
    } else {
      data = rows.filter(matches);
      const sort = this.sort;
      if (sort)
        data.sort((a, b) => {
          const [x, y] = [a[sort.column] as number | string, b[sort.column] as number | string];
          return (x < y ? -1 : x > y ? 1 : 0) * (sort.ascending ? 1 : -1);
        });
      data = data.slice(0, this.max);
    }
    if (this.countOnly) return { data: null, error: null, count: data.length };
    if (this.one) {
      const first = data[0] ?? null;
      const missing = this.one === "single" && !first;
      return { data: first, error: missing ? { message: "no rows" } : null, count: null };
    }
    return { data, error: null, count: data.length };
  }

  then<A = Result, B = never>(
    resolve?: ((value: Result) => A | PromiseLike<A>) | null,
    reject?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(resolve, reject);
  }
}

export const fakeAdmin = {
  from: (table: string) => new Query(table),
  storage: {
    from: () => ({
      upload: async () => ({ error: null }),
      remove: async () => ({ error: null }),
      createSignedUrl: async (ref: string) => ({
        data: { signedUrl: `https://signed.test/${ref}` },
      }),
    }),
  },
};
