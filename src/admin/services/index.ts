import type { DataService } from './DataService';
import { MockDataService } from './MockDataService';
import { SupabaseDataService } from './SupabaseDataService';

const mode = import.meta.env.VITE_DATA_SERVICE || 'mock';

export const adminDataService: DataService =
  mode === 'supabase' ? new SupabaseDataService() : new MockDataService();

export * from './DataService';

