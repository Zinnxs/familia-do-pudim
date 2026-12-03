import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInitialLocalState, type LocalDatabaseState } from "./seed-data";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

let writeQueue: Promise<unknown> = Promise.resolve();

async function ensureStoreFile(): Promise<LocalDatabaseState> {
  try {
    const raw = await readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as LocalDatabaseState;
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.categories)) {
      throw new Error("Invalid store shape");
    }
    // Backward compatibility with Sprint 1 store.json files
    if (!Array.isArray(parsed.orders)) parsed.orders = [];
    if (typeof parsed.nextOrderNumber !== "number") {
      parsed.nextOrderNumber = 17620;
    }
    if (!Array.isArray(parsed.campaigns)) {
      parsed.campaigns = createInitialLocalState().campaigns;
    }
    if (!Array.isArray(parsed.deliveryDistanceTiers)) {
      parsed.deliveryDistanceTiers = createInitialLocalState().deliveryDistanceTiers;
    }
    if (!Array.isArray(parsed.deliveryNeighborhoods)) {
      parsed.deliveryNeighborhoods = createInitialLocalState().deliveryNeighborhoods;
    }
    if (!Array.isArray(parsed.cashRegisters)) {
      parsed.cashRegisters = [];
    }
    if (!Array.isArray(parsed.cashMovements)) {
      parsed.cashMovements = [];
    }
    if (typeof parsed.nextRegisterCode !== "number") {
      parsed.nextRegisterCode = 1003;
    }
    return parsed;
  } catch {
    const initial = createInitialLocalState();
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(STORE_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
}

export async function readLocalStore(): Promise<LocalDatabaseState> {
  return ensureStoreFile();
}

export async function mutateLocalStore<T>(
  mutator: (state: LocalDatabaseState) => T | Promise<T>
): Promise<T> {
  const run = writeQueue.then(async () => {
    const state = await ensureStoreFile();
    const result = await mutator(state);
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(STORE_PATH, JSON.stringify(state, null, 2), "utf-8");
    return result;
  });

  writeQueue = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}
