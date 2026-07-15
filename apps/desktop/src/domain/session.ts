import type {
  CreateSessionInput,
  CreatorSession,
  EditPlan,
  ProviderId,
} from "./types";

export const CREATION_STEPS = [
  { id: "idea", label: "アイデア" },
  { id: "plan", label: "構成" },
  { id: "thumbnail", label: "サムネイル" },
  { id: "edit", label: "本編編集" },
  { id: "finish", label: "仕上げ" },
] as const;

export function deriveProjectName(idea: string): string {
  const normalized = idea
    .replace(/[\r\n]/g, " ")
    .replace(/[「」『』【】]/g, "")
    .trim();
  if (!normalized) return "新しいプロジェクト";
  return normalized.length > 24 ? `${normalized.slice(0, 24)}…` : normalized;
}

export function createLocalSession(input: CreateSessionInput): CreatorSession {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const projectName = input.projectName?.trim() || deriveProjectName(input.idea);

  return {
    id,
    projectName,
    idea: input.idea.trim(),
    platform: input.platform,
    targetDuration: input.targetDuration,
    currentApp: "none",
    nextApp: "canva",
    currentStep: "idea",
    completedSteps: ["project-created"],
    status: "idea",
    assets: [],
    permissions: [],
    messages: [
      {
        id: crypto.randomUUID(),
        role: "user",
        text: input.idea.trim(),
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: "アイデアを受け取りました。素材と届けたい相手を確認しながら、編集できる最初の形を作ります。",
        createdAt: now,
      },
    ],
    events: [
      {
        id: crypto.randomUUID(),
        action: "project_created",
        app: "none",
        status: "completed",
        createdAt: now,
      },
    ],
    projectPath: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function makeDevelopmentPlan(
  provider: ProviderId,
  prompt: string,
): EditPlan {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "最初の編集ベース",
    goal: prompt,
    summary:
      "結論が早く伝わる構成を作り、既存アプリで細部を手直しできる状態にします。",
    provider,
    protectedMoments: ["本人の体験や失敗談は削除しない"],
    status: "draft",
    createdAt: now,
    changes: [
      {
        id: crypto.randomUUID(),
        type: "create_sequence",
        label: "編集用シーケンスを複製",
        description: "元の作品を残したまま、CREEM編集用の複製を作ります。",
        targetApp: "premiere",
        risk: "safe",
      },
      {
        id: crypto.randomUUID(),
        type: "reorder",
        label: "見どころを冒頭へ",
        description: "完成イメージが伝わるカットを冒頭へ配置します。",
        targetApp: "premiere",
        startSeconds: 0,
        endSeconds: 8,
        risk: "review",
      },
      {
        id: crypto.randomUUID(),
        type: "caption",
        label: "字幕のベースを追加",
        description: "重要な発言に読みやすい短い字幕を追加します。",
        targetApp: "premiere",
        risk: "review",
      },
      {
        id: crypto.randomUUID(),
        type: "text",
        label: "サムネイル見出しを作成",
        description: "スマートフォンでも読める短い見出しをCanvaへ追加します。",
        targetApp: "canva",
        value: "最初に知りたかったこと",
        risk: "review",
      },
    ],
  };
}

