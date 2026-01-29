import mongoose from "mongoose";
import { 
  User, Match, Bet, BetLeg, Pool, PoolContribution, Post, Transaction, Follow, Comment, Notification, PostLike,
  type IUser, type IMatch, type IBet, type IPool, type IPost, type ITransaction, type IPoolContribution, type IComment, type INotification
} from "@shared/schema";

// Helper to transform MongoDB _id to id for API compatibility
function transformId<T extends { _id?: any }>(doc: T | null | undefined): T & { id: string } | undefined {
  if (!doc) return undefined;
  const { _id, ...rest } = doc as any;
  return { ...rest, id: _id?.toString() || _id } as T & { id: string };
}

function transformIds<T extends { _id?: any }>(docs: (T | null)[]): (T & { id: string })[] {
  return docs.filter((d): d is T => d !== null).map(transformId).filter((d): d is T & { id: string } => d !== undefined);
}

export interface IStorage {
  getUser(id: string): Promise<IUser | undefined>;
  getUserByUsername(username: string): Promise<IUser | undefined>;
  createUser(user: { username: string; displayName: string }): Promise<IUser>;
  updateUser(userId: string, updates: { displayName?: string; avatarIndex?: number }): Promise<IUser>;
  updateUserBalance(userId: string, newBalance: number): Promise<void>;
  updateUserStats(userId: string, won: boolean, roi: number): Promise<void>;
  
  getMatches(sport?: string): Promise<IMatch[]>;
  getMatch(id: string): Promise<IMatch | undefined>;
  createMatch(match: Omit<IMatch, "_id" | "createdAt">): Promise<IMatch>;
  
  getBets(userId: string): Promise<IBet[]>;
  getBet(id: string): Promise<IBet | undefined>;
  createBet(bet: Omit<IBet, "_id" | "createdAt" | "settledAt">, legs: { matchId: string; selection: string; odds: number; marketType?: string; marketName?: string; metadata?: any }[]): Promise<IBet>;
  settleBet(betId: string): Promise<{ success: boolean; status: string; payout?: number }>;
  settlePendingBets(): Promise<number>;
  
  getPools(status?: string): Promise<IPool[]>;
  getPool(id: string): Promise<IPool | undefined>;
  createPool(pool: Omit<IPool, "_id" | "createdAt" | "currentAmount" | "participantCount">): Promise<IPool>;
  contributeToPool(poolId: string, userId: string, amount: number): Promise<IPoolContribution>;
  getUserPoolContributions(userId: string): Promise<IPoolContribution[]>;
  lockPoolAndCreateBet(poolId: string): Promise<{ success: boolean; betId?: string }>;
  settlePoolBet(poolId: string): Promise<{ success: boolean; distributed: number }>;
  settlePendingPools(): Promise<number>;
  
  getPosts(limit?: number, userId?: string): Promise<(IPost & { user: IUser; bet?: IBet | null; pool?: IPool | null; isLiked?: boolean })[]>;
  createPost(post: Omit<IPost, "_id" | "createdAt" | "likes" | "comments">): Promise<IPost>;
  likePost(postId: string, userId: string): Promise<{ liked: boolean; likes: number }>;
  hasUserLikedPost(postId: string, userId: string): Promise<boolean>;
  
  getComments(postId: string): Promise<(IComment & { user: IUser })[]>;
  createComment(postId: string, userId: string, content: string): Promise<IComment>;
  
  getTransactions(userId: string): Promise<ITransaction[]>;
  createTransaction(transaction: Omit<ITransaction, "_id" | "createdAt">): Promise<ITransaction>;
  
  getFollowers(userId: string): Promise<IUser[]>;
  getFollowing(userId: string): Promise<IUser[]>;
  follow(followerId: string, followingId: string): Promise<void>;
  unfollow(followerId: string, followingId: string): Promise<void>;
  isFollowing(followerId: string, followingId: string): Promise<boolean>;
  
  getLeaderboard(limit?: number, timeframe?: string): Promise<IUser[]>;
  
