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

  app.get("/api/matches", async (req, res) => {
    try {
      const sport = req.query.sport as string | undefined;
      const matches = await storage.getMatches(sport);
      res.json(matches);
    } catch (error) {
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

  app.post("/api/bets", async (req, res) => {
    try {
      const { userId, stake, totalOdds, potentialWin, legs, sharedToFeed, aiRiskScore, aiWinRange } = req.body;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < stake) {
        return res.status(400).json({ error: "Insufficient balance" });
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
          betId: bet.id,
          poolId: null,
          content: null,
        });
      }
      
      res.json(bet);
    } catch (error) {
      console.error("Create bet error:", error);
      res.status(500).json({ error: "Failed to create bet" });
    }
  });

  app.get("/api/pools", async (req, res) => {
    try {
      const status = req.query.status as string | undefined;
      const pools = await storage.getPools(status);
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
      const pool = await storage.createPool(req.body);
      
      await storage.createPost({
        userId: req.body.creatorId,
        type: "pool_invite",
        betId: null,
        poolId: pool.id,
        content: null,
      });
      
      res.json(pool);
    } catch (error) {
      console.error("Create pool error:", error);
      res.status(500).json({ error: "Failed to create pool" });
    }
  });

  app.post("/api/pools/:id/contribute", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < amount) {
        return res.status(400).json({ error: "Insufficient balance" });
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
    } catch (error) {
      console.error("Pool contribution error:", error);
      res.status(500).json({ error: "Failed to contribute to pool" });
    }
  });

  app.get("/api/feed", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const posts = await storage.getPosts(limit);
      res.json(posts);
    } catch (error) {
      res.status(500).json({ error: "Failed to get feed" });
    }
  });

  app.post("/api/posts/:id/like", async (req, res) => {
    try {
      await storage.likePost(req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to like post" });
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

  app.post("/api/wallet/deposit", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const newBalance = user.walletBalance + amount;
      await storage.updateUserBalance(userId, newBalance);
      
      await storage.createTransaction({
        userId,
        type: "deposit",
        amount,
        description: "Wallet deposit",
        balanceAfter: newBalance,
      });
      
      res.json({ balance: newBalance });
    } catch (error) {
      res.status(500).json({ error: "Failed to deposit" });
    }
  });

  app.post("/api/wallet/withdraw", async (req, res) => {
    try {
      const { userId, amount } = req.body;
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      if (user.walletBalance < amount) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      const newBalance = user.walletBalance - amount;
      await storage.updateUserBalance(userId, newBalance);
      
      await storage.createTransaction({
        userId,
        type: "withdrawal",
        amount: -amount,
        description: "Wallet withdrawal",
        balanceAfter: newBalance,
      });
      
      res.json({ balance: newBalance });
    } catch (error) {
      res.status(500).json({ error: "Failed to withdraw" });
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

  app.get("/api/leaderboard", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 20;
      const leaderboard = await storage.getLeaderboard(limit);
      res.json(leaderboard);
    } catch (error) {
      res.status(500).json({ error: "Failed to get leaderboard" });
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
          
          await storage.createMatch({
            sport,
            league,
            homeTeam: home,
            awayTeam: away,
            homeOdds: 1.5 + Math.random() * 2,
            drawOdds: sport === "Tennis" ? null : 2.5 + Math.random() * 1.5,
            awayOdds: 1.8 + Math.random() * 2.5,
            startTime: new Date(now.getTime() + hoursFromNow * 60 * 60 * 1000),
            isLive,
            status: isLive ? "live" : "upcoming",
            result: null,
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
      
      for (const userData of demoUsers) {
        const existing = await storage.getUserByUsername(userData.username);
        if (!existing) {
          await storage.createUser(userData);
        }
      }
      
      res.json({ success: true, message: "Database seeded successfully" });
    } catch (error) {
      console.error("Seed error:", error);
      res.status(500).json({ error: "Failed to seed database" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
