/**
 * External API service for fetching matches and markets
 * Supports multiple sports data providers
 */

export interface ExternalMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  league: string;
  sport: string;
  startTime: string | Date;
  homeOdds: number;
  awayOdds: number;
  drawOdds?: number;
  status?: string;
  result?: string;
  markets?: ExternalMarket[];
}

export interface ExternalMarket {
  type: string;
  name: string;
  selections: {
    name: string;
    value: string; // Normalized selection value
    odds: number;
    metadata?: any; // Additional selection data (e.g., point for totals/spreads)
  }[];
}

export interface ExternalApiConfig {
  provider: "the-odds-api" | "sportmonks" | "rapidapi" | "custom";
  apiKey?: string;
  baseUrl?: string;
  sport?: string;
}

/**
 * Fetch matches from external API
 * Currently supports The Odds API, SportMonks, and RapidAPI
 */
export async function fetchMatchesFromExternalAPI(
  config: ExternalApiConfig,
  options?: {
    sport?: string;
    dateFrom?: Date;
    dateTo?: Date;
    leagues?: string[];
  }
): Promise<ExternalMatch[]> {
  const { provider, apiKey, baseUrl, sport } = config;
  const selectedSport = options?.sport || sport || "soccer";

  try {
    switch (provider) {
      case "the-odds-api":
        return await fetchFromTheOddsAPI(apiKey!, selectedSport, options);
      
      case "sportmonks":
        return await fetchFromSportMonks(apiKey!, selectedSport, options);
      
      case "rapidapi":
        return await fetchFromRapidAPI(apiKey!, baseUrl!, selectedSport, options);
      
      case "custom":
        return await fetchFromCustomAPI(baseUrl!, apiKey, selectedSport, options);
      
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  } catch (error) {
    console.error("Error fetching from external API:", error);
    throw error;
  }
}

/**
 * Fetch from The Odds API (https://the-odds-api.com/)
 */
async function fetchFromTheOddsAPI(
  apiKey: string,
  sport: string,
  options?: { dateFrom?: Date; dateTo?: Date; leagues?: string[] }
): Promise<ExternalMatch[]> {
  const sportKey = mapSportToOddsAPI(sport);
  const url = new URL("https://api.the-odds-api.com/v4/sports/" + sportKey + "/odds");
  
  url.searchParams.set("apiKey", apiKey);
  url.searchParams.set("regions", "us,uk,au");
  url.searchParams.set("markets", "h2h,spreads,totals");
  url.searchParams.set("oddsFormat", "decimal");
  
  if (options?.dateFrom) {
    url.searchParams.set("commenceTimeFrom", options.dateFrom.toISOString());
  }
  if (options?.dateTo) {
    url.searchParams.set("commenceTimeTo", options.dateTo.toISOString());
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`The Odds API error: ${response.statusText}`);
  }

  const data = await response.json();
  
  return data.map((event: any) => ({
    id: event.id,
    homeTeam: event.home_team,
    awayTeam: event.away_team,
    league: event.sport_title || "Unknown League",
    sport: mapOddsAPIToSport(event.sport_key),
    startTime: new Date(event.commence_time),
    homeOdds: extractOdds(event.bookmakers, "home"),
    awayOdds: extractOdds(event.bookmakers, "away"),
    drawOdds: extractOdds(event.bookmakers, "draw"),
    status: "scheduled",
    markets: extractMarkets(event.bookmakers),
  }));
}

/**
 * Fetch from SportMonks API
 */
