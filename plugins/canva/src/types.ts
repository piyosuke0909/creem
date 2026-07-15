export type EditChange = {
  id: string;
  type: "text" | "color" | "import" | string;
  label: string;
  description: string;
  value?: string;
};

export type BridgeRequest = {
  requestId: string;
  sourceRequestId?: string;
  sessionId: string;
  kind: "apply" | "undo";
  targetApp: "canva";
  plan?: {
    title: string;
    summary: string;
    changes: EditChange[];
  };
};

export type RequestResponse = {
  session: { id: string; projectName: string };
  requests: BridgeRequest[];
};

export type CreatorAsset = {
  id: string;
  name: string;
  path: string;
  type: "image";
  sourceApp: "canva";
  size?: number;
};
