import fs from "fs";
import path from "path";

export interface AuditEntry {
  timestamp: string;
  type: "message" | "tool_call" | "gate_decision" | "data_check" | "text_sent";
  detail: unknown;
}

const entries: AuditEntry[] = [];

export function logEvent(type: AuditEntry["type"], detail: unknown): void {
  entries.push({ timestamp: new Date().toISOString(), type, detail });
}

export function getAuditLog(): AuditEntry[] {
  return entries;
}

export function writeAuditLogToFile(scenarioId: string): string {
  const dir = path.join(process.cwd(), "data", "audit-logs");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${scenarioId}-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify(entries, null, 2));
  return file;
}
