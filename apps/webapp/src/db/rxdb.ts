import {
  addRxPlugin,
  createRxDatabase,
  prepareQuery,
  type RxCollection,
  type RxDatabase,
  type RxStorage,
} from 'rxdb';
import { getRxStorageDexie } from 'rxdb/plugins/storage-dexie';
import { getRxStorageMemory } from 'rxdb/plugins/storage-memory';
import { RxDBMigrationSchemaPlugin } from 'rxdb/plugins/migration-schema';
import {
  createDefaultUserSettings,
  createSeedTaskLists,
  taskListsSchema,
  tasksSchema,
  userSettingsSchema,
  type QuodoUserSettings,
  type TaskItem,
  type TaskList,
} from '@quodo/domain-core';

addRxPlugin(RxDBMigrationSchemaPlugin);
export { prepareQuery };

export type QuodoCollections = {
  tasks: RxCollection<TaskItem>;
  lists: RxCollection<TaskList>;
  user_settings: RxCollection<QuodoUserSettings>;
};

export type QuodoDatabase = RxDatabase<QuodoCollections>;

let dbPromise: Promise<QuodoDatabase> | null = null;

export interface CreateQuodoDbOptions {
  name?: string;
  storage?: RxStorage<unknown, unknown>;
}

export async function createQuodoDatabase(
  options: CreateQuodoDbOptions = {}
): Promise<QuodoDatabase> {
  const isTestEnv =
    typeof process !== 'undefined' &&
    (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test');
  const storage =
    options.storage ?? (isTestEnv ? getRxStorageMemory() : getRxStorageDexie());
  const dbName =
    options.name ?? (isTestEnv ? `quodo_test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` : 'quodo_canary_v1');

  const db = await createRxDatabase<QuodoCollections>({
    name: dbName,
    storage: storage as RxStorage<unknown, unknown>,
    multiInstance: !isTestEnv,
  });

  await db.addCollections({
    lists: { schema: taskListsSchema },
    tasks: { schema: tasksSchema },
    user_settings: { schema: userSettingsSchema },
  });

  // Seed default lists & settings on initial boot if empty
  const existingLists = await db.collections.lists.find().exec();
  if (existingLists.length === 0) {
    await db.collections.lists.bulkInsert(createSeedTaskLists());
  }

  const existingSettings = await db.collections.user_settings.findOne('default').exec();
  if (!existingSettings) {
    await db.collections.user_settings.insert(createDefaultUserSettings());
  }

  return db;
}

export function getSharedQuodoDatabase(): Promise<QuodoDatabase> {
  if (!dbPromise) {
    dbPromise = createQuodoDatabase();
  }
  return dbPromise;
}

export async function resetSharedQuodoDatabaseForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.close();
    } catch {
      // Ignore close errors in tests
    }
    dbPromise = null;
  }
}
