import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, real, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  avatarIndex: integer("avatar_index").notNull().default(0),
  walletBalance: real("wallet_balance").notNull().default(1000),
  totalBets: integer("total_bets").notNull().default(0),
  wonBets: integer("won_bets").notNull().default(0),
  roi: real("roi").notNull().default(0),
  currentStreak: integer("current_streak").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  bets: many(bets),
  posts: many(posts),
  poolContributions: many(poolContributions),
  followers: many(follows, { relationName: "following" }),
  following: many(follows, { relationName: "followers" }),
  transactions: many(transactions),
}));

export const follows = pgTable("follows", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  followerId: varchar("follower_id").notNull().references(() => users.id),
  followingId: varchar("following_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const followsRelations = relations(follows, ({ one }) => ({
  follower: one(users, { fields: [follows.followerId], references: [users.id], relationName: "followers" }),
  following: one(users, { fields: [follows.followingId], references: [users.id], relationName: "following" }),
}));

export const matches = pgTable("matches", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  sport: text("sport").notNull(),
  league: text("league").notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  homeOdds: real("home_odds").notNull(),
  drawOdds: real("draw_odds"),
  awayOdds: real("away_odds").notNull(),
  startTime: timestamp("start_time").notNull(),
  isLive: boolean("is_live").notNull().default(false),
  status: text("status").notNull().default("upcoming"),
  result: text("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const matchesRelations = relations(matches, ({ many }) => ({
  betLegs: many(betLegs),
}));

export const bets = pgTable("bets", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  stake: real("stake").notNull(),
  totalOdds: real("total_odds").notNull(),
  potentialWin: real("potential_win").notNull(),
  status: text("status").notNull().default("pending"),
  result: text("result"),
  aiRiskScore: integer("ai_risk_score"),
  aiWinRange: text("ai_win_range"),
  sharedToFeed: boolean("shared_to_feed").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  settledAt: timestamp("settled_at"),
});

export const betsRelations = relations(bets, ({ one, many }) => ({
  user: one(users, { fields: [bets.userId], references: [users.id] }),
  legs: many(betLegs),
  post: one(posts),
}));

export const betLegs = pgTable("bet_legs", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  betId: varchar("bet_id").notNull().references(() => bets.id),
  matchId: varchar("match_id").notNull().references(() => matches.id),
  selection: text("selection").notNull(),
  odds: real("odds").notNull(),
  result: text("result"),
});

export const betLegsRelations = relations(betLegs, ({ one }) => ({
  bet: one(bets, { fields: [betLegs.betId], references: [bets.id] }),
  match: one(matches, { fields: [betLegs.matchId], references: [matches.id] }),
}));

export const pools = pgTable("pools", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  creatorId: varchar("creator_id").notNull().references(() => users.id),
  title: text("title").notNull(),
  description: text("description"),
  targetAmount: real("target_amount").notNull(),
  currentAmount: real("current_amount").notNull().default(0),
  minContribution: real("min_contribution").notNull(),
  maxContribution: real("max_contribution"),
  deadline: timestamp("deadline").notNull(),
  status: text("status").notNull().default("active"),
  betSlipData: jsonb("bet_slip_data").notNull(),
  totalOdds: real("total_odds").notNull(),
  participantCount: integer("participant_count").notNull().default(0),
  result: text("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const poolsRelations = relations(pools, ({ one, many }) => ({
  creator: one(users, { fields: [pools.creatorId], references: [users.id] }),
  contributions: many(poolContributions),
}));

export const poolContributions = pgTable("pool_contributions", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  poolId: varchar("pool_id").notNull().references(() => pools.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  amount: real("amount").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const poolContributionsRelations = relations(poolContributions, ({ one }) => ({
  pool: one(pools, { fields: [poolContributions.poolId], references: [pools.id] }),
  user: one(users, { fields: [poolContributions.userId], references: [users.id] }),
}));

export const posts = pgTable("posts", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: text("type").notNull(),
  betId: varchar("bet_id").references(() => bets.id),
  poolId: varchar("pool_id").references(() => pools.id),
  content: text("content"),
  likes: integer("likes").notNull().default(0),
  comments: integer("comments").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const postsRelations = relations(posts, ({ one }) => ({
  user: one(users, { fields: [posts.userId], references: [users.id] }),
  bet: one(bets, { fields: [posts.betId], references: [bets.id] }),
  pool: one(pools, { fields: [posts.poolId], references: [pools.id] }),
}));

export const transactions = pgTable("transactions", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  type: text("type").notNull(),
  amount: real("amount").notNull(),
  description: text("description").notNull(),
  balanceAfter: real("balance_after").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, { fields: [transactions.userId], references: [users.id] }),
}));

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  displayName: true,
});

export const insertBetSchema = createInsertSchema(bets).omit({
  id: true,
  createdAt: true,
  settledAt: true,
});

export const insertPoolSchema = createInsertSchema(pools).omit({
  id: true,
  createdAt: true,
  currentAmount: true,
  participantCount: true,
});

export const insertPostSchema = createInsertSchema(posts).omit({
  id: true,
  createdAt: true,
  likes: true,
  comments: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type Bet = typeof bets.$inferSelect;
export type BetLeg = typeof betLegs.$inferSelect;
export type Pool = typeof pools.$inferSelect;
export type PoolContribution = typeof poolContributions.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Follow = typeof follows.$inferSelect;
