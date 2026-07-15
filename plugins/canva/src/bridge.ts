import type { CreatorAsset, RequestResponse } from "./types";

const BRIDGE = "http://127.0.0.1:38321";

export async function fetchRequests(pairingCode: string): Promise<RequestResponse> {
  const response = await fetch(
    `${BRIDGE}/v1/requests?pairingCode=${encodeURIComponent(pairingCode)}&app=canva`,
  );
  const payload = (await response.json()) as RequestResponse & { error?: string };
  if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}

export async function completeRequest(
  requestId: string,
  pairingCode: string,
  success: boolean,
  detail: string,
): Promise<void> {
  const response = await fetch(`${BRIDGE}/v1/requests/${requestId}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pairingCode, success, detail }),
  });
  if (!response.ok) throw new Error(`CREEMへ結果を返せませんでした (${response.status})`);
}

export async function importCanvaAsset(
  pairingCode: string,
  name: string,
  blob: Blob,
): Promise<CreatorAsset> {
  const response = await fetch(
    `${BRIDGE}/v1/assets/import?pairingCode=${encodeURIComponent(pairingCode)}&name=${encodeURIComponent(name)}`,
    {
      method: "POST",
      headers: { "Content-Type": blob.type || "image/png" },
      body: blob,
    },
  );
  const payload = (await response.json()) as { asset?: CreatorAsset; error?: string };
  if (!response.ok || !payload.asset) {
    throw new Error(payload.error || `CREEMへ素材を追加できませんでした (${response.status})`);
  }
  return payload.asset;
}
