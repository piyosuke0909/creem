import { openDesign } from "@canva/design";
import type { BridgeRequest } from "./types";

const markerFor = (requestId: string) => `CREEM_REQUEST:${requestId}`;

export async function applyCanvaDraft(request: BridgeRequest): Promise<string> {
  if (!request.plan) throw new Error("編集案がありません。");
  const marker = markerFor(request.requestId);
  await openDesign({ type: "current_page" }, async (session) => {
    if (session.page.type !== "absolute" || session.page.locked) {
      throw new Error("現在のCanvaページは編集できません。");
    }
    const { page, helpers } = session;
    if (!page.dimensions) {
      throw new Error("Phase 1ではホワイトボード以外の固定サイズデザインを選んでください。");
    }
    const { width, height } = page.dimensions;
    const colorChange = request.plan!.changes.find((change) => change.type === "color");
    const backgroundColor = /^#[0-9a-f]{6}$/i.test(colorChange?.value || "")
      ? colorChange!.value!
      : "#F2D64B";
    const elements = [];

    const background = helpers.elementStateBuilder.createRectElement({
      top: 0,
      left: 0,
      width,
      height,
      fill: {
        colorContainer: { type: "solid", color: backgroundColor },
      },
    });
    elements.push(page.elements.insertAfter(undefined, background));

    const copy = request.plan!.changes
      .filter((change) => change.type === "text")
      .slice(0, 3);
    const lines = copy.length
      ? copy.map((change) => change.value || change.label)
      : [request.plan!.title];
    lines.forEach((text, index) => {
      const textState = helpers.elementStateBuilder.createTextElement({
        top: height * (0.24 + index * 0.2),
        left: width * 0.09,
        width: width * 0.82,
        text: {
          regions: [
            {
              text,
              formatting: {
                fontSize: Math.max(28, Math.min(72, width / 13 - index * 6)),
                color: "#171714",
                fontWeight: index === 0 ? "bold" : "semibold",
                textAlign: "center",
              },
            },
          ],
        },
      });
      elements.push(page.elements.insertAfter(undefined, textState));
    });

    const markerState = helpers.elementStateBuilder.createTextElement({
      top: 0,
      left: 0,
      width: 10,
      transparency: 1,
      text: { regions: [{ text: marker, formatting: { fontSize: 1, color: "#171714" } }] },
    });
    elements.push(page.elements.insertAfter(undefined, markerState));
    await helpers.group({ elements });
    // One sync means the whole CREEM draft is one native Canva Undo step.
    await session.sync();
  });
  return "Canvaの現在ページに、編集可能なCREEM Draftを1回のUndo単位で作成しました。";
}

export async function undoCanvaDraft(request: BridgeRequest): Promise<string> {
  if (!request.sourceRequestId) throw new Error("取り消す編集の記録がありません。");
  const marker = markerFor(request.sourceRequestId);
  let removed = false;
  await openDesign({ type: "current_page" }, async (session) => {
    if (session.page.type !== "absolute" || session.page.locked) {
      throw new Error("現在のCanvaページは編集できません。");
    }
    const groups = session.page.elements.filter((element) => element.type === "group");
    for (const group of groups) {
      const hasMarker = group.contents.toArray().some((element) =>
        element.type === "text" && element.text.readPlaintext() === marker,
      );
      if (hasMarker) {
        session.page.elements.delete(group);
        removed = true;
        break;
      }
    }
    if (removed) await session.sync();
  });
  if (!removed) {
    // Canva itself retains the previous sync as one native Undo operation.
    throw new Error("対象のCREEM Draftが現在ページにありません。Canvaの元に戻すも利用できます。");
  }
  return "CanvaのCREEM Draftを取り消しました。";
}