async function fetchFromSportMonks(
  apiKey: string,
  sport: string,
  options?: { dateFrom?: Date; dateTo?: Date; leagues?: string[] }
): Promise<ExternalMatch[]> {
  const sportId = mapSportToSportMonks(sport);
  const url = new URL("https://api.sportmonks.com/v3/football/fixtures");
  
  url.searchParams.set("api_token", apiKey);
  url.searchParams.set("filters", `sportIds:${sportId}`);
  
  if (options?.dateFrom) {
    url.searchParams.set("fixtures", `startingAt:${options.dateFrom.toISOString()}`);
  }
  if (options?.dateTo) {
    url.searchParams.set("fixtures", `endingAt:${options.dateTo.toISOString()}`);
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`SportMonks API error: ${response.statusText}`);
  }

  const data = await response.json();
  
  return data.data?.map((fixture: any) => ({
    id: fixture.id.toString(),
    homeTeam: fixture.participants?.find((p: any) => p.meta?.location === "home")?.name || "TBD",
    awayTeam: fixture.participants?.find((p: any) => p.meta?.location === "away")?.name || "TBD",
    league: fixture.league?.name || "Unknown League",
    sport: "Football",
    startTime: new Date(fixture.starting_at),
    homeOdds: 2.0, // SportMonks requires separate odds API call
    awayOdds: 2.0,
    drawOdds: 3.0,
    status: fixture.result_info || "scheduled",
  })) || [];
}

/**
 * Fetch from RapidAPI (generic)
 */
async function fetchFromRapidAPI(
  apiKey: string,
  baseUrl: string,
  sport: string,
  options?: { dateFrom?: Date; dateTo?: Date; leagues?: string[] }
): Promise<ExternalMatch[]> {
  const url = new URL(baseUrl);
  
  const response = await fetch(url.toString(), {
    headers: {
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": new URL(baseUrl).host,
    },
  });

  if (!response.ok) {
    throw new Error(`RapidAPI error: ${response.statusText}`);
  }

  const data = await response.json();
  // Transform based on API response structure
  return transformRapidAPIResponse(data, sport);
}

/**
 * Fetch from custom API endpoint
 */
async function fetchFromCustomAPI(
  baseUrl: string,
  apiKey: string | undefined,
  sport: string,
  options?: { dateFrom?: Date; dateTo?: Date; leagues?: string[] }
): Promise<ExternalMatch[]> {
  const url = new URL(baseUrl);
  url.searchParams.set("sport", sport);
  
  if (options?.dateFrom) {
    url.searchParams.set("dateFrom", options.dateFrom.toISOString());
  }
  if (options?.dateTo) {
    url.searchParams.set("dateTo", options.dateTo.toISOString());
  }

  const headers: Record<string, string> = {};
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const response = await fetch(url.toString(), { headers });
  
  if (!response.ok) {
    throw new Error(`Custom API error: ${response.statusText}`);
  }

  const data = await response.json();
  return data.matches || data || [];
}

// Helper functions
function mapSportToOddsAPI(sport: string): string {
  const mapping: Record<string, string> = {
    "Football": "soccer",
    "Basketball": "basketball_nba",
    "Tennis": "tennis",
    "Cricket": "cricket",
  };
  return mapping[sport] || "soccer";
}

function mapOddsAPIToSport(sportKey: string): string {
  const mapping: Record<string, string> = {
    "soccer": "Football",
    "basketball_nba": "Basketball",
    "tennis": "Tennis",
    "cricket": "Cricket",
  };
  return mapping[sportKey] || "Football";
}

function mapSportToSportMonks(sport: string): number {
  const mapping: Record<string, number> = {
    "Football": 1,
    "Basketball": 2,
    "Tennis": 5,
    "Cricket": 21,
  };
  return mapping[sport] || 1;
}

function extractOdds(bookmakers: any[], selection: "home" | "away" | "draw"): number {
  if (!bookmakers || bookmakers.length === 0) return 2.0;
  
  const market = bookmakers[0]?.markets?.find((m: any) => m.key === "h2h");
  if (!market) return 2.0;
  
  const outcomes = market.outcomes || [];
  const outcome = outcomes.find((o: any) => {
    if (selection === "home") return o.name === bookmakers[0].home_team;
    if (selection === "away") return o.name === bookmakers[0].away_team;
    return o.name === "Draw";
  });
  
  return outcome?.price || 2.0;
}

