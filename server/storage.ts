import { 
  users, matches, bets, betLegs, pools, poolContributions, posts, transactions, follows,
  type User, type InsertUser, type Match, type Bet, type Pool, type Post, type Transaction, type PoolContribution
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, gte, sql, or } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserBalance(userId: string, newBalance: number): Promise<void>;
  updateUserStats(userId: string, won: boolean, roi: number): Promise<void>;
  
  getMatches(sport?: string): Promise<Match[]>;
  getMatch(id: string): Promise<Match | undefined>;
  createMatch(match: Omit<Match, "id" | "createdAt">): Promise<Match>;
  
  getBets(userId: string): Promise<Bet[]>;
  getBet(id: string): Promise<Bet | undefined>;
  createBet(bet: Omit<Bet, "id" | "createdAt" | "settledAt">, legs: { matchId: string; selection: string; odds: number }[]): Promise<Bet>;
  
  getPools(status?: string): Promise<Pool[]>;
  getPool(id: string): Promise<Pool | undefined>;
  createPool(pool: Omit<Pool, "id" | "createdAt" | "currentAmount" | "participantCount">): Promise<Pool>;
  contributeToPool(poolId: string, userId: string, amount: number): Promise<PoolContribution>;
  
  getPosts(limit?: number): Promise<(Post & { user: User; bet?: Bet | null; pool?: Pool | null })[]>;
  createPost(post: Omit<Post, "id" | "createdAt" | "likes" | "comments">): Promise<Post>;
  likePost(postId: string): Promise<void>;
  
  getTransactions(userId: string): Promise<Transaction[]>;
  createTransaction(transaction: Omit<Transaction, "id" | "createdAt">): Promise<Transaction>;
  
  getFollowers(userId: string): Promise<User[]>;
  getFollowing(userId: string): Promise<User[]>;
  follow(followerId: string, followingId: string): Promise<void>;
  unfollow(followerId: string, followingId: string): Promise<void>;
  isFollowing(followerId: string, followingId: string): Promise<boolean>;
  
  getLeaderboard(limit?: number): Promise<User[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({ ...insertUser, avatarIndex: Math.floor(Math.random() * 6) })
      .returning();
    return user;
  }

  async updateUserBalance(userId: string, newBalance: number): Promise<void> {
    await db.update(users).set({ walletBalance: newBalance }).where(eq(users.id, userId));
  }

  async updateUserStats(userId: string, won: boolean, roi: number): Promise<void> {
    const user = await this.getUser(userId);
    if (!user) return;
    
    await db.update(users).set({
      totalBets: user.totalBets + 1,
      wonBets: won ? user.wonBets + 1 : user.wonBets,
      roi: roi,
      currentStreak: won ? user.currentStreak + 1 : 0,
    }).where(eq(users.id, userId));
  }

  async getMatches(sport?: string): Promise<Match[]> {
    if (sport) {
      return db.select().from(matches).where(eq(matches.sport, sport)).orderBy(matches.startTime);
    }
    return db.select().from(matches).orderBy(matches.startTime);
  }

  async getMatch(id: string): Promise<Match | undefined> {
    const [match] = await db.select().from(matches).where(eq(matches.id, id));
    return match || undefined;
  }

  async createMatch(match: Omit<Match, "id" | "createdAt">): Promise<Match> {
    const [created] = await db.insert(matches).values(match).returning();
    return created;
  }

  async getBets(userId: string): Promise<Bet[]> {
    return db.select().from(bets).where(eq(bets.userId, userId)).orderBy(desc(bets.createdAt));
  }

  async getBet(id: string): Promise<Bet | undefined> {
    const [bet] = await db.select().from(bets).where(eq(bets.id, id));
    return bet || undefined;
  }

  async createBet(bet: Omit<Bet, "id" | "createdAt" | "settledAt">, legs: { matchId: string; selection: string; odds: number }[]): Promise<Bet> {
    const [created] = await db.insert(bets).values(bet).returning();
    
    for (const leg of legs) {
      await db.insert(betLegs).values({
        betId: created.id,
        matchId: leg.matchId,
        selection: leg.selection,
        odds: leg.odds,
      });
    }
    
    return created;
  }

  async getPools(status?: string): Promise<Pool[]> {
    if (status) {
      return db.select().from(pools).where(eq(pools.status, status)).orderBy(desc(pools.createdAt));
    }
    return db.select().from(pools).orderBy(desc(pools.createdAt));
  }

  async getPool(id: string): Promise<Pool | undefined> {
    const [pool] = await db.select().from(pools).where(eq(pools.id, id));
    return pool || undefined;
  }

  async createPool(pool: Omit<Pool, "id" | "createdAt" | "currentAmount" | "participantCount">): Promise<Pool> {
    const [created] = await db.insert(pools).values(pool).returning();
    return created;
  }

  async contributeToPool(poolId: string, oduserId: string, amount: number): Promise<PoolContribution> {
    const pool = await this.getPool(poolId);
    if (!pool) throw new Error("Pool not found");
    
    const [contribution] = await db.insert(poolContributions).values({
      poolId,
      userId: oduserId,
      amount,
    }).returning();
    
    await db.update(pools).set({
      currentAmount: pool.currentAmount + amount,
      participantCount: pool.participantCount + 1,
    }).where(eq(pools.id, poolId));
    
    return contribution;
  }

  async getPosts(limit = 50): Promise<(Post & { user: User; bet?: Bet | null; pool?: Pool | null })[]> {
    const allPosts = await db.select().from(posts).orderBy(desc(posts.createdAt)).limit(limit);
    
    const result = await Promise.all(allPosts.map(async (post) => {
      const [user] = await db.select().from(users).where(eq(users.id, post.userId));
      let bet = null;
      let pool = null;
      
      if (post.betId) {
        const [b] = await db.select().from(bets).where(eq(bets.id, post.betId));
        bet = b || null;
      }
      if (post.poolId) {
        const [p] = await db.select().from(pools).where(eq(pools.id, post.poolId));
        pool = p || null;
      }
      
      return { ...post, user, bet, pool };
    }));
    
    return result;
  }

  async createPost(post: Omit<Post, "id" | "createdAt" | "likes" | "comments">): Promise<Post> {
    const [created] = await db.insert(posts).values(post).returning();
    return created;
  }

  async likePost(postId: string): Promise<void> {
    const [post] = await db.select().from(posts).where(eq(posts.id, postId));
    if (post) {
      await db.update(posts).set({ likes: post.likes + 1 }).where(eq(posts.id, postId));
    }
  }

  async getTransactions(userId: string): Promise<Transaction[]> {
    return db.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(desc(transactions.createdAt));
  }

  async createTransaction(transaction: Omit<Transaction, "id" | "createdAt">): Promise<Transaction> {
    const [created] = await db.insert(transactions).values(transaction).returning();
    return created;
  }

  async getFollowers(userId: string): Promise<User[]> {
    const followerRelations = await db.select().from(follows).where(eq(follows.followingId, userId));
    const followers = await Promise.all(
      followerRelations.map(async (f) => {
        const [user] = await db.select().from(users).where(eq(users.id, f.followerId));
        return user;
      })
    );
    return followers.filter((u): u is User => u !== undefined);
  }

  async getFollowing(userId: string): Promise<User[]> {
    const followingRelations = await db.select().from(follows).where(eq(follows.followerId, userId));
    const following = await Promise.all(
      followingRelations.map(async (f) => {
        const [user] = await db.select().from(users).where(eq(users.id, f.followingId));
        return user;
      })
    );
    return following.filter((u): u is User => u !== undefined);
  }

  async follow(followerId: string, followingId: string): Promise<void> {
    await db.insert(follows).values({ followerId, followingId });
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    await db.delete(follows).where(
      and(eq(follows.followerId, followerId), eq(follows.followingId, followingId))
    );
  }

  async isFollowing(followerId: string, followingId: string): Promise<boolean> {
    const [result] = await db.select().from(follows).where(
      and(eq(follows.followerId, followerId), eq(follows.followingId, followingId))
    );
    return !!result;
  }

  async getLeaderboard(limit = 20): Promise<User[]> {
    return db.select().from(users).orderBy(desc(users.roi), desc(users.wonBets)).limit(limit);
  }
}

export const storage = new DatabaseStorage();
