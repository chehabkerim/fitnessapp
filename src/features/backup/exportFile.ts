// The backup file: the same JSON as Settings → Export (all tables plus photos as base64). Shared by the file
// export/import and the Google Drive backup.
import { EXPORT_FORMAT, EXPORT_VERSION, flushNow, type ExportFile, type Repos } from '@/db';
import { photos } from '@/platform/photos';

export async function buildExportFile(repos: Repos): Promise<ExportFile> {
  const tables = repos.data.exportTables();
  const ids = [...(tables.exercises as { photoId?: string | null }[]), ...(tables.settings as { profilePhotoId?: string | null }[]).map((s) => ({ photoId: s.profilePhotoId }))]
    .map((e) => e.photoId)
    .filter((x): x is string => !!x);
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), tables, photos: await photos.exportAll(ids) };
}

/** Replaces everything on this device with the file (photos included), then saves straight away. */
export async function restoreExportFile(repos: Repos, file: ExportFile): Promise<void> {
  await photos.clear();
  await photos.importAll(file.photos);
  repos.data.importTables(file);
  await flushNow();
}
