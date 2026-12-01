import type { OpenedStore } from "./storeTypes";
import { WebLocalGarminStore } from "./webStore";

export async function openGarminStore(_dbName?: string): Promise<OpenedStore> {
  const store = new WebLocalGarminStore();
  await store.init();
  return { store, backend: store.backend };
}
