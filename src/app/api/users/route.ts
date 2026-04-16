import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const profiles = await prisma.userProfile.findMany({
    orderBy: { createdAt: "desc" },
    select: { userId: true, name: true, targetLanguage: true, level: true, createdAt: true },
  });
  return NextResponse.json(profiles);
}

export async function POST(req: NextRequest) {
  const { name, targetLanguage, level } = (await req.json()) as {
    name?: string;
    targetLanguage?: string;
    level?: string;
  };

  if (!name?.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const userId = crypto.randomUUID();

  const profile = await prisma.userProfile.create({
    data: {
      userId,
      name: name.trim(),
      targetLanguage: targetLanguage ?? "ko",
      level: level ?? "L1",
    },
    select: { userId: true, name: true, targetLanguage: true, level: true, createdAt: true },
  });

  return NextResponse.json(profile, { status: 201 });
}
