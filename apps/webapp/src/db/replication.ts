import type { CloudSyncProvider } from '@quodo/cloud-providers';
import { prepareQuery, type QuodoDatabase } from './rxdb.js';

const SYNCABLE_COLLECTIONS = ['lists', 'tasks', 'user_settings'] as const;

function sanitizeDocForPush(
  collectionName: string,
  doc: Record<string, unknown>
): Record<string, unknown> {
  if (collectionName === 'user_settings' && 'active_cloud_provider' in doc) {
    const clone = { ...doc };
    delete clone.active_cloud_provider;
    return clone;
  }
  return doc;
}

function mergeRemoteDocForLocal(
  collectionName: string,
  remoteDoc: Record<string, unknown>,
  localDoc?: Record<string, unknown>
): Record<string, unknown> {
  const clean = { ...remoteDoc };
  delete clean._deleted;
  if (collectionName === 'user_settings') {
    if (localDoc && localDoc.active_cloud_provider !== undefined) {
      clean.active_cloud_provider = localDoc.active_cloud_provider;
    } else {
      delete clean.active_cloud_provider;
    }
  }
  return clean;
}

export async function syncQuodoDatabaseWithRemote(
  db: QuodoDatabase,
  provider: CloudSyncProvider
): Promise<void> {
  if (!provider.isInitialized()) return;

  const remotePayloads = await provider.pull();
  const payloadByCol = new Map(remotePayloads.map((p) => [p.collection, p]));

  for (const colName of SYNCABLE_COLLECTIONS) {
    const collection = db.collections[colName];
    const remoteDocs = payloadByCol.get(colName)?.documents ?? [];

    const activeLocal = await collection.find().exec();
    const localMap = new Map<string, Record<string, unknown>>(
      activeLocal.map((d) => [d.primary, d.toJSON() as unknown as Record<string, unknown>])
    );

    try {
      const q = prepareQuery(
        collection.schema.jsonSchema as Parameters<typeof prepareQuery>[0],
        {
          selector: { _deleted: true },
          skip: 0,
          limit: 10000,
          sort: [{ id: 'asc' }],
        }
      );
      const tombstones = await (
        collection.storageInstance as unknown as {
          query: (prepared: unknown) => Promise<{ documents: unknown[] }>;
        }
      ).query(q);
      for (const t of tombstones.documents) {
        const record = t as unknown as Record<string, unknown>;
        if (typeof record.id === 'string') {
          localMap.set(record.id, record);
        }
      }
    } catch {
      // Ignore tombstone query errors on minimal mocks
    }

    const dedupRemote = new Map<string, Record<string, unknown>>();
    for (const rDoc of remoteDocs) {
      const record = rDoc as unknown as Record<string, unknown>;
      const id = String(record.id ?? '');
      if (!id) continue;
      const prev = dedupRemote.get(id);
      if (!prev || Number(record.updatedAt ?? 0) > Number(prev.updatedAt ?? 0)) {
        dedupRemote.set(id, record);
      }
    }

    const toUpsertLocal: Record<string, unknown>[] = [];
    const toPushRemote: Record<string, unknown>[] = [];

    for (const [id, remoteDoc] of dedupRemote.entries()) {
      const localDoc = localMap.get(id);
      const remoteTime = Number(remoteDoc.updatedAt ?? 0);
      const localTime = Number(localDoc?.updatedAt ?? 0);

      if (localDoc) {
        if (
          remoteTime > localTime ||
          (remoteTime === localTime && Boolean(remoteDoc._deleted) && !localDoc._deleted)
        ) {
          if (remoteDoc._deleted) {
            await collection.findOne(id).remove().catch(() => {});
          } else {
            toUpsertLocal.push(mergeRemoteDocForLocal(colName, remoteDoc, localDoc));
          }
        } else if (
          localTime > remoteTime ||
          (localTime === remoteTime && Boolean(localDoc._deleted) && !remoteDoc._deleted)
        ) {
          toPushRemote.push(sanitizeDocForPush(colName, localDoc));
        }
      } else if (!remoteDoc._deleted) {
        toUpsertLocal.push(mergeRemoteDocForLocal(colName, remoteDoc));
      }
    }

    for (const [id, localDoc] of localMap.entries()) {
      if (!dedupRemote.has(id) && !localDoc._deleted) {
        toPushRemote.push(sanitizeDocForPush(colName, localDoc));
      }
    }

    if (toUpsertLocal.length > 0) {
      await (collection as unknown as { bulkUpsert: (docs: unknown[]) => Promise<unknown> }).bulkUpsert(
        toUpsertLocal
      );
    }

    if (toPushRemote.length > 0) {
      await provider.push({
        collection: colName,
        documents: toPushRemote as unknown as Array<{ id: string; updatedAt: number }>,
      });
    }
  }
}
