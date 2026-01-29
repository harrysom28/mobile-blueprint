import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { storage } from "./storage";

export async function registerRoutes(app: Express): Promise<Server> {
  
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username } = req.body;
      if (!username) {
        return res.status(400).json({ error: "Username is required" });
      }
      
      let user = await storage.getUserByUsername(username);
      if (!user) {
        user = await storage.createUser({ 
          username, 
          displayName: username.charAt(0).toUpperCase() + username.slice(1) 
        });
      }
      
      res.json({ user });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Failed to login" });
    }
  });

  // Search users route must come before /api/users/:id to avoid route conflicts
  app.get("/api/users/search", async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query || query.trim().length === 0) {
        return res.json([]);
      }
      const users = await storage.searchUsers(query.trim());
      return res.json(users || []);
    } catch (error: any) {
      console.error("Search users error:", error);
      return res.status(500).json({ error: "Failed to search users" });
    }
  });

  app.get("/api/users/:id", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to get user" });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      const userId = req.params.id;
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      await storage.deleteUser(userId);
      res.json({ success: true, message: "Account deleted successfully" });
    } catch (error) {
      console.error("Delete user error:", error);
      res.status(500).json({ error: "Failed to delete account" });
    }
  });

  app.get("/api/matches", async (req, res) => {
    try {
      const sport = req.query.sport as string | undefined;
      const search = req.query.search as string | undefined;
      const useExternal = req.query.external === "true" || process.env.USE_EXTERNAL_API === "true";
      
      let matches;
      
      if (useExternal && process.env.EXTERNAL_API_PROVIDER) {
        // Fetch from external API
        const { fetchMatchesFromExternalAPI } = await import("./services/external-api");
        const externalMatches = await fetchMatchesFromExternalAPI(
          {
            provider: process.env.EXTERNAL_API_PROVIDER as any,
            apiKey: process.env.EXTERNAL_API_KEY,
            baseUrl: process.env.EXTERNAL_API_BASE_URL,
            sport: sport,
          },
          {
            sport: sport,
            dateFrom: new Date(),
            dateTo: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Next 7 days
          }
        );
        
        // Save to database for caching
        const { Match } = await import("@shared/schema");
        for (const extMatch of externalMatches) {
          // Use a combination of teams and startTime as unique identifier
          const matchIdentifier = {
            homeTeam: extMatch.homeTeam,
            awayTeam: extMatch.awayTeam,
            startTime: new Date(extMatch.startTime),
          };
          
          // Transform external markets to match schema format
          const matchMarkets = extMatch.markets?.map((market) => ({
            type: market.type,
            name: market.name,
            selections: market.selections.map((sel) => ({
              name: sel.name,
              value: sel.value || sel.name.toLowerCase().replace(/\s+/g, "_"),
              odds: sel.odds,
              metadata: sel.metadata || null,
            })),
          })) || null;
          
          await Match.findOneAndUpdate(
            matchIdentifier,
            {
              homeTeam: extMatch.homeTeam,
              awayTeam: extMatch.awayTeam,
              league: extMatch.league,
              sport: extMatch.sport,
              startTime: new Date(extMatch.startTime),
              homeOdds: extMatch.homeOdds,
              awayOdds: extMatch.awayOdds,
              drawOdds: extMatch.drawOdds || null,
              status: extMatch.status || "scheduled",
              isLive: extMatch.status === "live" || extMatch.status === "in_progress",
              markets: matchMarkets, // Save all markets from external API
            },
            { upsert: true, new: true }
          );
        }
        
        matches = await storage.getMatches(sport);
      } else if (search) {
        // Search matches by team names or league
        const { Match } = await import("@shared/schema");
        const searchRegex = new RegExp(search, "i");
        matches = await Match.find({
          $or: [
            { homeTeam: searchRegex },
            { awayTeam: searchRegex },
            { league: searchRegex },
          ],
        })
          .sort({ startTime: 1 })
          .lean();
        // Transform IDs
        matches = matches.map((m: any) => {
          const { _id, ...rest } = m;
          return { ...rest, id: _id?.toString() || _id };
        });
      } else {
        matches = await storage.getMatches(sport);
      }
      res.json(matches);
    } catch (error) {
      console.error("Get matches error:", error);
      res.status(500).json({ error: "Failed to get matches" });
    }
  });

  app.get("/api/matches/:id", async (req, res) => {
    try {
      const match = await storage.getMatch(req.params.id);
      if (!match) {
        return res.status(404).json({ error: "Match not found" });
      }
      res.json(match);
    } catch (error) {
      res.status(500).json({ error: "Failed to get match" });
    }
  });

  app.get("/api/bets/:userId", async (req, res) => {
    try {
      const bets = await storage.getBets(req.params.userId);
      res.json(bets);
    } catch (error) {
      res.status(500).json({ error: "Failed to get bets" });
    }
  });

  app.get("/api/bets/by-id/:id", async (req, res) => {
    try {
      const bet = await storage.getBet(req.params.id);
      if (!bet) {
        return res.status(404).json({ error: "Bet not found" });
      }
      res.json(bet);
    } catch (error) {
      console.error("Get bet by ID error:", error);
      res.status(500).json({ error: "Failed to get bet" });
    }
  });

  app.get("/api/bets/detail/:id", async (req, res) => {
    try {
      console.log(`Fetching bet details for id: ${req.params.id}`);
      const betDetail = await storage.getBetWithDetails(req.params.id);
      if (!betDetail) {
        console.error(`Bet not found: ${req.params.id}`);
        return res.status(404).json({ error: "Bet not found" });
      }
      console.log(`Bet details found: ${betDetail.id}, legs: ${betDetail.legs?.length || 0}`);
      res.json(betDetail);
    } catch (error) {
      console.error("Get bet detail error:", error);
      res.status(500).json({ error: "Failed to get bet details" });
    }
  });

  app.post("/api/bets", async (req, res) => {
    try {
      const { userId, stake, totalOdds, potentialWin, legs, sharedToFeed, aiRiskScore, aiWinRange } = req.body;
      
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      
      if (!stake || stake <= 0) {
        return res.status(400).json({ error: "Valid stake amount is required" });
      }
      
      if (!totalOdds || totalOdds <= 0) {
        return res.status(400).json({ error: "Valid total odds is required" });
      }
      
      if (!potentialWin || potentialWin <= 0) {
        return res.status(400).json({ error: "Valid potential win amount is required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < stake) {
        return res.status(400).json({ error: "Insufficient balance" });
      }

      // Validate legs include required fields
      if (!Array.isArray(legs) || legs.length === 0) {
        return res.status(400).json({ error: "At least one leg is required" });
      }

      // Validate each leg has required fields
      for (const leg of legs) {
        if (!leg.matchId || !leg.selection || !leg.odds) {
          return res.status(400).json({ error: "Each leg must have matchId, selection, and odds" });
        }
        // marketType and metadata are optional but recommended for external API markets
      }
      
      const bet = await storage.createBet({
        userId,
        stake,
        totalOdds,
        potentialWin,
        status: "pending",
        result: null,
        aiRiskScore: aiRiskScore || null,
        aiWinRange: aiWinRange || null,
        sharedToFeed: sharedToFeed || false,
      }, legs);
      
      if (!bet) {
        return res.status(500).json({ error: "Failed to create bet" });
      }
      
      const newBalance = user.walletBalance - stake;
      await storage.updateUserBalance(userId, newBalance);
      
      await storage.createTransaction({
        userId,
        type: "bet",
        amount: -stake,
        description: `Bet placed - ${legs.length} leg(s)`,
        balanceAfter: newBalance,
      });
      
      if (sharedToFeed) {
        await storage.createPost({
          userId,
          type: "bet_slip",
          betId: (bet as any).id || bet._id?.toString(),
          poolId: null,
          content: null,
        });
      }
      
      return res.json(bet);
    } catch (error: any) {
      console.error("Create bet error:", error);
      return res.status(500).json({ error: error?.message || "Failed to create bet" });
    }
  });

  app.get("/api/pools", async (req, res) => {
    try {
      const status = req.query.status as string | undefined;
      const userId = req.query.userId as string | undefined;
      const pools = await storage.getPools(status);
      
      // If userId is provided, filter to pools user has contributed to
      if (userId) {
        const userContributions = await storage.getUserPoolContributions(userId);
        const contributedPoolIds = new Set(userContributions.map(c => c.poolId));
        const filteredPools = pools.filter(p => 
          contributedPoolIds.has(p.id) || p.creatorId === userId
        );
        return res.json(filteredPools);
      }
      
      res.json(pools);
    } catch (error) {
      res.status(500).json({ error: "Failed to get pools" });
    }
  });

  app.get("/api/pools/:id", async (req, res) => {
    try {
      const pool = await storage.getPool(req.params.id);
      if (!pool) {
        return res.status(404).json({ error: "Pool not found" });
      }
      res.json(pool);
    } catch (error) {
      res.status(500).json({ error: "Failed to get pool" });
    }
  });

  app.post("/api/pools", async (req, res) => {
    try {
      const { creatorId, title, description, betId, targetAmount, minContribution, maxContribution, deadline, betSlipData, totalOdds } = req.body;
      
      if (!creatorId || !title || !targetAmount || !deadline) {
        return res.status(400).json({ error: "Missing required fields: creatorId, title, targetAmount, and deadline are required" });
      }
      
      // If betId is provided, fetch the bet to get betSlipData and totalOdds
      let poolBetSlipData = betSlipData;
      let poolTotalOdds = totalOdds;
      
      if (betId && !betSlipData) {
        const bet = await storage.getBet(betId);
        if (!bet) {
          return res.status(404).json({ error: "Bet not found" });
        }
        
        // Get bet legs to construct betSlipData
        const { BetLeg } = await import("@shared/schema");
        const legs = await BetLeg.find({ betId }).lean();
        const legsWithMatches = await Promise.all(legs.map(async (leg) => {
          const match = await storage.getMatch(leg.matchId);
          return {
            match: match ? {
              id: match.id,
              homeTeam: match.homeTeam,
              awayTeam: match.awayTeam,
              league: match.league,
            } : null,
            selection: leg.selection,
            odds: leg.odds,
          };
        }));
        
        poolBetSlipData = { selections: legsWithMatches.filter(l => l.match !== null) };
        poolTotalOdds = bet.totalOdds;
      }
      
      if (!poolBetSlipData || !poolTotalOdds) {
        return res.status(400).json({ error: "betSlipData and totalOdds are required, or provide a valid betId" });
      }
      
      const pool = await storage.createPool({
        creatorId,
        title,
        description: description || null,
        betId: betId || null,
        targetAmount,
        minContribution: minContribution || 10,
        maxContribution: maxContribution || targetAmount,
        deadline: new Date(deadline),
        status: "active",
        betSlipData: poolBetSlipData,
        totalOdds: poolTotalOdds,
      });
      
      if (!pool) {
        return res.status(500).json({ error: "Failed to create pool" });
      }
      
      await storage.createPost({
        userId: creatorId,
        type: "pool_invite",
        betId: null,
        poolId: (pool as any).id || pool._id?.toString(),
        content: null,
      });
      
      return res.json(pool);
    } catch (error: any) {
      console.error("Create pool error:", error);
      const errorMessage = error?.message || "Failed to create pool";
      return res.status(500).json({ error: errorMessage });
    }
  });

  app.post("/api/pools/:id/contribute", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      if (!userId || !amount) {
        return res.status(400).json({ error: "userId and amount are required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < amount) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      const pool = await storage.getPool(req.params.id);
      if (!pool) {
        return res.status(404).json({ error: "Pool not found" });
      }
      
      if (pool.status !== "active") {
        return res.status(400).json({ error: "Pool is not active" });
      }
      
      const deadline = new Date(pool.deadline);
      if (deadline < new Date()) {
        return res.status(400).json({ error: "Pool deadline has passed" });
      }
      
      if (amount < pool.minContribution) {
        return res.status(400).json({ error: `Minimum contribution is ₦${pool.minContribution.toFixed(2)}` });
      }
      
      if (pool.maxContribution && amount > pool.maxContribution) {
        return res.status(400).json({ error: `Maximum contribution is ₦${pool.maxContribution.toFixed(2)}` });
      }
      
      const contribution = await storage.contributeToPool(req.params.id, userId, amount);
      
      const newBalance = user.walletBalance - amount;
      await storage.updateUserBalance(userId, newBalance);
      
      await storage.createTransaction({
        userId,
        type: "pool_contribution",
        amount: -amount,
        description: "Pool contribution",
        balanceAfter: newBalance,
      });
      
      res.json(contribution);
    } catch (error: any) {
      console.error("Pool contribution error:", error);
      const errorMessage = error?.message || "Failed to contribute to pool";
      res.status(500).json({ error: errorMessage });
    }
  });

  app.get("/api/feed", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const userId = req.query.userId as string | undefined;
      const posts = await storage.getPosts(limit, userId);
      res.json(posts);
    } catch (error: any) {
      console.error("Get feed error:", error);
      const errorMessage = error?.message || "Failed to get feed";
      res.status(500).json({ error: errorMessage });
    }
  });

  app.post("/api/posts/:id/like", async (req, res) => {
    try {
      const { userId } = req.body;
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      
      if (!req.params.id) {
        return res.status(400).json({ error: "Post ID is required" });
      }
      
      const result = await storage.likePost(req.params.id, userId);
      
      if (!result || typeof result.liked !== "boolean" || typeof result.likes !== "number") {
        console.error("Invalid like result:", result);
        return res.status(500).json({ error: "Invalid response from like operation" });
      }
      
      return res.json({ 
        liked: result.liked, 
        likes: result.likes 
      });
    } catch (error: any) {
      console.error("Like post error:", error);
      return res.status(500).json({ error: error?.message || "Failed to like post" });
    }
  });

  app.get("/api/posts/:id/comments", async (req, res) => {
    try {
      const comments = await storage.getComments(req.params.id);
      res.json(comments);
    } catch (error) {
      console.error("Get comments error:", error);
      res.status(500).json({ error: "Failed to get comments" });
    }
  });

  app.post("/api/posts/:id/comments", async (req, res) => {
    try {
      const { userId, content } = req.body;
      
      if (!userId || !content || !content.trim()) {
        return res.status(400).json({ error: "User ID and content are required" });
      }
      
      const comment = await storage.createComment(req.params.id, userId, content);
      res.json(comment);
    } catch (error) {
      console.error("Create comment error:", error);
      res.status(500).json({ error: "Failed to create comment" });
    }
  });

  app.get("/api/transactions/:userId", async (req, res) => {
    try {
      const transactions = await storage.getTransactions(req.params.userId);
      res.json(transactions);
    } catch (error) {
      res.status(500).json({ error: "Failed to get transactions" });
    }
  });

  // Initialize Paystack payment
  app.post("/api/wallet/deposit/initialize", async (req, res) => {
    try {
      const { userId, amount, email } = req.body;
      
      if (!userId || !email) {
        return res.status(400).json({ error: "User ID and email are required" });
      }
      
      if (!amount || amount <= 0) {
        return res.status(400).json({ error: "Valid deposit amount is required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (!process.env.PAYSTACK_SECRET_KEY) {
        return res.status(500).json({ error: "Paystack not configured" });
      }
      
      const { PaystackService } = await import("./services/paystack");
      const paystack = new PaystackService({
        secretKey: process.env.PAYSTACK_SECRET_KEY,
        publicKey: process.env.PAYSTACK_PUBLIC_KEY || "",
      });
      
      const reference = `deposit_${userId}_${Date.now()}`;
      const amountInKobo = paystack.ngnToKobo(amount);
      
      const payment = await paystack.initializePayment({
        email,
        amount: amountInKobo,
        reference,
        metadata: {
          userId,
          type: "deposit",
          amount: amount,
        },
        callback_url: process.env.PAYSTACK_CALLBACK_URL || `${req.protocol}://${req.get("host")}/api/wallet/deposit/verify`,
      });
      
      return res.json({
        authorization_url: payment.data.authorization_url,
        access_code: payment.data.access_code,
        reference: payment.data.reference,
      });
    } catch (error: any) {
      console.error("Initialize deposit error:", error);
      return res.status(500).json({ error: error?.message || "Failed to initialize deposit" });
    }
  });

  // Verify Paystack payment
  app.get("/api/wallet/deposit/verify", async (req, res) => {
    try {
      const { reference } = req.query;
      
      if (!reference) {
        return res.status(400).json({ error: "Payment reference is required" });
      }
      
      if (!process.env.PAYSTACK_SECRET_KEY) {
        return res.status(500).json({ error: "Paystack not configured" });
      }
      
      const { PaystackService } = await import("./services/paystack");
      const paystack = new PaystackService({
        secretKey: process.env.PAYSTACK_SECRET_KEY,
        publicKey: process.env.PAYSTACK_PUBLIC_KEY || "",
      });
      
      const verification = await paystack.verifyPayment(reference as string);
      
      if (verification.data.status !== "success") {
        return res.status(400).json({ error: "Payment not successful" });
      }
      
      const userId = verification.data.metadata?.userId;
      if (!userId) {
        return res.status(400).json({ error: "User ID not found in payment metadata" });
      }
      
      const amount = paystack.koboToNgn(verification.data.amount);
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const newBalance = user.walletBalance + amount;
      await storage.updateUserBalance(userId, newBalance);
      
      const transaction = await storage.createTransaction({
        userId,
        type: "deposit",
        amount,
        description: `Paystack deposit - ${reference}`,
        balanceAfter: newBalance,
      });
      
      return res.json({ 
        success: true,
        balance: newBalance, 
        transaction,
        message: "Deposit successful"
      });
    } catch (error: any) {
      console.error("Verify deposit error:", error);
      return res.status(500).json({ error: error?.message || "Failed to verify deposit" });
    }
  });

  app.post("/api/wallet/deposit", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      
      if (!amount || amount <= 0) {
        return res.status(400).json({ error: "Valid deposit amount is required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const newBalance = user.walletBalance + amount;
      await storage.updateUserBalance(userId, newBalance);
      
      const transaction = await storage.createTransaction({
        userId,
        type: "deposit",
        amount,
        description: "Wallet deposit",
        balanceAfter: newBalance,
      });
      
      return res.json({ balance: newBalance, transaction });
    } catch (error: any) {
      console.error("Deposit error:", error);
      return res.status(500).json({ error: error?.message || "Failed to deposit" });
    }
  });

  app.post("/api/wallet/withdraw", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      
      if (!amount || amount <= 0) {
        return res.status(400).json({ error: "Valid withdrawal amount is required" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < amount) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      const newBalance = user.walletBalance - amount;
      await storage.updateUserBalance(userId, newBalance);
      
      const transaction = await storage.createTransaction({
        userId,
        type: "withdrawal",
        amount: -amount,
        description: "Wallet withdrawal",
        balanceAfter: newBalance,
      });
      
      return res.json({ balance: newBalance, transaction });
    } catch (error: any) {
      console.error("Withdraw error:", error);
      return res.status(500).json({ error: error?.message || "Failed to withdraw" });
    }
  });

  app.get("/api/followers/:userId", async (req, res) => {
    try {
      const followers = await storage.getFollowers(req.params.userId);
      res.json(followers);
    } catch (error) {
      res.status(500).json({ error: "Failed to get followers" });
    }
  });

  app.get("/api/following/:userId", async (req, res) => {
    try {
      const following = await storage.getFollowing(req.params.userId);
      res.json(following);
    } catch (error) {
      res.status(500).json({ error: "Failed to get following" });
    }
  });

  app.post("/api/follow", async (req, res) => {
    try {
      const { followerId, followingId } = req.body;
      await storage.follow(followerId, followingId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to follow" });
    }
  });

  app.post("/api/unfollow", async (req, res) => {
    try {
      const { followerId, followingId } = req.body;
      await storage.unfollow(followerId, followingId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to unfollow" });
    }
  });

  // Settings route must come before /api/users/:id to avoid route conflicts
  app.put("/api/users/:id/settings", async (req, res) => {
    try {
      const { profileVisibility, showBalance, allowFollowRequests, showBettingActivity, twoFactorEnabled, loginAlerts } = req.body;
      
      const settings: any = {};
      if (profileVisibility !== undefined) settings.profileVisibility = profileVisibility;
      if (showBalance !== undefined) settings.showBalance = showBalance;
      if (allowFollowRequests !== undefined) settings.allowFollowRequests = allowFollowRequests;
      if (showBettingActivity !== undefined) settings.showBettingActivity = showBettingActivity;
      if (twoFactorEnabled !== undefined) settings.twoFactorEnabled = twoFactorEnabled;
      if (loginAlerts !== undefined) settings.loginAlerts = loginAlerts;
      
      if (Object.keys(settings).length === 0) {
        return res.status(400).json({ error: "No settings provided" });
      }
      
      const updatedUser = await storage.updateUserSettings(req.params.id, settings);
      if (!updatedUser) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.json(updatedUser);
    } catch (error: any) {
      console.error("Update user settings error:", error);
      if (error.message === "User not found") {
        return res.status(404).json({ error: "User not found" });
      }
      return res.status(500).json({ error: "Failed to update user settings" });
    }
  });

  app.put("/api/users/:id", async (req, res) => {
    try {
      const { displayName, avatarIndex } = req.body;
      const updates: { displayName?: string; avatarIndex?: number } = {};
      
      if (displayName !== undefined) {
        if (!displayName.trim()) {
          return res.status(400).json({ error: "Display name cannot be empty" });
        }
        updates.displayName = displayName.trim();
      }
      
      if (avatarIndex !== undefined) {
        if (avatarIndex < 0 || avatarIndex >= 6) {
          return res.status(400).json({ error: "Invalid avatar index" });
        }
        updates.avatarIndex = avatarIndex;
      }
      
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: "No valid updates provided" });
      }
      
      const updatedUser = await storage.updateUser(req.params.id, updates);
      res.json(updatedUser);
    } catch (error) {
      console.error("Update user error:", error);
      res.status(500).json({ error: "Failed to update user" });
    }
  });

  app.get("/api/leaderboard", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 20;
      const timeframe = req.query.timeframe as string | undefined;
      const leaderboard = await storage.getLeaderboard(limit, timeframe);
      res.json(leaderboard);
    } catch (error) {
      console.error("Leaderboard error:", error);
      res.status(500).json({ error: "Failed to get leaderboard" });
    }
  });

  app.get("/api/notifications", async (req, res) => {
    try {
      const userId = req.query.userId as string;
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      const notifications = await storage.getNotifications(userId);
      return res.json(notifications || []);
    } catch (error: any) {
      console.error("Get notifications error:", error);
      return res.status(500).json({ error: error?.message || "Failed to get notifications" });
    }
  });

  app.post("/api/notifications/:id/read", async (req, res) => {
    try {
      await storage.markNotificationRead(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Mark notification read error:", error);
      res.status(500).json({ error: "Failed to mark notification as read" });
    }
  });

  app.post("/api/notifications/read-all", async (req, res) => {
    try {
      const { userId } = req.body;
      if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
      }
      await storage.markAllNotificationsRead(userId);
      res.json({ success: true });
    } catch (error) {
      console.error("Mark all notifications read error:", error);
      res.status(500).json({ error: "Failed to mark all notifications as read" });
    }
  });

  app.get("/api/users/search", async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query || query.trim().length === 0) {
        return res.json([]);
      }
      const users = await storage.searchUsers(query.trim());
      return res.json(users || []);
    } catch (error: any) {
      console.error("Search users error:", error);
      return res.status(500).json({ error: "Failed to search users" });
    }
  });

  app.post("/api/seed", async (req, res) => {
    try {
      const now = new Date();
      const sports = ["Football", "Basketball", "Tennis", "Cricket"];
      const leagues: Record<string, string[]> = {
        Football: ["Premier League", "La Liga", "Bundesliga", "Serie A"],
        Basketball: ["NBA", "EuroLeague", "NBL"],
        Tennis: ["ATP Tour", "WTA Tour", "Grand Slam"],
        Cricket: ["IPL", "Big Bash", "T20 World Cup"],
      };
      
      const teams: Record<string, string[][]> = {
        Football: [
          ["Manchester United", "Liverpool"],
          ["Real Madrid", "Barcelona"],
          ["Bayern Munich", "Dortmund"],
          ["AC Milan", "Inter Milan"],
          ["Arsenal", "Chelsea"],
          ["Juventus", "Napoli"],
        ],
        Basketball: [
          ["Lakers", "Celtics"],
          ["Warriors", "Bucks"],
          ["Heat", "Nuggets"],
          ["76ers", "Suns"],
        ],
        Tennis: [
          ["Djokovic", "Alcaraz"],
          ["Sinner", "Medvedev"],
          ["Swiatek", "Sabalenka"],
        ],
        Cricket: [
          ["Mumbai Indians", "Chennai Super Kings"],
          ["Royal Challengers", "Kolkata Knight Riders"],
          ["Sydney Sixers", "Melbourne Stars"],
        ],
      };
      
      for (const sport of sports) {
        const sportLeagues = leagues[sport];
        const sportTeams = teams[sport];
        
        for (let i = 0; i < sportTeams.length; i++) {
          const [home, away] = sportTeams[i];
          const league = sportLeagues[i % sportLeagues.length];
          const hoursFromNow = Math.floor(Math.random() * 72);
          const isLive = hoursFromNow < 2 && Math.random() > 0.5;
          
          // Create some finished matches with results for testing settlement
          const isFinished = hoursFromNow < -2 && Math.random() > 0.5;
          let matchResult = null;
          if (isFinished) {
            const homeScore = Math.floor(Math.random() * 4);
            const awayScore = Math.floor(Math.random() * 4);
            matchResult = `${homeScore}-${awayScore}`;
          }
          
          await storage.createMatch({
            sport,
            league,
            homeTeam: home,
            awayTeam: away,
            homeOdds: 1.5 + Math.random() * 2,
            drawOdds: sport === "Tennis" ? null : 2.5 + Math.random() * 1.5,
            awayOdds: 1.8 + Math.random() * 2.5,
            startTime: new Date(now.getTime() + hoursFromNow * 60 * 60 * 1000),
            isLive: isLive && !isFinished,
            status: isFinished ? "finished" : isLive ? "live" : "upcoming",
            result: matchResult,
          });
        }
      }
      
      const demoUsers = [
        { username: "proBettor", displayName: "Pro Bettor" },
        { username: "luckyStar", displayName: "Lucky Star" },
        { username: "sharpShooter", displayName: "Sharp Shooter" },
        { username: "poolKing", displayName: "Pool King" },
        { username: "winStreak", displayName: "Win Streak" },
      ];
      
      const createdUsers = [];
      for (const userData of demoUsers) {
        let user = await storage.getUserByUsername(userData.username);
        if (!user) {
          user = await storage.createUser(userData);
        }
        createdUsers.push(user);
      }
      
      // Create some sample bets and posts
      const matches = await storage.getMatches();
      console.log(`[Seed] Found ${matches.length} matches and ${createdUsers.length} users`);
      if (matches.length > 0 && createdUsers.length > 0) {
        // Create 5-8 sample bets
        const betCount = Math.min(8, Math.floor(matches.length / 2));
        const createdBets = [];
        
        for (let i = 0; i < betCount; i++) {
          const user = createdUsers[i % createdUsers.length];
          const match1 = matches[i * 2 % matches.length];
          const match2 = matches[(i * 2 + 1) % matches.length];
          
          const selections = ["home", "away", "draw"];
          const selection1 = selections[Math.floor(Math.random() * (match1.drawOdds ? 3 : 2))];
          const selection2 = selections[Math.floor(Math.random() * (match2.drawOdds ? 3 : 2))];
          
          const odds1 = selection1 === "home" ? match1.homeOdds : selection1 === "away" ? match1.awayOdds : match1.drawOdds!;
          const odds2 = selection2 === "home" ? match2.homeOdds : selection2 === "away" ? match2.awayOdds : match2.drawOdds!;
          const totalOdds = odds1 * odds2;
          const stake = 10 + Math.random() * 90;
          const potentialWin = stake * totalOdds;
          
          const bet = await storage.createBet({
            userId: user.id,
            stake,
            totalOdds,
            potentialWin,
            status: Math.random() > 0.7 ? "won" : Math.random() > 0.5 ? "lost" : "pending",
            sharedToFeed: Math.random() > 0.3, // 70% shared to feed
          }, [
            { matchId: match1.id, selection: selection1, odds: odds1 },
            { matchId: match2.id, selection: selection2, odds: odds2 },
          ]);
          
          createdBets.push(bet);
          
          // Create post for shared bets
          if (bet.sharedToFeed) {
            try {
              await storage.createPost({
                userId: user.id,
                type: "bet_slip",
                betId: bet.id,
                poolId: null,
                content: null,
              });
              console.log(`[Seed] Created post for bet ${bet.id}`);
            } catch (e) {
              console.error(`[Seed] Error creating post for bet:`, e);
            }
          }
        }
        
        // Create 3-5 sample pools
        const poolCount = Math.min(5, Math.floor(matches.length / 3));
        const poolTitles = [
          "Weekend Winners Pool",
          "Champions League Special",
          "Big Match Betting Pool",
          "Underdog Challenge",
          "Safe Bet Community Pool",
        ];
        
        for (let i = 0; i < poolCount; i++) {
          const creator = createdUsers[i % createdUsers.length];
          const match = matches[i * 3 % matches.length];
          const selection = ["home", "away", "draw"][Math.floor(Math.random() * (match.drawOdds ? 3 : 2))];
          const odds = selection === "home" ? match.homeOdds : selection === "away" ? match.awayOdds : match.drawOdds!;
          
          const hoursFromNow = 12 + Math.random() * 48;
          const deadline = new Date(now.getTime() + hoursFromNow * 60 * 60 * 1000);
          
          const pool = await storage.createPool({
            creatorId: creator.id,
            title: poolTitles[i % poolTitles.length],
            description: `Join this pool for ${match.homeTeam} vs ${match.awayTeam}`,
            targetAmount: 100 + Math.random() * 400,
            minContribution: 5 + Math.random() * 15,
            maxContribution: 50 + Math.random() * 100,
            deadline,
            status: deadline.getTime() > now.getTime() ? "active" : "closed",
            betSlipData: {
              selections: [{
                match: {
                  id: match.id,
                  homeTeam: match.homeTeam,
                  awayTeam: match.awayTeam,
                  league: match.league,
                },
                selection,
                odds,
              }],
            },
            totalOdds: odds,
          });
          
          // Create post for pool invite
          try {
            await storage.createPost({
              userId: creator.id,
              type: "pool_invite",
              betId: null,
              poolId: pool.id,
              content: null,
            });
            console.log(`[Seed] Created post for pool ${pool.id}`);
          } catch (e) {
            console.error(`[Seed] Error creating post for pool:`, e);
          }
          
          // Add some contributions to pools
          const contributorCount = Math.floor(Math.random() * 4) + 1;
          for (let j = 0; j < contributorCount && j < createdUsers.length; j++) {
            const contributor = createdUsers[(i + j + 1) % createdUsers.length];
            if (contributor.id !== creator.id) {
              const contributionAmount = 10 + Math.random() * 40;
              try {
                await storage.contributeToPool(pool.id, contributor.id, contributionAmount);
              } catch (e) {
                // Skip if contribution fails
              }
            }
          }
        }
      }
      
      res.json({ success: true, message: "Database seeded successfully" });
    } catch (error) {
      console.error("Seed error:", error);
      res.status(500).json({ error: "Failed to seed database" });
    }
  });

  // Bet Settlement Routes
  app.post("/api/bets/:id/settle", async (req, res) => {
    try {
      const result = await storage.settleBet(req.params.id);
      if (!result.success) {
        return res.status(400).json({ error: `Cannot settle bet: ${result.status}` });
      }
      res.json({ success: true, status: result.status, payout: result.payout });
    } catch (error) {
      console.error("Settle bet error:", error);
      res.status(500).json({ error: "Failed to settle bet" });
    }
  });

  app.post("/api/bets/settle-all", async (req, res) => {
    try {
      const settledCount = await storage.settlePendingBets();
      res.json({ success: true, settledCount, message: `Settled ${settledCount} bets` });
    } catch (error) {
      console.error("Settle all bets error:", error);
      res.status(500).json({ error: "Failed to settle bets" });
    }
  });

  // Pool Settlement Routes
  app.post("/api/pools/:id/lock", async (req, res) => {
    try {
      const result = await storage.lockPoolAndCreateBet(req.params.id);
      if (!result.success) {
        return res.status(400).json({ error: "Cannot lock pool" });
      }
      res.json({ success: true, betId: result.betId, message: "Pool locked and bet created" });
    } catch (error) {
      console.error("Lock pool error:", error);
      res.status(500).json({ error: "Failed to lock pool" });
    }
  });

  app.post("/api/pools/:id/settle", async (req, res) => {
    try {
      const result = await storage.settlePoolBet(req.params.id);
      if (!result.success) {
        return res.status(400).json({ error: "Cannot settle pool" });
      }
      res.json({ success: true, distributed: result.distributed, message: `Distributed ${result.distributed} to contributors` });
    } catch (error) {
      console.error("Settle pool error:", error);
      res.status(500).json({ error: "Failed to settle pool" });
    }
  });

  app.post("/api/pools/settle-all", async (req, res) => {
    try {
      const settledCount = await storage.settlePendingPools();
      res.json({ success: true, settledCount, message: `Settled ${settledCount} pools` });
    } catch (error) {
      console.error("Settle all pools error:", error);
      res.status(500).json({ error: "Failed to settle pools" });
    }
  });

  const httpServer = createServer(app);
  
  // Auto-settle bets every 5 minutes
  setInterval(async () => {
    try {
      const settledCount = await storage.settlePendingBets();
      if (settledCount > 0) {
        console.log(`[Auto-settlement] Settled ${settledCount} bets`);
      }
    } catch (error) {
      console.error("[Auto-settlement] Error:", error);
    }
  }, 5 * 60 * 1000); // 5 minutes

  // Auto-settle pools every 5 minutes (after bets)
  setInterval(async () => {
    try {
      const settledCount = await storage.settlePendingPools();
      if (settledCount > 0) {
        console.log(`[Auto-pool-settlement] Settled ${settledCount} pools`);
      }
    } catch (error) {
      console.error("[Auto-pool-settlement] Error:", error);
    }
  }, 5 * 60 * 1000 + 30000); // 5 minutes + 30 seconds (after bet settlement)
  
  return httpServer;
}
