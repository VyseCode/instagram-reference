import { z } from "zod";
import { FILTERS, SCENES } from "@/lib/models";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id.");
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._]{3,30}$/, "Username must be 3–30 chars: letters, numbers, dots, underscores.");

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password is too long."),
    username: usernameSchema,
    displayName: z.string().trim().max(60).optional().default(""),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z.string().min(1, "Password is required.").max(72),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(8, "New password must be at least 8 characters.").max(72),
  })
  .strict();

const slideSchema = z.object({ scene: z.enum(SCENES) }).strict();

export const createPostSchema = z
  .object({
    type: z.enum(["photo", "carousel", "collage", "reel"]).default("photo"),
    slides: z.array(slideSchema).min(1).max(4),
    filter: z.enum(FILTERS).default("original"),
    caption: z.string().trim().max(2200).default(""),
    altText: z.string().trim().max(220).default(""),
    location: z.string().trim().max(60).default(""),
    remixOf: objectIdSchema.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.type === "photo" && v.slides.length !== 1) {
      ctx.addIssue({ code: "custom", path: ["slides"], message: "A photo post needs exactly 1 slide." });
    }
    if (v.type === "carousel" && (v.slides.length < 2 || v.slides.length > 4)) {
      ctx.addIssue({ code: "custom", path: ["slides"], message: "A carousel needs 2–4 slides." });
    }
    if (v.type === "collage" && v.slides.length !== 4) {
      ctx.addIssue({ code: "custom", path: ["slides"], message: "A collage needs exactly 4 slides." });
    }
    if (v.type === "reel" && v.slides.length !== 1) {
      ctx.addIssue({ code: "custom", path: ["slides"], message: "A reel needs exactly 1 slide." });
    }
  });

export const createStorySchema = z
  .object({
    scene: z.enum(SCENES),
    filter: z.enum(FILTERS).default("original"),
    caption: z.string().trim().max(120).default(""),
    audience: z.enum(["everyone", "close"]).default("everyone"),
  })
  .strict();

export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1, "Comment cannot be empty.").max(500),
    parentId: objectIdSchema.optional(),
  })
  .strict();

export const createConversationSchema = z
  .object({ userId: objectIdSchema })
  .strict();

export const createMessageSchema = z
  .object({ body: z.string().trim().min(1, "Message cannot be empty.").max(1000) })
  .strict();

export const storyReplySchema = z
  .object({ body: z.string().trim().min(1, "Reply cannot be empty.").max(1000) })
  .strict();

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().max(60).optional(),
    bio: z.string().trim().max(150).optional(),
    link: z.string().trim().max(120).optional(),
    avatarHue: z.coerce.number().int().min(0).max(360).optional(),
    isPrivate: z.boolean().optional(),
    notifPrefs: z
      .object({
        likes: z.boolean().optional(),
        comments: z.boolean().optional(),
        follows: z.boolean().optional(),
        mentions: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const createCollectionSchema = z
  .object({
    title: z.string().trim().min(1, "Collection title cannot be empty.").max(40),
    isShared: z.boolean().default(false),
  })
  .strict();

export const updateCollectionSchema = z
  .object({
    title: z.string().trim().min(1, "Collection title cannot be empty.").max(40).optional(),
    isShared: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update." });

export const toggleSaveSchema = z
  .object({
    collectionId: objectIdSchema.nullable().optional(),
  })
  .strict();

export const searchQuerySchema = z.object({
  q: z.string().trim().max(100).default(""),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
