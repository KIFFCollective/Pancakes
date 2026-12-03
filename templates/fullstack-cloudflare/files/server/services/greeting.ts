// Business logic lives in server/services; pages and routes stay thin (TECH_STACK 2.6).
export function greeting(base: string, name?: string): string {
  return name ? `${base}, ${name}!` : base;
}
