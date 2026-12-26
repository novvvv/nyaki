import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  fetchDueCounts,
  fetchDueWords,
  fetchFeatures,
  fetchProgress,
  pushGrades,
  streamChat,
  updateSettings,
  uploadWordPhoto,
} from "./api-client";

/**
 * 서버 계약 검증.
 *
 * 서버는 snake_case, 웹은 camelCase다. 이 경계에서 필드를 하나 빠뜨리면
 * 화면에는 0이나 undefined가 조용히 흐른다 — 실제로 srs_interval_days가
 * 매핑에서 빠져 암기율이 전부 0으로 나온 적이 있다.
 */

const TOKEN = "test-token";

function mockJson(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockJson({}));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchDueWords", () => {
  const apiWord = {
    id: "w1",
    word_book_id: "b1",
    term: "cat",
    meaning: "고양이",
    memorization_status: "memorized",
    is_bookmarked: true,
    tags: ["기초"],
    srs_interval_days: 8,
    srs_learning_step: null,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-09-01T00:00:00Z",
    is_deleted: false,
  };

  it("카드와 단어 내용, 예상 간격을 함께 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({
        cards: [
          {
            id: "w1:recall",
            kind: "recall",
            word: apiWord,
            preview: { again_seconds: 600, good_seconds: 1728000 },
          },
        ],
      }),
    );

    const result = await fetchDueWords(TOKEN, 30);

    expect(result.cards[0].id).toBe("w1:recall");
    expect(result.cards[0].kind).toBe("recall");
    expect(result.cards[0].word).toMatchObject({
      id: "w1",
      wordBookId: "b1",
      srsIntervalDays: 8,
      isBookmarked: true,
    });
    expect(result.cards[0].preview).toEqual({
      againSeconds: 600,
      goodSeconds: 1728000,
    });
  });

  it("limit을 쿼리로 보내고 토큰을 헤더에 싣는다", async () => {
    const fetchMock = mockJson({ cards: [] });
    vi.stubGlobal("fetch", fetchMock);

    await fetchDueWords(TOKEN, 42);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/v1/review/due?limit=42");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${TOKEN}`,
    );
  });

  it("cards가 없는 응답도 견딘다", async () => {
    vi.stubGlobal("fetch", mockJson({}));
    await expect(fetchDueWords(TOKEN, 10)).resolves.toEqual({ cards: [] });
  });
});

describe("fetchDueCounts", () => {
  it("단어장별 개수를 camelCase로 바꾼다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({ total: 12, by_book: { b1: 7, b2: 5 } }),
    );

    await expect(fetchDueCounts(TOKEN)).resolves.toEqual({
      total: 12,
      byBook: { b1: 7, b2: 5 },
    });
  });
});

describe("fetchProgress", () => {
  it("하루 한도와 복습 흐름을 함께 읽는다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({
        churu_balance: 5,
        capelin_balance: 2,
        completed_today: ["pet_cat"],
        daily_new_limit: 10,
        daily_review_limit: 9999,
        learning_steps: [1, 10],
        relearning_steps: [10],
        graduating_interval_days: 1,
      }),
    );

    await expect(fetchProgress(TOKEN)).resolves.toEqual({
      churuBalance: 5,
      capelinBalance: 2,
      completedToday: ["pet_cat"],
      dailyNewLimit: 10,
      dailyReviewLimit: 9999,
      learningSteps: [1, 10],
      relearningSteps: [10],
      graduatingIntervalDays: 1,
    });
  });
});

