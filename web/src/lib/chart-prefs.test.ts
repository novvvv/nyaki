import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_CHART_PREFS,
  parseChartPrefs,
  periodLabel,
  setChartPrefs,
} from "./chart-prefs";

describe("parseChartPrefs", () => {
  it("남긴 값이 없거나 깨졌으면 처음 값", () => {
    expect(parseChartPrefs(null)).toEqual(DEFAULT_CHART_PREFS);
    expect(parseChartPrefs("{not json")).toEqual(DEFAULT_CHART_PREFS);
    expect(parseChartPrefs("[1,2]")).toEqual(DEFAULT_CHART_PREFS);
  });

  it("모르는 값은 그 칸만 처음 값으로 둔다", () => {
    const raw = JSON.stringify({
      style: "pie",
      days: 7,
      maxColor: "red",
      showPeak: "yes",
    });
    expect(parseChartPrefs(raw)).toEqual(DEFAULT_CHART_PREFS);
  });

  it("맞는 값은 그대로, 색은 소문자로", () => {
    const raw = JSON.stringify({
      style: "line",
      days: 90,
      maxColor: "#FF8899",
      showPeak: true,
    });
    expect(parseChartPrefs(raw)).toEqual({
      style: "line",
      days: 90,
      showPeak: true,
      maxColor: "#ff8899",
    });
  });

  it("예전 이름(todayColor)으로 남긴 색은 MAX 색으로 이어 쓴다", () => {
    expect(
      parseChartPrefs(JSON.stringify({ todayColor: "#C77DCC" })).maxColor,
    ).toBe("#c77dcc");
  });
});

describe("setChartPrefs", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("바꾼 칸만 바꾸고 나머지는 남긴 값 그대로", () => {
    setChartPrefs({ style: "line" });
    setChartPrefs({ days: 14 });
    const saved = parseChartPrefs(
      window.localStorage.getItem("nyaki.dashboard.chart"),
    );
    expect(saved).toEqual({ ...DEFAULT_CHART_PREFS, style: "line", days: 14 });
  });

  it("다시 남길 때 예전 이름(todayColor)은 maxColor로 바뀐다", () => {
    window.localStorage.setItem(
      "nyaki.dashboard.chart",
      JSON.stringify({ todayColor: "#c77dcc" }),
    );
    setChartPrefs({ showPeak: true });
    const raw = JSON.parse(
      window.localStorage.getItem("nyaki.dashboard.chart") ?? "{}",
    );
    expect(raw.maxColor).toBe("#c77dcc");
    expect(raw.todayColor).toBeUndefined();
  });
});

describe("periodLabel", () => {
  it("14일은 2주로 읽는다", () => {
    expect(periodLabel(14)).toBe("최근 2주");
    expect(periodLabel(30)).toBe("최근 30일");
  });
});
