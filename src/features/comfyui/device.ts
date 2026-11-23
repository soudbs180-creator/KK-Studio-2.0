export function supportsComfyDevice(
  device: Pick<
    Navigator,
    "userAgent" | "platform" | "maxTouchPoints"
  > = navigator,
): boolean {
  if (
    /Android|iPhone|iPad|iPod|Tablet|IEMobile|Windows Phone|webOS/i.test(
      device.userAgent,
    )
  )
    return false;
  // iPadOS can request the desktop Safari user agent.
  return !(device.platform === "MacIntel" && device.maxTouchPoints > 1);
}
