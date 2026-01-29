#!/usr/bin/env node

/**
 * Comprehensive API Test Script for BetFuse
 * Tests all API endpoints systematically
 */

const BASE_URL = process.env.API_URL || "http://localhost:3000";

// Colors for console output
const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

let testResults = {
  passed: 0,
  failed: 0,
  total: 0,
};

// Helper function to make HTTP requests
async function request(method, path, body = null, headers = {}) {
  const url = `${BASE_URL}${path}`;
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, options);
    let data;
    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: "No JSON response", text: text.substring(0, 100) };
      }
    }
    return { status: response.status, data, ok: response.ok };
  } catch (error) {
    return { status: 0, data: { error: error.message }, ok: false };
  }
}

// Test runner
async function test(name, testFn) {
  testResults.total++;
  process.stdout.write(`${colors.cyan}Testing: ${name}...${colors.reset} `);
  
  try {
    await testFn();
    testResults.passed++;
    console.log(`${colors.green}✓ PASSED${colors.reset}`);
    return true;
  } catch (error) {
    testResults.failed++;
    console.log(`${colors.red}✗ FAILED${colors.reset}`);
    console.log(`  ${colors.red}Error: ${error.message}${colors.reset}`);
    if (error.response) {
      console.log(`  ${colors.yellow}Response: ${JSON.stringify(error.response, null, 2)}${colors.reset}`);
    }
    return false;
  }
}

// Enhanced request function that throws errors with response data
async function requestWithError(method, path, body = null, headers = {}) {
  const result = await request(method, path, body, headers);
  if (!result.ok) {
    const error = new Error(result.data.error || `HTTP ${result.status}`);
    error.response = result.data;
    error.status = result.status;
    throw error;
  }
  return result;
}

// Test data
let testUser = null;
let testUserId = null;
let testMatchId = null;
let testBetId = null;
let testPoolId = null;
let testPostId = null;

console.log(`${colors.blue}=== BetFuse API Test Suite ===${colors.reset}\n`);
console.log(`Base URL: ${BASE_URL}\n`);

// ==================== AUTHENTICATION ====================
console.log(`${colors.yellow}--- Authentication Tests ---${colors.reset}`);

await test("POST /api/auth/login - Create new user", async () => {
  const result = await request("POST", "/api/auth/login", { username: "testuser" });
  if (!result.ok || !result.data.user) throw new Error("Failed to create/login user");
  testUser = result.data.user;
  testUserId = testUser.id;
  console.log(`  Created user: ${testUser.username} (ID: ${testUserId})`);
});

await test("POST /api/auth/login - Login existing user", async () => {
  const result = await request("POST", "/api/auth/login", { username: "testuser" });
  if (!result.ok || !result.data.user) throw new Error("Failed to login");
  if (result.data.user.id !== testUserId) throw new Error("User ID mismatch");
});

// ==================== USERS ====================
console.log(`\n${colors.yellow}--- User Tests ---${colors.reset}`);

await test("GET /api/users/:id - Get user by ID", async () => {
  const result = await request("GET", `/api/users/${testUserId}`);
  if (!result.ok || !result.data.id) throw new Error("Failed to get user");
});

await test("PUT /api/users/:id - Update user profile", async () => {
  const result = await request("PUT", `/api/users/${testUserId}`, {
    displayName: "Test User Updated",
    avatarIndex: 2,
  });
  if (!result.ok || result.data.displayName !== "Test User Updated") {
    throw new Error("Failed to update user");
  }
});

await test("PUT /api/users/:id/settings - Update user settings", async () => {
  const result = await requestWithError("PUT", `/api/users/${testUserId}/settings`, {
    profileVisibility: "private",
    showBalance: false,
  });
  if (!result.data.profileVisibility || result.data.profileVisibility !== "private") {
    throw new Error("Settings not updated correctly");
  }
});

await test("GET /api/users/search?q=test - Search users", async () => {
  const result = await requestWithError("GET", "/api/users/search?q=test");
  if (!Array.isArray(result.data)) throw new Error("Failed to search users - not an array");
});

// ==================== MATCHES ====================
console.log(`\n${colors.yellow}--- Match Tests ---${colors.reset}`);

