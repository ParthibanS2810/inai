import { evolutionProvider } from "./evolution-provider";
import { metaCloudProvider } from "./meta-provider";
import type { WhatsAppProvider } from "./types";

const PROVIDERS: Record<string, WhatsAppProvider> = {
  meta_cloud: metaCloudProvider,
  evolution: evolutionProvider,
};

export function getWhatsAppProvider(providerName: string): WhatsAppProvider {
  const provider = PROVIDERS[providerName];
  if (!provider) {
    throw new Error(`Unsupported WhatsApp provider: ${providerName}`);
  }
  return provider;
}
