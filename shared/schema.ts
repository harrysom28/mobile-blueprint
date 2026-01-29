import mongoose, { Schema, Document } from "mongoose";
import { z } from "zod";

// User Schema
export interface IUser extends Document {
  _id: string;
  username: string;
  displayName: string;
  avatarIndex: number;
  walletBalance: number;
  totalBets: number;
  wonBets: number;
  roi: number;
  currentStreak: number;
  profileVisibility?: "public" | "private";
  showBalance?: boolean;
  allowFollowRequests?: boolean;
  showBettingActivity?: boolean;
  twoFactorEnabled?: boolean;
  loginAlerts?: boolean;
  createdAt: Date;
}

const userSchema = new Schema<IUser>({
  username: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  avatarIndex: { type: Number, required: true, default: 0 },
  walletBalance: { type: Number, required: true, default: 50000 }, // Default 50,000 NGN
  totalBets: { type: Number, required: true, default: 0 },
  wonBets: { type: Number, required: true, default: 0 },
  roi: { type: Number, required: true, default: 0 },
  currentStreak: { type: Number, required: true, default: 0 },
  profileVisibility: { type: String, default: "public" },
  showBalance: { type: Boolean, default: true },
  allowFollowRequests: { type: Boolean, default: true },
  showBettingActivity: { type: Boolean, default: true },
  twoFactorEnabled: { type: Boolean, default: false },
  loginAlerts: { type: Boolean, default: true },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const User = mongoose.model<IUser>("User", userSchema);
export type User = IUser;

// Follow Schema
export interface IFollow extends Document {
  _id: string;
  followerId: string;
  followingId: string;
  createdAt: Date;
}

const followSchema = new Schema<IFollow>({
  followerId: { type: String, required: true, ref: "User" },
  followingId: { type: String, required: true, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});

followSchema.index({ followerId: 1, followingId: 1 }, { unique: true });
export const Follow = mongoose.model<IFollow>("Follow", followSchema);
export type Follow = IFollow;

// Match Schema
export interface IMatchMarket {
  type: string; // e.g., "h2h", "spreads", "totals", "btts"
  name: string; // Human-readable name
  selections: {
    name: string; // e.g., "Home", "Over 2.5", "Yes"
    value: string; // e.g., "home", "over_2.5", "btts_yes"
    odds: number;
    metadata?: any; // Additional selection-specific data
  }[];
}

export interface IMatch extends Document {
  _id: string;
  sport: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeOdds: number;
  drawOdds?: number | null;
  awayOdds: number;
  startTime: Date;
  isLive: boolean;
  status: string;
  result?: string | null;
  firstHalfResult?: string | null;
  secondHalfResult?: string | null;
  homeCorners?: number | null;
  awayCorners?: number | null;
  homeCards?: number | null;
  awayCards?: number | null;
  markets?: IMatchMarket[] | null; // Markets from external API
  createdAt: Date;
}

const matchMarketSchema = new Schema({
  type: { type: String, required: true },
  name: { type: String, required: true },
  selections: [{
    name: { type: String, required: true },
    value: { type: String, required: true },
    odds: { type: Number, required: true },
    metadata: { type: Schema.Types.Mixed, default: null },
  }],
}, { _id: false });

const matchSchema = new Schema<IMatch>({
  sport: { type: String, required: true },
  league: { type: String, required: true },
  homeTeam: { type: String, required: true },
  awayTeam: { type: String, required: true },
  homeOdds: { type: Number, required: true },
  drawOdds: { type: Number, default: null },
  awayOdds: { type: Number, required: true },
  startTime: { type: Date, required: true },
  isLive: { type: Boolean, required: true, default: false },
  status: { type: String, required: true, default: "upcoming" },
  result: { type: String, default: null },
  firstHalfResult: { type: String, default: null },
  secondHalfResult: { type: String, default: null },
  homeCorners: { type: Number, default: null },
  awayCorners: { type: Number, default: null },
  homeCards: { type: Number, default: null },
  awayCards: { type: Number, default: null },
  markets: { type: [matchMarketSchema], default: null }, // Store all markets from external API
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Match = mongoose.model<IMatch>("Match", matchSchema);
export type Match = IMatch;

// Bet Schema
export interface IBet extends Document {
  _id: string;
  userId: string;
  stake: number;
  totalOdds: number;
  potentialWin: number;
  status: string;
  result?: string | null;
  aiRiskScore?: number | null;
  aiWinRange?: string | null;
  sharedToFeed: boolean;
  createdAt: Date;
  settledAt?: Date | null;
}

const betSchema = new Schema<IBet>({
  userId: { type: String, required: true, ref: "User" },
  stake: { type: Number, required: true },
  totalOdds: { type: Number, required: true },
  potentialWin: { type: Number, required: true },
  status: { type: String, required: true, default: "pending" },
  result: { type: String, default: null },
  aiRiskScore: { type: Number, default: null },
  aiWinRange: { type: String, default: null },
  sharedToFeed: { type: Boolean, required: true, default: false },
  createdAt: { type: Date, required: true, default: Date.now },
  settledAt: { type: Date, default: null },
});

export const Bet = mongoose.model<IBet>("Bet", betSchema);
export type Bet = IBet;

// Bet Leg Schema
export interface IBetLeg extends Document {
  _id: string;
  betId: string;
  matchId: string;
  selection: string;
  odds: number;
  result?: string | null;
  marketType?: string | null; // e.g., "1X2", "over_under", "btts", etc.
  marketName?: string | null; // Human-readable market name
  metadata?: any; // Additional market-specific data from external API
}

const betLegSchema = new Schema<IBetLeg>({
  betId: { type: String, required: true, ref: "Bet" },
  matchId: { type: String, required: true, ref: "Match" },
  selection: { type: String, required: true },
  odds: { type: Number, required: true },
  result: { type: String, default: null },
  marketType: { type: String, default: null },
  marketName: { type: String, default: null },
  metadata: { type: Schema.Types.Mixed, default: null },
});

export const BetLeg = mongoose.model<IBetLeg>("BetLeg", betLegSchema);
export type BetLeg = IBetLeg;

// Pool Schema
export interface IPool extends Document {
  _id: string;
  creatorId: string;
  title: string;
  description?: string | null;
  targetAmount: number;
  currentAmount: number;
  minContribution: number;
  maxContribution?: number | null;
  deadline: Date;
  status: string;
  betSlipData: any;
  totalOdds: number;
  participantCount: number;
  betId?: string | null;
  result?: string | null;
  createdAt: Date;
}

const poolSchema = new Schema<IPool>({
  creatorId: { type: String, required: true, ref: "User" },
  title: { type: String, required: true },
  description: { type: String, default: null },
  targetAmount: { type: Number, required: true },
  currentAmount: { type: Number, required: true, default: 0 },
  minContribution: { type: Number, required: true },
  maxContribution: { type: Number, default: null },
  deadline: { type: Date, required: true },
  status: { type: String, required: true, default: "active" },
  betSlipData: { type: Schema.Types.Mixed, required: true },
  totalOdds: { type: Number, required: true },
  participantCount: { type: Number, required: true, default: 0 },
  betId: { type: String, ref: "Bet", default: null },
  result: { type: String, default: null },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Pool = mongoose.model<IPool>("Pool", poolSchema);
export type Pool = IPool;

// Pool Contribution Schema
export interface IPoolContribution extends Document {
  _id: string;
  poolId: string;
  userId: string;
  amount: number;
  createdAt: Date;
}

const poolContributionSchema = new Schema<IPoolContribution>({
  poolId: { type: String, required: true, ref: "Pool" },
  userId: { type: String, required: true, ref: "User" },
  amount: { type: Number, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const PoolContribution = mongoose.model<IPoolContribution>("PoolContribution", poolContributionSchema);
export type PoolContribution = IPoolContribution;

// Post Schema
export interface IPost extends Document {
  _id: string;
  userId: string;
  type: string;
  betId?: string | null;
  poolId?: string | null;
  content?: string | null;
  likes: number;
  comments: number;
  createdAt: Date;
}

const postSchema = new Schema<IPost>({
  userId: { type: String, required: true, ref: "User" },
  type: { type: String, required: true },
  betId: { type: String, ref: "Bet", default: null },
  poolId: { type: String, ref: "Pool", default: null },
  content: { type: String, default: null },
  likes: { type: Number, required: true, default: 0 },
  comments: { type: Number, required: true, default: 0 },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Post = mongoose.model<IPost>("Post", postSchema);
export type Post = IPost;

// Post Like Schema (to track which users liked which posts)
export interface IPostLike extends Document {
  _id: string;
  postId: string;
  userId: string;
  createdAt: Date;
}

const postLikeSchema = new Schema<IPostLike>({
  postId: { type: String, required: true, ref: "Post" },
  userId: { type: String, required: true, ref: "User" },
  createdAt: { type: Date, required: true, default: Date.now },
});

postLikeSchema.index({ postId: 1, userId: 1 }, { unique: true });
export const PostLike = mongoose.model<IPostLike>("PostLike", postLikeSchema);
export type PostLike = IPostLike;

// Comment Schema
export interface IComment extends Document {
  _id: string;
  postId: string;
  userId: string;
  content: string;
  createdAt: Date;
}

const commentSchema = new Schema<IComment>({
  postId: { type: String, required: true, ref: "Post" },
  userId: { type: String, required: true, ref: "User" },
  content: { type: String, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Comment = mongoose.model<IComment>("Comment", commentSchema);
export type Comment = IComment;

// Notification Schema
export interface INotification extends Document {
  _id: string;
  userId: string;
  type: "bet_won" | "bet_lost" | "pool_won" | "pool_closed" | "new_follower" | "comment" | "like";
  title: string;
  message: string;
  read: boolean;
  relatedId?: string | null; // betId, poolId, userId, postId, etc.
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>({
  userId: { type: String, required: true, ref: "User" },
  type: { type: String, required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  read: { type: Boolean, required: true, default: false },
  relatedId: { type: String, default: null },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Notification = mongoose.model<INotification>("Notification", notificationSchema);
export type Notification = INotification;

// Transaction Schema
export interface ITransaction extends Document {
  _id: string;
  userId: string;
  type: string;
  amount: number;
  description: string;
  balanceAfter: number;
  createdAt: Date;
}

const transactionSchema = new Schema<ITransaction>({
  userId: { type: String, required: true, ref: "User" },
  type: { type: String, required: true },
  amount: { type: Number, required: true },
  description: { type: String, required: true },
  balanceAfter: { type: Number, required: true },
  createdAt: { type: Date, required: true, default: Date.now },
});

export const Transaction = mongoose.model<ITransaction>("Transaction", transactionSchema);
export type Transaction = ITransaction;

// Zod schemas for validation
export const insertUserSchema = z.object({
  username: z.string(),
  displayName: z.string(),
});

export const insertBetSchema = z.object({
  userId: z.string(),
  stake: z.number(),
  totalOdds: z.number(),
  potentialWin: z.number(),
  status: z.string().default("pending"),
  result: z.string().nullable().optional(),
  aiRiskScore: z.number().nullable().optional(),
  aiWinRange: z.string().nullable().optional(),
  sharedToFeed: z.boolean().default(false),
});

export const insertPoolSchema = z.object({
  creatorId: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  targetAmount: z.number(),
  minContribution: z.number(),
  maxContribution: z.number().nullable().optional(),
  deadline: z.date(),
  status: z.string().default("active"),
  betSlipData: z.any(),
  totalOdds: z.number(),
  result: z.string().nullable().optional(),
});

export const insertPostSchema = z.object({
  userId: z.string(),
  type: z.string(),
  betId: z.string().nullable().optional(),
  poolId: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