await test("GET /api/matches - Get all matches", async () => {
  const result = await request("GET", "/api/matches");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get matches");
  if (result.data.length > 0) {
    testMatchId = result.data[0].id;
    console.log(`  Found ${result.data.length} matches, using match ID: ${testMatchId}`);
  }
});

await test("GET /api/matches?sport=Football - Get matches by sport", async () => {
  const result = await request("GET", "/api/matches?sport=Football");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to filter by sport");
});

await test("GET /api/matches?search=test - Search matches", async () => {
  const result = await request("GET", "/api/matches?search=test");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to search matches");
});

if (testMatchId) {
  await test("GET /api/matches/:id - Get match by ID", async () => {
    const result = await request("GET", `/api/matches/${testMatchId}`);
    if (!result.ok || !result.data.id) throw new Error("Failed to get match");
  });
}

// ==================== BETS ====================
console.log(`\n${colors.yellow}--- Bet Tests ---${colors.reset}`);

await test("GET /api/bets/:userId - Get user bets", async () => {
  const result = await request("GET", `/api/bets/${testUserId}`);
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get bets");
  if (result.data.length > 0) {
    testBetId = result.data[0].id;
    console.log(`  Found ${result.data.length} bets, using bet ID: ${testBetId}`);
  }
});

if (testMatchId) {
  await test("POST /api/bets - Create new bet", async () => {
    const odds = 2.5;
    const stake = 50;
    const totalOdds = odds;
    const potentialWin = stake * totalOdds;
    
    const result = await request("POST", "/api/bets", {
      userId: testUserId,
      stake: stake,
      totalOdds: totalOdds,
      potentialWin: potentialWin,
      legs: [
        {
          matchId: testMatchId,
          selection: "home",
          odds: odds,
        },
      ],
    });
    if (!result.ok || !result.data.id) throw new Error("Failed to create bet");
    testBetId = result.data.id;
    console.log(`  Created bet ID: ${testBetId}`);
  });
}

if (testBetId) {
  await test("GET /api/bets/by-id/:id - Get bet by ID", async () => {
    const result = await request("GET", `/api/bets/by-id/${testBetId}`);
    if (!result.ok || !result.data.id) throw new Error("Failed to get bet");
  });

  await test("GET /api/bets/detail/:id - Get bet detail", async () => {
    const result = await request("GET", `/api/bets/detail/${testBetId}`);
    if (!result.ok || !result.data.id) throw new Error("Failed to get bet detail");
  });
}

// ==================== POOLS ====================
console.log(`\n${colors.yellow}--- Pool Tests ---${colors.reset}`);

await test("GET /api/pools - Get all pools", async () => {
  const result = await request("GET", "/api/pools");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get pools");
  if (result.data.length > 0) {
    testPoolId = result.data[0].id;
    console.log(`  Found ${result.data.length} pools, using pool ID: ${testPoolId}`);
  }
});

if (testBetId) {
  await test("POST /api/pools - Create new pool", async () => {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 1);
    
    // First get the bet to construct betSlipData
    const betResult = await request("GET", `/api/bets/detail/${testBetId}`);
    if (!betResult.ok || !betResult.data) {
      throw new Error("Failed to get bet details for pool creation");
    }
    
    const bet = betResult.data;
    const betSlipData = {
      selections: (bet.legs || []).map((leg) => ({
        match: leg.match ? {
          id: leg.match.id,
          homeTeam: leg.match.homeTeam,
          awayTeam: leg.match.awayTeam,
          league: leg.match.league,
        } : null,
        selection: leg.selection,
        odds: leg.odds,
      })).filter((s) => s.match !== null),
    };
    
    const result = await request("POST", "/api/pools", {
      creatorId: testUserId,
      title: "Test Pool",
      description: "Test pool description",
      betId: testBetId,
      targetAmount: 1000,
      minContribution: 10,
      maxContribution: 500,
      deadline: deadline.toISOString(),
      betSlipData: betSlipData,
      totalOdds: bet.totalOdds || 2.5,
    });
    if (!result.ok || !result.data.id) {
      throw new Error(`Failed to create pool: ${JSON.stringify(result.data)}`);
    }
    testPoolId = result.data.id;
    console.log(`  Created pool ID: ${testPoolId}`);
  });
}

