export const MEMORY_LIMIT = 200;
export const MEMORY_RECORD_LIMIT = 10000;
export const memoryScopes = {
  global: "用户（跨项目）",
  project: "当前项目",
  session: "当前会话",
} as const;
export const memoryTypes = {
  user_preference: "偏好",
  user_habit: "习惯",
  user_constraint: "约束",
  user_profile: "画像",
} as const;
export type MemoryScope = keyof typeof memoryScopes;
export type MemoryType = keyof typeof memoryTypes;
export interface ManualMemoryInput {
  scope: MemoryScope;
  projectId?: string;
  memoryType: MemoryType;
  content: string;
}
export interface ManualMemory extends ManualMemoryInput {
  id: string;
  createdAt: number;
  source: "manual_user";
}
export function memoryFingerprint(content: string): string {
  return content.toLowerCase().replace(/[\s\p{P}]/gu, "");
}
export function hasMemoryCredential(content: string): boolean {
  return /密码|口令|密钥|令牌|验证码|私钥|api[\s_-]*key|access[\s_-]*token|refresh[\s_-]*token|client[\s_-]*secret|bearer\s+\S+|sk-[a-z0-9_-]+/i.test(
    content,
  );
}
