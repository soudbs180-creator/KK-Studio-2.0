export async function installDesktopUpdate(
  update: { download(): Promise<void>; install(): Promise<void> },
  saveChanges: () => Promise<void>,
  alreadyDownloaded = false,
) {
  if (!alreadyDownloaded) await update.download();
  await saveChanges();
  await update.install();
}
