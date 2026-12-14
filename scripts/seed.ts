import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  User,
  Post,
  Like,
  Save,
  Comment,
  Follow,
  Story,
  StoryView,
  Notification,
  Conversation,
  Message,
  Collection,
  SCENES,
  FILTERS,
  type SceneName,
  type FilterName,
} from "@/lib/models";
import { parseHashtags, parseMentions } from "@/lib/services/posts-service";

const DEMO_PASSWORD = "Demo1234!";

/** Deterministic PRNG (mulberry32). */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];

type UserSeed = {
  username: string;
  displayName: string;
  bio: string;
  link: string;
  avatarHue: number;
  isPrivate?: boolean;
};

const USER_SEEDS: UserSeed[] = [
  { username: "maya.frames", displayName: "Maya Chen", bio: "Photographer · chasing golden hour 🌅", link: "mayachen.photo", avatarHue: 28 },
  { username: "leo.eats", displayName: "Leo Park", bio: "Home cook. Ramen apologist.", link: "", avatarHue: 140 },
  { username: "sofia.wanders", displayName: "Sofia Reyes", bio: "Slow travel, fast trains 🚆", link: "sofiawanders.travel", avatarHue: 200 },
  { username: "kai.builds", displayName: "Kai Tanaka", bio: "Maker of tiny robots & big messes", link: "", avatarHue: 260 },
  { username: "priya.plants", displayName: "Priya Nair", bio: "Plant parent of 47 🪴", link: "priyaplants.shop", avatarHue: 110 },
  { username: "omar.lens", displayName: "Omar Haddad", bio: "Street photography · Cairo / Berlin", link: "", avatarHue: 330 },
  { username: "lena.moves", displayName: "Lena Fischer", bio: "Dancer & choreographer", link: "lenafischer.dance", avatarHue: 300 },
  { username: "diego.skates", displayName: "Diego Alvarez", bio: "Skate or nap, no in-between", link: "", avatarHue: 45 },
  { username: "aisha.cooks", displayName: "Aisha Bello", bio: "Recipes from Lagos to London", link: "aishacooks.kitchen", avatarHue: 170 },
  { username: "noah.codes", displayName: "Noah Kim", bio: "Indie dev · building in public", link: "noahkim.dev", avatarHue: 220 },
  { username: "ivy.reads", displayName: "Ivy Zhang", bio: "Book club host 📚", link: "", avatarHue: 190, isPrivate: true },
  { username: "mateo.rides", displayName: "Mateo Rossi", bio: "Cycling the long way home", link: "", avatarHue: 80 },
  { username: "zara.styles", displayName: "Zara Ahmed", bio: "Thrift flips & vintage finds", link: "zarastyles.co", avatarHue: 350 },
  { username: "finn.films", displayName: "Finn O'Connor", bio: "Short films, long takes 🎬", link: "", avatarHue: 240 },
  { username: "hana.bakes", displayName: "Hana Sato", bio: "Sourdough whisperer", link: "hanabakes.jp", avatarHue: 15 },
  { username: "eli.explores", displayName: "Eli Novak", bio: "Trail runner · map nerd", link: "", avatarHue: 130 },
  { username: "ruby.roams", displayName: "Ruby Walsh", bio: "Van life diaries 🚐", link: "rubyroams.van", avatarHue: 290 },
  { username: "sam.shoots", displayName: "Sam Okafor", bio: "Sports photographer", link: "", avatarHue: 60 },
];

