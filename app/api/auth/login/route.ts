import bcrypt from "bcryptjs";
import { z } from "zod";
import { ApiError, handle, ok, parse, readJson } from "@/lib/api";
import { setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/db";

const Body = z.object({ email: z.string().email(), password: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const { email, password } = parse(Body, await readJson(req));
  const t = await prisma.therapist.findUnique({ where: { email: email.toLowerCase() } });
  if (!t || !(await bcrypt.compare(password, t.password))) {
    throw new ApiError(401, "bad_credentials", "Email or password is not right");
  }
  await setSessionCookie(t.id);
  return ok({ ok: true, name: t.name });
});
