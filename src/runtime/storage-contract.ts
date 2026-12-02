import { SETTINGS_STORAGE_KEY } from "../domain/settings.ts";
import { MODEL_PROVIDER_STORAGE_KEY } from "../domain/modelProvider.ts";

/** Only non-sensitive preferences may use these browser keys. */
export const BROWSER_STORAGE_KEYS = {
  settings: SETTINGS_STORAGE_KEY,
  desktopUpdate: "kk-studio-next:desktop-update:v1",
  modelProvider: MODEL_PROVIDER_STORAGE_KEY,
  googleLoginMode: "kk-google-login-mode",
  googleBridgeUrl: "kk-google-bridge-url",
  providerConnections: "kk-studio-next:provider-connections:v1",
  assetCollections: "kk-studio-next:asset-collections:v1",
  assetTrash: "kk-studio-next:asset-trash:v1",
  collectionPositions: "kk-studio-next:collection-position:v1",
  companion: "kk-studio-next:companion:v1",
  gatewayRouting: "kk-studio-next:gateway-routing:v1",
  superagent: "kk-studio-next:superagent:v1",
  ontologyCertification: "kk-studio-next:ontology-certification:v1",
  /** Onboarding config is strictly validated and never contains credentials. */
  onboarding: "kk-studio-next:onboarding:v1",
} as const;

/** Relative to the desktop application data root; never relative to the repo. */
export const DESKTOP_DATA_DIRECTORIES = {
  app: "app",
  providers: "providers",
  profile: "profile",
  memory: "memory",
  projects: "projects",
  conversations: "conversations",
  assets: "assets",
  models: "models",
  comfyui: "comfyui",
  cache: "cache",
  backups: "backups",
  logs: "logs",
} as const;

export const CREDENTIAL_SERVICE = "com.kkstudio.provider";
