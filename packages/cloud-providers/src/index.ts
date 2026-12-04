import {
  MockCloudSyncProvider,
  type CloudSyncProvider,
  type SyncStatus,
  type CollectionRoute,
} from '@qozara/cloud-sync';
import {
  GoogleDriveSheetsCloudSyncProvider,
  type GoogleHttpClient,
} from '@qozara/cloud-sync-google';
import { QuodoTasksSpreadsheetSchema } from './schemas.js';
import { quodoCollectionSerializers, tasksSerializer, listsSerializer } from './serializers.js';

export {
  MockCloudSyncProvider,
  QuodoTasksSpreadsheetSchema,
  quodoCollectionSerializers,
  tasksSerializer,
  listsSerializer,
  type CloudSyncProvider,
  type SyncStatus,
};

export const DEFAULT_QUODO_GOOGLE_ROUTES: Record<string, CollectionRoute> = {
  tasks: {
    target: 'tabular',
    documentKey: 'quodo_tasks',
    documentTitle: 'Quodo Tasks',
    tabName: 'tasks',
  },
  lists: {
    target: 'tabular',
    documentKey: 'quodo_tasks',
    documentTitle: 'Quodo Tasks',
    tabName: 'lists',
  },
  user_settings: {
    target: 'blob',
    filename: 'settings.json',
  },
};

export interface QuodoGoogleCloudSyncProviderOptions {
  httpClient?: GoogleHttpClient;
  routes?: Record<string, CollectionRoute>;
  getAccessToken?: () => string | null;
  onTokenRefresh?: () => Promise<string>;
  now?: () => number;
}

export class QuodoGoogleCloudSyncProvider extends GoogleDriveSheetsCloudSyncProvider {
  constructor(options?: QuodoGoogleCloudSyncProviderOptions) {
    super({
      id: 'google-drive-sheets',
      name: 'Google Drive / Sheets BYOS Adapter',
      description: 'Direct synchronization to personal Quodo Tasks Google Sheet',
      httpClient: options?.httpClient,
      routes: options?.routes ?? { ...DEFAULT_QUODO_GOOGLE_ROUTES },
      serializers: quodoCollectionSerializers,
      blobDriverOptions: {
        enableLegacyRootMigration: false,
        multipartBoundary: '-------quodo_blob_boundary',
      },
      tabularDriverOptions: {
        appId: 'quodo',
        defaultSchema: QuodoTasksSpreadsheetSchema,
        schemasByDocType: {
          tasks_workbook: QuodoTasksSpreadsheetSchema,
        },
        migrationsByDocType: {
          tasks_workbook: [],
        },
        docTypeResolver: () => ({
          docType: 'tasks_workbook',
          schema: QuodoTasksSpreadsheetSchema,
        }),
        tabMatcher: (tabTitles) =>
          tabTitles.includes('tasks') || tabTitles.includes('lists')
            ? QuodoTasksSpreadsheetSchema
            : undefined,
        appPropertyDocTypeKey: 'quodo_doc_type',
        docTypesForLinks: ['tasks_workbook'],
        metaSheetName: '_quodo_meta',
        metaBannerText: 'QUODO CANARY SYSTEM FILE - DO NOT DELETE',
        metaDescription: 'Quodo Canary System Metadata',
        autoCreateMissingTabOnWrite: true,
      },
      getAccessToken: options?.getAccessToken,
      onTokenRefresh: options?.onTokenRefresh,
      now: options?.now,
    });
  }
}
