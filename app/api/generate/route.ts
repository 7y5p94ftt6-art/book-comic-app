import { NextRequest, NextResponse } from "next/server";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const HORDE_URL = "https://aihorde.net/api/v2";

const STYLE_PROMPTS: Record<string, string> = {
  "graphic-novel":
    "modern graphic novel illustration, bold ink lines, expressive lighting, literary book adaptation, no text, no watermark",
  noir:
    "classic noir comic art, dramatic high contrast shadows, moody monochrome ink and gray tones, no text, no watermark",
  engraving:
    "19th century classic book engraving, fine crosshatching, vintage literary illustration, no text, no watermark",
  manga:
    "expressive Japanese manga panel art, dynamic angles, crisp screentones and ink work, no text, no watermark",
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generatePollinationsImage(
  prompt: string,
  timeoutMs = 15000
): Promise<string> {
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const encodedPrompt = encodeURIComponent(prompt.slice(0, 600));
    const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=512&height=512&nologo=true&seed=${seed}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return "";

    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return "";

    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    return `data:${contentType};base64,${base64}`;
  } catch {
    return "";
  }
}

async function generateHordeImage(
  prompt: string,
  hordeKey: string,
  timeoutMs = 25000
): Promise<string> {
  const apiKey = (hordeKey || "").trim() || "0000000000";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: apiKey,
    "Client-Agent": "BookComicApp:1.0:classroom",
  };

  try {
    const createRes = await fetch(`${HORDE_URL}/generate/async`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        prompt,
        params: {
          width: 512,
          height: 512,
          steps: 20,
          cfg_scale: 7,
          n: 1,
        },
        nsfw: false,
        censor_nsfw: true,
        trusted_workers: false,
        r2: true,
      }),
    });

    if (!createRes.ok) return "";
    const created = await createRes.json();
    const jobId: string | undefined = created?.id;
    if (!jobId) return "";

    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      await sleep(2500);

      const checkRes = await fetch(`${HORDE_URL}/generate/check/${jobId}`, {
        headers,
      });
      if (!checkRes.ok) continue;

      const checkData = await checkRes.json();
      if (checkData?.faulted) return "";

      if (checkData?.done) {
        const statusRes = await fetch(`${HORDE_URL}/generate/status/${jobId}`, {
          headers,
        });
        if (!statusRes.ok) return "";

        const statusData = await statusRes.json();
        const img = statusData?.generations?.[0]?.img;
        if (!img || typeof img !== "string") return "";

        return img.startsWith("http") ? img : `data:image/webp;base64,${img}`;
      }
    }

    return "";
  } catch {
    return "";
  }
}

async function generateFastImage(prompt: string, hordeKey: string): Promise<string> {
  const fastImg = await generatePollinationsImage(prompt, 15000);
  if (fastImg) return fastImg;

  return generateHordeImage(prompt, hordeKey, 25000);
}

async function buildTwoPanelsWithGroq(storyText: string) {
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  if (groqKey) {
    try {
      const systemPrompt = [
        "Ты методист и сценарист комиксов по русской классике для уроков литературы (RU / KZ).",
        "Разбей текст на ровно 2 кадра комикса. Верни ТОЛЬКО валидный JSON вида:",
        '{"panels":[{"panelNumber":1,"caption":"...","dialogue":"...","kzTranslation":"...","kzWordHint":"...","imagePrompt":"..."},{"panelNumber":2,"caption":"...","dialogue":"...","kzTranslation":"...","kzWordHint":"...","imagePrompt":"..."}]}',
        "imagePrompt пиши кратко на английском языке, описывая только сцену и персонажей без текста на картинке.",
      ].join(" ");

      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: storyText.trim() },
          ],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content === "string") {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed?.panels) && parsed.panels.length >= 2) {
            return parsed.panels.slice(0, 2).map((p: Record<string, unknown>, idx: number) => ({
              panelNumber: idx + 1,
              caption: String(p.caption || `Сцена ${idx + 1}`),
              dialogue: String(p.dialogue || storyText.trim()),
              kzTranslation: String(p.kzTranslation || "Аударма дайындалуда."),
              kzWordHint: String(p.kzWordHint || "Кілтті сөздерді талдаңыз."),
              imagePrompt: String(
                p.imagePrompt ||
                  `literary scene from classic story, scene ${idx + 1}, expressive characters`
              ),
            }));
          }
        }
      }
    } catch {
      // Переходим к резервному разбору на 2 кадра
    }
  }

  const trimmed = storyText.trim();
  const sentences = trimmed
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const part1 = sentences[0] || trimmed.slice(0, Math.ceil(trimmed.length / 2)) || trimmed;
  const part2 =
    sentences.slice(1).join(" ") ||
    trimmed.slice(Math.ceil(trimmed.length / 2)) ||
    trimmed;

  return [
    {
      panelNumber: 1,
      caption: "Завязка сцены",
      dialogue: part1,
      kzTranslation: "Көріністің басталуы мен кейіпкердің күйі.",
      kzWordHint: "Кейіпкер — герой; көрініс — сцена.",
      imagePrompt: `classic literature scene part 1, character in setting, ${part1.slice(0, 120)}`,
    },
    {
      panelNumber: 2,
      caption: "Развитие действия",
      dialogue: part2,
      kzTranslation: "Оқиғаның жалғасы және шиеленісі.",
      kzWordHint: "Оқиға — событие; шиеленіс — кульминация/напряжение.",
      imagePrompt: `classic literature scene part 2, dramatic moment, ${part2.slice(0, 120)}`,
    },
  ];
}
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const style = typeof body?.style === "string" ? body.style : "graphic-novel";
    const styleDesc = STYLE_PROMPTS[style] || STYLE_PROMPTS["graphic-novel"];
    const hordeKey = (process.env.AI_HORDE_API_KEY || "").trim() || "0000000000";

    if (typeof body?.singlePanelPrompt === "string" && body.singlePanelPrompt.trim()) {
      const fullPrompt = `${body.singlePanelPrompt.trim()}, ${styleDesc}`;
      const imageUrl = await generateFastImage(fullPrompt, hordeKey);
      return NextResponse.json({ imageUrl });
    }

    const storyText = typeof body?.storyText === "string" ? body.storyText.trim() : "";
    if (!storyText) {
      return NextResponse.json(
        { error: "Не передан текст отрывка." },
        { status: 400 }
      );
    }

    const draftPanels = await buildTwoPanelsWithGroq(storyText);

    const panelsWithImages = await Promise.all(
      draftPanels.map(async (panel:any) => {
        const fullPrompt = `${panel.imagePrompt}, ${styleDesc}`;
        const imageUrl = await generateFastImage(fullPrompt, hordeKey);
        return {
          ...panel,
          imageUrl,
        };
      })
    );

    return NextResponse.json({ panels: panelsWithImages });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Внутренняя ошибка при генерации комикса.",
      },
      { status: 500 }
    );
  }
}