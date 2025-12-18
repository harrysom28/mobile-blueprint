# BetFuse Mobile App Design Guidelines

## Architecture Decisions

### Authentication
**Auth Required** - The app has social/multiplayer features (pools, following, leaderboards, feed, betting history).

**Implementation:**
- SSO preferred: Include Apple Sign-In (iOS requirement) and Google Sign-In
- Mock auth flow in prototype with local state simulation
- Login/signup screens with:
  - Primary SSO buttons (Apple, Google)
  - Privacy policy & terms of service placeholder links
  - Clean, minimal form if email/password option included
- Account screen features:
  - Profile customization (avatar, display name, betting preferences)
  - Settings access
  - Log out with confirmation alert
  - Delete account nested under Settings > Account > Delete with double confirmation

### Navigation Structure
**Tab Navigation** (5 tabs) - App has 5 distinct feature areas with a floating action button for primary action:

1. **Home Tab** - Browse sports and live odds
2. **Feed Tab** - Social feed with bet slips and pool invites  
3. **Pools Tab** - Community pool betting (center position, emphasized)
4. **Leaderboard Tab** - Rankings and streaks
5. **Profile Tab** - User stats and settings

**Floating Action Button** - "Create Bet Slip" button accessible from Home and Feed tabs

**Modal Screens:**
- Bet slip builder/editor
- Pool creation flow
- AI analysis results
- User profile views (when viewing others)
- Wallet/transaction screens

## Screen Specifications

### 1. Home Screen (Sports Browse)
**Purpose:** Browse available sports, matches, and live odds

**Layout:**
- Header: Transparent with wallet balance (right button) and search icon (right)
- Main content: Scrollable list of sport categories and featured matches
- Top inset: `headerHeight + Spacing.xl`
- Bottom inset: `tabBarHeight + Spacing.xl`

**Components:**
- Horizontal scrollable sport category pills (Football, Basketball, Tennis, etc.)
- Match cards showing teams, time, and quick odds preview
- Live match indicators with pulsing animation
- Pull-to-refresh for odds updates

### 2. Feed Screen (Social)
**Purpose:** View and interact with community posts, bet slips, and pool invites

**Layout:**
- Header: Transparent with filter button (left) and notifications icon (right)
- Main content: Infinite scroll feed
- Top inset: `headerHeight + Spacing.xl`
- Bottom inset: `tabBarHeight + Spacing.xl`

**Components:**
- Post cards (bet slips, pool invites, win cards - system generated)
- Like/comment/share actions on each post
- User avatars with follow buttons
- Real-time "New posts" banner at top when feed updates

### 3. Pools Screen (Community Betting)
**Purpose:** Browse, create, and join community betting pools

**Layout:**
- Header: Default with "Create Pool" button (right)
- Main content: Scrollable list with tabs (Active, Upcoming, My Pools)
- Top inset: `Spacing.xl`
- Bottom inset: `tabBarHeight + Spacing.xl`

**Components:**
- Pool cards showing: total pot, participants, deadline countdown, required contribution
- Live progress bars for pool funding
- Join button with contribution amount
- Real-time participant count updates

### 4. Leaderboard Screen
**Purpose:** Display top bettors and user rankings

**Layout:**
- Header: Default with timeframe selector (Today, Week, Month)
- Main content: Scrollable ranked list
- Top inset: `Spacing.xl`
- Bottom inset: `tabBarHeight + Spacing.xl`

**Components:**
- Podium view for top 3 (visual emphasis)
- Rank cards showing position, avatar, name, ROI %, win rate, streak
- User's own rank highlighted/pinned at top
- Trophy icons for top performers

### 5. Profile Screen
**Purpose:** View user stats, settings, and betting history

**Layout:**
- Header: Custom with avatar, name, and edit button (right)
- Main content: Scrollable sections
- Top inset: `Spacing.xl`
- Bottom inset: `tabBarHeight + Spacing.xl`

**Components:**
- Stats overview (ROI, win rate, total bets, current streak)
- Followers/Following counts (tappable)
- Recent bets list with settlement status
- Settings access
- Wallet/transaction history access

### 6. Bet Slip Builder (Modal)
**Purpose:** Create and configure single or multi-leg bet slips

**Layout:**
- Header: Default with "Cancel" (left) and "Place Bet" (right) buttons
- Main content: Scrollable form
- Safe area insets: Default modal insets

**Components:**
- Selected match/market cards (removable)
- Odds display and total odds calculation
- Stake input field
- Potential win amount (auto-calculated)
- "Get AI Analysis" button
- "Share to Feed" toggle
- "Create Pool" option

