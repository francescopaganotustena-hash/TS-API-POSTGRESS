declare module "lovable-agent-playwright-config/fixture" {
  export const test: unknown;
  export const expect: unknown;
}

declare module "lovable-agent-playwright-config/config" {
  export function createLovableConfig(config: Record<string, unknown>): Record<string, unknown>;
}
