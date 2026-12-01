export function imageDownloadFilename(
  title: string,
  mime: string,
  copy = false,
) {
  const extension = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
  const originalExtension = /\.(jpe?g|png|gif|webp)$/i;
  const suffix = title.match(originalExtension)?.[1].toLowerCase();
  if (
    !copy &&
    (suffix === extension || (extension === "jpg" && suffix === "jpeg"))
  )
    return title;
  return (
    title.replace(originalExtension, "") +
    (copy ? "-副本" : "") +
    "." +
    extension
  );
}