### 7. Wallet Screen (Modal)
**Purpose:** Manage funds, view balance, and transaction history

**Layout:**
- Header: Default with "Close" button (right)
- Main content: Scrollable sections
- Safe area insets: Default modal insets

**Components:**
- Large balance display at top
- Quick action buttons (Deposit, Withdraw)
- Transaction history list with filters
- Pending bets section showing locked funds

### 8. AI Analysis Results (Modal)
**Purpose:** Display AI-generated bet analysis and risk assessment

**Layout:**
- Header: Default with "Close" button (right)
- Main content: Scrollable content with visual data
- Safe area insets: Default modal insets

**Components:**
- Risk score gauge (visual meter)
- Win range label (High/Medium/Low with color coding)
- Warning badges if applicable
- Breakdown by leg/market
- Suggested adjustments section

## Design System

### Color Palette
**Primary Colors:**
- Brand Primary: `#10B981` (Green - winning, success, go)
- Brand Secondary: `#3B82F6` (Blue - trust, pools)
- Accent: `#F59E0B` (Amber - highlights, live)

**Semantic Colors:**
- Success: `#10B981`
- Warning: `#F59E0B`
- Error/Loss: `#EF4444`
- Info: `#3B82F6`

**Neutral Scale:**
- Background: `#FFFFFF` (light mode), `#0F172A` (dark mode)
- Surface: `#F8FAFC` (light), `#1E293B` (dark)
- Card: `#FFFFFF` (light), `#334155` (dark)
- Border: `#E2E8F0` (light), `#475569` (dark)
- Text Primary: `#0F172A` (light), `#F1F5F9` (dark)
- Text Secondary: `#64748B`
- Text Disabled: `#94A3B8`

### Typography
**Font Family:** System default (San Francisco on iOS, Roboto on Android)

**Scale:**
- Hero: 32px, Bold, line height 40px (for balance displays, big numbers)
- H1: 24px, Bold, line height 32px (screen titles)
- H2: 20px, Semibold, line height 28px (section headers)
- H3: 18px, Semibold, line height 24px (card titles)
- Body Large: 16px, Regular, line height 24px
- Body: 14px, Regular, line height 20px
- Caption: 12px, Regular, line height 16px (timestamps, labels)
- Button: 16px, Semibold (all buttons)

### Visual Design

**Spacing Scale:**
- xs: 4px
- sm: 8px
- md: 12px
- lg: 16px
- xl: 24px
- 2xl: 32px

**Corner Radius:**
- Small: 8px (buttons, small cards)
- Medium: 12px (cards, inputs)
- Large: 16px (modals, large cards)
- Full: 9999px (pills, avatars)

**Icons:**
- Use Feather icons from @expo/vector-icons
- NEVER use emojis
- Icon sizes: 16px (small), 20px (default), 24px (large)

**Touchable Feedback:**
- All buttons: Scale animation (0.95) + opacity change (0.7)
- Cards: Subtle highlight overlay on press
- Tab bar items: Color change + scale animation

**Shadows (Floating Elements Only):**
- Floating action button shadow:
  - shadowOffset: { width: 0, height: 2 }
  - shadowOpacity: 0.10
  - shadowRadius: 2
- Pool cards and bet slip cards: No shadow, use borders instead

**Animations:**
- Live match pulsing indicator: 1.5s duration, continuous
- Pool countdown: Update every second with smooth number transitions
- Real-time feed updates: Slide-in from top with spring animation
- Win card celebrations: Confetti-style animation (subtle)

### Critical Assets

**Generate these unique assets:**
1. **User Avatars (6 preset options)** - Abstract geometric sport-themed avatars with bold colors
2. **Win Card Template** - System-generated design for celebrating wins (confetti/trophy aesthetic)
3. **Empty States:**
   - No bets placed yet (betting slip icon)
   - No pools available (group icon)
   - Empty feed (feed icon)
4. **Sport Category Icons** (8 sports):
   - Football, Basketball, Tennis, Cricket, Baseball, Rugby, Boxing, MMA

**DO NOT generate:** Team logos, player photos, match imagery (use placeholders)

### Accessibility
- Minimum touch target: 44x44pt
- Color contrast ratio: 4.5:1 for text, 3:1 for UI components
- Support Dynamic Type (iOS) and font scaling (Android)
- VoiceOver/TalkBack labels for all interactive elements
- Haptic feedback on critical actions (bet placement, pool join, win notifications)
- Live odds changes announced via accessibility APIs