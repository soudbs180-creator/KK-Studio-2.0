import { Redirect } from "expo-router";
import { mobilePath } from "../../../application/mobileRoutes.ts";

export default function LegacyWorkflowLink() {
  return <Redirect href={mobilePath("connections")} />;
}