const CAPTIONS: string[] = [
  "Golden hour did not disappoint today ✨ #goldenhour #photography",
  "Sunday reset: slow mornings and strong coffee ☕ #coffeelover #slowmorning",
  "Found this hidden corner and had to stop. #wanderlust #hiddenplaces",
  "Weekend project finally done! Swipe to see the before ➡️ #diy #weekendproject",
  "The light was unreal this evening. No filter needed (but I used one anyway) #sunset #nofilter",
  "New recipe alert 🍜 full steps in my stories! #homecooking #ramen",
  "Plant shelf tour — number 47 has a name now 🌱 #plantparent #junglehome",
  "City lights from the rooftop last night 🌃 #citylights #nightphotography",
  "Morning miles before the world wakes up 🏃 #running #sunrise",
  "Thrift haul of the century. Vintage denim for days 👖 #thriftfind #vintage",
  "Studio session with @lena.moves — she never misses. #dance #behindthescenes",
  "Book club pick for March is in! Who's reading along? 📖 #bookclub #reading",
  "Van build update: the kitchen finally works 🚐 #vanlife #diy",
  "Skate park golden hour session 🛹 #skateboarding #goldenhour",
  "Sourdough attempt #12 — finally a decent crumb! 🍞 #sourdough #baking",
  "Trail views worth every step 🏔️ #hiking #trailrunning",
  "Robot v3 can finally navigate the hallway without crashing. Mostly. 🤖 #robotics #maker",
  "Market morning in the old town 🧺 #travel #streetphotography",
  "New lens, who dis? Testing depth of field on the harbor 📸 #photography #newgear",
  "Rainy day reads and window light 🌧️ #cozy #bookstagram",
  "Collab day with @omar.lens — street series coming soon 🎞️ #collaboration #streetphotography",
  "Summit sunrise. Worth the 4am alarm ⛰️ #mountains #sunrise",
  "Kitchen experiments: chili crisp eggs 🍳 #foodie #homecooking",
  "Studio wall of fame is growing 🎨 #artstudio #creativeprocess",
  "Coastal path ride — wind in my face the whole way 🚴 #cycling #coast",
  "Film stills from the new short 🎬 #filmmaking #shortfilm",
  "Match day energy ⚽ #sportsphotography",
  "Greenhouse mornings hit different 🌿 #plants #greenhouse",
  "Old town rooftops at dusk 🏘️ #travelphotography #dusk",
  "Tiny robot, big dreams 🤖✨ #robotics #tech",
  "Brunch club Sundays 🥞 #brunch #foodphotography",
  "Night market finds 🍢 #streetfood #travel",
  "Rehearsal room energy 💃 #dance #rehearsal",
  "Harbor fog rolling in 🌫️ #moody #landscape",
  "First snow on the peaks ❄️ #winter #mountains",
  "Studio desk setup tour 🖥️ #desksetup #workspace",
  "Grandma's recipe, my twist 🧡 #familyrecipes #cooking",
  "Sunset over the bay 🌅 #sunsetbay #goldenhour",
  "Neon nights in the district 🌃 #neondistrict #night",
  "Forest mist morning walk 🌲 #forest #mist",
];

const LOCATIONS = ["Lisbon, Portugal", "Kyoto, Japan", "Cairo, Egypt", "Berlin, Germany", "Lagos, Nigeria", "Toronto, Canada", "Melbourne, Australia", "Seoul, South Korea", ""];

const COMMENT_BODIES: string[] = [
  "This is gorgeous 😍",
  "The light here is unreal!",
  "Saving this for inspo ✨",
  "Teach me your ways 🙏",
  "Instant mood boost, thank you",
  "That composition though 🎯",
  "Obsessed with this series",
  "Frame this one!",
  "The colors!! 🌈",
  "Bookmarked. Also following for more",
  "How is this not viral yet",
  "Pure poetry in a photo",
  "This deserves a gallery wall",
  "Instant favorite",
  "The detail is incredible",
];

async function upsertUser(seed: UserSeed, passwordHash: string) {
  const email = `${seed.username}@example.test`;
  const res = await User.updateOne(
    { seedKey: `user:${seed.username}` },
    {
      $setOnInsert: {
        seedKey: `user:${seed.username}`,
        username: seed.username,
        email,
        passwordHash,
      },
      // Repair path: seeded profile fields (incl. isPrivate) converge on
      // every run, so flag changes apply to pre-existing databases too.
      $set: {
        displayName: seed.displayName,
        bio: seed.bio,
        link: seed.link,
        avatarHue: seed.avatarHue,
        isPrivate: seed.isPrivate ?? false,
      },
    },
    { upsert: true },
  );
  const user = await User.findOne({ seedKey: `user:${seed.username}` }).lean();
  return { user: user!, created: res.upsertedCount > 0 };
}