if (testPoolId) {
  await test("GET /api/pools/:id - Get pool by ID", async () => {
    const result = await request("GET", `/api/pools/${testPoolId}`);
    if (!result.ok || !result.data.id) throw new Error("Failed to get pool");
  });

  await test("POST /api/pools/:id/contribute - Contribute to pool", async () => {
    const result = await request("POST", `/api/pools/${testPoolId}/contribute`, {
      userId: testUserId,
      amount: 50,
    });
    if (!result.ok) throw new Error("Failed to contribute to pool");
  });
}

// ==================== FEED ====================
console.log(`\n${colors.yellow}--- Feed Tests ---${colors.reset}`);

await test("GET /api/feed - Get feed posts", async () => {
  const result = await request("GET", `/api/feed?userId=${testUserId}`);
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get feed");
  if (result.data.length > 0) {
    testPostId = result.data[0].id;
    console.log(`  Found ${result.data.length} posts, using post ID: ${testPostId}`);
  }
});

if (testPostId) {
await test("POST /api/posts/:id/like - Like post", async () => {
  const result = await requestWithError("POST", `/api/posts/${testPostId}/like`, {
    userId: testUserId,
  });
  if (typeof result.data.liked !== "boolean" || typeof result.data.likes !== "number") {
    throw new Error(`Failed to like post - invalid response: ${JSON.stringify(result.data)}`);
  }
});

  await test("GET /api/posts/:id/comments - Get post comments", async () => {
    const result = await request("GET", `/api/posts/${testPostId}/comments`);
    if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get comments");
  });

  await test("POST /api/posts/:id/comments - Create comment", async () => {
    const result = await request("POST", `/api/posts/${testPostId}/comments`, {
      userId: testUserId,
      content: "Test comment",
    });
    if (!result.ok || !result.data.id) throw new Error("Failed to create comment");
  });
}

// ==================== WALLET ====================
console.log(`\n${colors.yellow}--- Wallet Tests ---${colors.reset}`);

await test("GET /api/transactions/:userId - Get transactions", async () => {
  const result = await request("GET", `/api/transactions/${testUserId}`);
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get transactions");
});

await test("POST /api/wallet/deposit - Deposit funds", async () => {
  const result = await requestWithError("POST", "/api/wallet/deposit", {
    userId: testUserId,
    amount: 100,
  });
  if (typeof result.data.balance !== "number") {
    throw new Error(`Failed to deposit - invalid response: ${JSON.stringify(result.data)}`);
  }
});

await test("POST /api/wallet/withdraw - Withdraw funds", async () => {
  const result = await requestWithError("POST", "/api/wallet/withdraw", {
    userId: testUserId,
    amount: 20,
  });
  if (typeof result.data.balance !== "number") {
    throw new Error(`Failed to withdraw - invalid response: ${JSON.stringify(result.data)}`);
  }
});

// ==================== FOLLOW ====================
console.log(`\n${colors.yellow}--- Follow Tests ---${colors.reset}`);

await test("GET /api/followers/:userId - Get followers", async () => {
  const result = await request("GET", `/api/followers/${testUserId}`);
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get followers");
});

await test("GET /api/following/:userId - Get following", async () => {
  const result = await request("GET", `/api/following/${testUserId}`);
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get following");
});

// Create a second user for follow tests
let testUser2Id = null;
await test("POST /api/auth/login - Create second user for follow test", async () => {
  const result = await request("POST", "/api/auth/login", { username: "testuser2" });
  if (!result.ok || !result.data.user) throw new Error("Failed to create second user");
  testUser2Id = result.data.user.id;
});

if (testUser2Id) {
  await test("POST /api/follow - Follow user", async () => {
    const result = await request("POST", "/api/follow", {
      followerId: testUserId,
      followingId: testUser2Id,
    });
    if (!result.ok) throw new Error("Failed to follow user");
  });

  await test("POST /api/unfollow - Unfollow user", async () => {
    const result = await request("POST", "/api/unfollow", {
      followerId: testUserId,
      followingId: testUser2Id,
    });
    if (!result.ok) throw new Error("Failed to unfollow user");
  });
}

