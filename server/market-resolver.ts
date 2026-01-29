/**
 * Market Resolver System
 * 
 * This system provides a pluggable way to handle different market types
 * from external APIs. It can be extended without modifying core settlement logic.
 */

import { IMatch } from "../shared/schema";

export interface MarketSelection {
  value: string;
  marketType?: string;
  marketName?: string;
  metadata?: Record<string, any>;
}

export interface MarketResolver {
  canHandle(selection: string, marketType?: string): boolean;
  didWin(match: IMatch, selection: string, metadata?: Record<string, any>): boolean | null;
  requiresData?(match: IMatch): string[]; // Returns required data fields
}

/**
 * Base resolver for simple 1X2 markets
 */
export class Basic1X2Resolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return selection === "home" || selection === "away" || selection === "draw";
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const score = this.parseScore(match.result);
    if (!score) return null;

    if (selection === "home") return score.home > score.away;
    if (selection === "away") return score.away > score.home;
    if (selection === "draw") return score.home === score.away;
    return false;
  }

  private parseScore(result: string | null | undefined): { home: number; away: number } | null {
    if (!result) return null;
    const match = result.match(/(\d+)-(\d+)/);
    if (!match) return null;
    return { home: parseInt(match[1]), away: parseInt(match[2]) };
  }
}

/**
 * Resolver for half-time markets
 */
export class HalfTimeResolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return /^(home|draw|away)[_](\d+h)$/.test(selection);
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const matchResult = selection.match(/^(home|draw|away)[_](\d+h)$/);
    if (!matchResult) return null;

    const [, team, half] = matchResult;
    const isFirstHalf = half === "1h";
    const isSecondHalf = half === "2h";

    if (isFirstHalf) {
      const score = this.parseScore(match.firstHalfResult);
      if (!score) return null;
      return this.checkResult(score, team);
    }

    if (isSecondHalf) {
      // Try direct second half result first
      let score = this.parseScore(match.secondHalfResult);
      if (!score) {
        // Calculate from full-time and first-half
        const fullTime = this.parseScore(match.result);
        const firstHalf = this.parseScore(match.firstHalfResult);
        if (!fullTime || !firstHalf) return null;
        score = {
          home: fullTime.home - firstHalf.home,
          away: fullTime.away - firstHalf.away,
        };
      }
      return this.checkResult(score, team);
    }

    return null;
  }

  private checkResult(score: { home: number; away: number }, team: string): boolean {
    if (team === "home") return score.home > score.away;
    if (team === "away") return score.away > score.home;
    if (team === "draw") return score.home === score.away;
    return false;
  }

  private parseScore(result: string | null | undefined): { home: number; away: number } | null {
    if (!result) return null;
    const match = result.match(/(\d+)-(\d+)/);
    if (!match) return null;
    return { home: parseInt(match[1]), away: parseInt(match[2]) };
  }
}

/**
 * Resolver for Over/Under markets
 */
export class OverUnderResolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return /^(over|under)[_](early_)?(\d+\.?\d*)$/.test(selection);
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const matchResult = selection.match(/(over|under)[_](early_)?(\d+\.?\d*)/);
    if (!matchResult) return null;

    const [, direction, early, thresholdStr] = matchResult;
    const isOver = direction === "over";
    const threshold = parseFloat(thresholdStr);
    const isEarly = early === "early_";

    if (isEarly) {
      const score = this.parseScore(match.firstHalfResult);
      if (!score) return null;
      const goals = score.home + score.away;
      return isOver ? goals > threshold : goals < threshold;
    } else {
      const score = this.parseScore(match.result);
      if (!score) return null;
      const goals = score.home + score.away;
      return isOver ? goals > threshold : goals < threshold;
    }
  }

  private parseScore(result: string | null | undefined): { home: number; away: number } | null {
    if (!result) return null;
    const match = result.match(/(\d+)-(\d+)/);
    if (!match) return null;
    return { home: parseInt(match[1]), away: parseInt(match[2]) };
  }
}

/**
 * Resolver for Both Teams to Score
 */
