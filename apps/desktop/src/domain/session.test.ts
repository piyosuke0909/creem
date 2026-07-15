import { describe, expect, it } from "vitest";
import { createLocalSession, deriveProjectName, makeDevelopmentPlan } from "./session";

describe("Creator Session", () => {
  it("turns an idea into a readable project name", () => {
    expect(deriveProjectName("【朝のルーティン】を動画にしたい")).toBe(
      "朝のルーティンを動画にしたい",
    );
    expect(deriveProjectName("   ")).toBe("新しいプロジェクト");
  });

  it("keeps every project isolated", () => {
    const first = createLocalSession({
      idea: "料理動画",
      platform: "youtube",
      targetDuration: 60,
    });
    const second = createLocalSession({
      idea: "旅行ショート",
      platform: "tiktok",
      targetDuration: 30,
    });
    expect(first.id).not.toBe(second.id);
    first.assets.push({
      id: crypto.randomUUID(),
      name: "clip.mp4",
      path: "clip.mp4",
      type: "video",
      createdAt: new Date().toISOString(),
    });
    expect(second.assets).toHaveLength(0);
  });

  it("builds an editable base in both creator apps without destructive actions", () => {
    const plan = makeDevelopmentPlan("codex", "動画を最初の形にして");
    expect(new Set(plan.changes.map((change) => change.targetApp))).toEqual(
      new Set(["canva", "premiere"]),
    );
    expect(plan.changes.some((change) => change.type === "create_sequence")).toBe(true);
    expect(plan.changes.every((change) => change.risk !== "destructive")).toBe(true);
    expect(plan.status).toBe("draft");
  });
});
