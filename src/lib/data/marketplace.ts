import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { CHANNEL_ORDER, DEFAULT_FEES, type ChannelFee } from "@/lib/marketplaces";

export async function getFees(): Promise<ChannelFee[]> {
  const rows = await getDb().query.marketplaceFees.findMany();
  const map = new Map(rows.map((r) => [r.channel, r]));
  return DEFAULT_FEES.map((d) => {
    const r = map.get(d.channel);
    return r
      ? { channel: r.channel, label: r.label, tiers: r.tiers, minFee: r.minFee, fixedCapPct: r.fixedCapPct, notes: r.notes, verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null }
      : d;
  }).sort((a, b) => CHANNEL_ORDER.indexOf(a.channel) - CHANNEL_ORDER.indexOf(b.channel));
}

export async function getSimulations(companyId: number, clientId: string | null, limit = 30) {
  const s = schema.marketplaceSimulations;
  return getDb().query.marketplaceSimulations.findMany({
    where: clientId ? and(eq(s.companyId, companyId), eq(s.clientId, clientId)) : and(eq(s.companyId, companyId), isNull(s.clientId)),
    orderBy: [desc(s.createdAt)],
    limit,
  });
}