  getNotifications(userId: string): Promise<INotification[]>;
  createNotification(notification: Omit<INotification, "_id" | "createdAt" | "read">): Promise<INotification>;
  markNotificationRead(notificationId: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;
  
  searchUsers(query: string): Promise<IUser[]>;
  updateUserSettings(userId: string, settings: { profileVisibility?: string; showBalance?: boolean; allowFollowRequests?: boolean; showBettingActivity?: boolean; twoFactorEnabled?: boolean; loginAlerts?: boolean }): Promise<IUser>;
  deleteUser(userId: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<IUser | undefined> {
    const user = await User.findById(id).lean();
    return transformId(user as IUser);
  }

  async getUserByUsername(username: string): Promise<IUser | undefined> {
    const user = await User.findOne({ username }).lean();
    return transformId(user as IUser);
  }

  async createUser(insertUser: { username: string; displayName: string }): Promise<IUser> {
    const user = new User({
      ...insertUser,
      avatarIndex: Math.floor(Math.random() * 6),
    });
    await user.save();
    return transformId(user.toObject() as IUser)!;
  }

  async updateUser(userId: string, updates: { displayName?: string; avatarIndex?: number }): Promise<IUser> {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      { new: true }
    ).lean();
    if (!user) throw new Error("User not found");
    return transformId(user as IUser)!;
  }

  async updateUserBalance(userId: string, newBalance: number): Promise<void> {
    await User.findByIdAndUpdate(userId, { walletBalance: newBalance });
  }

  async updateUserStats(userId: string, won: boolean, roi: number): Promise<void> {
    const user = await User.findById(userId);
    if (!user) return;
    
    await User.findByIdAndUpdate(userId, {
      $inc: { totalBets: 1, ...(won ? { wonBets: 1 } : {}) },
      roi: roi,
      currentStreak: won ? user.currentStreak + 1 : 0,
    });
  }

  async getMatches(sport?: string): Promise<IMatch[]> {
    const query = sport ? { sport } : {};
    const matches = await Match.find(query).sort({ startTime: 1 }).lean();
    return transformIds(matches as IMatch[]);
  }

  async getMatch(id: string): Promise<IMatch | undefined> {
    const match = await Match.findById(id).lean();
    return transformId(match as IMatch);
  }

  async createMatch(match: Omit<IMatch, "_id" | "createdAt">): Promise<IMatch> {
    const created = new Match(match);
    await created.save();
    return transformId(created.toObject() as IMatch)!;
  }

  async getBets(userId: string): Promise<IBet[]> {
    const bets = await Bet.find({ userId }).sort({ createdAt: -1 }).lean();
    return transformIds(bets as IBet[]);
  }

  async getBet(id: string): Promise<IBet | undefined> {
    const bet = await Bet.findById(id).lean();
    return transformId(bet as IBet);
  }

  async getBetWithDetails(id: string): Promise<(IBet & { legs: (IBetLeg & { match: IMatch })[] }) | undefined> {
    try {
      console.log(`[getBetWithDetails] Looking for bet with id: ${id}`);
      
      // Validate ObjectId format
      if (!mongoose.Types.ObjectId.isValid(id)) {
        console.error(`[getBetWithDetails] Invalid ObjectId format: ${id}`);
        return undefined;
      }
      
      // Try to find by _id first (MongoDB ObjectId)
      let bet = await Bet.findById(id).lean();
      console.log(`[getBetWithDetails] Bet.findById(${id}) result:`, bet ? `Found: ${bet._id}` : "Not found");
      
      // If not found, try with ObjectId conversion
      if (!bet) {
        try {
          const objectId = new mongoose.Types.ObjectId(id);
          bet = await Bet.findById(objectId).lean();
          console.log(`[getBetWithDetails] Bet.findById(ObjectId(${id})) result:`, bet ? `Found: ${bet._id}` : "Not found");
        } catch (e) {
          console.error(`[getBetWithDetails] Error converting to ObjectId:`, e);
        }
      }
      
      // If still not found, try to find by matching the id string directly
      if (!bet) {
        const allBets = await Bet.find().lean();
        bet = allBets.find(b => {
          const betIdStr = b._id?.toString();
          return betIdStr === id;
        }) as any;
        console.log(`[getBetWithDetails] Manual search result:`, bet ? `Found: ${bet._id}` : "Not found");
      }
      
      if (!bet) {
        console.error(`[getBetWithDetails] Bet not found with id: ${id}`);
        // Let's also check what bets exist
        const allBets = await Bet.find().limit(5).lean();
        console.log(`[getBetWithDetails] Sample bet IDs:`, allBets.map(b => b._id?.toString()));
        return undefined;
      }

      const betId = bet._id?.toString() || (bet as any).id;
      console.log(`[getBetWithDetails] Searching for legs with betId: ${betId}`);
      const legs = await BetLeg.find({ betId }).lean();
      console.log(`[getBetWithDetails] Found ${legs.length} legs for betId: ${betId}`);
      
      const legsWithMatches = await Promise.all(
        legs.map(async (leg) => {
          const match = await Match.findById(leg.matchId).lean();
          if (!match) {
            console.warn(`[getBetWithDetails] Match not found for leg: ${leg.matchId}`);
          }
          const transformedLeg = transformId(leg as IBetLeg);
          return {
            ...transformedLeg!,
            match: transformId(match as IMatch)!,
          };
        })
      );

      return {
        ...transformId(bet as IBet)!,
        legs: legsWithMatches,
      } as any;
    } catch (error) {
      console.error("[getBetWithDetails] Error:", error);
      return undefined;
    }
  }

  async createBet(bet: Omit<IBet, "_id" | "createdAt" | "settledAt">, legs: { matchId: string; selection: string; odds: number; marketType?: string; marketName?: string; metadata?: any }[]): Promise<IBet> {
    const created = new Bet(bet);
    await created.save();
    
    for (const leg of legs) {
      const betLeg = new BetLeg({
        betId: created._id.toString(),
        matchId: leg.matchId,
        selection: leg.selection,
        odds: leg.odds,
        marketType: leg.marketType || null,
        marketName: leg.marketName || null,
        metadata: leg.metadata || null,
      });
      await betLeg.save();
    }
    
    return transformId(created.toObject() as IBet)!;
  }

  // Helper to determine if a bet leg won based on match result
  // Now uses the MarketResolverManager for extensible market handling
  private didLegWin(match: IMatch, selection: string, marketType?: string, metadata?: any): boolean | null {
    return marketResolver.didWin(match, selection, marketType, metadata);
  }

  async settleBet(betId: string): Promise<{ success: boolean; status: string; payout?: number }> {
    const bet = await Bet.findById(betId);
    if (!bet || bet.status !== "pending") {
      return { success: false, status: bet?.status || "not_found" };
    }

    // Get all legs for this bet
    const legs = await BetLeg.find({ betId: betId }).lean();
    if (legs.length === 0) {
      return { success: false, status: "no_legs" };
    }

    // Check each leg
    let allLegsWon = true;
    const legResults: { legId: string; won: boolean }[] = [];

    for (const leg of legs) {
      const match = await Match.findById(leg.matchId).lean();
      if (!match) {
        allLegsWon = false;
        legResults.push({ legId: leg._id.toString(), won: false });
        continue;
      }

      // Check if match has finished (has result or status indicates finished)
      const matchFinished = match.result !== null || match.status === "finished" || match.status === "FT";
      
      if (!matchFinished) {
        // Match not finished yet, can't settle
        return { success: false, status: "match_not_finished" };
      }

      // Use market resolver with market type and metadata from leg
      const legWon = this.didLegWin(
        match as IMatch,
        leg.selection,
        (leg as any).marketType,
        (leg as any).metadata
      );
      
      // Handle null result (unknown market or missing data)
      if (legWon === null) {
        // Cannot settle this leg - return error
        return { success: false, status: "unknown_market_or_missing_data" };
      }
      
      legResults.push({ legId: leg._id.toString(), won: legWon });
      
      // Update leg result
      await BetLeg.findByIdAndUpdate(leg._id, { result: legWon ? "won" : "lost" });
      
      if (!legWon) {
        allLegsWon = false;
      }
    }

    // Determine bet result
    const betStatus = allLegsWon ? "won" : "lost";
    const betResult = allLegsWon ? "won" : "lost";
    
    // Update bet
    bet.status = betStatus;
    bet.result = betResult;
    bet.settledAt = new Date();
    await bet.save();

    // Process payout if won
    if (allLegsWon) {
      const payout = bet.potentialWin;
      const user = await User.findById(bet.userId);
      if (user) {
        const currentBalance = user.walletBalance || 0;
        const newBalance = currentBalance + payout;
        await this.updateUserBalance(bet.userId, newBalance);
        
        // Create transaction for win
        await this.createTransaction({
          userId: bet.userId,
          type: "win",
          amount: payout,
          description: `Bet win payout - Bet ID: ${betId.substring(0, 8)}`,
          balanceAfter: newBalance,
        });

        // Update user stats - calculate ROI
        const profit = payout - bet.stake;
        const roi = bet.stake > 0 ? profit / bet.stake : 0;
        await this.updateUserStats(bet.userId, true, roi);
      }
      
      return { success: true, status: "won", payout };
    } else {
      // Update user stats for loss
      await this.updateUserStats(bet.userId, false, -1);
      
      return { success: true, status: "lost" };
    }
  }

  async settlePendingBets(): Promise<number> {
    // Get all pending bets
    const pendingBets = await Bet.find({ status: "pending" }).lean();
    let settledCount = 0;

    for (const bet of pendingBets) {
      try {
        const result = await this.settleBet(bet._id.toString());
        if (result.success && result.status !== "match_not_finished") {
          settledCount++;
        }
      } catch (error) {
        console.error(`Error settling bet ${bet._id}:`, error);
      }
    }

    return settledCount;
  }

  async getPools(status?: string): Promise<IPool[]> {
    const query = status ? { status } : {};
    const pools = await Pool.find(query).sort({ createdAt: -1 }).lean();
    return transformIds(pools as IPool[]);
  }

  async getPool(id: string): Promise<IPool | undefined> {
    const pool = await Pool.findById(id).lean();
    return transformId(pool as IPool);
  }

  async createPool(pool: Omit<IPool, "_id" | "createdAt" | "currentAmount" | "participantCount">): Promise<IPool> {
    const poolData = {
      ...pool,
      deadline: typeof pool.deadline === 'string' ? new Date(pool.deadline) : pool.deadline,
      betId: pool.betId || null,
    };
    const created = new Pool(poolData);
    await created.save();
    return transformId(created.toObject() as IPool)!;
  }

  async contributeToPool(poolId: string, userId: string, amount: number): Promise<IPoolContribution> {
    // Validate poolId format
    if (!poolId || !/^[0-9a-fA-F]{24}$/.test(poolId)) {
      throw new Error("Invalid pool ID");
    }
    
    const pool = await Pool.findById(poolId);
    if (!pool) throw new Error("Pool not found");
    
    // Check if user already contributed (optional - remove if users can contribute multiple times)
    // const existing = await PoolContribution.findOne({ poolId, userId }).lean();
    // if (existing) {
    //   throw new Error("You have already contributed to this pool");
    // }
    
    const contribution = new PoolContribution({
      poolId,
      userId,
      amount,
    });
    await contribution.save();
    
    await Pool.findByIdAndUpdate(poolId, {
      $inc: { currentAmount: amount, participantCount: 1 },
    });
    
    return transformId(contribution.toObject() as IPoolContribution)!;
  }

  async getPosts(limit = 50, userId?: string): Promise<(IPost & { user: IUser; bet?: IBet | null; pool?: IPool | null; isLiked?: boolean })[]> {
    const allPosts = await Post.find().sort({ createdAt: -1 }).limit(limit).lean();
    
    const result = await Promise.all(allPosts.map(async (post) => {
      let user: IUser | null = null;
      try {
        // Check if userId is a valid ObjectId format
        if (post.userId && /^[0-9a-fA-F]{24}$/.test(post.userId)) {
          user = await User.findById(post.userId).lean() as IUser | null;
        }
      } catch (e) {
        // Invalid user ID, skip this post
        return null;
      }
      
      if (!user) {
        // Skip posts with invalid or missing users
        return null;
      }
      
      let bet = null;
      let pool = null;
      
      if (post.betId) {
        try {
          if (/^[0-9a-fA-F]{24}$/.test(post.betId)) {
            bet = transformId(await Bet.findById(post.betId).lean() as IBet | null);
          }
        } catch (e) {
          // Bet not found, continue without it
        }
      }
      if (post.poolId) {
        try {
          if (/^[0-9a-fA-F]{24}$/.test(post.poolId)) {
            pool = transformId(await Pool.findById(post.poolId).lean() as IPool | null);
          }
        } catch (e) {
          // Pool not found, continue without it
        }
      }
      
      const transformedPost = transformId(post as IPost);
      const transformedUser = transformId(user);
      
      if (!transformedPost || !transformedUser) {
        return null;
      }
      
      // Check if user has liked this post
      let isLiked = false;
      if (userId) {
        const postIdStr = post._id?.toString() || transformedPost?.id;
        if (postIdStr) {
          const like = await PostLike.findOne({ postId: postIdStr, userId }).lean();
          isLiked = !!like;
        }
      }
      
      return { ...transformedPost, user: transformedUser, bet, pool, isLiked };
    }));
    
    return result.filter((p): p is IPost & { user: IUser; bet?: IBet | null; pool?: IPool | null; isLiked?: boolean } => p !== null);
  }

  async createPost(post: Omit<IPost, "_id" | "createdAt" | "likes" | "comments">): Promise<IPost> {
    const created = new Post(post);
    await created.save();
    return transformId(created.toObject() as IPost)!;
  }

  async likePost(postId: string, userId: string): Promise<{ liked: boolean; likes: number }> {
    try {
      // Check if user already liked this post
      const existingLike = await PostLike.findOne({ postId, userId }).lean();
      
      if (existingLike) {
        // Unlike: remove the like and decrement count
        await PostLike.deleteOne({ postId, userId });
        const post = await Post.findByIdAndUpdate(postId, { $inc: { likes: -1 } }, { new: true }).lean();
        const finalLikes = Math.max(0, (post?.likes || 0)); // Ensure non-negative
        return { liked: false, likes: finalLikes };
      } else {
        // Like: add the like and increment count
        try {
          const like = new PostLike({ postId, userId });
          await like.save();
        } catch (error: any) {
          // If duplicate key error, user already liked (race condition)
          if (error.code === 11000) {
            const post = await Post.findById(postId).lean();
            const existingLikeCheck = await PostLike.findOne({ postId, userId }).lean();
            if (existingLikeCheck) {
              return { liked: true, likes: post?.likes || 0 };
            }
          }
          throw error;
        }
        
        const post = await Post.findByIdAndUpdate(postId, { $inc: { likes: 1 } }, { new: true }).lean();
        
        // Create notification for post owner
        if (post && post.userId !== userId) {
          const likeUser = await User.findById(userId).lean();
          if (likeUser) {
            await this.createNotification({
              userId: post.userId,
              type: "like",
              title: "New Like",
              message: `${likeUser.displayName} liked your post`,
              relatedId: postId,
            });
          }
        }
        
        return { liked: true, likes: post?.likes || 0 };
      }
    } catch (error) {
      console.error("Like post error:", error);
      throw error;
    }
  }

  async hasUserLikedPost(postId: string, userId: string): Promise<boolean> {
    const like = await PostLike.findOne({ postId, userId }).lean();
    return !!like;
  }

  async getComments(postId: string): Promise<(IComment & { user: IUser })[]> {
    const comments = await Comment.find({ postId }).sort({ createdAt: -1 }).lean();
    
    const commentsWithUsers = await Promise.all(
      comments.map(async (comment) => {
        const user = await User.findById(comment.userId).lean();
        if (!user) return null;
        
        const transformedComment = transformId(comment as IComment);
        const transformedUser = transformId(user as IUser);
        
        if (!transformedComment || !transformedUser) return null;
        
        return {
          ...transformedComment,
          user: transformedUser,
        };
      })
    );
    
    return commentsWithUsers.filter(
      (c): c is IComment & { user: IUser } => c !== null
    );
  }

  async createComment(postId: string, userId: string, content: string): Promise<IComment> {
    // Create the comment
    const comment = new Comment({
      postId,
      userId,
      content: content.trim(),
    });
    await comment.save();
    
    // Increment comment count on post
    const post = await Post.findById(postId).lean();
    await Post.findByIdAndUpdate(postId, { $inc: { comments: 1 } });
    
    // Create notification for post owner
    if (post && post.userId !== userId) {
      const commentUser = await User.findById(userId).lean();
      if (commentUser) {
        await this.createNotification({
          userId: post.userId,
          type: "comment",
          title: "New Comment",
          message: `${commentUser.displayName} commented on your post`,
          relatedId: postId,
        });
      }
    }
    
    return transformId(comment.toObject() as IComment)!;
  }

  async getNotifications(userId: string): Promise<INotification[]> {
    try {
      const notifications = await Notification.find({ userId })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      return transformIds(notifications as INotification[]);
    } catch (error) {
      console.error("Get notifications error:", error);
      return [];
    }
  }

  async createNotification(notification: Omit<INotification, "_id" | "createdAt" | "read">): Promise<INotification> {
    const created = new Notification({
      ...notification,
      read: false,
    });
    await created.save();
    return transformId(created.toObject() as INotification)!;
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    await Notification.findByIdAndUpdate(notificationId, { read: true });
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await Notification.updateMany({ userId, read: false }, { read: true });
  }

  async searchUsers(query: string): Promise<IUser[]> {
    const searchRegex = new RegExp(query, "i");
    const users = await User.find({
      $or: [
        { displayName: searchRegex },
        { username: searchRegex },
      ],
    })
      .limit(50)
      .lean();
    return transformIds(users as IUser[]);
  }

  async updateUserSettings(userId: string, settings: { profileVisibility?: string; showBalance?: boolean; allowFollowRequests?: boolean; showBettingActivity?: boolean; twoFactorEnabled?: boolean; loginAlerts?: boolean }): Promise<IUser> {
    const update: any = {};
    
    if (settings.profileVisibility !== undefined) {
      update.profileVisibility = settings.profileVisibility;
    }
    if (settings.showBalance !== undefined) {
      update.showBalance = settings.showBalance;
    }
    if (settings.allowFollowRequests !== undefined) {
      update.allowFollowRequests = settings.allowFollowRequests;
    }
    if (settings.showBettingActivity !== undefined) {
      update.showBettingActivity = settings.showBettingActivity;
    }
    if (settings.twoFactorEnabled !== undefined) {
      update.twoFactorEnabled = settings.twoFactorEnabled;
    }
    if (settings.loginAlerts !== undefined) {
      update.loginAlerts = settings.loginAlerts;
    }
    
    const updated = await User.findByIdAndUpdate(userId, { $set: update }, { new: true }).lean();
    if (!updated) {
      throw new Error("User not found");
    }
    const transformed = transformId(updated as IUser);
    if (!transformed) {
      throw new Error("Failed to transform user data");
    }
    return transformed;
  }

  async getTransactions(userId: string): Promise<ITransaction[]> {
    const transactions = await Transaction.find({ userId }).sort({ createdAt: -1 }).lean();
    return transformIds(transactions as ITransaction[]);
  }

  async createTransaction(transaction: Omit<ITransaction, "_id" | "createdAt">): Promise<ITransaction> {
    const created = new Transaction(transaction);
    await created.save();
    return transformId(created.toObject() as ITransaction)!;
  }

  async getFollowers(userId: string): Promise<IUser[]> {
    const followerRelations = await Follow.find({ followingId: userId }).lean();
    const followerIds = followerRelations.map(f => f.followerId);
    const followers = await User.find({ _id: { $in: followerIds } }).lean();
    return transformIds(followers as IUser[]);
  }

  async getFollowing(userId: string): Promise<IUser[]> {
    const followingRelations = await Follow.find({ followerId: userId }).lean();
    const followingIds = followingRelations.map(f => f.followingId);
    const following = await User.find({ _id: { $in: followingIds } }).lean();
    return transformIds(following as IUser[]);
  }

  async follow(followerId: string, followingId: string): Promise<void> {
    const existing = await Follow.findOne({ followerId, followingId });
    if (!existing) {
      const follow = new Follow({ followerId, followingId });
      await follow.save();
      
      // Create notification for the user being followed
      const follower = await User.findById(followerId).lean();
      if (follower) {
        await this.createNotification({
          userId: followingId,
          type: "new_follower",
          title: "New Follower",
          message: `${follower.displayName} started following you`,
          relatedId: followerId,
        });
      }
    }
  }

  async unfollow(followerId: string, followingId: string): Promise<void> {
    await Follow.deleteOne({ followerId, followingId });
  }

  async isFollowing(followerId: string, followingId: string): Promise<boolean> {
    const result = await Follow.findOne({ followerId, followingId });
    return !!result;
  }

  async getLeaderboard(limit = 20, timeframe?: string): Promise<IUser[]> {
    // If no timeframe specified, use all-time stats from user model
    if (!timeframe || timeframe === "All Time") {
    const users = await User.find()
      .sort({ roi: -1, wonBets: -1 })
      .limit(limit)
      .lean();
    return transformIds(users as IUser[]);
    }

    // For timeframe-based leaderboard, calculate stats from bets within the timeframe
    const now = new Date();
    let startDate: Date;

    switch (timeframe) {
      case "Today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "Week":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "Month":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      default:
        startDate = new Date(0); // All time
    }

    // Get all bets within timeframe
    const bets = await Bet.find({
      createdAt: { $gte: startDate },
      status: { $in: ["won", "lost"] }, // Only settled bets
    }).lean();

    // Calculate stats per user
    const userStats = new Map<string, {
      userId: string;
      totalBets: number;
      wonBets: number;
      totalStake: number;
      totalWin: number;
      roi: number;
    }>();

    for (const bet of bets) {
      const userId = bet.userId.toString();
      if (!userStats.has(userId)) {
        userStats.set(userId, {
          userId,
          totalBets: 0,
          wonBets: 0,
          totalStake: 0,
          totalWin: 0,
          roi: 0,
        });
      }

      const stats = userStats.get(userId)!;
      stats.totalBets++;
      stats.totalStake += bet.stake;

      if (bet.status === "won" && bet.potentialWin) {
        stats.wonBets++;
        stats.totalWin += bet.potentialWin;
      }
    }

    // Calculate ROI for each user
    for (const [userId, stats] of userStats.entries()) {
      const profit = stats.totalWin - stats.totalStake;
      stats.roi = stats.totalStake > 0 ? (profit / stats.totalStake) * 100 : 0;
    }

    // Get user details and merge with stats
    const userIds = Array.from(userStats.keys());
    const users = await User.find({ _id: { $in: userIds } }).lean();

    const leaderboard = users
      .map(user => {
        const stats = userStats.get(user._id.toString());
        if (!stats) return null;

        return {
          ...user,
          totalBets: stats.totalBets,
          wonBets: stats.wonBets,
          roi: stats.roi,
        };
      })
      .filter((u): u is IUser => u !== null)
      .sort((a, b) => {
        // Sort by ROI first, then by won bets
        if (b.roi !== a.roi) return b.roi - a.roi;
        return b.wonBets - a.wonBets;
      })
      .slice(0, limit);

    return transformIds(leaderboard as IUser[]);
  }

  async getUserPoolContributions(userId: string): Promise<IPoolContribution[]> {
    const contributions = await PoolContribution.find({ userId }).lean();
    return transformIds(contributions as IPoolContribution[]);
  }

  async lockPoolAndCreateBet(poolId: string): Promise<{ success: boolean; betId?: string }> {
    const pool = await Pool.findById(poolId);
    if (!pool) {
      return { success: false };
    }

    if (pool.status !== "active") {
      return { success: false }; // Already locked or closed
    }

    // Check if pool should be locked (deadline passed or target reached)
    const now = new Date();
    const deadline = new Date(pool.deadline);
    const shouldLock = deadline < now || pool.currentAmount >= pool.targetAmount;

    if (!shouldLock) {
      return { success: false }; // Not ready to lock
    }

    // Create bet from pool's betSlipData
    const selections = pool.betSlipData?.selections || [];
    if (selections.length === 0) {
      return { success: false };
    }

    // Create bet legs
    const legs = [];
    for (const selection of selections) {
      const match = await Match.findById(selection.match?.id);
      if (!match) continue;

      legs.push({
        matchId: match._id.toString(),
        selection: selection.selection,
        odds: selection.odds,
      });
    }

    if (legs.length === 0) {
      return { success: false };
    }

    // Calculate total odds
    const totalOdds = legs.reduce((acc, leg) => acc * leg.odds, 1);
    const stake = pool.currentAmount;
    const potentialWin = stake * totalOdds;

    // Create bet for the pool (using creator as userId for now, but this represents the pool)
    const bet = await this.createBet({
      userId: pool.creatorId, // Pool creator, but bet represents the pool
      stake,
      totalOdds,
      potentialWin,
      status: "pending",
      sharedToFeed: false,
    }, legs);

    // Update pool with betId and lock it
    pool.betId = bet.id;
    pool.status = "locked";
    await pool.save();

    return { success: true, betId: bet.id };
  }

  async settlePoolBet(poolId: string): Promise<{ success: boolean; distributed: number }> {
    const pool = await Pool.findById(poolId);
    if (!pool || !pool.betId) {
      return { success: false, distributed: 0 };
    }

    // Check if pool bet has been settled
    const bet = await Bet.findById(pool.betId);
    if (!bet || bet.status === "pending") {
      return { success: false, distributed: 0 }; // Bet not settled yet
    }

    if (pool.status === "settled" || pool.result) {
      return { success: true, distributed: 0 }; // Already settled
    }

    // Get all contributions
    const contributions = await PoolContribution.find({ poolId: poolId }).lean();
    const totalContributed = contributions.reduce((sum, c) => sum + c.amount, 0);

    if (totalContributed === 0) {
      return { success: false, distributed: 0 };
    }

    let distributedAmount = 0;

    if (bet.status === "won" && bet.potentialWin) {
      const totalWinnings = bet.potentialWin;
      
      // Distribute proportionally to each contributor
      for (const contribution of contributions) {
        const share = (contribution.amount / totalContributed) * totalWinnings;
        const user = await User.findById(contribution.userId);
        
        if (user) {
          const currentBalance = user.walletBalance || 0;
          const newBalance = currentBalance + share;
          await this.updateUserBalance(contribution.userId, newBalance);
          
          // Create transaction
          await this.createTransaction({
            userId: contribution.userId,
            type: "pool_payout",
            amount: share,
            description: `Pool payout - ${pool.title.substring(0, 20)}...`,
            balanceAfter: newBalance,
          });
          
          distributedAmount += share;
        }
      }

      // Update pool status
      pool.status = "settled";
      pool.result = "won";
      await pool.save();
    } else if (bet.status === "lost") {
      // Pool lost, no payout
      pool.status = "settled";
      pool.result = "lost";
      await pool.save();
    }

    return { success: true, distributed: distributedAmount };
  }

  async settlePendingPools(): Promise<number> {
    // First, lock pools that should be locked
    const activePools = await Pool.find({ status: "active" }).lean();
    const now = new Date();
    
    for (const pool of activePools) {
      const deadline = new Date(pool.deadline);
      if (deadline < now || pool.currentAmount >= pool.targetAmount) {
        try {
          await this.lockPoolAndCreateBet(pool._id.toString());
        } catch (error) {
          console.error(`Error locking pool ${pool._id}:`, error);
        }
      }
    }

    // Then settle pools with settled bets
    const lockedPools = await Pool.find({ status: "locked", betId: { $ne: null } }).lean();
    let settledCount = 0;

    for (const pool of lockedPools) {
      try {
        const result = await this.settlePoolBet(pool._id.toString());
        if (result.success && result.distributed > 0) {
          settledCount++;
        }
      } catch (error) {
        console.error(`Error settling pool ${pool._id}:`, error);
      }
    }

    return settledCount;
  }
}

export const storage = new DatabaseStorage();