function extractMarkets(bookmakers: any[]): ExternalMarket[] {
  if (!bookmakers || bookmakers.length === 0) return [];
  
  const markets: ExternalMarket[] = [];
  const bookmaker = bookmakers[0];
  
  bookmaker.markets?.forEach((market: any) => {
    const marketName = getMarketDisplayName(market.key);
    const selections = (market.outcomes || []).map((outcome: any) => {
      // Convert outcome name to a standardized value
      const value = normalizeSelectionValue(market.key, outcome.name, bookmaker, outcome.point);
      return {
        name: outcome.name,
        value: value,
        odds: outcome.price,
        metadata: {
          point: outcome.point, // For spreads/totals
          description: outcome.description,
        },
      };
    });
    
    markets.push({
      type: market.key,
      name: marketName,
      selections: selections,
    });
  });
  
  return markets;
}

/**
 * Get human-readable market name
 */
function getMarketDisplayName(marketKey: string): string {
  const names: Record<string, string> = {
    "h2h": "Match Result (1X2)",
    "spreads": "Handicap",
    "totals": "Over/Under",
    "btts": "Both Teams To Score",
    "draw_no_bet": "Draw No Bet",
    "double_chance": "Double Chance",
    "correct_score": "Correct Score",
    "first_goal": "First Goal Scorer",
    "player_props": "Player Props",
  };
  return names[marketKey] || marketKey.toUpperCase().replace(/_/g, " ");
}

/**
 * Normalize selection value for consistent storage
 */
function normalizeSelectionValue(marketKey: string, outcomeName: string, bookmaker: any, point?: number | string): string {
  // For h2h markets
  if (marketKey === "h2h") {
    if (outcomeName === bookmaker.home_team) return "home";
    if (outcomeName === bookmaker.away_team) return "away";
    if (outcomeName === "Draw" || outcomeName === "draw") return "draw";
    return outcomeName.toLowerCase().replace(/\s+/g, "_");
  }
  
  // For totals (over/under)
  if (marketKey === "totals") {
    const pointStr = point?.toString() || "";
    if (outcomeName.toLowerCase().includes("over")) {
      return `over_${pointStr}`;
    }
    if (outcomeName.toLowerCase().includes("under")) {
      return `under_${pointStr}`;
    }
  }
  
  // For spreads
  if (marketKey === "spreads") {
    const pointStr = point?.toString() || "";
    if (outcomeName === bookmaker.home_team || outcomeName.toLowerCase().includes("home")) {
      return `home_spread_${pointStr}`;
    }
    if (outcomeName === bookmaker.away_team || outcomeName.toLowerCase().includes("away")) {
      return `away_spread_${pointStr}`;
    }
  }
  
  // For BTTS
  if (marketKey === "btts") {
    if (outcomeName.toLowerCase().includes("yes")) return "btts_yes";
    if (outcomeName.toLowerCase().includes("no")) return "btts_no";
  }
  
  // Default: convert to lowercase with underscores
  return outcomeName.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

function transformRapidAPIResponse(data: any, sport: string): ExternalMatch[] {
  // Generic transformation - adjust based on actual API response
  if (Array.isArray(data)) {
    return data.map((item: any) => ({
      id: item.id || item.match_id || Math.random().toString(),
      homeTeam: item.home_team || item.homeTeam || "TBD",
      awayTeam: item.away_team || item.awayTeam || "TBD",
      league: item.league || item.league_name || "Unknown League",
      sport: sport,
      startTime: new Date(item.start_time || item.date || Date.now()),
      homeOdds: item.home_odds || 2.0,
      awayOdds: item.away_odds || 2.0,
      drawOdds: item.draw_odds,
      status: item.status || "scheduled",
    }));
  }
  
  if (data.matches) {
    return transformRapidAPIResponse(data.matches, sport);
  }
  
  return [];
}

