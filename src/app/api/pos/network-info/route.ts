import os from "node:os";
import { connection } from "next/server";
import { jsonNoStore } from "@/lib/server/http-helpers";

export async function GET() {
  await connection();
  const interfaces = os.networkInterfaces();
  const lanIps: string[] = [];

  for (const netList of Object.values(interfaces)) {
    if (!netList) continue;
    for (const net of netList) {
      if (net.family === "IPv4" && !net.internal && net.address) {
        if (!lanIps.includes(net.address)) {
          lanIps.push(net.address);
        }
      }
    }
  }

  return jsonNoStore({
    ok: true,
    lanIps,
    port: 3000,
  });
}
