export type TestBotPixel = Readonly<{ x: number; y: number; color: string; botId: number }>;

/** Deterministic, local-only bot activity. These pixels must never be sent to the API. */
export function getTestBotPixel(botId: number, tick: number): TestBotPixel {
  if (!Number.isInteger(botId) || botId < 0 || botId > 2) throw new RangeError("botId must be 0, 1, or 2");
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError("tick must be a non-negative safe integer");

  if (botId === 0) {
    const angle = tick * 0.19;
    return { x: Math.round(Math.cos(angle) * 18), y: Math.round(Math.sin(angle) * 18), color: "#c7f36b", botId };
  }
  if (botId === 1) {
    const step = tick % 144;
    return { x: 12 + (step % 12), y: 12 + Math.floor(step / 12), color: step % 2 ? "#3985f6" : "#31b7a5", botId };
  }
  const step = tick % 40;
  return { x: -20 + step, y: 20 - step, color: step % 2 ? "#e65baf" : "#ff8b3d", botId };
}
