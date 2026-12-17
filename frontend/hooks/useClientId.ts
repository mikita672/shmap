import { useRef } from "react";
import { hashKey } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";

interface KeptClientId {
  hash: string;
  clientId: string;
}

export function useClientId() {
  const keptRef = useRef<KeptClientId | null>(null);

  const clientIdFor = (payload: unknown) => {
    const hash = hashKey([payload]);
    if (keptRef.current?.hash !== hash) {
      keptRef.current = { hash, clientId: Crypto.randomUUID() };
    }
    return keptRef.current.clientId;
  };

  const reset = () => {
    keptRef.current = null;
  };

  return { clientIdFor, reset };
}