describe("updateSettings", () => {
  it("보낸 항목만 본문에 담는다 — 나머지는 서버가 그대로 둔다", async () => {
    const fetchMock = mockJson({
      churu_balance: 0,
      capelin_balance: 0,
      completed_today: [],
      daily_new_limit: 25,
      daily_review_limit: 9999,
      learning_steps: [],
      relearning_steps: [],
      graduating_interval_days: 1,
    });
    vi.stubGlobal("fetch", fetchMock);

    await updateSettings(TOKEN, { dailyNewLimit: 25 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/v1/progress/settings");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({ daily_new_limit: 25 });
  });

  it("빈 문자열도 그대로 보낸다 — '단계 끄기'를 뜻한다", async () => {
    const fetchMock = mockJson({
      churu_balance: 0,
      capelin_balance: 0,
      completed_today: [],
      daily_new_limit: 10,
      daily_review_limit: 9999,
      learning_steps: [],
      relearning_steps: [],
      graduating_interval_days: 1,
    });
    vi.stubGlobal("fetch", fetchMock);

    await updateSettings(TOKEN, { learningSteps: "" });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      learning_steps: "",
    });
  });
});

describe("pushGrades", () => {
  it("채점 묶음을 snake_case로 보낸다", async () => {
    const fetchMock = mockJson({ applied: 2, skipped: 0, missing: 0 });
    vi.stubGlobal("fetch", fetchMock);

    await pushGrades(TOKEN, [
      {
        id: "log-1",
        wordId: "w1",
        cardId: "w1:recognition",
        grade: "good",
        reviewedAt: "2026-09-23T12:00:00.000Z",
      },
      {
        id: "log-2",
        wordId: "w2",
        grade: "again",
        reviewedAt: "2026-09-23T12:00:05.000Z",
      },
    ]);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.grades).toHaveLength(2);
    expect(body.grades[0]).toEqual({
      id: "log-1",
      word_id: "w1",
      card_id: "w1:recognition",
      grade: "good",
      reviewed_at: "2026-09-23T12:00:00.000Z",
    });
  });

  it("서버가 실패를 주면 예외로 올린다 — 조용히 넘어가면 복습이 사라진다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ detail: "Not Found" }),
      }),
    );

    await expect(pushGrades(TOKEN, [])).rejects.toThrow("Not Found");
  });
});

describe("uploadWordPhoto", () => {
  const apiWord = {
    id: "w1",
    word_book_id: "b1",
    term: "猫",
    meaning: "고양이",
    photo_url: "https://r2.test/get/u/a/w/x/p.webp",
    memorization_status: "unmemorized",
    is_bookmarked: false,
    tags: [],
    srs_interval_days: 0,
    srs_learning_step: null,
    created_at: "2026-11-23T00:00:00Z",
    updated_at: "2026-11-23T00:00:00Z",
    is_deleted: false,
  };

  it("주소를 받아 R2에 바로 올리고, 키로 단어에 붙인다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          upload_url: "https://r2.test/put/u/a/w/x/p.webp?sig=1",
          key: "u/a/w/x/p.webp",
          content_type: "image/webp",
        }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => apiWord });
    vi.stubGlobal("fetch", fetchMock);

    const photo = new Blob(["x".repeat(10)], { type: "image/webp" });
    const word = await uploadWordPhoto(TOKEN, "w1", photo);

    const [ticketUrl, ticketInit] = fetchMock.mock.calls[0];
    expect(ticketUrl).toMatch(/\/v1\/words\/w1\/photo\/upload-url$/);
    expect(JSON.parse(ticketInit.body)).toEqual({
      content_type: "image/webp",
      size: 10,
    });

    // R2에는 우리 토큰을 싣지 않는다 — 서명된 주소 하나로 간다.
    const [putUrl, putInit] = fetchMock.mock.calls[1];
    expect(putUrl).toBe("https://r2.test/put/u/a/w/x/p.webp?sig=1");
    expect(putInit.method).toBe("PUT");
    expect(putInit.headers).toEqual({ "Content-Type": "image/webp" });
    expect(putInit.body).toBe(photo);

    const [attachUrl, attachInit] = fetchMock.mock.calls[2];
    expect(attachUrl).toMatch(/\/v1\/words\/w1\/photo$/);
    expect(JSON.parse(attachInit.body)).toEqual({ key: "u/a/w/x/p.webp" });

    expect(word.photoUrl).toBe("https://r2.test/get/u/a/w/x/p.webp");
  });

  it("R2 업로드가 실패하면 붙이지 않고 알린다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          upload_url: "https://r2.test/put/x",
          key: "k",
          content_type: "image/webp",
        }),
      })
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      uploadWordPhoto(TOKEN, "w1", new Blob(["x"], { type: "image/webp" })),
    ).rejects.toThrow("사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("fetchFeatures", () => {
  it("AI 티켓을 camelCase로 옮긴다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({
        card_photos: true,
        photo_limit: null,
        photos_used: 3,
        ai_chat: true,
        ai_tickets: 300,
        ai_tickets_left: 287,
        ai_tickets_reset_at: "2027-01-26T03:00:00Z",
      }),
    );
    const features = await fetchFeatures(TOKEN);
    expect(features.aiChat).toBe(true);
    expect(features.aiTickets).toEqual({
      limit: 300,
      left: 287,
      resetsAt: "2027-01-26T03:00:00Z",
    });
  });

  it("AI 칸이 없는 예전 서버면 잠긴 것으로 본다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({ card_photos: false, photo_limit: 0, photos_used: 0 }),
    );
    const features = await fetchFeatures(TOKEN);
    expect(features.aiChat).toBe(false);
    expect(features.aiTickets).toEqual({ limit: 0, left: 0, resetsAt: null });
  });
});

