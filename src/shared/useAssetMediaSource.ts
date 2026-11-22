import { useEffect, useState } from "react";
import { loadStoredAsset } from "../features/creation/index.ts";

/** Resolve one content-addressed reference without showing the preceding object's bytes. */
export function useAssetMediaSource(source?: string) {
  const shared = source?.startsWith("kk-asset:") ? source.slice(9) : undefined;
  const [record, setRecord] = useState<{
    id: string;
    url: string;
    error: string;
  }>();
  useEffect(() => {
    if (!shared) return;
    let active = true;
    void loadStoredAsset(shared)
      .then((asset) => {
        if (active)
          setRecord({
            id: shared,
            url: asset?.preview ?? "",
            error: asset ? "" : "共享原件缺失",
          });
      })
      .catch(() => {
        if (active)
          setRecord({
            id: shared,
            url: "",
            error: "共享原件已移动或内容已改变",
          });
      });
    return () => {
      active = false;
    };
  }, [shared]);
  return shared
    ? {
        url: record?.id === shared ? record.url : "",
        error: record?.id === shared ? record.error : "",
      }
    : { url: source ?? "", error: "" };
}
