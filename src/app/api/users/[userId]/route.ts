import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params;

  if (!userId) {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }

  // Cascade delete: deleting the profile removes all turns, vocabulary, and mistakes
  await prisma.userProfile.delete({ where: { userId } });

  return NextResponse.json({ success: true });
}