describe("streamChat", () => {
  /** 서버가 보내는 SSE를 주어진 토막으로 잘라 흘려보내는 응답 */
  function sse(pieces: string[], status = 200) {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const piece of pieces) controller.enqueue(encoder.encode(piece));
        controller.close();
      },
    });
    return vi.fn().mockResolvedValue(
      new Response(body, {
        status,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
  }

  const event = (payload: unknown) => `data: ${JSON.stringify(payload)}\n\n`;

  it("글자 조각을 차례로 넘기고, 끝나면 남은 티켓을 돌려준다", async () => {
    const all =
      event({ type: "text", text: "猫(ねこ)는 " }) +
      event({ type: "text", text: "고양이다냥." }) +
      event({
        type: "done",
        tickets: { limit: 300, left: 299, resets_at: "2027-01-26T03:00:00Z" },
      });
    // 사건 중간에서 끊겨 와도 이어 붙여 읽는다.
    const fetchMock = sse([all.slice(0, 17), all.slice(17, 60), all.slice(60)]);
    vi.stubGlobal("fetch", fetchMock);

    const texts: string[] = [];
    const end = await streamChat(
      TOKEN,
      [{ role: "user", content: "猫는 뭐야?" }],
      (text) => texts.push(text),
    );

    expect(texts.join("")).toBe("猫(ねこ)는 고양이다냥.");
    expect(end).toEqual({
      type: "done",
      tickets: { limit: 300, left: 299, resetsAt: "2027-01-26T03:00:00Z" },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/v1\/ai\/chat$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(init.body)).toEqual({
      messages: [{ role: "user", content: "猫는 뭐야?" }],
    });
  });

  it("거절이면 안내 문구를 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      sse([event({ type: "refusal", message: "그건 답할 수 없다냥." })]),
    );
    const end = await streamChat(TOKEN, [{ role: "user", content: "?" }], () => {});
    expect(end).toEqual({ type: "refusal", message: "그건 답할 수 없다냥." });
  });

  it("끝 사건 없이 끊기면 실패로 본다", async () => {
    vi.stubGlobal("fetch", sse([event({ type: "text", text: "반쯤" })]));
    const end = await streamChat(TOKEN, [{ role: "user", content: "?" }], () => {});
    expect(end.type).toBe("error");
  });

  it("서버가 처음부터 막으면 그 말로 ApiError를 던진다", async () => {
    vi.stubGlobal(
      "fetch",
      mockJson({ detail: "이번 달 티켓 300장을 다 썼어요. 1월 26일에 다시 채워져요." }, 429),
    );
    const error = await streamChat(
      TOKEN,
      [{ role: "user", content: "?" }],
      () => {},
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(429);
    expect((error as ApiError).message).toMatch(/티켓 300장을 다 썼어요/);
  });
});
