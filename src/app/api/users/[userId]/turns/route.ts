import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;

  const rows = await prisma.conversationTurn.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { role: true, text: true },
  });

  return NextResponse.json(rows);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  await prisma.conversationTurn.deleteMany({ where: { userId } });
  return NextResponse.json({ deleted: true });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;
  const { turns } = (await req.json()) as {
    turns: { role: string; text: string }[];
  };

  if (!turns?.length) {
    return NextResponse.json({ error: "No turns provided" }, { status: 400 });
  }

  await prisma.conversationTurn.createMany({
    data: turns.map((t) => ({ userId, role: t.role, text: t.text })),
  });

  return NextResponse.json({ saved: turns.length });
}