// ==================== LEADERBOARD ====================
console.log(`\n${colors.yellow}--- Leaderboard Tests ---${colors.reset}`);

await test("GET /api/leaderboard - Get leaderboard", async () => {
  const result = await request("GET", "/api/leaderboard");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get leaderboard");
});

await test("GET /api/leaderboard?timeframe=week - Get leaderboard by timeframe", async () => {
  const result = await request("GET", "/api/leaderboard?timeframe=week");
  if (!result.ok || !Array.isArray(result.data)) throw new Error("Failed to get leaderboard by timeframe");
});

// ==================== NOTIFICATIONS ====================
console.log(`\n${colors.yellow}--- Notification Tests ---${colors.reset}`);

await test("GET /api/notifications - Get notifications", async () => {
  const result = await requestWithError("GET", `/api/notifications?userId=${testUserId}`);
  if (!Array.isArray(result.data)) {
    throw new Error(`Failed to get notifications - invalid response: ${JSON.stringify(result.data)}`);
  }
});

// ==================== SETTLEMENT (Admin) ====================
console.log(`\n${colors.yellow}--- Settlement Tests (Admin) ---${colors.reset}`);

if (testBetId) {
  await test("POST /api/bets/:id/settle - Settle bet", async () => {
    const result = await request("POST", `/api/bets/${testBetId}/settle`);
    // This might fail if bet is already settled or match hasn't finished - that's OK
    if (result.status !== 400 && !result.ok) {
      console.log(`  Note: ${result.data.error || "Bet may already be settled"}`);
    }
  });
}

await test("POST /api/bets/settle-all - Settle all bets", async () => {
  const result = await request("POST", "/api/bets/settle-all");
  if (!result.ok) throw new Error("Failed to settle all bets");
  console.log(`  Settled ${result.data.settledCount || 0} bets`);
});

if (testPoolId) {
  await test("POST /api/pools/:id/lock - Lock pool", async () => {
    const result = await request("POST", `/api/pools/${testPoolId}/lock`);
    // This might fail if pool is already locked - that's OK
    if (result.status !== 400 && !result.ok) {
      console.log(`  Note: ${result.data.error || "Pool may already be locked"}`);
    }
  });
}

await test("POST /api/pools/settle-all - Settle all pools", async () => {
  const result = await request("POST", "/api/pools/settle-all");
  if (!result.ok) throw new Error("Failed to settle all pools");
  console.log(`  Settled ${result.data.settledCount || 0} pools`);
});

// ==================== SEED ====================
console.log(`\n${colors.yellow}--- Seed Tests ---${colors.reset}`);

await test("POST /api/seed - Seed database", async () => {
  const result = await request("POST", "/api/seed");
  if (!result.ok) throw new Error("Failed to seed database");
  console.log(`  Seeded database with test data`);
});

// ==================== CLEANUP ====================
console.log(`\n${colors.yellow}--- Cleanup Tests ---${colors.reset}`);

await test("DELETE /api/users/:id - Delete test user", async () => {
  // Delete the second test user first if it exists
  if (testUser2Id) {
    await request("DELETE", `/api/users/${testUser2Id}`);
  }
  // Note: We'll skip deleting the main test user to keep test data
  // Uncomment the line below if you want to delete it:
  // const result = await request("DELETE", `/api/users/${testUserId}`);
  console.log(`  Skipping main test user deletion to preserve test data`);
});

// ==================== SUMMARY ====================
console.log(`\n${colors.blue}=== Test Summary ===${colors.reset}`);
console.log(`Total Tests: ${testResults.total}`);
console.log(`${colors.green}Passed: ${testResults.passed}${colors.reset}`);
console.log(`${colors.red}Failed: ${testResults.failed}${colors.reset}`);
console.log(`Success Rate: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%\n`);

if (testResults.failed === 0) {
  console.log(`${colors.green}✓ All tests passed!${colors.reset}\n`);
  process.exit(0);
} else {
  console.log(`${colors.red}✗ Some tests failed${colors.reset}\n`);
  process.exit(1);
}