export class BTTSResolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return selection === "btts_yes" || selection === "btts_no";
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const score = this.parseScore(match.result);
    if (!score) return null;

    const bothScored = score.home > 0 && score.away > 0;
    return selection === "btts_yes" ? bothScored : !bothScored;
  }

  private parseScore(result: string | null | undefined): { home: number; away: number } | null {
    if (!result) return null;
    const match = result.match(/(\d+)-(\d+)/);
    if (!match) return null;
    return { home: parseInt(match[1]), away: parseInt(match[2]) };
  }
}

/**
 * Resolver for corners markets
 */
export class CornersResolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return selection.startsWith("corners_");
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const homeCorners = match.homeCorners ?? 0;
    const awayCorners = match.awayCorners ?? 0;
    const totalCorners = homeCorners + awayCorners;

    if (selection.startsWith("corners_over_") || selection.startsWith("corners_under_")) {
      const matchResult = selection.match(/(over|under)[_](\d+\.?\d*)/);
      if (!matchResult) return null;
      const isOver = matchResult[1] === "over";
      const threshold = parseFloat(matchResult[2]);
      return isOver ? totalCorners > threshold : totalCorners < threshold;
    }

    if (selection === "corners_home") return homeCorners > awayCorners;
    if (selection === "corners_away") return awayCorners > homeCorners;
    if (selection === "corners_draw") return homeCorners === awayCorners;

    return null;
  }

  requiresData(match: IMatch): string[] {
    return ["homeCorners", "awayCorners"];
  }
}

/**
 * Resolver for cards markets
 */
export class CardsResolver implements MarketResolver {
  canHandle(selection: string, marketType?: string): boolean {
    return selection.startsWith("cards_");
  }

  didWin(match: IMatch, selection: string): boolean | null {
    const homeCards = match.homeCards ?? 0;
    const awayCards = match.awayCards ?? 0;
    const totalCards = homeCards + awayCards;

    if (selection.startsWith("cards_over_") || selection.startsWith("cards_under_")) {
      const matchResult = selection.match(/(over|under)[_](\d+\.?\d*)/);
      if (!matchResult) return null;
      const isOver = matchResult[1] === "over";
      const threshold = parseFloat(matchResult[2]);
      return isOver ? totalCards > threshold : totalCards < threshold;
    }

    return null;
  }

  requiresData(match: IMatch): string[] {
    return ["homeCards", "awayCards"];
  }
}

/**
 * Generic pattern-based resolver for external API markets
 * This can handle markets that follow common patterns
 */
export class PatternResolver implements MarketResolver {
  private patterns: Array<{
    pattern: RegExp;
    handler: (match: IMatch, groups: RegExpMatchArray, metadata?: Record<string, any>) => boolean | null;
  }> = [];

  constructor() {
    // Add common patterns that external APIs might use
    // These can be extended without code changes via configuration
    this.patterns = [
      // Example: "total_goals_over_2.5"
      {
        pattern: /^total_goals_(over|under)[_](\d+\.?\d*)$/,
        handler: (m, groups) => {
          const score = this.parseScore(m.result);
          if (!score) return null;
          const goals = score.home + score.away;
          const isOver = groups[1] === "over";
          const threshold = parseFloat(groups[2]);
          return isOver ? goals > threshold : goals < threshold;
        },
      },
      // Example: "team_goals_home_over_1.5"
      {
        pattern: /^team_goals_(home|away)[_](over|under)[_](\d+\.?\d*)$/,
        handler: (m, groups) => {
          const score = this.parseScore(m.result);
          if (!score) return null;
          const team = groups[1];
          const isOver = groups[2] === "over";
          const threshold = parseFloat(groups[3]);
          const teamGoals = team === "home" ? score.home : score.away;
          return isOver ? teamGoals > threshold : teamGoals < threshold;
        },
      },
    ];
  }

  canHandle(selection: string, marketType?: string): boolean {
    return this.patterns.some(p => p.pattern.test(selection));
  }

  didWin(match: IMatch, selection: string, metadata?: Record<string, any>): boolean | null {
    for (const { pattern, handler } of this.patterns) {
      const matchResult = selection.match(pattern);
      if (matchResult) {
        return handler(match, matchResult, metadata);
      }
    }
    return null;
  }

