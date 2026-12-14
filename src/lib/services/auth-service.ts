import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { User, Follow } from "@/lib/models";
import { ApiError, conflict, unauthorized } from "@/lib/errors";
import { publicUser, type PublicUser } from "@/lib/serialize";
import type { registerSchema, loginSchema, changePasswordSchema } from "@/lib/schemas";
import type { z } from "zod";

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export async function registerUser(input: RegisterInput): Promise<{ user: PublicUser; userId: string; email: string }> {
  await connectDB();
  const existing = await User.findOne({
    $or: [{ email: input.email }, { username: input.username }],
  })
    .select("_id email username")
    .lean();
  if (existing) {
    const field = existing.email === input.email ? "email" : "username";
    throw conflict(`That ${field} is already taken.`);
  }
  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({
    email: input.email,
    username: input.username,
    passwordHash,
    displayName: input.displayName || input.username,
  });
  return { user: publicUser(user.toObject()), userId: user._id.toString(), email: user.email };
}

export async function loginUser(input: LoginInput): Promise<{ user: PublicUser; userId: string; email: string }> {
  await connectDB();
  const user = await User.findOne({ email: input.email }).select("+passwordHash").lean();
  if (!user) throw unauthorized("Incorrect email or password.");
  const ok = await bcrypt.compare(input.password, user.passwordHash);
  if (!ok) throw unauthorized("Incorrect email or password.");
  return { user: publicUser(user), userId: user._id.toString(), email: user.email };
}

export async function getMe(userId: string): Promise<PublicUser | null> {
  await connectDB();
  const user = await User.findById(userId).lean();
  return user ? publicUser(user) : null;
}

export async function getMeFull(userId: string) {
  await connectDB();
  const user = await User.findById(userId).lean();
  if (!user) return null;
  return {
    ...publicUser(user),
    email: user.email,
    isPrivate: user.isPrivate,
    closeFriends: user.closeFriends.map((c: Types.ObjectId) => c.toString()),
    notifPrefs: user.notifPrefs,
  };
}

export async function changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
  await connectDB();
  const user = await User.findById(userId).select("+passwordHash").lean();
  if (!user) throw unauthorized();
  const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!ok) throw unauthorized("Current password is incorrect.");
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await User.updateOne({ _id: userId }, { $set: { passwordHash } });
}

export async function updateProfile(userId: string, patch: Record<string, unknown>) {
  await connectDB();
  const allowed: Record<string, unknown> = {};
  for (const key of ["displayName", "bio", "link", "avatarHue", "isPrivate"] as const) {
    if (key in patch) allowed[key] = patch[key];
  }
  if (patch.notifPrefs && typeof patch.notifPrefs === "object") {
    for (const [k, v] of Object.entries(patch.notifPrefs as Record<string, unknown>)) {
      allowed[`notifPrefs.${k}`] = v;
    }
  }
  if (Object.keys(allowed).length === 0) {
    throw new ApiError("Nothing to update.", 400, "validation");
  }
  const before = await User.findById(userId).select("isPrivate").lean();
  const user = await User.findByIdAndUpdate(userId, { $set: allowed }, { new: true }).lean();
  if (!user) throw unauthorized();
  // Going public auto-accepts outstanding follow requests (counts move once,
  // here). Going private keeps existing accepted followers untouched.
  if (before && before.isPrivate && allowed.isPrivate === false) {
    const pending = await Follow.find({ followeeId: userId, status: "pending" }).select("followerId").lean();
    if (pending.length > 0) {
      await Follow.updateMany({ followeeId: userId, status: "pending" }, { $set: { status: "accepted" } });
      const requesterIds = pending.map((p) => p.followerId);
      await Promise.all([
        User.updateOne({ _id: userId }, { $inc: { followerCount: pending.length } }),
        User.updateMany({ _id: { $in: requesterIds } }, { $inc: { followingCount: 1 } }),
      ]);
    }
  }
  return publicUser(user);
}