async function main() {
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/instagram_ref";
  const dbName = uri.split("/").pop()?.split("?")[0] ?? "";
  if (!dbName.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${dbName}`);
  }
  await connectDB();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  // Users
  const users = new Map<string, Types.ObjectId>();
  for (const seed of USER_SEEDS) {
    const { user } = await upsertUser(seed, passwordHash);
    users.set(seed.username, user._id as Types.ObjectId);
  }
  const usernames = USER_SEEDS.map((u) => u.username);
  const demo = users.get("maya.frames")!;

  // Follows: deterministic graph — each user follows ~6 others (offset pattern).
  const followPairs: { follower: string; followee: string }[] = [];
  for (let i = 0; i < usernames.length; i++) {
    for (const offset of [1, 3, 5, 8, 11, 14]) {
      const followee = usernames[(i + offset) % usernames.length];
      if (followee !== usernames[i]) followPairs.push({ follower: usernames[i], followee });
    }
  }
  // Demo user follows a few extra so feed is rich.
  for (const extra of ["sofia.wanders", "omar.lens", "priya.plants", "finn.films"]) {
    if (!followPairs.some((p) => p.follower === "maya.frames" && p.followee === extra)) {
      followPairs.push({ follower: "maya.frames", followee: extra });
    }
  }
  for (const pair of followPairs) {
    await Follow.updateOne(
      { followerId: users.get(pair.follower), followeeId: users.get(pair.followee) },
      {
        $setOnInsert: {
          followerId: users.get(pair.follower),
          followeeId: users.get(pair.followee),
          status: "accepted",
        },
      },
      { upsert: true },
    );
  }
  // Private demo account (ivy.reads): the demo owner has a pending follow
  // request waiting — visible in her Follow requests / notifications.
  await Follow.updateOne(
    { followerId: demo, followeeId: users.get("ivy.reads") },
    {
      $setOnInsert: {
        followerId: demo,
        followeeId: users.get("ivy.reads"),
        status: "pending",
      },
    },
    { upsert: true },
  );
  // Recompute counts from actual accepted Follow docs (idempotent repair path).
  // Pending requests never count.
  for (const username of usernames) {
    const id = users.get(username)!;
    const [followerCount, followingCount] = await Promise.all([
      Follow.countDocuments({ followeeId: id, status: "accepted" }),
      Follow.countDocuments({ followerId: id, status: "accepted" }),
    ]);
    await User.updateOne({ _id: id }, { $set: { followerCount, followingCount } });
  }

  // Close friends for demo user.
  await User.updateOne(
    { _id: demo },
    { $set: { closeFriends: [users.get("sofia.wanders")!, users.get("priya.plants")!] } },
  );

  // Posts: 48 posts spread over past 30 days.
  const now = Date.now();
  const postIds: Types.ObjectId[] = [];
  const postSeeds: { author: string; type: "photo" | "carousel" | "collage" | "reel"; slides: SceneName[]; filter: FilterName; caption: string; location: string; daysAgo: number; hour: number }[] = [];

  for (let i = 0; i < 48; i++) {
    const author = usernames[i % usernames.length];
    const caption = CAPTIONS[i % CAPTIONS.length];
    const kind = i % 8;
    let type: "photo" | "carousel" | "collage" | "reel" = "photo";
    let slides: SceneName[] = [pick(SCENES)];
    if (kind === 3) {
      type = "carousel";
      slides = [pick(SCENES), pick(SCENES), pick(SCENES)];
    } else if (kind === 5) {
      type = "collage";
      slides = [pick(SCENES), pick(SCENES), pick(SCENES), pick(SCENES)];
    } else if (kind === 7) {
      type = "reel";
      slides = [pick(SCENES)];
    }
    postSeeds.push({
      author,
      type,
      slides,
      filter: pick(FILTERS),
      caption,
      location: pick(LOCATIONS),
      daysAgo: Math.floor(rand() * 30),
      hour: [7, 8, 9, 12, 17, 18, 19, 20, 21][Math.floor(rand() * 9)],
    });
  }
  // One remix post by demo user of sofia's post (created below via seedKey lookup).
  for (let i = 0; i < postSeeds.length; i++) {
    const s = postSeeds[i];
    const createdAt = new Date(now - s.daysAgo * 86400000 - rand() * 3600000);
    createdAt.setHours(s.hour, Math.floor(rand() * 60), 0, 0);
    const seedKey = `post:${i}`;
    const existing = await Post.findOne({ seedKey }).select("_id").lean();
    if (!existing) {
      const post = await Post.create({
        seedKey,
        authorId: users.get(s.author),
        type: s.type,
        slides: s.slides.map((scene) => ({ scene })),
        filter: s.filter,
        caption: s.caption,
        altText: `Simulated ${s.type} post: ${s.slides.join(", ")} scene(s) with ${s.filter} filter.`,
        location: s.location,
        hashtags: parseHashtags(s.caption),
        mentions: parseMentions(s.caption),
        createdAt,
        updatedAt: createdAt,
      });
      postIds.push(post._id as Types.ObjectId);
    } else {
      postIds.push(existing._id as Types.ObjectId);
    }
  }

  // Remix: demo user remixes sofia.wanders' first post.
  const sofiaPost = await Post.findOne({ authorId: users.get("sofia.wanders") }).sort({ createdAt: 1 }).lean();
  if (sofiaPost) {
    const remixKey = "post:remix-maya-sofia";
    const existingRemix = await Post.findOne({ seedKey: remixKey }).select("_id").lean();
    if (!existingRemix) {
      await Post.create({
        seedKey: remixKey,
        authorId: demo,
        type: "photo",
        slides: sofiaPost.slides,
        filter: sofiaPost.filter,
        caption: "Remixing this beauty from @sofia.wanders — the light! ✨ #remix",
        altText: "Remix of a sunset post.",
        location: sofiaPost.location,
        hashtags: parseHashtags("Remixing this beauty from @sofia.wanders — the light! ✨ #remix"),
        mentions: ["sofia.wanders"],
        remixOf: sofiaPost._id,
        createdAt: new Date(now - 2 * 3600000),
        updatedAt: new Date(now - 2 * 3600000),
      });
    }
  }

  // Likes + saves (deterministic subsets).
  for (let i = 0; i < postIds.length; i++) {
    const postId = postIds[i];
    const likers = new Set<string>();
    const likeCount = 3 + Math.floor(rand() * 14);
    for (let j = 0; j < likeCount; j++) {
      likers.add(usernames[Math.floor(rand() * usernames.length)]);
    }
    for (const liker of likers) {
      await Like.updateOne(
        { userId: users.get(liker), postId },
        { $setOnInsert: { userId: users.get(liker), postId } },
        { upsert: true },
      );
    }
    const actualLikes = await Like.countDocuments({ postId });
    await Post.updateOne({ _id: postId }, { $set: { likeCount: actualLikes } });

    if (i % 3 === 0) {
      await Save.updateOne(
        { userId: demo, postId },
        { $setOnInsert: { userId: demo, postId } },
        { upsert: true },
      );
    }
    if (i % 5 === 0) {
      await Save.updateOne(
        { userId: users.get("sofia.wanders"), postId },
        { $setOnInsert: { userId: users.get("sofia.wanders"), postId } },
        { upsert: true },
      );
    }
    // Share counts (simulated).
    await Post.updateOne({ _id: postId }, { $set: { shareCount: Math.floor(rand() * 20) } });
  }

  // Comments: 2-4 per post, some replies.
  let commentIdx = 0;
  for (let i = 0; i < postIds.length; i++) {
    const postId = postIds[i];
    const existingCount = await Comment.countDocuments({ postId });
    if (existingCount > 0) {
      commentIdx += existingCount;
      continue;
    }
    const n = 2 + Math.floor(rand() * 3);
    const topIds: Types.ObjectId[] = [];
    for (let j = 0; j < n; j++) {
      const author = usernames[Math.floor(rand() * usernames.length)];
      const body = pick(COMMENT_BODIES);
      const comment = await Comment.create({
        seedKey: `comment:${commentIdx++}`,
        postId,
        authorId: users.get(author),
        body,
        parentId: null,
      });
      topIds.push(comment._id as Types.ObjectId);
    }
    if (rand() > 0.4 && topIds.length > 0) {
      const author = usernames[Math.floor(rand() * usernames.length)];
      await Comment.create({
        seedKey: `comment:${commentIdx++}`,
        postId,
        authorId: users.get(author),
        body: pick(COMMENT_BODIES),
        parentId: topIds[0],
      });
    }
    const actual = await Comment.countDocuments({ postId });
    await Post.updateOne({ _id: postId }, { $set: { commentCount: actual } });
  }

  // Recompute postCount per user.
  for (const username of usernames) {
    const id = users.get(username)!;
    const count = await Post.countDocuments({ authorId: id });
    await User.updateOne({ _id: id }, { $set: { postCount: count } });
  }

  // Saved collections for the demo owner (issue #8): two named collections
  // with filed saves. "Travel inspo" is shared (visible on her profile).
  const collectionSeeds: { key: string; title: string; isShared: boolean; postIdxs: number[] }[] = [
    { key: "collection:maya:travel-inspo", title: "Travel inspo", isShared: true, postIdxs: [2, 10, 18, 26] },
    { key: "collection:maya:golden-hour", title: "Golden hour", isShared: false, postIdxs: [0, 8, 16, 24, 32] },
  ];
  for (const cs of collectionSeeds) {
    let collectionId: Types.ObjectId;
    const existingCollection = await Collection.findOne({ seedKey: cs.key }).select("_id").lean();
    if (existingCollection) {
      collectionId = existingCollection._id as Types.ObjectId;
    } else {
      const created = await Collection.create({
        seedKey: cs.key,
        ownerId: demo,
        title: cs.title,
        isShared: cs.isShared,
      });
      collectionId = created._id as Types.ObjectId;
    }
    for (const idx of cs.postIdxs) {
      const postId = postIds[idx];
      if (!postId) continue;
      // Ensure the save exists, then file it (move semantics).
      await Save.updateOne(
        { userId: demo, postId },
        { $setOnInsert: { userId: demo, postId } },
        { upsert: true },
      );
      await Save.updateOne({ userId: demo, postId }, { $set: { collectionId } });
    }
  }

  // Stories: 10 authors, 1-2 stories each; two close-friends stories.
  const storyAuthors = ["sofia.wanders", "priya.plants", "omar.lens", "lena.moves", "diego.skates", "aisha.cooks", "finn.films", "hana.bakes", "ruby.roams", "maya.frames"];
  let storyIdx = 0;
  for (const author of storyAuthors) {
    const count = author === "maya.frames" ? 2 : 1 + Math.floor(rand() * 2);
    for (let j = 0; j < count; j++) {
      const seedKey = `story:${storyIdx++}`;
      const existing = await Story.findOne({ seedKey }).select("_id").lean();
      if (existing) continue;
      const isClose = author === "sofia.wanders" && j === 0;
      const createdAt = new Date(now - Math.floor(rand() * 10) * 3600000);
      await Story.create({
        seedKey,
        authorId: users.get(author),
        scene: pick(SCENES),
        filter: pick(FILTERS),
        caption: pick(["Morning vibes ✨", "Behind the scenes", "Golden hour again 🌅", "New drop soon", ""]),
        audience: isClose ? "close" : "everyone",
        expiresAt: new Date(createdAt.getTime() + 24 * 3600000),
        createdAt,
        updatedAt: createdAt,
      });
    }
  }
  // Story views: demo user has seen some.
  const allStories = await Story.find({}).lean();
  for (const story of allStories) {
    if (rand() > 0.5) {
      await StoryView.updateOne(
        { storyId: story._id, userId: demo },
        { $setOnInsert: { storyId: story._id, userId: demo } },
        { upsert: true },
      );
    }
  }

  // Notifications for demo user: a few likes/comments/follows/mentions.
  const notifSeeds: { type: "like" | "comment" | "follow" | "follow_request" | "mention" | "remix" | "story_reply"; actor: string; recipient?: string; postIdx?: number; preview?: string; daysAgo: number }[] = [
    { type: "like", actor: "sofia.wanders", postIdx: 0, daysAgo: 0 },
    { type: "comment", actor: "omar.lens", postIdx: 0, preview: "The light here is unreal!", daysAgo: 0 },
    { type: "follow", actor: "ivy.reads", daysAgo: 1 },
    { type: "mention", actor: "lena.moves", postIdx: 10, preview: "Studio session with @maya.frames — she never misses.", daysAgo: 2 },
    { type: "like", actor: "priya.plants", postIdx: 16, daysAgo: 3 },
    { type: "remix", actor: "sofia.wanders", postIdx: 2, preview: "Remixing this beauty ✨", daysAgo: 4 },
    { type: "follow_request", actor: "maya.frames", recipient: "ivy.reads", daysAgo: 0 },
  ];
  for (let i = 0; i < notifSeeds.length; i++) {
    const n = notifSeeds[i];
    const seedKey = `notif:${n.recipient ?? "maya.frames"}:${i}`;
    const existing = await Notification.findOne({ seedKey }).select("_id").lean();
    if (existing) continue;
    const createdAt = new Date(now - n.daysAgo * 86400000 - rand() * 3600000);
    await Notification.create({
      seedKey,
      userId: users.get(n.recipient ?? "maya.frames"),
      actorId: users.get(n.actor),
      type: n.type,
      postId: n.postIdx !== undefined ? postIds[n.postIdx] : null,
      preview: n.preview ?? "",
      read: i >= 3,
      createdAt,
      updatedAt: createdAt,
    });
  }

  // Conversations + messages.
  const convPairs: [string, string][] = [
    ["maya.frames", "sofia.wanders"],
    ["maya.frames", "omar.lens"],
    ["sofia.wanders", "priya.plants"],
    ["leo.eats", "aisha.cooks"],
  ];
  const threadBodies: Record<string, string[]> = {
    "maya.frames-sofia.wanders": [
      "Your Lisbon series is stunning 😍",
      "Thank you! The light there is unreal",
      "We should shoot together next trip",
      "Yes! Planning Porto in May",
    ],
    "maya.frames-omar.lens": [
      "Saw your street series — incredible",
      "Appreciate it! Cairo at dawn is magic",
      "Sending you my presets later",
    ],
    "sofia.wanders-priya.plants": [
      "Plant shelf tour when??",
      "Sunday! Bring coffee ☕",
    ],
    "leo.eats-aisha.cooks": [
      "Your chili crisp eggs changed my life",
      "Haha recipe is pinned on my profile",
    ],
  };
  for (const [a, b] of convPairs) {
    const key = `conv:${a}-${b}`;
    let conv = (await Conversation.findOne({ seedKey: key }).lean()) as unknown as { _id: Types.ObjectId } | null;
    if (!conv) {
      const created = await Conversation.create({
        seedKey: key,
        participants: [users.get(a)!, users.get(b)!],
      });
      conv = { _id: created._id as Types.ObjectId };
    }
    const bodies = threadBodies[`${a}-${b}`] ?? [];
    const existingMsgs = await Message.countDocuments({ conversationId: conv._id });
    if (existingMsgs === 0) {
      let lastAt: Date | null = null;
      for (let i = 0; i < bodies.length; i++) {
        const sender = i % 2 === 0 ? a : b;
        const createdAt = new Date(now - (bodies.length - i) * 3600000);
        const msg = await Message.create({
          seedKey: `msg:${a}-${b}:${i}`,
          conversationId: conv._id,
          senderId: users.get(sender)!,
          body: bodies[i],
          readBy: [users.get(sender)!, users.get(sender === a ? b : a)!],
          createdAt,
          updatedAt: createdAt,
        });
        lastAt = msg.createdAt;
      }
      if (lastAt) {
        await Conversation.updateOne(
          { _id: conv._id },
          {
            $set: {
              lastMessageAt: lastAt,
              lastMessagePreview: bodies[bodies.length - 1].slice(0, 200),
              lastMessageBy: users.get(bodies.length % 2 === 1 ? b : a)!,
            },
          },
        );
      }
    }
  }

  // Counts table.
  const [userCount, postCount, commentCount, likeCount, saveCount, followCount, storyCount, notifCount, convCount, msgCount, collectionCount] =
    await Promise.all([
      User.countDocuments({}),
      Post.countDocuments({}),
      Comment.countDocuments({}),
      Like.countDocuments({}),
      Save.countDocuments({}),
      Follow.countDocuments({}),
      Story.countDocuments({}),
      Notification.countDocuments({}),
      Conversation.countDocuments({}),
      Message.countDocuments({}),
      Collection.countDocuments({}),
    ]);
  console.log("Seed complete (idempotent — safe to re-run):");
  console.log(`  users:          ${userCount}`);
  console.log(`  posts:          ${postCount}`);
  console.log(`  comments:       ${commentCount}`);
  console.log(`  likes:          ${likeCount}`);
  console.log(`  saves:          ${saveCount}`);
  console.log(`  follows:        ${followCount}`);
  console.log(`  stories:        ${storyCount}`);
  console.log(`  notifications:  ${notifCount}`);
  console.log(`  conversations:  ${convCount}`);
  console.log(`  messages:       ${msgCount}`);
  console.log(`  collections:    ${collectionCount}`);
  console.log(`Demo account: maya.frames@example.test / ${DEMO_PASSWORD} (also every seeded user shares this password)`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
