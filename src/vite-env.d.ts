/// <reference types="vite/client" />

declare const __KK_BUILD_IDENTITY__:
  | {
      readonly branch: string;
      readonly commitSha: string;
      readonly shortSha: string;
      readonly dirty: boolean;
      readonly penShortSha: string;
      readonly builtAt: string;
    }
  | undefined;