  private parseScore(result: string | null | undefined): { home: number; away: number } | null {
    if (!result) return null;
    const match = result.match(/(\d+)-(\d+)/);
    if (!match) return null;
    return { home: parseInt(match[1]), away: parseInt(match[2]) };
  }

  /**
   * Add a new pattern handler dynamically
   * This allows external APIs to register their market patterns
   */
  addPattern(pattern: RegExp, handler: (match: IMatch, groups: RegExpMatchArray, metadata?: Record<string, any>) => boolean | null) {
    this.patterns.push({ pattern, handler });
  }
}

/**
 * Main Market Resolver Manager
 * Orchestrates all resolvers and provides a unified interface
 */
export class MarketResolverManager {
  private resolvers: MarketResolver[] = [];
  private patternResolver: PatternResolver;

  constructor() {
    // Register built-in resolvers in order of specificity
    this.resolvers = [
      new Basic1X2Resolver(),
      new HalfTimeResolver(),
      new OverUnderResolver(),
      new BTTSResolver(),
      new CornersResolver(),
      new CardsResolver(),
    ];
    this.patternResolver = new PatternResolver();
    this.resolvers.push(this.patternResolver);
  }

  /**
   * Register a custom resolver (for external API markets)
   */
  registerResolver(resolver: MarketResolver, priority: number = 0) {
    // Insert at priority position (lower = higher priority)
    this.resolvers.splice(priority, 0, resolver);
  }

  /**
   * Determine if a selection won
   * Returns:
   * - true: Selection won
   * - false: Selection lost
   * - null: Cannot determine (missing data or unknown market)
   */
  didWin(match: IMatch, selection: string, marketType?: string, metadata?: Record<string, any>): boolean | null {
    // Find the first resolver that can handle this selection
    const resolver = this.resolvers.find(r => r.canHandle(selection, marketType));
    
    if (!resolver) {
      // Unknown market type - log for monitoring
      console.warn(`[MarketResolver] Unknown selection type: ${selection} for match ${match._id}`, {
        marketType,
        metadata,
        matchResult: match.result,
      });
      return null; // Return null to indicate unknown (will be treated as cannot settle)
    }

    // Check if required data is available
    if (resolver.requiresData) {
      const required = resolver.requiresData(match);
      const missing = required.filter(field => {
        const value = (match as any)[field];
        return value === null || value === undefined;
      });
      
      if (missing.length > 0) {
        console.warn(`[MarketResolver] Missing required data for ${selection}: ${missing.join(", ")}`);
        return null; // Cannot settle without required data
      }
    }

    try {
      return resolver.didWin(match, selection, metadata);
    } catch (error) {
      console.error(`[MarketResolver] Error resolving ${selection}:`, error);
      return null; // Error resolving - treat as cannot settle
    }
  }

  /**
   * Validate if a selection can be settled with current match data
   */
  canSettle(match: IMatch, selection: string, marketType?: string): { canSettle: boolean; reason?: string } {
    const resolver = this.resolvers.find(r => r.canHandle(selection, marketType));
    
    if (!resolver) {
      return { canSettle: false, reason: "Unknown market type" };
    }

    if (resolver.requiresData) {
      const required = resolver.requiresData(match);
      const missing = required.filter(field => {
        const value = (match as any)[field];
        return value === null || value === undefined;
      });
      
      if (missing.length > 0) {
        return { canSettle: false, reason: `Missing data: ${missing.join(", ")}` };
      }
    }

    // Check if match is finished
    const matchFinished = match.result !== null || match.status === "finished" || match.status === "FT";
    if (!matchFinished) {
      return { canSettle: false, reason: "Match not finished" };
    }

    return { canSettle: true };
  }

  /**
   * Get all supported market types (for validation/UI)
   */
  getSupportedMarkets(): string[] {
    // This could be extended to return a list of supported market patterns
    return [
      "1X2",
      "half_time",
      "over_under",
      "btts",
      "corners",
      "cards",
      "pattern_based", // For external API markets
    ];
  }

  /**
   * Get the pattern resolver instance (for adding custom patterns)
   */
  getPatternResolver(): PatternResolver | undefined {
    return this.resolvers.find(r => r instanceof PatternResolver) as PatternResolver | undefined;
  }
}

// Export singleton instance
export const marketResolver = new MarketResolverManager();

