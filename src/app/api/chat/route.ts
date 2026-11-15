import { NextResponse } from "next/server";
import { askGemini } from "@/utils/gemini";

export async function POST(req: Request) {
  try {
    const { question } = await req.json();
    if (!question) {
      return NextResponse.json(
        { answer: "Pertanyaan tidak boleh kosong." },
        { status: 400 }
      );
    }

    const answer = await askGemini(question);

    return NextResponse.json({ answer });
  } catch (error) {
    console.error("Error di route.ts:", error);
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan tidak diketahui.";
    return NextResponse.json(
      { answer: `Oops, ada masalah di server: ${errorMessage}` },
      { status: 500 }
    );
  }
}
