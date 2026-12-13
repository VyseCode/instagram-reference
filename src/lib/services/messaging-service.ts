import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Conversation, Message, User } from "@/lib/models";
import { ApiError, notFound } from "@/lib/errors";
import { hydrateConversation, hydrateMessage, type UserDoc } from "@/lib/serialize";
import { publish } from "@/lib/events";

async function loadUsers(ids: string[]): Promise<Map<string, UserDoc>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: unique } })
    .select("username displayName bio link avatarHue isPrivate followerCount followingCount postCount")
    .lean();
  return new Map(docs.map((d) => [d._id.toString(), d as unknown as UserDoc]));
}

export async function listConversations(meId: string) {
  await connectDB();
  const convs = await Conversation.find({ participants: meId })
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(50)
    .lean();
  if (convs.length === 0) return [];
  const otherIds = convs.map((c) =>
    c.participants.map((p: Types.ObjectId) => p.toString()).find((id) => id !== meId) ?? meId,
  );
  const users = await loadUsers(otherIds);
  const convIds = convs.map((c) => c._id);
  const unread = await Message.aggregate<{ _id: Types.ObjectId; count: number }>([
    {
      $match: {
        conversationId: { $in: convIds },
        senderId: { $ne: new Types.ObjectId(meId) },
        readBy: { $nin: [new Types.ObjectId(meId)] },
      },
    },
    { $group: { _id: "$conversationId", count: { $sum: 1 } } },
  ]);
  const unreadByConv = new Map(unread.map((u) => [u._id.toString(), u.count]));
  return convs.map((c) => hydrateConversation(c as never, users, meId, unreadByConv));
}

export async function getOrCreateConversation(meId: string, otherUserId: string) {
  await connectDB();
  if (otherUserId === meId) {
    throw new ApiError("You cannot message yourself.", 400, "validation");
  }
  const other = await User.findById(otherUserId).select("_id").lean();
  if (!other) throw notFound("User");
  let conversation = await Conversation.findOne({
    participants: { $all: [new Types.ObjectId(meId), new Types.ObjectId(otherUserId)] },
  }).lean();
  if (!conversation) {
    const created = await Conversation.create({
      participants: [new Types.ObjectId(meId), new Types.ObjectId(otherUserId)],
    });
    conversation = created.toObject();
  }
  const users = await loadUsers([meId, otherUserId]);
  return hydrateConversation(conversation as never, users, meId, new Map());
}

async function loadOwnedConversation(meId: string, conversationId: string) {
  const conversation = await Conversation.findById(conversationId).lean();
  // Ownership hiding: non-participants get 404.
  if (!conversation) throw notFound("Conversation");
  const participants = conversation.participants.map((p: Types.ObjectId) => p.toString());
  if (!participants.includes(meId)) throw notFound("Conversation");
  return conversation;
}

export async function getMessages(meId: string, conversationId: string, limit = 50) {
  await connectDB();
  await loadOwnedConversation(meId, conversationId);
  const clamped = Math.min(Math.max(limit, 1), 100);
  const messages = await Message.find({ conversationId: new Types.ObjectId(conversationId) })
    .sort({ createdAt: 1, _id: 1 })
    .limit(clamped)
    .lean();
  // Mark incoming messages as read by me.
  await Message.updateMany(
    {
      conversationId: new Types.ObjectId(conversationId),
      senderId: { $ne: new Types.ObjectId(meId) },
      readBy: { $nin: [new Types.ObjectId(meId)] },
    },
    { $addToSet: { readBy: new Types.ObjectId(meId) } },
  );
  return messages.map((m) => hydrateMessage(m as never, meId));
}

export async function sendMessage(meId: string, conversationId: string, body: string) {
  await connectDB();
  await loadOwnedConversation(meId, conversationId);
  const message = await Message.create({
    conversationId: new Types.ObjectId(conversationId),
    senderId: new Types.ObjectId(meId),
    body,
    readBy: [new Types.ObjectId(meId)],
  });
  await Conversation.updateOne(
    { _id: conversationId },
    {
      $set: {
        lastMessageAt: message.createdAt,
        lastMessagePreview: body.slice(0, 200),
        lastMessageBy: new Types.ObjectId(meId),
      },
    },
  );
  publish({ type: "message.created", entity: "message", entityId: message._id.toString(), actorId: meId });
  return hydrateMessage(message.toObject() as never, meId);
}
