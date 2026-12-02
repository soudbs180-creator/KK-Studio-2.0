export const releaseEndpoint =
  "https://api.github.com/repos/soudbs180-creator/KK-Studio-2.0/releases/latest";
export const releaseList =
  "https://github.com/soudbs180-creator/KK-Studio-2.0/releases";
const timeoutKey = "kk:release-network-timeout";
export const timeoutOptions = [15, 30, 60] as const;

export function readNetworkTimeout(): number {
  try {
    const stored = Number(localStorage.getItem(timeoutKey));
    return timeoutOptions.find((value) => value === stored) ?? 60;
  } catch {
    return 60;
  }
}

export function saveNetworkTimeout(value: number) {
  if (!timeoutOptions.some((option) => option === value))
    throw new Error("无效的超时时间");
  localStorage.setItem(timeoutKey, String(value));
}
