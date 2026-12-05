import { LangCode, LANGUAGES, TRANSLATIONS, getLocalizedGameName, getLocalizedRegionCountry, getLocalizedAreaDesc, getLocalizedNews } from "./i18n";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AuditLogSection } from "./AuditLogSection";
import {
  AdminCapabilities,
  AdminDashboardSection,
  AdminRoleAssignmentsSection,
} from "./AdminDashboardSection";
import { ChatOpenTarget, ChatWidget } from "./ChatWidget";
import "./styles.css";

type User = { id: number; username: string; email?: string; role: string };
type Game = { game_id: number; name: string; slug: string; publisher_id: number };
type Publisher = { publisher_id: number; name: string };
export type Area = {
  area_id: number;
  code: string;
  name: string;
  country?: string;
  gameSlug?: string;
  flag?: string;
  parent_id?: number | null;
};

export const AREA_METAS: Record<string, { country: string; flag: string; gameSlug: string; name?: string }> = {
  GLOBAL: { country: "Toàn cầu", flag: "🌐", gameSlug: "all" },
  APAC: { country: "Châu Á – Thái Bình Dương", flag: "🌏", gameSlug: "all" },
  VN: { country: "Việt Nam", flag: "🇻🇳", gameSlug: "all" },
  "VN-HCM": { country: "TP. Hồ Chí Minh", flag: "🇻🇳", gameSlug: "all" },
  LCK: { country: "Hàn Quốc", flag: "🇰🇷", gameSlug: "league-of-legends" },
  LPL: { country: "Trung Quốc", flag: "🇨🇳", gameSlug: "league-of-legends" },
  LEC: { country: "Châu Âu (EMEA)", flag: "🇪🇺", gameSlug: "league-of-legends" },
  LCS: { country: "Bắc Mỹ", flag: "🇺🇸", gameSlug: "league-of-legends" },
  CBLOL: { country: "Brazil", flag: "🇧🇷", gameSlug: "league-of-legends" },
  LCP: { country: "Châu Á – Thái Bình Dương", flag: "🌏", gameSlug: "league-of-legends" },
  "TFT AMER": { country: "Châu Mỹ", flag: "🌎", gameSlug: "teamfight-tactics" },
  "TFT EMEA": { country: "Châu Âu, Trung Đông và châu Phi", flag: "🌍", gameSlug: "teamfight-tactics" },
  "TFT APAC": { country: "Châu Á – Thái Bình Dương", flag: "🌏", gameSlug: "teamfight-tactics" },
  "TFT CN": { country: "Trung Quốc", flag: "🇨🇳", gameSlug: "teamfight-tactics" },
  "VCT Americas": { country: "Châu Mỹ", flag: "🌎", gameSlug: "valorant" },
  "VCT EMEA": { country: "Châu Âu, Trung Đông và châu Phi", flag: "🌍", gameSlug: "valorant" },
  "VCT Pacific": { country: "Châu Á – Thái Bình Dương", flag: "🌏", gameSlug: "valorant" },
  "VCT CN": { country: "Trung Quốc", flag: "🇨🇳", gameSlug: "valorant" },
  RPL: { country: "Thái Lan", flag: "🇹🇭", gameSlug: "arena-of-valor" },
  AOG: { country: "Việt Nam", flag: "🇻🇳", gameSlug: "arena-of-valor" },
  GCS: { country: "Đài Bắc Trung Hoa", flag: "🇹🇼", gameSlug: "arena-of-valor" },
  ASL: { country: "Indonesia", flag: "🇮🇩", gameSlug: "arena-of-valor" },
  "FFWS SEA": { country: "Đông Nam Á", flag: "🌏", gameSlug: "free-fire" },
  "FFWS BR": { country: "Brazil", flag: "🇧🇷", gameSlug: "free-fire" },
  "FFWS LATAM": { country: "Mỹ Latinh", flag: "🌎", gameSlug: "free-fire" },
  "FFWS MEA": { country: "Trung Đông & Châu Phi", flag: "🌍", gameSlug: "free-fire" },
  AVC: { country: "Châu Á – Quốc tế", flag: "🌏", gameSlug: "arena-of-valor", name: "AoV International Championship" },
  "FFWS NA": { country: "Bắc Mỹ", flag: "🇺🇸", gameSlug: "free-fire", name: "FFWS North America" },
  "FFWS PK": { country: "Pakistan", flag: "🇵🇰", gameSlug: "free-fire", name: "FFWS Pakistan" },
  "FFWS IN": { country: "Ấn Độ", flag: "🇮🇳", gameSlug: "free-fire", name: "FFWS India" },
  "FFWS BD": { country: "Bangladesh", flag: "🇧🇩", gameSlug: "free-fire", name: "FFWS Bangladesh" },
};
type Team = { team_id: number; name: string; tag: string; game_id: number };
type TeamProfile = Team & { organization_id: number | null; logo_url: string | null };
type TeamMember = { membership_id: number; user_id: number; username: string; role: string; status: string; joined_date: string; left_date: string | null };
type TeamDetail = TeamProfile & { members: TeamMember[] };
type Organization = { organization_id: number; name: string };
type OrganizationDetail = Organization & { teams: Team[] };
type OrganizationCapabilities = { organization_id: number; can_update: boolean };
type Tournament = {
  tournament_id: number; name: string; game_id: number; area_id: number | null;
  format: "SINGLE_ELIM" | "DOUBLE_ELIM" | "ROUND_ROBIN"; start_date: string;
  end_date: string | null; status: "UPCOMING" | "ONGOING" | "COMPLETED" | "CANCELLED";
  description: string | null; created_by: number | null; created_at: string;
};
type TournamentCapabilities = {
  tournament_id: number; can_manage: boolean; can_update: boolean;
  can_change_status: boolean; can_review_registrations: boolean;
  can_approve_registrations: boolean; roster_locked: boolean;
  can_lock_roster: boolean; can_manage_stages?: boolean;
  can_manage_matches?: boolean; can_create_bracket?: boolean;
  can_manage_referees?: boolean; can_view_audit?: boolean; can_delete?: boolean;
  editable_fields: string[]; allowed_status_transitions: string[];
};
type RefereeAssignment = {
  assignment_id: number;
  tournament_id: number;
  user_id: number;
  username: string;
  real_name: string | null;
  granted_by: number | null;
  granted_at: string | null;
  revoked_by: number | null;
  revoked_at: string | null;
  active: boolean;
};
type RefereeCandidate = {
  user_id: number;
  username: string;
  real_name: string | null;
};
type BracketPlanMatch = {
  round_index: number;
  position: number;
  team1_id: number | null;
  team2_id: number | null;
  next_round: number | null;
  next_position: number | null;
  next_slot: number | null;
};
type BracketTeam = {
  team_id: number;
  name: string;
};
type BracketPreviewRead = {
  tournament_id: number;
  stage_id: number;
  team_ids: number[];
  teams: BracketTeam[];
  team_count: number;
  round_count: number;
  matches: BracketPlanMatch[];
  preview_token: string;
  expires_in: number;
};
type BracketNodeRead = {
  round_index: number;
  position: number;
  next_round: number | null;
  next_position: number | null;
  next_slot: number | null;
  next_match_id: number | null;
  match: MatchItem;
};
type BracketRead = {
  bracket_id: number;
  tournament_id: number;
  stage_id: number;
  team_count: number;
  round_count: number;
  team_ids: number[];
  created_at: string;
  matches: BracketNodeRead[];
};
type BracketStandingItem = {
  team: BracketTeam;
  rank: number | null;
  matches_played: number;
  wins: number;
  losses: number;
};
type BracketStandingsStatus = "PROVISIONAL" | "FINAL" | "CANCELLED";
type BracketStandingsRead = {
  bracket_id: number;
  status: BracketStandingsStatus;
  items: BracketStandingItem[];
  total: number;
  offset: number;
  limit: number;
};
type RosterRole = "PLAYER" | "SUBSTITUTE";
type RosterMember = {
  user_id: number;
  display_name: string | null;
  role_in_team: RosterRole;
};
type RosterRead = {
  tournament_id: number;
  team_id: number;
  locked: boolean;
  members: RosterMember[];
};
type RosterLockRead = {
  tournament_id: number;
  locked: boolean;
  locked_at: string | null;
};
type RosterCapabilities = {
  tournament_id: number;
  team_id: number;
  can_view_roster: boolean;
  can_edit_roster: boolean;
};
type RosterDraftItem = {
  user_id: number;
  role_in_team: RosterRole;
  username?: string;
  display_name?: string;
};
type RegistrationStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
type TournamentRegistrationItem = {
  registration_id: number; tournament_id: number; team_id: number;
  status: RegistrationStatus; submitted_by: number | null; submitted_at: string;
  reviewed_by: number | null; reviewed_at: string | null; rejection_reason: string | null;
  cancelled_by: number | null; cancelled_at: string | null;
};
type ApprovedTeam = { team_id: number; name: string; tag: string; game_id: number };
type Stage = {
  stage_id: number;
  tournament_id: number;
  name: string;
  sequence_order: number;
};
type MatchTeam = { team_id: number; name: string };
type MatchResult = { score_team1: number; score_team2: number; winner_id: number };
type MatchStatus = "PENDING" | "ONGOING" | "COMPLETED" | "CANCELLED";
type MatchItem = {
  match_id: number;
  tournament_id: number;
  stage_id: number;
  stage_name: string;
  round_no: number;
  team1: MatchTeam | null;
  team2: MatchTeam | null;
  scheduled_at: string | null;
  status: MatchStatus;
  result: MatchResult | null;
};
type MatchCapabilities = {
  match_id: number;
  can_update: boolean;
  can_delete: boolean;
  can_start: boolean;
  can_submit_result: boolean;
  can_cancel: boolean;
  editable_fields: string[];
};
const APPROVED_TEAMS_PER_PAGE = 10;
const REGISTRATIONS_PER_PAGE = 10;
const MATCHES_PER_PAGE = 10;
const REFEREES_PER_PAGE = 10;

function formatRefereeTimestamp(isoValue: string | null): string {
  if (!isoValue) return "Không rõ";
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return isoValue;
  return date.toLocaleString("vi-VN");
}

function getLocalTimezoneLabel(date: Date = new Date()): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMinutes = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absMinutes / 60)).padStart(2, "0");
  const minutes = String(absMinutes % 60).padStart(2, "0");
  const tzName = Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  const utcOffset = `UTC${sign}${hours}:${minutes}`;
  return tzName && tzName !== utcOffset ? `${tzName} (${utcOffset})` : utcOffset;
}

function getLocalTimezoneLabelForInput(localValue: string, fallbackDate?: string | null): string {
  const trimmed = localValue.trim();
  if (trimmed) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return getLocalTimezoneLabel(parsed);
    }
  }
  if (fallbackDate) {
    const parsedFallback = new Date(fallbackDate);
    if (!Number.isNaN(parsedFallback.getTime())) {
      return getLocalTimezoneLabel(parsedFallback);
    }
  }
  return getLocalTimezoneLabel();
}

function formatMatchLocalSchedule(scheduledAt: string | null): string {
  if (!scheduledAt) return "Chưa xếp lịch";
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return scheduledAt;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes} (${getLocalTimezoneLabel(date)})`;
}

function toDatetimeLocalInputValue(scheduledAt: string | null): string {
  if (!scheduledAt) return "";
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function localInputToIsoWithOffset(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return "__INVALID__";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMinutes = Math.abs(offsetMinutes);
  const offHours = String(Math.floor(absMinutes / 60)).padStart(2, "0");
  const offMins = String(absMinutes % 60).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offHours}:${offMins}`;
}
type GlobalCapabilities = {
  can_manage_catalog: boolean;
  can_create_tournament: boolean;
  can_view_audit?: boolean;
  can_create_organization?: boolean;
};
type TeamCapabilities = {
  team_id: number;
  can_manage_members: boolean;
  can_register_for_tournament: boolean;
  can_update?: boolean;
  editable_fields?: string[];
};
type AuthMode = "login" | "register";

const API = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";
const TOKEN_KEY = "esports_access_token";

class RequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

type ValidationError = { msg?: string };

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API}${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string | ValidationError[] } | null;
    const detail = body?.detail;
    const message = typeof detail === "string"
      ? detail
      : Array.isArray(detail)
        ? detail.map((item) => item.msg ?? "Dữ liệu không hợp lệ").join("; ")
        : "Yêu cầu không thành công";
    throw new RequestError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function getGameBadge(name: string): string {
  const lower = name.toLowerCase().replace(/[-_]/g, " ");
  if (lower.includes("liên quân") || lower.includes("lien quan") || lower.includes("arena of valor") || lower.includes("arena") || lower.includes("aov") || lower === "lq") return "AOV";
  if (lower.includes("teamfight") || lower.includes("tft") || lower.includes("chân lý") || lower.includes("chan ly")) return "TFT";
  if (lower.includes("league") || lower.includes("huyền thoại") || lower.includes("huyen thoai") || lower.includes("lol")) return "LoL";
  if (lower.includes("valorant") || lower === "vlr" || lower.startsWith("val ")) return "VAL";
  if (lower.includes("free fire") || lower.includes("freefire") || lower === "ff") return "FF";
  return name.slice(0, 3).toUpperCase();
}

function gameMatchesPublisher(game: Game, publisherId: number | null, publisherList: Publisher[]): boolean {
  if (publisherId === null) return true;
  return game.publisher_id === publisherId;
}

export type CircuitItem = {
  area_id: number;
  code: string;
  name: string;
  country: string;
  flag: string;
};

export const GAME_CIRCUITS_MAP: Record<string, { code: string; name: string; country: string; flag: string; dbCodes: string[] }[]> = {
  "league-of-legends": [
    { code: "LCK", name: "Korea (LCK)", country: "Hàn Quốc", flag: "🇰🇷", dbCodes: ["LCK"] },
    { code: "LPL", name: "China (LPL)", country: "Trung Quốc", flag: "🇨🇳", dbCodes: ["LPL"] },
    { code: "LEC", name: "EMEA (LEC)", country: "Châu Âu (EMEA)", flag: "🇪🇺", dbCodes: ["LEC"] },
    { code: "LCS", name: "North America (LCS)", country: "Bắc Mỹ", flag: "🇺🇸", dbCodes: ["LCS"] },
    { code: "CBLOL", name: "Brazil (CBLOL)", country: "Brazil", flag: "🇧🇷", dbCodes: ["CBLOL"] },
    { code: "LCP", name: "Asia-Pacific (LCP)", country: "Châu Á – Thái Bình Dương", flag: "🌏", dbCodes: ["LCP"] },
  ],
  "teamfight-tactics": [
    { code: "AMER", name: "TFT Americas", country: "Châu Mỹ", flag: "🌎", dbCodes: ["TFT AMER"] },
    { code: "EMEA", name: "TFT EMEA", country: "Châu Âu, Trung Đông & Châu Phi", flag: "🌍", dbCodes: ["TFT EMEA"] },
    { code: "APAC", name: "TFT APAC", country: "Châu Á – Thái Bình Dương", flag: "🌏", dbCodes: ["TFT APAC"] },
    { code: "CN", name: "TFT China", country: "Trung Quốc", flag: "🇨🇳", dbCodes: ["TFT CN"] },
  ],
  "valorant": [
    { code: "AMER", name: "VCT Americas", country: "Châu Mỹ", flag: "🌎", dbCodes: ["VCT Americas", "VCT AMER"] },
    { code: "EMEA", name: "VCT EMEA", country: "Châu Âu, Trung Đông & Châu Phi", flag: "🌍", dbCodes: ["VCT EMEA"] },
    { code: "PACIFIC", name: "VCT Pacific", country: "Châu Á – Thái Bình Dương", flag: "🌏", dbCodes: ["VCT Pacific", "VCT PACIFIC"] },
    { code: "CN", name: "VCT China", country: "Trung Quốc", flag: "🇨🇳", dbCodes: ["VCT CN"] },
  ],
  "arena-of-valor": [
    { code: "RPL", name: "Thailand (RPL)", country: "Thái Lan", flag: "🇹🇭", dbCodes: ["RPL"] },
    { code: "AOG", name: "Vietnam (AOG)", country: "Việt Nam", flag: "🇻🇳", dbCodes: ["AOG"] },
    { code: "GCS", name: "Chinese Taipei (GCS)", country: "Đài Bắc Trung Hoa", flag: "🇹🇼", dbCodes: ["GCS"] },
    { code: "ASL", name: "Indonesia (ASL)", country: "Indonesia", flag: "🇮🇩", dbCodes: ["ASL"] },
    { code: "AVC", name: "AoV International Championship", country: "Châu Á – Quốc tế", flag: "🌏", dbCodes: ["AVC"] },
  ],
  "free-fire": [
    { code: "BR", name: "FFWS Brazil", country: "Brazil", flag: "🇧🇷", dbCodes: ["FFWS BR"] },
    { code: "LATAM", name: "FFWS Latin America", country: "Mỹ Latinh", flag: "🌎", dbCodes: ["FFWS LATAM"] },
    { code: "NA", name: "FFWS North America", country: "Bắc Mỹ", flag: "🇺🇸", dbCodes: ["FFWS NA"] },
    { code: "SEA", name: "FFWS Southeast Asia", country: "Đông Nam Á", flag: "🌏", dbCodes: ["FFWS SEA"] },
    { code: "MEA", name: "FFWS Middle East & Africa", country: "Trung Đông & Châu Phi", flag: "🌍", dbCodes: ["FFWS MEA"] },
    { code: "PK", name: "FFWS Pakistan", country: "Pakistan", flag: "🇵🇰", dbCodes: ["FFWS PK"] },
    { code: "IN", name: "FFWS India", country: "Ấn Độ", flag: "🇮🇳", dbCodes: ["FFWS IN"] },
    { code: "BD", name: "FFWS Bangladesh", country: "Bangladesh", flag: "🇧🇩", dbCodes: ["FFWS BD"] },
  ],
};

function getGameCanonicalSlug(game: Game | null): string | null {
  if (!game) return null;
  const s = (game.slug || "").toLowerCase().trim();
  if (s === "league-of-legends" || s === "lol") return "league-of-legends";
  if (s === "teamfight-tactics" || s === "tft") return "teamfight-tactics";
  if (s === "valorant" || s === "vlr") return "valorant";
  if (s === "arena-of-valor" || s === "lien-quan-mobile" || s === "lqm" || s === "aov") return "arena-of-valor";
  if (s === "free-fire" || s === "ff") return "free-fire";
  return game.slug;
}

function isAreaMatchingGame(area: Area, game: Game | null): boolean {
  if (!game) return true;
  const slug = getGameCanonicalSlug(game);
  if (!slug || !GAME_CIRCUITS_MAP[slug]) return true;
  const circuits = GAME_CIRCUITS_MAP[slug];
  return circuits.some((c) => c.dbCodes.includes(area.code));
}

function getPublisherLogo(nameOrId?: string | number | null): string | null {
  if (nameOrId === null || nameOrId === undefined) return null;
  const str = String(nameOrId).toLowerCase();
  if (str.includes("riot") || str === "1") return "/publishers/riot-games.png";
  if (str.includes("garena") || str === "2") return "/publishers/garena.png";
  return null;
}

function getGameLogo(slugOrName?: string | null): string | null {
  if (!slugOrName) return null;
  const lower = slugOrName.toLowerCase().replace(/[-_]/g, " ");

  // 1. Liên Quân Mobile / Arena of Valor
  if (
    lower.includes("liên quân") ||
    lower.includes("lien quan") ||
    lower.includes("arena of valor") ||
    lower.includes("arena") ||
    lower.includes("aov") ||
    lower.includes("lqmb") ||
    lower.split(" ").includes("lq") ||
    lower === "lq"
  ) {
    return "/game-logos/lien-quan-mobile.png?v=2";
  }

  // 2. Teamfight Tactics / ĐTCL
  if (
    lower.includes("teamfight") ||
    lower.includes("chân lý") ||
    lower.includes("chan ly") ||
    lower.split(" ").includes("tft") ||
    lower === "tft"
  ) {
    return "/game-logos/teamfight-tactics.png";
  }

  // 3. League of Legends / LMHT
  if (
    lower.includes("league") ||
    lower.includes("huyền thoại") ||
    lower.includes("huyen thoai") ||
    lower.split(" ").includes("lol") ||
    lower === "lol"
  ) {
    return "/game-logos/league-of-legends.png";
  }

  // 4. VALORANT (careful: do NOT use substring "val" which matches "valor" in Arena of Valor!)
  if (
    lower.includes("valorant") ||
    lower.split(" ").includes("val") ||
    lower === "val"
  ) {
    return "/game-logos/valorant.png";
  }

  // 5. Free Fire
  if (
    lower.includes("free fire") ||
    lower.includes("freefire") ||
    lower.split(" ").includes("ff") ||
    lower === "ff"
  ) {
    return "/game-logos/free-fire.png?v=3";
  }

  return null;
}


type NewsArticle = {
  id: number;
  category: string;
  categorySlug: string;
  title: string;
  summary: string;
  content: string;
  date: string;
  author: string;
  image: string;
};

const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: 1,
    category: "ĐẤU TRƯỜNG CHÂN LÝ",
    categorySlug: "tft",
    title: "Chính thức khởi tranh Vòng loại Cúp Thế Giới ĐTCL Mùa 18: 32 cờ thủ tranh tài",
    summary: "Khu vực APAC và Việt Nam sẵn sàng bước vào vòng chung kết nảy lửa với tổng giải thưởng kỷ lục cùng 4 tấm vé trực tiếp tới giải Vô Địch Thế Giới.",
    content: "Sau nhiều tuần thi đấu căng thẳng ở vòng bảng, 32 cờ thủ xuất sắc nhất đã chính thức ghi tên mình vào Vòng Chung Kết Đấu Trường Chân Lý Mùa 18. Giải đấu sẽ diễn ra theo thể thức tính điểm Checkpoint 18 điểm đầy kịch tính. Các kỳ thủ sẽ phải thể hiện sự am hiểu sâu sắc về meta, khả năng xoay bài linh hoạt và bản lĩnh thép để giành chức vô địch cùng tấm vé đại diện khu vực tham dự CKTG.",
    date: "01/11/2026",
    author: "Nexus Newsroom",
    image: "/games/teamfight-tactics.png",
  },
  {
    id: 2,
    category: "LIÊN MINH HUYỀN THOẠI",
    categorySlug: "lol",
    title: "Thị trường chuyển nhượng VCS & LCK nóng bỏng trước thềm mùa giải mới 2027",
    summary: "Hàng loạt bản hợp đồng bom tấn được kích hoạt khi các chiến đội tái cơ cấu đội hình nhằm chinh phục chiếc cúp danh giá.",
    content: "Kỳ chuyển nhượng trước thềm mùa giải 2027 đang chứng kiến những biến động lớn chưa từng có. Nhiều tuyển thủ ngôi sao đã quyết định tìm kiếm thử thách mới tại các đội tuyển cạnh tranh chức vô địch. Ban tổ chức cũng thông báo sẽ áp dụng thể thức Fearless Draft mới, hứa hẹn mang đến những trận đối đầu chiến thuật đỉnh cao và đa dạng tướng hơn bao giờ hết.",
    date: "31/10/2026",
    author: "Esports Insider",
    image: "/games/league-of-legends.png",
  },
  {
    id: 3,
    category: "VALORANT",
    categorySlug: "valorant",
    title: "Lộ trình VALORANT Champions Tour 2027: Cập nhật thể thức Masters & Champions",
    summary: "Riot Games công bố thể thức thi đấu mới với hệ thống điểm Championship Points cải tiến và các giải Masters quốc tế.",
    content: "Mùa giải VCT 2027 sẽ mang đến sự đột phá về cơ chế tranh vé với hệ thống điểm Championship Points hoàn toàn mới. Các đội tuyển thuộc 4 giải đấu quốc tế sẽ phải nỗ lực xuyên suốt cả năm để tích lũy điểm số, tránh việc bị loại sớm. Hai giải đấu Masters quốc tế sẽ là thước đo phong độ trước khi bước vào đấu trường đỉnh cao VALORANT Champions.",
    date: "30/10/2026",
    author: "Tactical Reporter",
    image: "/games/valorant.png",
  },
  {
    id: 4,
    category: "LIÊN QUÂN MOBILE",
    categorySlug: "aov",
    title: "Đấu Trường Danh Vọng Mùa Xuân 2027 công bố lịch thi đấu chính thức",
    summary: "8 đội tuyển hàng đầu Việt Nam sẽ chính thức tranh tài với thể thức vòng bảng Bo5 và Playoffs Bo7 nghẹt thở.",
    content: "ĐTDV Mùa Xuân 2027 hứa hẹn sẽ là mùa giải hấp dẫn nhất lịch sử với sự trở lại của các huyền thoại cùng làn sóng tài năng trẻ triển vọng. Tất cả các trận đấu sẽ được trực tiếp với công nghệ hình ảnh 4K HDR và sự tham gia bình luận của dàn Caster được yêu thích nhất. Đội vô địch sẽ đại diện Việt Nam tham dự giải đấu quốc tế APL danh giá.",
    date: "29/10/2026",
    author: "Garena Arena",
    image: "/games/arena-of-valor.png",
  },
];

type GameMeta = {
  title: string;
  subtitle: string;
  tagline: string;
  coverImage: string;
  badge: string;
  publisherName: string;
};

const GAME_METAS: Record<string, GameMeta> = {
  "teamfight-tactics": {
    title: "ĐẤU TRƯỜNG CHÂN LÝ",
    subtitle: "TEAMFIGHT TACTICS",
    tagline: "Chiến đấu để vươn lên dẫn đầu trong khu rừng tràn ngập ma thuật hoang dã trong ĐTCL Mùa 18. Dự đoán kết quả và chinh phục bảng xếp hạng.",
    coverImage: "/games/teamfight-tactics.png",
    badge: "TFT",
    publisherName: "Riot Games",
  },
  "league-of-legends": {
    title: "LIÊN MINH HUYỀN THOẠI",
    subtitle: "LEAGUE OF LEGENDS",
    tagline: "Những cuộc đối đầu nảy lửa trong đấu trường 5v5 đỉnh cao. Tham gia các giải đấu chuyên nghiệp và ghi dấu ấn lịch sử.",
    coverImage: "/games/league-of-legends.png",
    badge: "LoL",
    publisherName: "Riot Games",
  },
  "valorant": {
    title: "VALORANT",
    subtitle: "BẮN SÚNG CHIẾN THUẬT 5V5",
    tagline: "Lấn át đối thủ trong trò chơi bắn súng chiến thuật 5v5 này. Viết lại luật chơi trên chiến trường cùng các Đặc Vụ Đối Đầu.",
    coverImage: "/games/valorant.png",
    badge: "VAL",
    publisherName: "Riot Games",
  },
  "arena-of-valor": {
    title: "LIÊN QUÂN MOBILE",
    subtitle: "ARENA OF VALOR",
    tagline: "Thao tác tay đỉnh cao, so tài 5v5 đỉnh cao di động. Khám phá các giải đấu thể thao điện tử quy mô hàng đầu khu vực.",
    coverImage: "/games/arena-of-valor.png",
    badge: "AOV",
    publisherName: "Garena",
  },
  "lien-quan-mobile": {
    title: "LIÊN QUÂN MOBILE",
    subtitle: "ARENA OF VALOR",
    tagline: "Thao tác tay đỉnh cao, so tài 5v5 đỉnh cao di động. Khám phá các giải đấu thể thao điện tử quy mô hàng đầu khu vực.",
    coverImage: "/games/arena-of-valor.png",
    badge: "AOV",
    publisherName: "Garena",
  },
  "lien-quan": {
    title: "LIÊN QUÂN MOBILE",
    subtitle: "ARENA OF VALOR",
    tagline: "Thao tác tay đỉnh cao, so tài 5v5 đỉnh cao di động. Khám phá các giải đấu thể thao điện tử quy mô hàng đầu khu vực.",
    coverImage: "/games/arena-of-valor.png",
    badge: "AOV",
    publisherName: "Garena",
  },
  "free-fire": {
    title: "FREE FIRE MAX",
    subtitle: "BATTLE ROYALE ĐỈNH CAO",
    tagline: "Đấu trường sinh tồn tốc độ cao. Sẵn sàng so tài và giành vị trí Top 1 danh giá cùng các chiến đội hàng đầu thế giới.",
    coverImage: "/games/free-fire.png?v=3",
    badge: "FF",
    publisherName: "Garena",
  },
};

function getGameMeta(game: Game, publisherList: Publisher[]): GameMeta {
  if (GAME_METAS[game.slug]) return GAME_METAS[game.slug];
  // check by name
  for (const [key, meta] of Object.entries(GAME_METAS)) {
    if (game.slug.includes(key) || game.name.toLowerCase().includes(meta.title.toLowerCase()) || game.name.toLowerCase().includes(meta.subtitle.toLowerCase())) {
      return meta;
    }
  }
  const pub = publisherList.find((p) => p.publisher_id === game.publisher_id);
  return {
    title: game.name.toUpperCase(),
    subtitle: game.name,
    tagline: `Khám phá đấu trường giải đấu chuyên nghiệp và bảng xếp hạng chính thức cho ${game.name}.`,
    coverImage: "/games/teamfight-tactics.png",
    badge: getGameBadge(game.name),
    publisherName: pub?.name ?? "Esports",
  };
}

export default function App() {
  const [lang, setLang] = useState<LangCode>(() => {
    const saved = localStorage.getItem("app_lang");
    if (saved && (saved === "vi" || saved === "en" || saved === "ko" || saved === "ja" || saved === "zh")) {
      return saved as LangCode;
    }
    return "vi";
  });
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const t = TRANSLATIONS[lang] || TRANSLATIONS.vi;
  const currentLang = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const newsArticles = getLocalizedNews(lang);


  const handleSelectLang = (code: LangCode) => {
    setLang(code);
    localStorage.setItem("app_lang", code);
    setLangDropdownOpen(false);
  };

  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? "");
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<"home" | "play" | "team" | "areas" | "news">("home");
  const [selectedNewsArticle, setSelectedNewsArticle] = useState<NewsArticle | null>(null);
  const [showGamesBar, setShowGamesBar] = useState(false);
  const [selectedPublisherId, setSelectedPublisherId] = useState<number | null>(null);
  const [publisherMenuOpen, setPublisherMenuOpen] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [hoveredGameSlug, setHoveredGameSlug] = useState<string>("teamfight-tactics");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [authCheckAttempt, setAuthCheckAttempt] = useState(0);
  const [games, setGames] = useState<Game[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);

  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<TeamDetail | null>(null);
  const [teamCapabilities, setTeamCapabilities] = useState<TeamCapabilities | null>(null);
  const [teamCapabilityError, setTeamCapabilityError] = useState("");
  const [isEditingTeam, setIsEditingTeam] = useState(false);
  const [editTeamName, setEditTeamName] = useState("");
  const [editTeamTag, setEditTeamTag] = useState("");
  const [editTeamGameId, setEditTeamGameId] = useState("");
  const [editTeamOrgId, setEditTeamOrgId] = useState("");
  const [editTeamLogoUrl, setEditTeamLogoUrl] = useState("");
  const [teamEditLoading, setTeamEditLoading] = useState(false);
  const [teamEditError, setTeamEditError] = useState("");
  const [teamEditNotice, setTeamEditNotice] = useState("");

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(false);
  const [organizationsError, setOrganizationsError] = useState("");
  const [selectedOrg, setSelectedOrg] = useState<OrganizationDetail | null>(null);
  const [orgCapabilities, setOrgCapabilities] = useState<OrganizationCapabilities | null>(null);
  const [orgDetailLoading, setOrgDetailLoading] = useState(false);
  const [orgDetailError, setOrgDetailError] = useState("");
  const [newOrgName, setNewOrgName] = useState("");
  const [orgCreateLoading, setOrgCreateLoading] = useState(false);
  const [orgCreateError, setOrgCreateError] = useState("");
  const [orgNotice, setOrgNotice] = useState("");
  const [isEditingOrg, setIsEditingOrg] = useState(false);
  const [editOrgName, setEditOrgName] = useState("");
  const [orgUpdateLoading, setOrgUpdateLoading] = useState(false);
  const [orgUpdateError, setOrgUpdateError] = useState("");

  const [tournamentDeleteLoading, setTournamentDeleteLoading] = useState(false);
  const [tournamentDeleteError, setTournamentDeleteError] = useState("");
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [pendingChatScroll, setPendingChatScroll] = useState<{
    target: ChatOpenTarget;
    viewVersion: number;
    sessionVersion: number;
  } | null>(null);
  const tournamentDetailRef = useRef<HTMLDivElement>(null);
  const tournamentBracketRef = useRef<HTMLDivElement>(null);
  const [tournamentCapabilities, setTournamentCapabilities] = useState<TournamentCapabilities | null>(null);
  const [tournamentLoading, setTournamentLoading] = useState(false);
  const [capabilityError, setCapabilityError] = useState("");
  const [approvedTeams, setApprovedTeams] = useState<ApprovedTeam[]>([]);
  const [managedTeamsForTournament, setManagedTeamsForTournament] = useState<Team[]>([]);
  const [registrations, setRegistrations] = useState<TournamentRegistrationItem[]>([]);
  const [allTournamentRegistrations, setAllTournamentRegistrations] = useState<TournamentRegistrationItem[]>([]);
  const [registrationLoading, setRegistrationLoading] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const [registrationNotice, setRegistrationNotice] = useState("");
  const [registrationStatusFilter, setRegistrationStatusFilter] = useState<string>("");
  const [tournamentError, setTournamentError] = useState("");
  const [tournamentTotal, setTournamentTotal] = useState(0);
  const [tournamentPage, setTournamentPage] = useState(0);
  const [tournamentGameFilter, setTournamentGameFilter] = useState("");
  const [tournamentStatusFilter, setTournamentStatusFilter] = useState("");
  const [tournamentAreaFilter, setTournamentAreaFilter] = useState("");
  const [createTournamentGameId, setCreateTournamentGameId] = useState("");

  const activeFilterGame = tournamentGameFilter
    ? games.find((g) => String(g.game_id) === tournamentGameFilter)
    : selectedGameId !== null
      ? games.find((g) => g.game_id === selectedGameId)
      : null;

  const tournamentAvailableAreas = useMemo(() => {
    const slug = getGameCanonicalSlug(activeFilterGame ?? null);
    if (!slug || !GAME_CIRCUITS_MAP[slug]) {
      return areas.map((a) => ({
        area_id: a.area_id,
        code: a.code,
        name: a.name,
        country: a.country ?? a.name,
        flag: a.flag ?? "🌐",
      }));
    }

    const circuits = GAME_CIRCUITS_MAP[slug];
    return circuits
      .map((circuit) => {
        const matched = areas.find((a) => circuit.dbCodes.includes(a.code));
        if (!matched) return null;
        return {
          area_id: matched.area_id,
          code: circuit.code,
          name: matched.name || circuit.name,
          country: circuit.country,
          flag: circuit.flag,
        };
      })
      .filter((item): item is CircuitItem => item !== null);
  }, [areas, activeFilterGame]);

  const createFormActiveGame = games.find((g) => String(g.game_id) === createTournamentGameId);
  const createFormAreas = useMemo(() => {
    const slug = getGameCanonicalSlug(createFormActiveGame ?? null);
    if (!slug || !GAME_CIRCUITS_MAP[slug]) {
      return areas.map((a) => ({
        area_id: a.area_id,
        code: a.code,
        name: a.name,
        country: a.country ?? a.name,
        flag: a.flag ?? "🌐",
      }));
    }

    const circuits = GAME_CIRCUITS_MAP[slug];
    return circuits
      .map((circuit) => {
        const matched = areas.find((a) => circuit.dbCodes.includes(a.code));
        if (!matched) return null;
        return {
          area_id: matched.area_id,
          code: circuit.code,
          name: matched.name || circuit.name,
          country: circuit.country,
          flag: circuit.flag,
        };
      })
      .filter((item): item is CircuitItem => item !== null);
  }, [areas, createFormActiveGame]);
  const [globalCapabilities, setGlobalCapabilities] = useState<GlobalCapabilities | null>(null);
  const [globalCapabilityError, setGlobalCapabilityError] = useState("");
  const [adminCapabilities, setAdminCapabilities] = useState<AdminCapabilities | null>(null);
  const [adminRefreshSignal, setAdminRefreshSignal] = useState(0);
  const [memberLoading, setMemberLoading] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogReloadError, setCatalogReloadError] = useState("");
  const [selectedRosterTeam, setSelectedRosterTeam] = useState<{ team_id: number; name: string; tag?: string } | null>(null);
  const [rosterLock, setRosterLock] = useState<RosterLockRead | null>(null);
  const [rosterData, setRosterData] = useState<RosterRead | null>(null);
  const [rosterCapabilities, setRosterCapabilities] = useState<RosterCapabilities | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [rosterNotice, setRosterNotice] = useState("");
  const [rosterSaving, setRosterSaving] = useState(false);
  const [teamEligibleMembers, setTeamEligibleMembers] = useState<TeamMember[]>([]);
  const [rosterDraftMembers, setRosterDraftMembers] = useState<RosterDraftItem[]>([]);
  const [lockLoading, setLockLoading] = useState(false);
  const [lockError, setLockError] = useState("");
  const [lockNotice, setLockNotice] = useState("");
  const [approvedRosterStatuses, setApprovedRosterStatuses] = useState<Record<number, { loaded: boolean; hasPlayer: boolean }>>({});
  const [rosterStatusWarning, setRosterStatusWarning] = useState("");

  const [stages, setStages] = useState<Stage[]>([]);
  const [stagesLoading, setStagesLoading] = useState(false);
  const [stagesError, setStagesError] = useState("");
  const [stagesNotice, setStagesNotice] = useState("");
  const [stageActionLoading, setStageActionLoading] = useState(false);
  const [isCreatingStage, setIsCreatingStage] = useState(false);
  const [newStageName, setNewStageName] = useState("");
  const [newStageOrder, setNewStageOrder] = useState("");
  const [stageFormError, setStageFormError] = useState("");
  const [editingStageId, setEditingStageId] = useState<number | null>(null);
  const [editingStageName, setEditingStageName] = useState("");
  const [editingStageOrder, setEditingStageOrder] = useState("");

  const [approvedTeamsTotal, setApprovedTeamsTotal] = useState(0);
  const [approvedTeamsPage, setApprovedTeamsPage] = useState(0);
  const [allApprovedTeams, setAllApprovedTeams] = useState<ApprovedTeam[]>([]);
  const [allApprovedTeamsLoading, setAllApprovedTeamsLoading] = useState(false);
  const [allApprovedTeamsError, setAllApprovedTeamsError] = useState("");

  const [selectedBracketStageId, setSelectedBracketStageId] = useState("");
  const [bracketTeamOrder, setBracketTeamOrder] = useState<ApprovedTeam[]>([]);
  const [stageMatchCounts, setStageMatchCounts] = useState<Record<number, number>>({});
  const [bracketPreview, setBracketPreview] = useState<BracketPreviewRead | null>(null);
  const [bracketPreviewExpiresAt, setBracketPreviewExpiresAt] = useState<number | null>(null);
  const [bracketPreviewLoading, setBracketPreviewLoading] = useState(false);
  const [bracketCreateLoading, setBracketCreateLoading] = useState(false);
  const [bracketError, setBracketError] = useState("");
  const [bracketNotice, setBracketNotice] = useState("");
  const [createdBracket, setCreatedBracket] = useState<BracketRead | null>(null);
  const [bracketData, setBracketData] = useState<BracketRead | null>(null);
  const [bracketViewLoading, setBracketViewLoading] = useState(false);
  const [bracketViewError, setBracketViewError] = useState("");
  const [bracketStandings, setBracketStandings] = useState<BracketStandingsRead | null>(null);
  const [bracketStandingsLoading, setBracketStandingsLoading] = useState(false);
  const [bracketStandingsError, setBracketStandingsError] = useState("");
  const [editingSource, setEditingSource] = useState<"bracket" | "list" | null>(null);
  const [scoringSource, setScoringSource] = useState<"bracket" | "list" | null>(null);

  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [matchesTotal, setMatchesTotal] = useState(0);
  const [matchesPage, setMatchesPage] = useState(0);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState("");
  const [matchesNotice, setMatchesNotice] = useState("");
  const [matchStageFilter, setMatchStageFilter] = useState("");
  const [matchTeamFilter, setMatchTeamFilter] = useState("");
  const [matchStatusFilter, setMatchStatusFilter] = useState("");
  const [matchCapabilitiesMap, setMatchCapabilitiesMap] = useState<Record<number, MatchCapabilities>>({});
  const [matchActionLoading, setMatchActionLoading] = useState(false);
  const [isCreatingMatch, setIsCreatingMatch] = useState(false);
  const [newMatchStageId, setNewMatchStageId] = useState("");
  const [newMatchRoundNo, setNewMatchRoundNo] = useState("");
  const [newMatchTeam1Id, setNewMatchTeam1Id] = useState("");
  const [newMatchTeam2Id, setNewMatchTeam2Id] = useState("");
  const [newMatchScheduledAt, setNewMatchScheduledAt] = useState("");
  const [matchFormError, setMatchFormError] = useState("");
  const [editingMatchId, setEditingMatchId] = useState<number | null>(null);
  const [editingMatchEditableFields, setEditingMatchEditableFields] = useState<string[]>([]);
  const [editMatchStageId, setEditMatchStageId] = useState("");
  const [editMatchRoundNo, setEditMatchRoundNo] = useState("");
  const [editMatchTeam1Id, setEditMatchTeam1Id] = useState("");
  const [editMatchTeam2Id, setEditMatchTeam2Id] = useState("");
  const [editMatchScheduledAt, setEditMatchScheduledAt] = useState("");
  const [editMatchFormError, setEditMatchFormError] = useState("");
  const [scoringMatchId, setScoringMatchId] = useState<number | null>(null);
  const [scoreTeam1Input, setScoreTeam1Input] = useState("");
  const [scoreTeam2Input, setScoreTeam2Input] = useState("");
  const [resultFormError, setResultFormError] = useState("");

  const [registrationTotal, setRegistrationTotal] = useState(0);
  const [registrationPage, setRegistrationPage] = useState(0);

  const [referees, setReferees] = useState<RefereeAssignment[]>([]);
  const [refereesTotal, setRefereesTotal] = useState(0);
  const [refereesPage, setRefereesPage] = useState(0);
  const [refereesIncludeRevoked, setRefereesIncludeRevoked] = useState(false);
  const [refereesLoading, setRefereesLoading] = useState(false);
  const [refereesLoaded, setRefereesLoaded] = useState(false);
  const [refereesError, setRefereesError] = useState("");
  const [refereesNotice, setRefereesNotice] = useState("");
  const [refereeSearchQuery, setRefereeSearchQuery] = useState("");
  const [refereeCandidates, setRefereeCandidates] = useState<RefereeCandidate[]>([]);
  const [refereeSearchLoading, setRefereeSearchLoading] = useState(false);
  const [refereeSearchError, setRefereeSearchError] = useState("");
  const [refereeSearchSubmitted, setRefereeSearchSubmitted] = useState(false);
  const [selectedRefereeCandidate, setSelectedRefereeCandidate] = useState<RefereeCandidate | null>(null);
  const [refereeUserIdInput, setRefereeUserIdInput] = useState("");
  const [refereeGrantLoading, setRefereeGrantLoading] = useState(false);
  const [refereeFormError, setRefereeFormError] = useState("");
  const [refereeRevokingId, setRefereeRevokingId] = useState<number | null>(null);

  const sessionVersion = useRef(0);
  const tournamentViewVersion = useRef(0);
  const rosterTeamVersion = useRef(0);
  const activeRosterTeamIdRef = useRef<number | null>(null);
  const matchesListVersion = useRef(0);
  const matchesRef = useRef<MatchItem[]>([]);
  matchesRef.current = matches;
  const bracketRequestVersion = useRef(0);
  const bracketViewVersion = useRef(0);
  const bracketStandingsVersion = useRef(0);
  const bracketDataRef = useRef<BracketRead | null>(null);
  bracketDataRef.current = bracketData;
  const userSelectedBracketStageRef = useRef(false);
  const refereesListVersion = useRef(0);
  const refereeSearchVersion = useRef(0);
  const refereeGrantVersion = useRef(0);
  const refereeRevokeVersion = useRef(0);
  const refereeGrantInFlightRef = useRef(false);
  const refereeRevokeInFlightRef = useRef<number | null>(null);
  const teamViewVersion = useRef(0);
  const teamUpdateVersion = useRef(0);
  const teamUpdateInFlightRef = useRef(false);
  const organizationsVersion = useRef(0);
  const orgViewVersion = useRef(0);
  const orgCreateVersion = useRef(0);
  const orgUpdateVersion = useRef(0);
  const orgCreateInFlightRef = useRef(false);
  const orgUpdateInFlightRef = useRef(false);
  const tournamentDeleteVersion = useRef(0);
  const tournamentDeleteInFlightRef = useRef(false);

  const resetTeamEditState = () => {
    teamUpdateVersion.current += 1;
    teamUpdateInFlightRef.current = false;
    setIsEditingTeam(false);
    setEditTeamName("");
    setEditTeamTag("");
    setEditTeamGameId("");
    setEditTeamOrgId("");
    setEditTeamLogoUrl("");
    setTeamEditLoading(false);
    setTeamEditError("");
    setTeamEditNotice("");
  };

  const resetOrgAuthState = () => {
    orgCreateVersion.current += 1;
    orgUpdateVersion.current += 1;
    orgCreateInFlightRef.current = false;
    orgUpdateInFlightRef.current = false;
    setOrgCapabilities(null);
    setOrgCreateLoading(false);
    setOrgCreateError("");
    setOrgNotice("");
    setIsEditingOrg(false);
    setEditOrgName("");
    setOrgUpdateLoading(false);
    setOrgUpdateError("");
  };

  const resetRefereesState = () => {
    refereesListVersion.current += 1;
    refereeSearchVersion.current += 1;
    refereeGrantVersion.current += 1;
    refereeRevokeVersion.current += 1;
    refereeGrantInFlightRef.current = false;
    refereeRevokeInFlightRef.current = null;
    setReferees([]);
    setRefereesTotal(0);
    setRefereesPage(0);
    setRefereesIncludeRevoked(false);
    setRefereesLoading(false);
    setRefereesLoaded(false);
    setRefereesError("");
    setRefereesNotice("");
    setRefereeSearchQuery("");
    setRefereeCandidates([]);
    setRefereeSearchLoading(false);
    setRefereeSearchError("");
    setRefereeSearchSubmitted(false);
    setSelectedRefereeCandidate(null);
    setRefereeUserIdInput("");
    setRefereeGrantLoading(false);
    setRefereeFormError("");
    setRefereeRevokingId(null);
  };

  const resetBracketAuthState = () => {
    bracketRequestVersion.current += 1;
    setBracketPreview(null);
    setBracketPreviewExpiresAt(null);
    setBracketPreviewLoading(false);
    setBracketCreateLoading(false);
    setBracketError("");
    setBracketNotice("");
  };

  const resetBracketState = () => {
    resetBracketAuthState();
    bracketViewVersion.current += 1;
    bracketStandingsVersion.current += 1;
    userSelectedBracketStageRef.current = false;
    setSelectedBracketStageId("");
    setBracketTeamOrder([]);
    setStageMatchCounts({});
    setAllApprovedTeamsLoading(false);
    setAllApprovedTeamsError("");
    setCreatedBracket(null);
    setBracketData(null);
    setBracketViewLoading(false);
    setBracketViewError("");
    setBracketStandings(null);
    setBracketStandingsLoading(false);
    setBracketStandingsError("");
  };

  const resetMatchesAuthState = () => {
    setMatchesNotice("");
    setMatchCapabilitiesMap({});
    setMatchActionLoading(false);
    setIsCreatingMatch(false);
    setNewMatchStageId("");
    setNewMatchRoundNo("");
    setNewMatchTeam1Id("");
    setNewMatchTeam2Id("");
    setNewMatchScheduledAt("");
    setMatchFormError("");
    setEditingMatchId(null);
    setEditingSource(null);
    setEditingMatchEditableFields([]);
    setEditMatchStageId("");
    setEditMatchRoundNo("");
    setEditMatchTeam1Id("");
    setEditMatchTeam2Id("");
    setEditMatchScheduledAt("");
    setEditMatchFormError("");
    setScoringMatchId(null);
    setScoringSource(null);
    setScoreTeam1Input("");
    setScoreTeam2Input("");
    setResultFormError("");
  };

  const resetMatchesState = () => {
    matchesListVersion.current += 1;
    setMatches([]);
    setMatchesTotal(0);
    setMatchesPage(0);
    setMatchesLoading(false);
    setMatchesError("");
    setMatchStageFilter("");
    setMatchTeamFilter("");
    setMatchStatusFilter("");
    resetMatchesAuthState();
  };

  const resetStagesAuthState = () => {
    setStagesNotice("");
    setStageActionLoading(false);
    setIsCreatingStage(false);
    setNewStageName("");
    setNewStageOrder("");
    setStageFormError("");
    setEditingStageId(null);
    setEditingStageName("");
    setEditingStageOrder("");
  };

  const resetStagesState = () => {
    setStages([]);
    setStagesLoading(false);
    setStagesError("");
    resetStagesAuthState();
  };

  const resetRosterState = () => {
    activeRosterTeamIdRef.current = null;
    rosterTeamVersion.current += 1;
    setSelectedRosterTeam(null);
    setRosterData(null);
    setRosterCapabilities(null);
    setRosterLoading(false);
    setRosterSaving(false);
    setLockLoading(false);
    setRosterError("");
    setRosterNotice("");
    setTeamEligibleMembers([]);
    setRosterDraftMembers([]);
    setRosterStatusWarning("");
  };

  const handleAuthExpired = (customMessage?: string) => {
    sessionVersion.current += 1;
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setTeamCapabilities(null);
    setTeamCapabilityError("");
    setGlobalCapabilities(null);
    setGlobalCapabilityError("");
    setAdminCapabilities(null);
    setTournamentCapabilities(null);
    setCapabilityError("");
    setRegistrations([]);
    setAllTournamentRegistrations([]);
    setRegistrationTotal(0);
    setRegistrationPage(0);
    setManagedTeamsForTournament([]);
    setRegistrationError("");
    setRegistrationNotice("");
    resetRosterState();
    resetStagesAuthState();
    resetMatchesAuthState();
    resetBracketAuthState();
    resetRefereesState();
    resetTeamEditState();
    resetOrgAuthState();
    tournamentDeleteVersion.current += 1;
    tournamentDeleteInFlightRef.current = false;
    setTournamentDeleteLoading(false);
    setTournamentDeleteError("");
    setLockError("");
    setLockNotice("");
    setApprovedRosterStatuses({});
    setError(customMessage || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  };

  const handleSelectPublisher = (pubId: number | null) => {
    setSelectedPublisherId(pubId);
    if (selectedGameId !== null && pubId !== null) {
      const currentGame = games.find((g) => g.game_id === selectedGameId);
      if (currentGame && !gameMatchesPublisher(currentGame, pubId, publishers)) {
        setSelectedGameId(null);
        setTournamentGameFilter("");
        setTournamentPage(0);
      }
    }
    const matching = games.filter(
      (g) => gameMatchesPublisher(g, pubId, publishers)
    );
    if (matching.length > 0 && !matching.some((g) => g.slug === hoveredGameSlug)) {
      setHoveredGameSlug(matching[0].slug);
    }
  };

  const displayedGames = games.filter(
    (g) => gameMatchesPublisher(g, selectedPublisherId, publishers)
  );
  const activePreviewGame = displayedGames.find((g) => g.slug === hoveredGameSlug) ?? displayedGames[0];
  const activePreviewMeta = activePreviewGame
    ? getGameMeta(activePreviewGame, publishers)
    : {
        title: "NEXUS ARENA",
        subtitle: "ĐẤU TRƯỜNG ESPORTS",
        tagline: "Chọn tựa game để khám phá các giải đấu và bảng đấu tương ứng.",
        coverImage: "/games/league-of-legends.png",
        badge: "NEXUS",
        publisherName: "ESPORTS",
      };

  const loadTeams = async () => {
    try {
      const [loadedGames, loadedTeams] = await Promise.all([
        request<Game[]>("/catalog/games"),
        request<Team[]>("/teams"),
      ]);
      setGames(loadedGames || []);
      setTeams(loadedTeams || []);
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  const loadCatalog = async () => {
    setCatalogLoading(true);
    setCatalogReloadError("");
    try {
      const [loadedPublishers, loadedGames, loadedAreas] = await Promise.all([
        request<Publisher[]>("/catalog/publishers"),
        request<Game[]>("/catalog/games"),
        request<Area[]>("/catalog/areas"),
      ]);
      setPublishers(loadedPublishers || []);
      setGames(loadedGames || []);

      const enrichedAreas: Area[] = (loadedAreas || []).map((la) => {
        const meta = AREA_METAS[la.code] || AREA_METAS[la.code.toUpperCase()];
        return {
          ...la,
          country: la.country || meta?.country || la.name,
          flag: la.flag || meta?.flag || "🌐",
          gameSlug: la.gameSlug || meta?.gameSlug || "all",
        };
      });
      setAreas(enrichedAreas);
    } catch (reason) {
      setCatalogReloadError((reason as Error).message);
      throw reason;
    } finally {
      setCatalogLoading(false);
    }
  };

  const loadTournaments = async (page = tournamentPage, gameId = tournamentGameFilter, status = tournamentStatusFilter, areaId = tournamentAreaFilter) => {
    if (gameId === "0") {
      setTournaments([]);
      setTournamentTotal(0);
      setTournamentLoading(false);
      setTournamentError("");
      return;
    }
    setTournamentLoading(true);
    setTournamentError("");
    try {
      const params = new URLSearchParams({ offset: String(page * 6), limit: "6" });
      if (gameId) params.set("game_id", gameId);
      if (status) params.set("status", status);
      if (areaId) params.set("area_id", areaId);
      const response = await fetch(`${API}/tournaments?${params}`);
      if (!response.ok) throw new RequestError("Không thể tải danh sách giải đấu", response.status);
      const totalHeader = response.headers.get("x-total-count");
      const parsedTotal = totalHeader !== null ? parseInt(totalHeader, 10) : NaN;
      const allTournaments = (await response.json()) as Tournament[];
      setTournaments(allTournaments);
      setTournamentTotal(!isNaN(parsedTotal) ? parsedTotal : allTournaments.length);
    } catch (reason) {
      setTournamentError((reason as Error).message);
    } finally {
      setTournamentLoading(false);
    }
  };

  const loadOrganizations = async () => {
    const reqV = ++organizationsVersion.current;
    setOrganizationsLoading(true);
    setOrganizationsError("");
    try {
      const list = await request<Organization[]>("/organizations");
      if (organizationsVersion.current !== reqV) return;
      setOrganizations(list || []);
    } catch (reason) {
      if (organizationsVersion.current !== reqV) return;
      setOrganizationsError((reason as Error).message || "Không thể tải danh sách tổ chức.");
    } finally {
      if (organizationsVersion.current === reqV) {
        setOrganizationsLoading(false);
      }
    }
  };

  useEffect(() => {
    loadTeams();
    void loadOrganizations();
    loadCatalog().catch((reason) => {
      setError(`Không thể tải catalog: ${(reason as Error).message}`);
    });
  }, []);

  useEffect(() => {
    void loadTournaments();
  }, [tournamentPage, tournamentGameFilter, tournamentStatusFilter, tournamentAreaFilter]);

  useEffect(() => {
    if (!tournamentAreaFilter || !activeFilterGame) return;
    const isValid = tournamentAvailableAreas.some(
      (a) => String(a.area_id) === tournamentAreaFilter || a.code === tournamentAreaFilter
    );
    if (!isValid) {
      setTournamentAreaFilter("");
      setTournamentPage(0);
    }
  }, [activeFilterGame, tournamentAreaFilter, tournamentAvailableAreas]);

  useEffect(() => {
    if (!token) return;
    const version = sessionVersion.current;
    const controller = new AbortController();
    let active = true;

    request<User>("/auth/me", { signal: controller.signal }, token)
      .then((currentUser) => {
        if (active && sessionVersion.current === version) setUser(currentUser);
      })
      .catch((reason: unknown) => {
        if (!active || controller.signal.aborted) return;
        if (reason instanceof RequestError && (reason.status === 401 || reason.status === 403)) {
          handleAuthExpired();
          return;
        }
        setError("Không thể kiểm tra phiên đăng nhập. Hãy thử lại.");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, authCheckAttempt]);

  useEffect(() => {
    const handleHash = () => {
      const hash = (window.location.hash || "").toLowerCase();
      if (hash === "#login") {
        setError("");
        setNotice("");
        setAuthMode("login");
        setIsAuthModalOpen(true);
      } else if (hash === "#tournaments") {
        setActiveNav("play");
      } else if (hash === "#teams") {
        setActiveNav("team");
      } else if (hash === "#areas") {
        setActiveNav("play");
        const el = document.getElementById("tournaments");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      } else if (hash === "#news") {
        setActiveNav("news");
      } else if (hash === "#home" || hash === "#top" || hash === "") {
        setActiveNav("home");
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsAuthModalOpen(false);
        setUserMenuOpen(false);
        setShowGamesBar(false);
        setPublisherMenuOpen(false);
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("hashchange", handleHash);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  
  const loadGlobalCapabilities = async () => {
    if (!token) {
      setGlobalCapabilities(null);
      setGlobalCapabilityError("");
      return;
    }
    try {
      setGlobalCapabilityError("");
      const caps = await request<GlobalCapabilities>("/auth/capabilities", {}, token);
      setGlobalCapabilities(caps);
    } catch (reason) {
      setGlobalCapabilities(null);
      setGlobalCapabilityError((reason as Error).message || "Không thể tải quyền tài khoản.");
    }
  };

  const loadAdminCapabilities = async (authToken = token) => {
    const sessionV = sessionVersion.current;
    if (!authToken) {
      setAdminCapabilities(null);
      return;
    }
    try {
      const caps = await request<AdminCapabilities>("/admin/capabilities", {}, authToken);
      if (sessionVersion.current !== sessionV) return;
      setAdminCapabilities(caps);
    } catch (reason) {
      if (sessionVersion.current !== sessionV) return;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setAdminCapabilities(null);
    }
  };

  useEffect(() => {
    void loadGlobalCapabilities();
    void loadAdminCapabilities(token);
  }, [token]);

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    const form = new FormData(event.currentTarget);
    try {
      if (authMode === "register") {
        await request("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            username: form.get("username"),
            email: form.get("email"),
            password: form.get("password"),
            real_name: form.get("real_name") ?? "",
          }),
        });
        setNotice("Đăng ký thành công. Hãy đăng nhập để tiếp tục.");
        setAuthMode("login");
      } else {
        const result = await request<{ access_token: string; user: User }>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
        });
        sessionVersion.current += 1;
        localStorage.setItem(TOKEN_KEY, result.access_token);
        setToken(result.access_token);
        setUser(result.user);
        setNotice("Đăng nhập thành công.");
        setIsAuthModalOpen(false);
      }
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    sessionVersion.current += 1;
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setAuthMode("login");
    setIsAuthModalOpen(true);
    setUserMenuOpen(false);
    setTeamCapabilities(null);
    setTeamCapabilityError("");
    setGlobalCapabilities(null);
    setGlobalCapabilityError("");
    setAdminCapabilities(null);
    setTournamentCapabilities(null);
    setCapabilityError("");
    setRegistrations([]);
    setAllTournamentRegistrations([]);
    setRegistrationTotal(0);
    setRegistrationPage(0);
    setManagedTeamsForTournament([]);
    setRegistrationError("");
    setRegistrationNotice("");
    resetRosterState();
    resetStagesAuthState();
    resetMatchesAuthState();
    resetBracketAuthState();
    resetRefereesState();
    resetTeamEditState();
    resetOrgAuthState();
    tournamentDeleteVersion.current += 1;
    tournamentDeleteInFlightRef.current = false;
    setTournamentDeleteLoading(false);
    setTournamentDeleteError("");
    setLockError("");
    setLockNotice("");
    setApprovedRosterStatuses({});
    setNotice("Bạn đã đăng xuất.");
  };

  const createTeam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setError("");
    setNotice("");
    setLoading(true);
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    try {
      await request<Team>("/teams", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          tag: form.get("tag"),
          game_id: Number(form.get("game_id")),
        }),
      }, token);
      formElement.reset();
      await loadTeams();
      setNotice("Tạo đội thành công. Bạn đã trở thành MANAGER của đội.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadTeamCapabilities = async (
    teamId: number,
    authToken = token,
    expectedTeamVersion?: number,
    expectedSessionVersion?: number
  ): Promise<TeamCapabilities | null> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken) {
      if (expectedTeamVersion !== undefined && teamViewVersion.current !== expectedTeamVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setTeamCapabilities(null);
      setTeamCapabilityError("");
      return null;
    }
    try {
      setTeamCapabilityError("");
      const capabilities = await request<TeamCapabilities>(`/teams/${teamId}/capabilities`, {}, authToken);
      if (expectedTeamVersion !== undefined && teamViewVersion.current !== expectedTeamVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setTeamCapabilities(capabilities);
      return capabilities;
    } catch (reason) {
      if (expectedTeamVersion !== undefined && teamViewVersion.current !== expectedTeamVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return null;
      }
      setTeamCapabilities(null);
      setTeamCapabilityError((reason as Error).message || "Không thể tải quyền quản lý đội tuyển.");
      return null;
    }
  };

  const viewTeam = async (teamId: number) => {
    const teamV = ++teamViewVersion.current;
    const sessionV = sessionVersion.current;
    setError("");
    setNotice("");
    setTeamCapabilityError("");
    setTeamCapabilities(null);
    resetTeamEditState();
    try {
      const team = await request<TeamDetail>(`/teams/${teamId}`);
      if (teamViewVersion.current !== teamV || sessionVersion.current !== sessionV) return;
      setSelectedTeam(team);
      await loadTeamCapabilities(teamId, token, teamV, sessionV);
    } catch (reason) {
      if (teamViewVersion.current !== teamV || sessionVersion.current !== sessionV) return;
      setError((reason as Error).message);
    }
  };

  const refreshSelectedTeam = async () => {
    if (!selectedTeam) return;
    const teamV = teamViewVersion.current;
    const sessionV = sessionVersion.current;
    const tid = selectedTeam.team_id;
    try {
      const team = await request<TeamDetail>(`/teams/${tid}`);
      if (teamViewVersion.current !== teamV || sessionVersion.current !== sessionV) return;
      setSelectedTeam(team);
      await loadTeamCapabilities(tid, token, teamV, sessionV);
    } catch (reason) {
      if (teamViewVersion.current !== teamV || sessionVersion.current !== sessionV) return;
      setError((reason as Error).message);
    }
  };

  const openTeamEditForm = () => {
    if (!selectedTeam) return;
    setEditTeamName(selectedTeam.name);
    setEditTeamTag(selectedTeam.tag);
    setEditTeamGameId(String(selectedTeam.game_id));
    setEditTeamOrgId(selectedTeam.organization_id !== null ? String(selectedTeam.organization_id) : "");
    setEditTeamLogoUrl(selectedTeam.logo_url ?? "");
    setTeamEditError("");
    setTeamEditNotice("");
    setIsEditingTeam(true);
  };

  const handleUpdateTeam = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedTeam) return;
    if (teamUpdateInFlightRef.current || teamEditLoading) return;

    const editable = teamCapabilities?.editable_fields ?? [];
    const payload: Record<string, string | number | null> = {};

    if (editable.includes("name")) {
      const trimmedName = editTeamName.trim();
      if (trimmedName.length < 2 || trimmedName.length > 100) {
        setTeamEditError("Tên đội phải từ 2 đến 100 ký tự.");
        return;
      }
      if (trimmedName !== selectedTeam.name) payload.name = trimmedName;
    }

    if (editable.includes("tag")) {
      const trimmedTag = editTeamTag.trim();
      if (!/^[A-Za-z0-9]{2,10}$/.test(trimmedTag)) {
        setTeamEditError("Tag đội chỉ gồm 2–10 ký tự chữ và số.");
        return;
      }
      if (trimmedTag.toUpperCase() !== selectedTeam.tag.toUpperCase()) payload.tag = trimmedTag;
    }

    if (editable.includes("logo_url")) {
      const trimmedLogo = editTeamLogoUrl.trim();
      const nextLogo = trimmedLogo === "" ? null : trimmedLogo;
      if (nextLogo !== null && !/^https?:\/\/\S+$/.test(nextLogo)) {
        setTeamEditError("URL Logo phải bắt đầu bằng http:// hoặc https:// và không chứa khoảng trắng.");
        return;
      }
      if (nextLogo !== (selectedTeam.logo_url ?? null)) payload.logo_url = nextLogo;
    }

    if (editable.includes("game_id")) {
      const nextGameId = Number(editTeamGameId);
      if (!Number.isInteger(nextGameId) || nextGameId <= 0) {
        setTeamEditError("Vui lòng chọn tựa game hợp lệ.");
        return;
      }
      if (nextGameId !== selectedTeam.game_id) payload.game_id = nextGameId;
    }

    if (editable.includes("organization_id")) {
      const nextOrgId = editTeamOrgId.trim() === "" ? null : Number(editTeamOrgId);
      if (nextOrgId !== null && (!Number.isInteger(nextOrgId) || nextOrgId <= 0)) {
        setTeamEditError("Tổ chức không hợp lệ.");
        return;
      }
      if (nextOrgId !== (selectedTeam.organization_id ?? null)) payload.organization_id = nextOrgId;
    }

    if (Object.keys(payload).length === 0) {
      setTeamEditError("Bạn chưa thay đổi thông tin nào của đội.");
      return;
    }

    const teamV = teamViewVersion.current;
    const sessionV = sessionVersion.current;
    const updV = ++teamUpdateVersion.current;
    const startingToken = token;
    const tid = selectedTeam.team_id;

    teamUpdateInFlightRef.current = true;
    setTeamEditLoading(true);
    setTeamEditError("");
    setTeamEditNotice("");
    try {
      const updated = await request<TeamProfile>(
        `/teams/${tid}`,
        { method: "PATCH", body: JSON.stringify(payload) },
        startingToken
      );
      if (
        teamViewVersion.current !== teamV ||
        sessionVersion.current !== sessionV ||
        teamUpdateVersion.current !== updV
      ) {
        return;
      }
      setSelectedTeam((prev) => (prev && prev.team_id === tid ? { ...prev, ...updated } : prev));
      setIsEditingTeam(false);
      setTeamEditError("");
      setTeamEditNotice("Đã cập nhật thông tin đội tuyển thành công.");
      await Promise.all([
        loadTeams(),
        loadTeamCapabilities(tid, startingToken, teamV, sessionV),
      ]);
      if (selectedOrg && (selectedOrg.organization_id === updated.organization_id || selectedOrg.organization_id === selectedTeam.organization_id)) {
        void viewOrganization(selectedOrg.organization_id);
      }
    } catch (reason) {
      if (
        teamViewVersion.current !== teamV ||
        sessionVersion.current !== sessionV ||
        teamUpdateVersion.current !== updV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setTeamEditError((reason as Error).message || "Không thể cập nhật thông tin đội tuyển.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        const [freshCaps, freshTeam] = await Promise.all([
          loadTeamCapabilities(tid, startingToken, teamV, sessionV),
          request<TeamDetail>(`/teams/${tid}`).catch(() => null),
        ]);
        if (
          teamViewVersion.current !== teamV ||
          sessionVersion.current !== sessionV ||
          teamUpdateVersion.current !== updV
        ) {
          return;
        }
        const savedTeam = freshTeam ?? selectedTeam;
        if (freshTeam) {
          setSelectedTeam(freshTeam);
        }
        if (freshCaps) {
          const nextEditable = freshCaps.editable_fields ?? [];
          if (!nextEditable.includes("name")) setEditTeamName(savedTeam.name);
          if (!nextEditable.includes("tag")) setEditTeamTag(savedTeam.tag);
          if (!nextEditable.includes("logo_url")) setEditTeamLogoUrl(savedTeam.logo_url ?? "");
          if (!nextEditable.includes("game_id")) setEditTeamGameId(String(savedTeam.game_id));
          if (!nextEditable.includes("organization_id")) {
            setEditTeamOrgId(savedTeam.organization_id !== null ? String(savedTeam.organization_id) : "");
          }
        }
      }
    } finally {
      if (
        teamViewVersion.current === teamV &&
        sessionVersion.current === sessionV &&
        teamUpdateVersion.current === updV
      ) {
        teamUpdateInFlightRef.current = false;
        setTeamEditLoading(false);
      }
    }
  };

  const loadOrgCapabilities = async (
    orgId: number,
    authToken = token,
    expectedOrgVersion?: number,
    expectedSessionVersion?: number
  ): Promise<OrganizationCapabilities | null> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken) {
      if (expectedOrgVersion !== undefined && orgViewVersion.current !== expectedOrgVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setOrgCapabilities(null);
      return null;
    }
    try {
      const caps = await request<OrganizationCapabilities>(`/organizations/${orgId}/capabilities`, {}, authToken);
      if (expectedOrgVersion !== undefined && orgViewVersion.current !== expectedOrgVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setOrgCapabilities(caps);
      return caps;
    } catch (reason) {
      if (expectedOrgVersion !== undefined && orgViewVersion.current !== expectedOrgVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return null;
      }
      setOrgCapabilities(null);
      return null;
    }
  };

  const viewOrganization = async (orgId: number) => {
    const orgV = ++orgViewVersion.current;
    const sessionV = sessionVersion.current;
    setOrgDetailLoading(true);
    setOrgDetailError("");
    setOrgUpdateError("");
    setOrgNotice("");
    setIsEditingOrg(false);
    try {
      const detail = await request<OrganizationDetail>(`/organizations/${orgId}`);
      if (orgViewVersion.current !== orgV || sessionVersion.current !== sessionV) return;
      setSelectedOrg(detail);
      setEditOrgName(detail.name);
      await loadOrgCapabilities(orgId, token, orgV, sessionV);
    } catch (reason) {
      if (orgViewVersion.current !== orgV || sessionVersion.current !== sessionV) return;
      setOrgDetailError((reason as Error).message || "Không thể tải chi tiết tổ chức.");
    } finally {
      if (orgViewVersion.current === orgV && sessionVersion.current === sessionV) {
        setOrgDetailLoading(false);
      }
    }
  };

  const handleCreateOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    if (orgCreateInFlightRef.current || orgCreateLoading) return;
    const trimmed = newOrgName.trim();
    if (trimmed.length < 2 || trimmed.length > 150) {
      setOrgCreateError("Tên tổ chức phải từ 2 đến 150 ký tự.");
      return;
    }
    const sessionV = sessionVersion.current;
    const reqV = ++orgCreateVersion.current;
    const startingToken = token;

    orgCreateInFlightRef.current = true;
    setOrgCreateLoading(true);
    setOrgCreateError("");
    setOrgNotice("");
    try {
      const created = await request<Organization>(
        "/organizations",
        { method: "POST", body: JSON.stringify({ name: trimmed }) },
        startingToken
      );
      if (sessionVersion.current !== sessionV || orgCreateVersion.current !== reqV) return;
      setNewOrgName("");
      setOrgNotice(`Đã tạo tổ chức "${created.name}" thành công.`);
      await loadOrganizations();
    } catch (reason) {
      if (sessionVersion.current !== sessionV || orgCreateVersion.current !== reqV) return;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setOrgCreateError((reason as Error).message || "Không thể tạo tổ chức.");
      if (reason instanceof RequestError && reason.status === 403) {
        void loadGlobalCapabilities();
      }
    } finally {
      if (sessionVersion.current === sessionV && orgCreateVersion.current === reqV) {
        orgCreateInFlightRef.current = false;
        setOrgCreateLoading(false);
      }
    }
  };

  const handleUpdateOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedOrg) return;
    if (orgUpdateInFlightRef.current || orgUpdateLoading) return;
    const trimmed = editOrgName.trim();
    if (trimmed.length < 2 || trimmed.length > 150) {
      setOrgUpdateError("Tên tổ chức phải từ 2 đến 150 ký tự.");
      return;
    }
    const orgV = orgViewVersion.current;
    const sessionV = sessionVersion.current;
    const updV = ++orgUpdateVersion.current;
    const startingToken = token;
    const oid = selectedOrg.organization_id;

    orgUpdateInFlightRef.current = true;
    setOrgUpdateLoading(true);
    setOrgUpdateError("");
    setOrgNotice("");
    try {
      const updated = await request<Organization>(
        `/organizations/${oid}`,
        { method: "PATCH", body: JSON.stringify({ name: trimmed }) },
        startingToken
      );
      if (
        orgViewVersion.current !== orgV ||
        sessionVersion.current !== sessionV ||
        orgUpdateVersion.current !== updV
      ) {
        return;
      }
      setSelectedOrg((prev) => (prev && prev.organization_id === oid ? { ...prev, name: updated.name } : prev));
      setIsEditingOrg(false);
      setOrgNotice(`Đã đổi tên tổ chức thành "${updated.name}".`);
      await loadOrganizations();
    } catch (reason) {
      if (
        orgViewVersion.current !== orgV ||
        sessionVersion.current !== sessionV ||
        orgUpdateVersion.current !== updV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setOrgUpdateError((reason as Error).message || "Không thể cập nhật tổ chức.");
      if (reason instanceof RequestError && reason.status === 403) {
        void loadOrgCapabilities(oid, startingToken, orgV, sessionV);
      }
    } finally {
      if (
        orgViewVersion.current === orgV &&
        sessionVersion.current === sessionV &&
        orgUpdateVersion.current === updV
      ) {
        orgUpdateInFlightRef.current = false;
        setOrgUpdateLoading(false);
      }
    }
  };

  useEffect(() => {
    if (selectedTeam) {
      const teamV = teamViewVersion.current;
      const sessionV = sessionVersion.current;
      resetTeamEditState();
      void loadTeamCapabilities(selectedTeam.team_id, token, teamV, sessionV);
    }
    if (selectedOrg) {
      const orgV = orgViewVersion.current;
      const sessionV = sessionVersion.current;
      resetOrgAuthState();
      void loadOrgCapabilities(selectedOrg.organization_id, token, orgV, sessionV);
    }
  }, [token]);

  const addMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedTeam) return;
    setError("");
    setNotice("");
    setMemberLoading(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await request<TeamMember>(`/teams/${selectedTeam.team_id}/members`, {
        method: "POST",
        body: JSON.stringify({
          username: form.get("username"),
          role_in_team: form.get("role_in_team"),
        }),
      }, token);
      formElement.reset();
      await refreshSelectedTeam();
      setNotice("Đã thêm thành viên vào đội.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setMemberLoading(false);
    }
  };

  const updateMemberRole = async (membershipId: number, role: string) => {
    if (!token || !selectedTeam) return;
    setError("");
    setNotice("");
    setMemberLoading(true);
    try {
      await request<TeamMember>(`/teams/${selectedTeam.team_id}/members/${membershipId}`, {
        method: "PATCH",
        body: JSON.stringify({ role_in_team: role }),
      }, token);
      await refreshSelectedTeam();
      setNotice("Đã cập nhật vị trí thành viên.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setMemberLoading(false);
    }
  };

  const endMembership = async (membership: TeamMember) => {
    if (!token || !selectedTeam) return;
    const action = membership.user_id === user?.id ? "rời đội" : "kết thúc membership của thành viên này";
    if (!window.confirm(`Bạn có chắc muốn ${action}? Thao tác này không thể hoàn tác ngay.`)) return;
    setError("");
    setNotice("");
    setMemberLoading(true);
    try {
      await request<TeamMember>(`/teams/${selectedTeam.team_id}/members/${membership.membership_id}/end`, {
        method: "POST",
      }, token);
      await refreshSelectedTeam();
      setNotice(membership.user_id === user?.id ? "Bạn đã rời đội." : "Đã kết thúc membership.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setMemberLoading(false);
    }
  };

  const canManageSelectedTeam = teamCapabilities?.can_manage_members === true;

  const catalogRequest = async (path: string, method: "POST" | "PATCH" | "DELETE", body?: object): Promise<boolean> => {
    if (!token || !globalCapabilities?.can_manage_catalog) return false;
    setError("");
    setNotice("");
    setCatalogLoading(true);
    try {
      await request(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) }, token);
    } catch (reason) {
      setError((reason as Error).message);
      setCatalogLoading(false);
      return false;
    }
    try {
      await loadCatalog();
      setNotice(t.catalogUpdatedNotice);
      return true;
    } catch (reason) {
      const message = (reason as Error).message;
      setError(`Đã ghi thành công nhưng không thể tải lại danh sách: ${message}. Không gửi lại thao tác; hãy thử tải lại.`);
      return false;
    }
  };

  const retryCatalogLoad = async () => {
    setError("");
    setNotice("");
    try {
      await loadCatalog();
      setNotice(t.catalogReloadedNotice);
    } catch (reason) {
      const message = (reason as Error).message;
      setError(`Không thể tải lại catalog: ${message}`);
    }
  };

  const submitPublisher = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (await catalogRequest("/catalog/publishers", "POST", { name: form.get("name") })) formElement.reset();
  };

  const submitGame = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (await catalogRequest("/catalog/games", "POST", {
      name: form.get("name"),
      slug: form.get("slug"),
      publisher_id: Number(form.get("publisher_id")),
    })) formElement.reset();
  };

  const submitArea = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const parent = form.get("parent_id");
    if (await catalogRequest("/catalog/areas", "POST", {
      name: form.get("name"),
      code: form.get("code"),
      parent_id: parent ? Number(parent) : null,
    })) formElement.reset();
  };

  const editCatalogItem = async (kind: "publishers" | "games" | "areas", item: Publisher | Game | Area) => {
    const name = window.prompt("Tên mới:", "name" in item ? item.name : "");
    if (!name?.trim()) return;
    if (kind === "publishers") {
      await catalogRequest(`/catalog/publishers/${(item as Publisher).publisher_id}`, "PATCH", { name: name.trim() });
    } else if (kind === "games") {
      const game = item as Game;
      const slug = window.prompt("Slug mới:", game.slug);
      if (!slug?.trim()) return;
      const publisherId = window.prompt(
        `Publisher ID mới (${publishers.map((publisher) => `${publisher.publisher_id}: ${publisher.name}`).join(", ")}):`,
        String(game.publisher_id),
      );
      if (!publisherId?.trim() || !Number.isInteger(Number(publisherId))) return;
      await catalogRequest(`/catalog/games/${game.game_id}`, "PATCH", {
        name: name.trim(), slug: slug.trim(), publisher_id: Number(publisherId),
      });
    } else {
      const area = item as Area;
      const code = window.prompt("Mã khu vực mới:", area.code);
      if (!code?.trim()) return;
      const parentId = window.prompt(
        `Khu vực cha ID mới (để trống để bỏ cấp cha; ${areas.map((candidate) => `${candidate.area_id}: ${candidate.code}`).join(", ")}):`,
        area.parent_id ? String(area.parent_id) : "",
      );
      if (parentId === null) return;
      if (parentId && !Number.isInteger(Number(parentId))) return;
      await catalogRequest(`/catalog/areas/${area.area_id}`, "PATCH", {
        name: name.trim(), code: code.trim(), parent_id: parentId ? Number(parentId) : null,
      });
    }
  };

  const deleteCatalogItem = async (kind: "publishers" | "games" | "areas", id: number, label: string) => {
    if (!window.confirm(`Bạn có chắc muốn xóa ${label}?`)) return;
    await catalogRequest(`/catalog/${kind}/${id}`, "DELETE");
  };

  const closeTournamentDetail = () => {
    tournamentViewVersion.current += 1;
    setSelectedTournament(null);
    setTournamentCapabilities(null);
    setCapabilityError("");
    setApprovedTeams([]);
    setApprovedTeamsTotal(0);
    setApprovedTeamsPage(0);
    setAllApprovedTeams([]);
    setManagedTeamsForTournament([]);
    setRegistrations([]);
    setAllTournamentRegistrations([]);
    setRegistrationTotal(0);
    setRegistrationPage(0);
    setRegistrationError("");
    setRegistrationNotice("");
    setRegistrationStatusFilter("");
    resetRosterState();
    resetStagesState();
    resetMatchesState();
    resetBracketState();
    resetRefereesState();
    tournamentDeleteVersion.current += 1;
    tournamentDeleteInFlightRef.current = false;
    setTournamentDeleteLoading(false);
    setTournamentDeleteError("");
    setRosterLock(null);
    setLockLoading(false);
    setLockError("");
    setLockNotice("");
    setApprovedRosterStatuses({});
    setRosterStatusWarning("");
  };

  const loadTournamentCapabilities = async (
    tournamentId: number,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<TournamentCapabilities | null> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setTournamentCapabilities(null);
      setCapabilityError("");
      return null;
    }
    try {
      setCapabilityError("");
      const caps = await request<TournamentCapabilities>(`/tournaments/${tournamentId}/capabilities`, {}, authToken);
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      setTournamentCapabilities(caps);
      return caps;
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return null;
      }
      setTournamentCapabilities(null);
      setCapabilityError((reason as Error).message || "Không thể tải quyền quản lý giải đấu.");
      return null;
    }
  };

  const fetchAllApprovedTeams = async (tournamentId: number): Promise<ApprovedTeam[]> => {
    let all: ApprovedTeam[] = [];
    let offset = 0;
    const limit = 100;
    while (true) {
      const res = await fetch(`${API}/tournaments/${tournamentId}/teams?offset=${offset}&limit=${limit}`);
      if (!res.ok) {
        throw new RequestError("Không thể tải danh sách đội đã duyệt", res.status);
      }
      const total = Number(res.headers.get("X-Total-Count") ?? 0);
      const data = (await res.json()) as ApprovedTeam[];
      all = all.concat(data);
      if (all.length >= total || data.length < limit) break;
      offset += limit;
    }
    return all;
  };

  const loadApprovedTeams = async (
    tournamentId: number,
    page = approvedTeamsPage,
    expectedVersion?: number,
    refreshAll = true
  ): Promise<{ list: ApprovedTeam[]; total: number }> => {
    const sessionV = sessionVersion.current;
    if (refreshAll) {
      setAllApprovedTeamsLoading(true);
      setAllApprovedTeamsError("");
    }
    try {
      const offset = page * APPROVED_TEAMS_PER_PAGE;
      const res = await fetch(`${API}/tournaments/${tournamentId}/teams?offset=${offset}&limit=${APPROVED_TEAMS_PER_PAGE}`);
      if (!res.ok) throw new RequestError("Không thể tải danh sách đội đã duyệt", res.status);
      const total = Number(res.headers.get("X-Total-Count") ?? 0);
      const list = (await res.json()) as ApprovedTeam[];
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list, total };
      setApprovedTeams(list);
      setApprovedTeamsTotal(total);
      if (refreshAll && sessionVersion.current === sessionV) {
        if (page === 0 && list.length >= total) {
          setAllApprovedTeams(list);
          setAllApprovedTeamsLoading(false);
          setAllApprovedTeamsError("");
        } else {
          setAllApprovedTeamsLoading(true);
          setAllApprovedTeamsError("");
          void (async () => {
            try {
              const fullList = await fetchAllApprovedTeams(tournamentId);
              if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
              if (sessionVersion.current !== sessionV) return;
              setAllApprovedTeams(fullList);
              setAllApprovedTeamsLoading(false);
            } catch (err) {
              if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
              if (sessionVersion.current !== sessionV) return;
              setAllApprovedTeamsError((err as Error).message || "Không thể tải đầy đủ danh sách đội đã duyệt.");
              setAllApprovedTeamsLoading(false);
            }
          })();
        }
      }
      return { list, total };
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list: [], total: 0 };
      setApprovedTeams([]);
      setApprovedTeamsTotal(0);
      if (refreshAll && sessionVersion.current === sessionV) {
        setAllApprovedTeams([]);
        setAllApprovedTeamsLoading(false);
        setAllApprovedTeamsError((reason as Error).message || "Không thể tải đầy đủ danh sách đội đã duyệt.");
      }
      setRegistrationError((reason as Error).message);
      return { list: [], total: 0 };
    }
  };

  const retryLoadAllApprovedTeams = async () => {
    if (!selectedTournament) return;
    const tid = selectedTournament.tournament_id;
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    setAllApprovedTeamsLoading(true);
    setAllApprovedTeamsError("");
    setRegistrationError("");
    try {
      const fullList = await fetchAllApprovedTeams(tid);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      setAllApprovedTeams(fullList);
      setApprovedTeamsTotal(fullList.length);
      if (approvedTeams.length === 0 && approvedTeamsPage === 0) {
        setApprovedTeams(fullList.slice(0, APPROVED_TEAMS_PER_PAGE));
      }
    } catch (err) {
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      setAllApprovedTeamsError((err as Error).message || "Không thể tải đầy đủ danh sách đội đã duyệt.");
    } finally {
      if (tournamentViewVersion.current === version && sessionVersion.current === sessionV) {
        setAllApprovedTeamsLoading(false);
      }
    }
  };

  const handleApprovedTeamsPageChange = async (newPage: number) => {
    if (!selectedTournament) return;
    setApprovedTeamsPage(newPage);
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const { list } = await loadApprovedTeams(selectedTournament.tournament_id, newPage, version, false);
    if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
    if (token && list && (tournamentCapabilities?.can_manage || tournamentCapabilities?.can_lock_roster)) {
      void loadApprovedTeamRosterStatuses(selectedTournament.tournament_id, list, token, version, sessionV);
    }
  };

  const loadApprovedTeamRosterStatuses = async (
    tournamentId: number,
    teams: ApprovedTeam[],
    authToken: string,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ) => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken || teams.length === 0) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      setApprovedRosterStatuses({});
      setRosterStatusWarning("");
      return;
    }
    try {
      let hasFetchFailure = false;
      const results = await Promise.all(
        teams.map(async (t) => {
          try {
            const r = await request<RosterRead>(`/tournaments/${tournamentId}/teams/${t.team_id}/roster`, {}, authToken);
            const hasPlayer = r.members.some((m) => m.role_in_team === "PLAYER");
            return { teamId: t.team_id, loaded: true, hasPlayer };
          } catch {
            hasFetchFailure = true;
            return { teamId: t.team_id, loaded: false, hasPlayer: false };
          }
        })
      );
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      const statusMap: Record<number, { loaded: boolean; hasPlayer: boolean }> = {};
      for (const res of results) {
        statusMap[res.teamId] = { loaded: res.loaded, hasPlayer: res.hasPlayer };
      }
      setApprovedRosterStatuses(statusMap);
      if (hasFetchFailure) {
        setRosterStatusWarning("Không thể tải trạng thái đội hình của một số đội đã duyệt.");
      } else {
        setRosterStatusWarning("");
      }
    } catch {
      // ignore status check error
    }
  };

  // Lưu ý: Endpoint /teams/managed mặc định limit 50; trong phạm vi demo W44 danh sách hiển thị tối đa 50 đội.
  const loadManagedTeamsForTournament = async (
    gameId: number,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<Team[]> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return [];
      if (sessionVersion.current !== sessionV) return [];
      setManagedTeamsForTournament([]);
      return [];
    }
    try {
      const list = await request<Team[]>(`/teams/managed?game_id=${gameId}`, {}, authToken);
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return [];
      if (sessionVersion.current !== sessionV) return [];
      setManagedTeamsForTournament(list);
      return list;
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return [];
      if (sessionVersion.current !== sessionV) return [];
      setManagedTeamsForTournament([]);
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return [];
      }
      setRegistrationError((reason as Error).message);
      return [];
    }
  };

  const loadTournamentRegistrations = async (
    tournamentId: number,
    statusFilter = registrationStatusFilter,
    authToken = token,
    expectedVersion?: number,
    managedTeams?: Team[],
    page = registrationPage,
    expectedSessionVersion?: number,
    clearError = false
  ) => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (clearError) {
      setRegistrationError("");
    }
    if (!authToken) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      setRegistrations([]);
      setAllTournamentRegistrations([]);
      setRegistrationTotal(0);
      return;
    }
    try {
      const offset = page * REGISTRATIONS_PER_PAGE;
      const params = new URLSearchParams({ offset: String(offset), limit: String(REGISTRATIONS_PER_PAGE) });
      if (statusFilter) params.set("status", statusFilter);

      const paginatedResPromise = fetch(`${API}/tournaments/${tournamentId}/registrations?${params}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });

      const teamsToCheck = managedTeams ?? managedTeamsForTournament;
      const managedRegistrationsPromise = teamsToCheck.length > 0
        ? Promise.all(
            teamsToCheck.map(async (t) => {
              try {
                const res = await request<TournamentRegistrationItem[]>(
                  `/tournaments/${tournamentId}/registrations?team_id=${t.team_id}`,
                  {},
                  authToken
                );
                return res;
              } catch {
                return [];
              }
            })
          )
        : Promise.resolve([]);

      const [paginatedRes, managedRegArrays] = await Promise.all([
        paginatedResPromise,
        managedRegistrationsPromise,
      ]);

      if (!paginatedRes.ok) {
        if (paginatedRes.status === 401) {
          handleAuthExpired();
          return;
        }
        if (paginatedRes.status === 403) {
          if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
          if (sessionVersion.current !== sessionV) return;
          setRegistrations([]);
          setAllTournamentRegistrations([]);
          setRegistrationTotal(0);
          return;
        }
        throw new RequestError("Không thể tải danh sách đơn đăng ký", paginatedRes.status);
      }

      const total = Number(paginatedRes.headers.get("X-Total-Count") ?? 0);
      const paginatedList = (await paginatedRes.json()) as TournamentRegistrationItem[];
      const allManagedRegs = (managedRegArrays as TournamentRegistrationItem[][]).flat();

      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      setRegistrations(paginatedList);
      setRegistrationTotal(total);
      setAllTournamentRegistrations(allManagedRegs);
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRegistrationError((reason as Error).message);
    }
  };

  const handleRegistrationPageChange = async (newPage: number) => {
    if (!selectedTournament || !token) return;
    setRegistrationPage(newPage);
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    await loadTournamentRegistrations(
      selectedTournament.tournament_id,
      registrationStatusFilter,
      token,
      version,
      undefined,
      newPage,
      sessionV,
      true
    );
  };

  const fetchAllStages = async (tournamentId: number): Promise<Stage[]> => {
    let all: Stage[] = [];
    let offset = 0;
    const limit = 100;
    while (true) {
      const res = await fetch(`${API}/tournaments/${tournamentId}/stages?offset=${offset}&limit=${limit}`);
      if (!res.ok) {
        throw new RequestError("Không thể tải danh sách vòng đấu", res.status);
      }
      const total = Number(res.headers.get("X-Total-Count") ?? 0);
      const data = (await res.json()) as Stage[];
      all = all.concat(data);
      if (all.length >= total || data.length < limit) break;
      offset += limit;
    }
    return all;
  };

  const loadTournamentStages = async (
    tournamentId: number,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<Stage[]> => {
    setStagesLoading(true);
    setStagesError("");
    try {
      const list = await fetchAllStages(tournamentId);
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return list;
      if (expectedSessionVersion !== undefined && sessionVersion.current !== expectedSessionVersion) return list;
      setStages(list);
      return list;
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return [];
      if (expectedSessionVersion !== undefined && sessionVersion.current !== expectedSessionVersion) return [];
      setStages([]);
      setStagesError((reason as Error).message || "Không thể tải danh sách vòng đấu.");
      return [];
    } finally {
      if (
        (expectedVersion === undefined || tournamentViewVersion.current === expectedVersion) &&
        (expectedSessionVersion === undefined || sessionVersion.current === expectedSessionVersion)
      ) {
        setStagesLoading(false);
      }
    }
  };

  const handleCreateStage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const trimmedName = newStageName.trim();
    const orderNum = Number(newStageOrder);

    if (!trimmedName) {
      setStageFormError("Tên vòng đấu không được để trống.");
      return;
    }
    if (!Number.isInteger(orderNum) || orderNum <= 0) {
      setStageFormError("Thứ tự vòng đấu phải là số nguyên dương.");
      return;
    }

    setStageActionLoading(true);
    setStageFormError("");
    setStagesNotice("");
    try {
      await request<Stage>(`/tournaments/${currentTournamentId}/stages`, {
        method: "POST",
        body: JSON.stringify({ name: trimmedName, sequence_order: orderNum }),
      }, startingToken);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setNewStageName("");
      setNewStageOrder("");
      setIsCreatingStage(false);
      setStagesNotice("Đã thêm vòng đấu thành công.");
      await loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setStageFormError((reason as Error).message || "Không thể tạo vòng đấu.");
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setStageActionLoading(false);
      }
    }
  };

  const handleUpdateStage = async (stageId: number, e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const trimmedName = editingStageName.trim();
    const orderNum = Number(editingStageOrder);

    if (!trimmedName) {
      setStageFormError("Tên vòng đấu không được để trống.");
      return;
    }
    if (!Number.isInteger(orderNum) || orderNum <= 0) {
      setStageFormError("Thứ tự vòng đấu phải là số nguyên dương.");
      return;
    }

    setStageActionLoading(true);
    setStageFormError("");
    setStagesNotice("");
    try {
      await request<Stage>(`/tournaments/${currentTournamentId}/stages/${stageId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: trimmedName, sequence_order: orderNum }),
      }, startingToken);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setEditingStageId(null);
      setStagesNotice("Đã cập nhật vòng đấu.");
      await loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (matches.length > 0) {
        void loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        );
      }
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setStageFormError((reason as Error).message || "Không thể cập nhật vòng đấu.");
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setStageActionLoading(false);
      }
    }
  };

  const handleDeleteStage = async (stage: Stage) => {
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa vòng đấu "${stage.name}"?`)) return;

    setStageActionLoading(true);
    setStagesError("");
    setStagesNotice("");
    try {
      await request(`/tournaments/${currentTournamentId}/stages/${stage.stage_id}`, {
        method: "DELETE",
      }, startingToken);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setStagesNotice("Đã xóa vòng đấu.");
      await loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setStagesError((reason as Error).message || "Không thể xóa vòng đấu.");
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setStageActionLoading(false);
      }
    }
  };

  const handleMoveStage = async (stageIndex: number, direction: "up" | "down") => {
    if (!token || !selectedTournament || stageActionLoading) return;
    const targetIndex = direction === "up" ? stageIndex - 1 : stageIndex + 1;
    if (targetIndex < 0 || targetIndex >= stages.length) return;

    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    setStageActionLoading(true);
    setStagesError("");
    setStagesNotice("");

    try {
      const allStages = await fetchAllStages(currentTournamentId);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }

      const currentStageId = stages[stageIndex]?.stage_id;
      if (!currentStageId) return;
      const allIdx = allStages.findIndex((s) => s.stage_id === currentStageId);
      if (allIdx === -1) {
        throw new Error("Không tìm thấy vòng đấu để sắp xếp.");
      }
      const allTargetIdx = direction === "up" ? allIdx - 1 : allIdx + 1;
      if (allTargetIdx < 0 || allTargetIdx >= allStages.length) return;

      const updated = [...allStages];
      const temp = updated[allIdx];
      updated[allIdx] = updated[allTargetIdx];
      updated[allTargetIdx] = temp;

      const stageIds = updated.map((s) => s.stage_id);
      const reordered = await request<Stage[]>(`/tournaments/${currentTournamentId}/stages/order`, {
        method: "PUT",
        body: JSON.stringify({ stage_ids: stageIds }),
      }, startingToken);

      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setStages(reordered);
      setStagesNotice("Đã cập nhật thứ tự vòng đấu.");
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setStagesError((reason as Error).message || "Không thể sắp xếp thứ tự vòng đấu.");
      await loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setStageActionLoading(false);
      }
    }
  };

  const loadMatchCapabilitiesForList = async (
    tournamentId: number,
    matchList: MatchItem[],
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number,
    expectedListVersion?: number,
    expectedBracketVersion?: number
  ) => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!authToken) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (expectedListVersion !== undefined && matchesListVersion.current !== expectedListVersion) return;
      if (expectedBracketVersion !== undefined && bracketViewVersion.current !== expectedBracketVersion) return;
      setMatchCapabilitiesMap({});
      return;
    }
    if (matchList.length === 0) return;
    try {
      let unauthorized = false;
      const results = await Promise.all(
        matchList.map(async (m) => {
          try {
            return await request<MatchCapabilities>(
              `/tournaments/${tournamentId}/matches/${m.match_id}/capabilities`,
              {},
              authToken
            );
          } catch (err) {
            if (err instanceof RequestError && err.status === 401) {
              unauthorized = true;
            }
            return null;
          }
        })
      );
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (expectedListVersion !== undefined && matchesListVersion.current !== expectedListVersion) return;
      if (expectedBracketVersion !== undefined && bracketViewVersion.current !== expectedBracketVersion) return;
      if (unauthorized) {
        handleAuthExpired();
        return;
      }
      const nextMap: Record<number, MatchCapabilities> = {};
      for (const cap of results) {
        if (cap) {
          nextMap[cap.match_id] = cap;
        }
      }
      setMatchCapabilitiesMap((prev) => ({ ...prev, ...nextMap }));
    } catch {
      // ignore individual capability fetch errors
    }
  };

  const loadTournamentBracket = async (
    tournamentId: number,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<BracketRead | null> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    const brkV = ++bracketViewVersion.current;
    setBracketViewLoading(true);
    setBracketViewError("");
    try {
      const res = await fetch(`${API}/tournaments/${tournamentId}/bracket`);
      if (res.status === 404) {
        if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
        if (sessionVersion.current !== sessionV) return null;
        if (bracketViewVersion.current !== brkV) return null;
        setBracketData(null);
        setCreatedBracket(null);
        return null;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string | ValidationError[] } | null;
        const detail = body?.detail;
        const msg =
          typeof detail === "string"
            ? detail
            : Array.isArray(detail)
              ? detail.map((item) => item.msg ?? "Dữ liệu không hợp lệ").join("; ")
              : "Không thể tải nhánh đấu bracket.";
        throw new RequestError(msg, res.status);
      }
      const data = (await res.json()) as BracketRead;
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return data;
      if (sessionVersion.current !== sessionV) return data;
      if (bracketViewVersion.current !== brkV) return data;
      setBracketData(data);
      setCreatedBracket(data);
      if (authToken && data.matches.length > 0) {
        await loadMatchCapabilitiesForList(
          tournamentId,
          data.matches.map((n) => n.match),
          authToken,
          expectedVersion,
          sessionV,
          undefined,
          brkV
        );
      }
      return data;
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      if (bracketViewVersion.current !== brkV) return null;
      setBracketViewError((reason as Error).message || "Không thể tải nhánh đấu bracket.");
      return null;
    } finally {
      if (
        (expectedVersion === undefined || tournamentViewVersion.current === expectedVersion) &&
        sessionVersion.current === sessionV &&
        bracketViewVersion.current === brkV
      ) {
        setBracketViewLoading(false);
      }
    }
  };

  const loadTournamentBracketStandings = async (
    tournamentId: number,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<BracketStandingsRead | null> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    const stdV = ++bracketStandingsVersion.current;
    setBracketStandingsLoading(true);
    setBracketStandingsError("");
    try {
      const res = await fetch(`${API}/tournaments/${tournamentId}/bracket/standings?offset=0&limit=100`);
      if (res.status === 404) {
        if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
        if (sessionVersion.current !== sessionV) return null;
        if (bracketStandingsVersion.current !== stdV) return null;
        setBracketStandings(null);
        return null;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string | ValidationError[] } | null;
        const detail = body?.detail;
        const msg =
          typeof detail === "string"
            ? detail
            : Array.isArray(detail)
              ? detail.map((item) => item.msg ?? "Dữ liệu không hợp lệ").join("; ")
              : "Không thể tải bảng kết quả bracket.";
        throw new RequestError(msg, res.status);
      }
      const data = (await res.json()) as BracketStandingsRead;
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return data;
      if (sessionVersion.current !== sessionV) return data;
      if (bracketStandingsVersion.current !== stdV) return data;
      setBracketStandings(data);
      return data;
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return null;
      if (sessionVersion.current !== sessionV) return null;
      if (bracketStandingsVersion.current !== stdV) return null;
      setBracketStandingsError((reason as Error).message || "Không thể tải bảng kết quả bracket.");
      return null;
    } finally {
      if (
        (expectedVersion === undefined || tournamentViewVersion.current === expectedVersion) &&
        sessionVersion.current === sessionV &&
        bracketStandingsVersion.current === stdV
      ) {
        setBracketStandingsLoading(false);
      }
    }
  };

  const loadTournamentBracketAndStandings = async (
    tournamentId: number,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ) => {
    await Promise.all([
      loadTournamentBracket(tournamentId, authToken, expectedVersion, expectedSessionVersion),
      loadTournamentBracketStandings(tournamentId, expectedVersion, expectedSessionVersion),
    ]);
  };

  const loadTournamentMatches = async (
    tournamentId: number,
    stageFilter = matchStageFilter,
    teamFilter = matchTeamFilter,
    statusFilter = matchStatusFilter,
    page = matchesPage,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<{ list: MatchItem[]; total: number }> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    const listV = ++matchesListVersion.current;
    setMatchesLoading(true);
    setMatchesError("");
    try {
      const offset = page * MATCHES_PER_PAGE;
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(MATCHES_PER_PAGE),
      });
      if (stageFilter) params.set("stage_id", stageFilter);
      if (teamFilter) params.set("team_id", teamFilter);
      if (statusFilter) params.set("status", statusFilter);

      const res = await fetch(`${API}/tournaments/${tournamentId}/matches?${params}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string | ValidationError[] } | null;
        const detail = body?.detail;
        const msg =
          typeof detail === "string"
            ? detail
            : Array.isArray(detail)
              ? detail.map((item) => item.msg ?? "Dữ liệu không hợp lệ").join("; ")
              : "Không thể tải danh sách trận đấu";
        throw new RequestError(msg, res.status);
      }
      const total = Number(res.headers.get("X-Total-Count") ?? 0);
      const list = (await res.json()) as MatchItem[];
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list, total };
      if (sessionVersion.current !== sessionV) return { list, total };
      if (matchesListVersion.current !== listV) return { list, total };

      setMatches(list);
      setMatchesTotal(total);
      if (authToken && list.length > 0) {
        const keepIds = new Set<number>(list.map((m) => m.match_id));
        if (bracketDataRef.current) {
          for (const node of bracketDataRef.current.matches) {
            keepIds.add(node.match.match_id);
          }
        }
        setMatchCapabilitiesMap((prev) => {
          const filtered: Record<number, MatchCapabilities> = {};
          for (const id of keepIds) {
            if (prev[id]) filtered[id] = prev[id];
          }
          return filtered;
        });
        await loadMatchCapabilitiesForList(tournamentId, list, authToken, expectedVersion, sessionV, listV);
      } else if (!authToken) {
        setMatchCapabilitiesMap({});
      }
      return { list, total };
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list: [], total: 0 };
      if (sessionVersion.current !== sessionV) return { list: [], total: 0 };
      if (matchesListVersion.current !== listV) return { list: [], total: 0 };
      setMatches([]);
      setMatchesTotal(0);
      if (!authToken) {
        setMatchCapabilitiesMap({});
      }
      setMatchesError((reason as Error).message || "Không thể tải danh sách trận đấu.");
      return { list: [], total: 0 };
    } finally {
      if (
        (expectedVersion === undefined || tournamentViewVersion.current === expectedVersion) &&
        sessionVersion.current === sessionV &&
        matchesListVersion.current === listV
      ) {
        setMatchesLoading(false);
      }
    }
  };

  const handleMatchFilterChange = async (
    nextStageFilter: string,
    nextTeamFilter: string,
    nextStatusFilter: string
  ) => {
    setMatchStageFilter(nextStageFilter);
    setMatchTeamFilter(nextTeamFilter);
    setMatchStatusFilter(nextStatusFilter);
    setMatchesPage(0);
    if (!selectedTournament) return;
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    await loadTournamentMatches(
      selectedTournament.tournament_id,
      nextStageFilter,
      nextTeamFilter,
      nextStatusFilter,
      0,
      token,
      version,
      sessionV
    );
  };

  const handleMatchesPageChange = async (newPage: number) => {
    if (!selectedTournament) return;
    setMatchesPage(newPage);
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    await loadTournamentMatches(
      selectedTournament.tournament_id,
      matchStageFilter,
      matchTeamFilter,
      matchStatusFilter,
      newPage,
      token,
      version,
      sessionV
    );
  };

  const handleCreateMatch = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;

    const stageIdNum = Number(newMatchStageId);
    const roundNoNum = Number(newMatchRoundNo);
    const team1IdNum = Number(newMatchTeam1Id);
    const team2IdNum = Number(newMatchTeam2Id);

    if (!newMatchStageId || !Number.isInteger(stageIdNum) || stageIdNum <= 0 || !stages.some((s) => s.stage_id === stageIdNum)) {
      setMatchFormError("Vui lòng chọn vòng đấu hợp lệ của giải.");
      return;
    }
    if (!newMatchRoundNo.trim() || !Number.isInteger(roundNoNum) || roundNoNum <= 0) {
      setMatchFormError("Thứ tự trận (Round) phải là số nguyên dương (>= 1).");
      return;
    }
    if (
      !newMatchTeam1Id ||
      !newMatchTeam2Id ||
      !Number.isInteger(team1IdNum) ||
      team1IdNum <= 0 ||
      !Number.isInteger(team2IdNum) ||
      team2IdNum <= 0
    ) {
      setMatchFormError("Vui lòng chọn đầy đủ Đội 1 và Đội 2 từ danh sách đội đã duyệt.");
      return;
    }
    if (team1IdNum === team2IdNum) {
      setMatchFormError("Hai đội thi đấu phải khác nhau (một đội không thể tự đấu với chính mình).");
      return;
    }
    const isoScheduledAt = localInputToIsoWithOffset(newMatchScheduledAt);
    if (isoScheduledAt === "__INVALID__") {
      setMatchFormError("Thời gian thi đấu không hợp lệ.");
      return;
    }

    const payload: {
      stage_id: number;
      round_no: number;
      team1_id: number;
      team2_id: number;
      scheduled_at?: string | null;
    } = {
      stage_id: stageIdNum,
      round_no: roundNoNum,
      team1_id: team1IdNum,
      team2_id: team2IdNum,
    };
    if (isoScheduledAt !== null) {
      payload.scheduled_at = isoScheduledAt;
    }

    setMatchActionLoading(true);
    setMatchFormError("");
    setMatchesNotice("");
    try {
      await request<MatchItem>(
        `/tournaments/${currentTournamentId}/matches`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setIsCreatingMatch(false);
      setNewMatchStageId("");
      setNewMatchRoundNo("");
      setNewMatchTeam1Id("");
      setNewMatchTeam2Id("");
      setNewMatchScheduledAt("");
      setMatchesNotice("Đã tạo trận đấu mới thành công.");
      await loadTournamentMatches(
        currentTournamentId,
        matchStageFilter,
        matchTeamFilter,
        matchStatusFilter,
        matchesPage,
        startingToken,
        currentTournamentVersion,
        startingSession
      );
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      const errMsg = (reason as Error).message || "Không thể tạo trận đấu.";
      setMatchFormError(errMsg);
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession),
          loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const handleUpdateMatch = async (match: MatchItem, e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;

    const matchCaps = matchCapabilitiesMap[match.match_id];
    const editableFields =
      matchCaps && matchCaps.editable_fields.length > 0
        ? matchCaps.editable_fields
        : editingMatchEditableFields;

    if (editableFields.length === 0) {
      setEditMatchFormError("Trận đấu này không có trường nào được phép chỉnh sửa.");
      return;
    }

    const stageIdNum = Number(editMatchStageId);
    const roundNoNum = Number(editMatchRoundNo);
    const currentTeam1Id = match.team1?.team_id ?? null;
    const currentTeam2Id = match.team2?.team_id ?? null;
    const team1IdNum = editMatchTeam1Id ? Number(editMatchTeam1Id) : null;
    const team2IdNum = editMatchTeam2Id ? Number(editMatchTeam2Id) : null;

    if (editableFields.includes("stage_id")) {
      if (!editMatchStageId || !Number.isInteger(stageIdNum) || stageIdNum <= 0 || !stages.some((s) => s.stage_id === stageIdNum)) {
        setEditMatchFormError("Vui lòng chọn vòng đấu hợp lệ của giải.");
        return;
      }
    }
    if (editableFields.includes("round_no")) {
      if (!editMatchRoundNo.trim() || !Number.isInteger(roundNoNum) || roundNoNum <= 0) {
        setEditMatchFormError("Thứ tự trận (Round) phải là số nguyên dương (>= 1).");
        return;
      }
    }

    const stageChanged = editableFields.includes("stage_id") && stageIdNum !== match.stage_id;
    const roundChanged = editableFields.includes("round_no") && roundNoNum !== match.round_no;
    const team1Changed = editableFields.includes("team1_id") && team1IdNum !== currentTeam1Id;
    const team2Changed = editableFields.includes("team2_id") && team2IdNum !== currentTeam2Id;

    if (team1Changed || (editableFields.includes("team1_id") && !editMatchTeam1Id)) {
      if (team1IdNum === null || !Number.isInteger(team1IdNum) || team1IdNum <= 0) {
        setEditMatchFormError("Vui lòng chọn đầy đủ Đội 1 và Đội 2 từ danh sách đội đã duyệt.");
        return;
      }
    }
    if (team2Changed || (editableFields.includes("team2_id") && !editMatchTeam2Id)) {
      if (team2IdNum === null || !Number.isInteger(team2IdNum) || team2IdNum <= 0) {
        setEditMatchFormError("Vui lòng chọn đầy đủ Đội 1 và Đội 2 từ danh sách đội đã duyệt.");
        return;
      }
    }
    const effectiveTeam1Id = editableFields.includes("team1_id") ? team1IdNum : currentTeam1Id;
    const effectiveTeam2Id = editableFields.includes("team2_id") ? team2IdNum : currentTeam2Id;
    if ((team1Changed || team2Changed) && effectiveTeam1Id !== null && effectiveTeam1Id === effectiveTeam2Id) {
      setEditMatchFormError("Hai đội thi đấu phải khác nhau (một đội không thể tự đấu với chính mình).");
      return;
    }

    const scheduledAtChanged =
      editableFields.includes("scheduled_at") &&
      editMatchScheduledAt.trim() !== toDatetimeLocalInputValue(match.scheduled_at);

    let isoScheduledAt: string | null = null;
    if (scheduledAtChanged) {
      isoScheduledAt = localInputToIsoWithOffset(editMatchScheduledAt);
      if (isoScheduledAt === "__INVALID__") {
        setEditMatchFormError("Thời gian thi đấu không hợp lệ.");
        return;
      }
    }

    const payload: Record<string, number | string | null> = {};
    if (stageChanged) payload.stage_id = stageIdNum;
    if (roundChanged) payload.round_no = roundNoNum;
    if (team1Changed) payload.team1_id = team1IdNum;
    if (team2Changed) payload.team2_id = team2IdNum;
    if (scheduledAtChanged) payload.scheduled_at = isoScheduledAt;

    if (Object.keys(payload).length === 0) {
      setEditMatchFormError("Bạn chưa thay đổi thông tin nào của trận đấu.");
      return;
    }

    setMatchActionLoading(true);
    setEditMatchFormError("");
    setMatchesNotice("");
    try {
      await request<MatchItem>(
        `/tournaments/${currentTournamentId}/matches/${match.match_id}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setEditingMatchId(null);
      setEditingSource(null);
      setEditingMatchEditableFields([]);
      setEditMatchFormError("");
      setMatchesNotice("Đã cập nhật trận đấu thành công.");
      await Promise.all([
        loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
        loadTournamentBracketAndStandings(
          currentTournamentId,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      const errMsg = (reason as Error).message || "Không thể cập nhật trận đấu.";
      setEditMatchFormError(errMsg);
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession),
          loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
          loadTournamentBracketAndStandings(
            currentTournamentId,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const handleDeleteMatch = async (match: MatchItem) => {
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const t1Name = match.team1?.name ?? "Chưa xác định";
    const t2Name = match.team2?.name ?? "Chưa xác định";
    if (!window.confirm(`Bạn có chắc chắn muốn xóa trận đấu "${t1Name} vs ${t2Name}" (${match.stage_name} - Round #${match.round_no})?`)) {
      return;
    }

    setMatchActionLoading(true);
    setMatchesError("");
    setMatchesNotice("");
    try {
      await request(
        `/tournaments/${currentTournamentId}/matches/${match.match_id}`,
        {
          method: "DELETE",
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (editingMatchId === match.match_id) {
        setEditingMatchId(null);
        setEditingSource(null);
        setEditingMatchEditableFields([]);
        setEditMatchFormError("");
      }
      if (scoringMatchId === match.match_id) {
        setScoringMatchId(null);
        setScoringSource(null);
        setScoreTeam1Input("");
        setScoreTeam2Input("");
        setResultFormError("");
      }
      const nextPage = matches.length === 1 && matchesPage > 0 ? matchesPage - 1 : matchesPage;
      setMatchesPage(nextPage);
      setMatchesNotice("Đã xóa trận đấu.");
      await Promise.all([
        loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          nextPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
        loadTournamentBracketAndStandings(
          currentTournamentId,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setMatchesError((reason as Error).message || "Không thể xóa trận đấu.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
          loadTournamentBracketAndStandings(
            currentTournamentId,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const handleStartMatch = async (match: MatchItem) => {
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;

    setMatchActionLoading(true);
    setMatchesError("");
    setMatchesNotice("");
    try {
      await request<MatchItem>(
        `/tournaments/${currentTournamentId}/matches/${match.match_id}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status: "ONGOING" }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (editingMatchId === match.match_id) {
        setEditingMatchId(null);
        setEditingSource(null);
        setEditingMatchEditableFields([]);
        setEditMatchFormError("");
      }
      setMatchesNotice("Đã bắt đầu trận đấu.");
      await Promise.all([
        loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
        loadTournamentBracketAndStandings(
          currentTournamentId,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setMatchesError((reason as Error).message || "Không thể bắt đầu trận đấu.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentStages(currentTournamentId, currentTournamentVersion, startingSession),
          loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
          loadTournamentBracketAndStandings(
            currentTournamentId,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const handleCancelMatch = async (match: MatchItem) => {
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const t1Name = match.team1?.name ?? "Chưa xác định";
    const t2Name = match.team2?.name ?? "Chưa xác định";
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn hủy trận đấu "${t1Name} vs ${t2Name}" (${match.stage_name} - Round #${match.round_no})? Thao tác này không thể hoàn tác.`
      )
    ) {
      return;
    }

    setMatchActionLoading(true);
    setMatchesError("");
    setMatchesNotice("");
    try {
      await request<MatchItem>(
        `/tournaments/${currentTournamentId}/matches/${match.match_id}/status`,
        {
          method: "POST",
          body: JSON.stringify({ status: "CANCELLED" }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (editingMatchId === match.match_id) {
        setEditingMatchId(null);
        setEditingSource(null);
        setEditingMatchEditableFields([]);
        setEditMatchFormError("");
      }
      if (scoringMatchId === match.match_id) {
        setScoringMatchId(null);
        setScoringSource(null);
        setScoreTeam1Input("");
        setScoreTeam2Input("");
        setResultFormError("");
      }
      setMatchesNotice("Đã hủy trận đấu.");
      await Promise.all([
        loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
        loadTournamentBracketAndStandings(
          currentTournamentId,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setMatchesError((reason as Error).message || "Không thể hủy trận đấu.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
          loadTournamentBracketAndStandings(
            currentTournamentId,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const handleSubmitMatchResult = async (match: MatchItem, e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;

    const rawScore1 = scoreTeam1Input.trim();
    const rawScore2 = scoreTeam2Input.trim();
    if (!/^\d+$/.test(rawScore1) || !/^\d+$/.test(rawScore2)) {
      setResultFormError("Tỉ số của hai đội phải là số nguyên không âm (>= 0).");
      return;
    }
    const score1 = Number(rawScore1);
    const score2 = Number(rawScore2);
    if (!Number.isSafeInteger(score1) || !Number.isSafeInteger(score2) || score1 < 0 || score2 < 0) {
      setResultFormError("Tỉ số của hai đội phải là số nguyên không âm (>= 0).");
      return;
    }
    if (score1 === score2) {
      setResultFormError("W45 không hỗ trợ kết quả hòa: tỉ số hai đội phải khác nhau.");
      return;
    }

    setMatchActionLoading(true);
    setResultFormError("");
    setMatchesNotice("");
    try {
      await request<MatchItem>(
        `/tournaments/${currentTournamentId}/matches/${match.match_id}/result`,
        {
          method: "PUT",
          body: JSON.stringify({
            score_team1: score1,
            score_team2: score2,
          }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setScoringMatchId(null);
      setScoringSource(null);
      setScoreTeam1Input("");
      setScoreTeam2Input("");
      setResultFormError("");
      setMatchesNotice("Đã ghi nhận kết quả trận đấu thành công.");
      await Promise.all([
        loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
        loadTournamentMatches(
          currentTournamentId,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
        loadTournamentBracketAndStandings(
          currentTournamentId,
          startingToken,
          currentTournamentVersion,
          startingSession
        ),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      const errMsg = (reason as Error).message || "Không thể ghi nhận kết quả trận đấu.";
      setResultFormError(errMsg);
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void Promise.all([
          loadTournamentCapabilities(currentTournamentId, startingToken, currentTournamentVersion, startingSession),
          loadTournamentMatches(
            currentTournamentId,
            matchStageFilter,
            matchTeamFilter,
            matchStatusFilter,
            matchesPage,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
          loadTournamentBracketAndStandings(
            currentTournamentId,
            startingToken,
            currentTournamentVersion,
            startingSession
          ),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setMatchActionLoading(false);
      }
    }
  };

  const loadRosterLock = async (tournamentId: number, expectedVersion?: number) => {
    try {
      const res = await request<RosterLockRead>(`/tournaments/${tournamentId}/roster-lock`);
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      setRosterLock(res);
    } catch {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return;
      setRosterLock(null);
    }
  };

  const loadTeamRosterData = async (
    teamId: number,
    expectedTournamentVersion?: number,
    expectedTeamVersion?: number,
    preserveError = false,
    expectedSessionVersion?: number
  ) => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    if (!selectedTournament) return;
    const currentTournamentId = selectedTournament.tournament_id;
    setRosterLoading(true);
    if (!preserveError) {
      setRosterError("");
    }
    setRosterNotice("");
    try {
      let caps: RosterCapabilities | null = null;
      if (token) {
        try {
          caps = await request<RosterCapabilities>(
            `/tournaments/${currentTournamentId}/teams/${teamId}/roster/capabilities`,
            {},
            token
          );
        } catch (reason) {
          if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
          if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
          if (sessionVersion.current !== sessionV) return;
          if (activeRosterTeamIdRef.current !== teamId) return;

          if (reason instanceof RequestError && reason.status === 401) {
            handleAuthExpired();
            return;
          }
          throw reason;
        }
      }

      if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
      if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (activeRosterTeamIdRef.current !== teamId) return;

      setRosterCapabilities(caps);

      const roster = await request<RosterRead>(
        `/tournaments/${currentTournamentId}/teams/${teamId}/roster`,
        {},
        token || undefined
      );

      if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
      if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (activeRosterTeamIdRef.current !== teamId) return;

      setRosterData(roster);
      setRosterDraftMembers(
        roster.members.map((m) => ({
          user_id: m.user_id,
          role_in_team: m.role_in_team,
          display_name: m.display_name ?? undefined,
        }))
      );

      if (caps?.can_edit_roster && token) {
        try {
          const members = await request<TeamMember[]>(
            `/teams/${teamId}/members?include_history=false`,
            {},
            token
          );
          if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
          if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
          if (sessionVersion.current !== sessionV) return;
          if (activeRosterTeamIdRef.current !== teamId) return;

          const eligible = members.filter(
            (m) => m.status === "ACTIVE" && (m.role === "PLAYER" || m.role === "SUBSTITUTE")
          );
          setTeamEligibleMembers(eligible);
        } catch (reason) {
          if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
          if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
          if (sessionVersion.current !== sessionV) return;
          if (activeRosterTeamIdRef.current !== teamId) return;

          if (reason instanceof RequestError && reason.status === 401) {
            handleAuthExpired();
            return;
          }
          setTeamEligibleMembers([]);
          setRosterError((reason as Error).message || "Không thể tải danh sách thành viên đội để chọn đội hình.");
          return;
        }
      } else {
        setTeamEligibleMembers([]);
      }
    } catch (reason) {
      if (expectedTournamentVersion !== undefined && tournamentViewVersion.current !== expectedTournamentVersion) return;
      if (expectedTeamVersion !== undefined && rosterTeamVersion.current !== expectedTeamVersion) return;
      if (sessionVersion.current !== sessionV) return;
      if (activeRosterTeamIdRef.current !== teamId) return;

      setRosterData(null);
      if (reason instanceof RequestError) {
        if (reason.status === 401) {
          if (token) {
            handleAuthExpired();
          } else {
            setRosterError("Đội hình đang là bản nháp riêng tư. Cần đăng nhập để xem.");
          }
          return;
        }
        if (reason.status === 403) {
          setRosterError("Bạn không có quyền xem đội hình nháp này (chỉ quản lý đội hoặc quản lý giải).");
          return;
        }
      }
      setRosterError((reason as Error).message || "Không thể tải thông tin đội hình.");
    } finally {
      if (
        (expectedTournamentVersion === undefined || tournamentViewVersion.current === expectedTournamentVersion) &&
        (expectedTeamVersion === undefined || rosterTeamVersion.current === expectedTeamVersion) &&
        sessionVersion.current === sessionV &&
        activeRosterTeamIdRef.current === teamId
      ) {
        setRosterLoading(false);
      }
    }
  };

  const openTeamRoster = async (teamId: number, teamName: string, teamTag?: string) => {
    if (selectedRosterTeam?.team_id === teamId) {
      resetRosterState();
      return;
    }
    const currentTeamVersion = ++rosterTeamVersion.current;
    activeRosterTeamIdRef.current = teamId;
    setSelectedRosterTeam({ team_id: teamId, name: teamName, tag: teamTag });
    setRosterData(null);
    setRosterCapabilities(null);
    setTeamEligibleMembers([]);
    setRosterDraftMembers([]);
    setRosterError("");
    setRosterNotice("");
    await loadTeamRosterData(teamId, tournamentViewVersion.current, currentTeamVersion, false, sessionVersion.current);
  };

  const addMemberToRosterDraft = (userId: number) => {
    const member = teamEligibleMembers.find((m) => m.user_id === userId);
    if (!member) return;
    if (rosterDraftMembers.some((m) => m.user_id === userId)) return;
    setRosterNotice("");
    setRosterError("");
    setRosterDraftMembers((prev) => [
      ...prev,
      {
        user_id: member.user_id,
        role_in_team: member.role as RosterRole,
        username: member.username,
      },
    ]);
  };

  const removeMemberFromRosterDraft = (userId: number) => {
    setRosterNotice("");
    setRosterError("");
    setRosterDraftMembers((prev) => prev.filter((m) => m.user_id !== userId));
  };

  const saveRoster = async () => {
    if (!token || !selectedTournament || !selectedRosterTeam) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const currentTeamId = selectedRosterTeam.team_id;
    const currentTeamVersion = rosterTeamVersion.current;

    setRosterSaving(true);
    setRosterError("");
    setRosterNotice("");
    try {
      const payload = {
        members: rosterDraftMembers.map((m) => ({
          user_id: m.user_id,
          role_in_team: m.role_in_team,
        })),
      };
      const updated = await request<RosterRead>(
        `/tournaments/${currentTournamentId}/teams/${currentTeamId}/roster`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        },
        startingToken
      );

      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (rosterTeamVersion.current !== currentTeamVersion || activeRosterTeamIdRef.current !== currentTeamId) return;

      setRosterData(updated);
      setRosterDraftMembers(
        updated.members.map((m) => ({
          user_id: m.user_id,
          role_in_team: m.role_in_team,
          display_name: m.display_name ?? undefined,
        }))
      );
      setRosterNotice("Đã lưu đội hình tham dự thành công!");

      setApprovedRosterStatuses((prev) => ({
        ...prev,
        [currentTeamId]: {
          loaded: true,
          hasPlayer: updated.members.some((m) => m.role_in_team === "PLAYER"),
        },
      }));
    } catch (reason) {
      if (tournamentViewVersion.current !== currentTournamentVersion) return;
      if (rosterTeamVersion.current !== currentTeamVersion || activeRosterTeamIdRef.current !== currentTeamId) return;

      if (reason instanceof RequestError) {
        if (reason.status === 401) {
          handleAuthExpired();
          return;
        }
        if (reason.status === 409) {
          const conflictMsg =
            reason.message || "Xung đột: Giải đấu đã bị khóa hoặc trạng thái đội hình đã thay đổi.";
          const currentSession = sessionVersion.current;
          const [caps, , approvedData] = await Promise.all([
            loadTournamentCapabilities(currentTournamentId, token, currentTournamentVersion, currentSession),
            loadRosterLock(currentTournamentId, currentTournamentVersion),
            loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
            loadTeamRosterData(currentTeamId, currentTournamentVersion, currentTeamVersion, true, currentSession),
          ]);
          if (
            tournamentViewVersion.current === currentTournamentVersion &&
            sessionVersion.current === currentSession &&
            token && approvedData?.list && (caps?.can_manage || caps?.can_lock_roster)
          ) {
            void loadApprovedTeamRosterStatuses(currentTournamentId, approvedData.list, token, currentTournamentVersion, currentSession);
          }
          if (
            tournamentViewVersion.current === currentTournamentVersion &&
            sessionVersion.current === currentSession &&
            rosterTeamVersion.current === currentTeamVersion
          ) {
            setRosterError(conflictMsg);
          }
          return;
        }
      }
      setRosterError((reason as Error).message || "Không thể lưu đội hình.");
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        rosterTeamVersion.current === currentTeamVersion &&
        activeRosterTeamIdRef.current === currentTeamId
      ) {
        setRosterSaving(false);
      }
    }
  };

  const handleLockRoster = async () => {
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;

    const confirmed = window.confirm(
      "Xác nhận khóa đội hình cho giải đấu này?\n\nSau khi khóa:\n- Không thể chỉnh sửa đội hình của các đội.\n- Không thể nhận thêm đơn đăng ký mới.\n- Snapshot đội hình sẽ được cố định để chuẩn bị thi đấu."
    );
    if (!confirmed) return;

    setLockLoading(true);
    setLockError("");
    setLockNotice("");
    try {
      const res = await request<RosterLockRead>(
        `/tournaments/${currentTournamentId}/roster-lock`,
        { method: "POST" },
        startingToken
      );

      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }

      setRosterLock(res);
      setLockNotice("Đã khóa đội hình giải đấu thành công! Snapshot đội hình đã được cố định.");

      const currentSession = sessionVersion.current;
      const [caps, approvedData] = await Promise.all([
        loadTournamentCapabilities(currentTournamentId, token, currentTournamentVersion, currentSession),
        loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
        loadTournaments(),
      ]);

      if (tournamentViewVersion.current !== currentTournamentVersion || sessionVersion.current !== currentSession) return;

      if (token && approvedData?.list && (caps?.can_manage || caps?.can_lock_roster)) {
        void loadApprovedTeamRosterStatuses(currentTournamentId, approvedData.list, token, currentTournamentVersion, currentSession);
      }

      const currentMatches = matchesRef.current;
      const currentListVersion = matchesListVersion.current;
      if (token && currentMatches.length > 0) {
        void loadMatchCapabilitiesForList(
          currentTournamentId,
          currentMatches,
          token,
          currentTournamentVersion,
          currentSession,
          currentListVersion
        );
      }

      if (activeRosterTeamIdRef.current) {
        await loadTeamRosterData(activeRosterTeamIdRef.current, currentTournamentVersion, rosterTeamVersion.current, false, currentSession);
      }
    } catch (reason) {
      if (tournamentViewVersion.current !== currentTournamentVersion) return;

      if (reason instanceof RequestError) {
        if (reason.status === 401) {
          handleAuthExpired();
          return;
        }
        if (reason.status === 409) {
          const conflictMsg =
            reason.message || "Xung đột khi khóa đội hình: Trạng thái giải đấu hoặc đội hình đã thay đổi.";
          const currentSession = sessionVersion.current;
          const [caps, , approvedData] = await Promise.all([
            loadTournamentCapabilities(currentTournamentId, token, currentTournamentVersion, currentSession),
            loadRosterLock(currentTournamentId, currentTournamentVersion),
            loadApprovedTeams(currentTournamentId, approvedTeamsPage, currentTournamentVersion),
          ]);
          if (
            tournamentViewVersion.current === currentTournamentVersion &&
            sessionVersion.current === currentSession &&
            token && approvedData?.list && (caps?.can_manage || caps?.can_lock_roster)
          ) {
            void loadApprovedTeamRosterStatuses(currentTournamentId, approvedData.list, token, currentTournamentVersion, currentSession);
          }
          if (activeRosterTeamIdRef.current) {
            await loadTeamRosterData(activeRosterTeamIdRef.current, currentTournamentVersion, rosterTeamVersion.current, false, currentSession);
          }
          if (tournamentViewVersion.current === currentTournamentVersion && sessionVersion.current === currentSession) {
            setLockError(conflictMsg);
          }
          return;
        }
      }
      setLockError((reason as Error).message || "Không thể khóa đội hình.");
    } finally {
      if (tournamentViewVersion.current === currentTournamentVersion) {
        setLockLoading(false);
      }
    }
  };
  const loadTournamentReferees = async (
    tournamentId: number,
    includeRevoked = refereesIncludeRevoked,
    page = refereesPage,
    authToken = token,
    expectedVersion?: number,
    expectedSessionVersion?: number
  ): Promise<{ list: RefereeAssignment[]; total: number }> => {
    const sessionV = expectedSessionVersion ?? sessionVersion.current;
    const listV = ++refereesListVersion.current;
    if (!authToken) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list: [], total: 0 };
      if (sessionVersion.current !== sessionV || refereesListVersion.current !== listV) return { list: [], total: 0 };
      setReferees([]);
      setRefereesTotal(0);
      setRefereesLoading(false);
      setRefereesError("");
      return { list: [], total: 0 };
    }
    setRefereesLoading(true);
    setRefereesError("");
    try {
      const offset = page * REFEREES_PER_PAGE;
      const params = new URLSearchParams({
        include_revoked: includeRevoked ? "true" : "false",
        offset: String(offset),
        limit: String(REFEREES_PER_PAGE),
      });
      const res = await fetch(`${API}/tournaments/${tournamentId}/referees?${params}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string | ValidationError[] } | null;
        const detail = body?.detail;
        const msg =
          typeof detail === "string"
            ? detail
            : Array.isArray(detail)
              ? detail.map((item) => item.msg ?? "Dữ liệu không hợp lệ").join("; ")
              : "Không thể tải danh sách trọng tài.";
        throw new RequestError(msg, res.status);
      }
      const totalHeader = res.headers.get("X-Total-Count");
      const list = (await res.json()) as RefereeAssignment[];
      const total = totalHeader !== null ? Number(totalHeader) : list.length;
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list, total };
      if (sessionVersion.current !== sessionV || refereesListVersion.current !== listV) return { list, total };
      setReferees(list);
      setRefereesTotal(Number.isNaN(total) ? list.length : total);
      setRefereesLoaded(true);
      return { list, total: Number.isNaN(total) ? list.length : total };
    } catch (reason) {
      if (expectedVersion !== undefined && tournamentViewVersion.current !== expectedVersion) return { list: [], total: 0 };
      if (sessionVersion.current !== sessionV || refereesListVersion.current !== listV) return { list: [], total: 0 };
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return { list: [], total: 0 };
      }
      setRefereesLoaded(true);
      if (reason instanceof RequestError && reason.status === 403) {
        setReferees([]);
        setRefereesTotal(0);
        setRefereesError(reason.message || "Bạn không có quyền quản lý trọng tài của giải đấu này.");
        void loadTournamentCapabilities(tournamentId, authToken, expectedVersion, sessionV);
        return { list: [], total: 0 };
      }
      setRefereesError((reason as Error).message || "Không thể tải danh sách trọng tài.");
      return { list: [], total: 0 };
    } finally {
      if (
        (expectedVersion === undefined || tournamentViewVersion.current === expectedVersion) &&
        sessionVersion.current === sessionV &&
        refereesListVersion.current === listV
      ) {
        setRefereesLoading(false);
      }
    }
  };

  const handleRefereesIncludeRevokedChange = async (nextInclude: boolean) => {
    setRefereesIncludeRevoked(nextInclude);
    setRefereesPage(0);
    if (!selectedTournament || !token) return;
    await loadTournamentReferees(
      selectedTournament.tournament_id,
      nextInclude,
      0,
      token,
      tournamentViewVersion.current,
      sessionVersion.current
    );
  };

  const handleRefereesPageChange = async (newPage: number) => {
    if (!selectedTournament || !token) return;
    setRefereesPage(newPage);
    await loadTournamentReferees(
      selectedTournament.tournament_id,
      refereesIncludeRevoked,
      newPage,
      token,
      tournamentViewVersion.current,
      sessionVersion.current
    );
  };

  const handleSearchRefereeCandidates = async (e?: FormEvent<HTMLFormElement>) => {
    if (e) e.preventDefault();
    if (!token || !selectedTournament) return;
    const trimmed = refereeSearchQuery.trim();
    if (trimmed.length < 2) {
      setRefereeSearchError("Nhập ít nhất 2 ký tự (username hoặc họ tên) để tìm người dùng.");
      setRefereeCandidates([]);
      setRefereeSearchSubmitted(false);
      return;
    }
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const searchV = ++refereeSearchVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;

    setRefereeSearchLoading(true);
    setRefereeSearchError("");
    setRefereeSearchSubmitted(false);
    try {
      const params = new URLSearchParams({ q: trimmed, limit: "10" });
      const list = await request<RefereeCandidate[]>(
        `/tournaments/${tid}/referees/candidates?${params}`,
        {},
        startingToken
      );
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeSearchVersion.current !== searchV
      ) {
        return;
      }
      setRefereeCandidates(list);
      setRefereeSearchSubmitted(true);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeSearchVersion.current !== searchV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRefereeCandidates([]);
      setRefereeSearchSubmitted(false);
      setRefereeSearchError((reason as Error).message || "Không thể tìm kiếm người dùng.");
      if (reason instanceof RequestError && reason.status === 403) {
        void loadTournamentCapabilities(tid, startingToken, version, sessionV);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV &&
        refereeSearchVersion.current === searchV
      ) {
        setRefereeSearchLoading(false);
      }
    }
  };

  const handleSelectRefereeCandidate = (candidate: RefereeCandidate) => {
    setSelectedRefereeCandidate(candidate);
    setRefereeUserIdInput(String(candidate.user_id));
    setRefereeFormError("");
    setRefereesNotice("");
  };

  const handleGrantReferee = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !selectedTournament) return;
    if (refereeGrantInFlightRef.current || refereeGrantLoading) return;

    const rawId = refereeUserIdInput.trim();
    if (!/^[1-9]\d*$/.test(rawId)) {
      setRefereeFormError("Vui lòng nhập User ID hợp lệ (số nguyên dương) hoặc chọn từ kết quả tìm kiếm.");
      return;
    }
    const userIdNum = Number(rawId);
    if (!Number.isSafeInteger(userIdNum) || userIdNum <= 0 || userIdNum > 2147483647) {
      setRefereeFormError("User ID vượt quá giới hạn cho phép.");
      return;
    }

    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const grantV = ++refereeGrantVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;

    refereeGrantInFlightRef.current = true;
    setRefereeGrantLoading(true);
    setRefereeFormError("");
    setRefereesNotice("");
    try {
      const created = await request<RefereeAssignment>(
        `/tournaments/${tid}/referees`,
        {
          method: "POST",
          body: JSON.stringify({ user_id: userIdNum }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeGrantVersion.current !== grantV
      ) {
        return;
      }
      setRefereeUserIdInput("");
      setSelectedRefereeCandidate(null);
      setRefereeFormError("");
      setRefereesNotice(`Đã cấp quyền trọng tài cho ${created.username} (#${created.user_id}) thành công.`);
      await loadTournamentReferees(tid, refereesIncludeRevoked, refereesPage, startingToken, version, sessionV);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeGrantVersion.current !== grantV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRefereeFormError((reason as Error).message || "Không thể cấp quyền trọng tài.");
      if (reason instanceof RequestError && reason.status === 403) {
        await loadTournamentCapabilities(tid, startingToken, version, sessionV);
      } else if (reason instanceof RequestError && reason.status === 409) {
        await Promise.all([
          loadTournamentCapabilities(tid, startingToken, version, sessionV),
          loadTournamentReferees(tid, refereesIncludeRevoked, refereesPage, startingToken, version, sessionV),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV &&
        refereeGrantVersion.current === grantV
      ) {
        refereeGrantInFlightRef.current = false;
        setRefereeGrantLoading(false);
      }
    }
  };

  const handleRevokeReferee = async (ref: RefereeAssignment) => {
    if (!token || !selectedTournament) return;
    if (refereeRevokeInFlightRef.current !== null || refereeRevokingId !== null) return;
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn thu hồi quyền trọng tài của "${ref.username}" (#${ref.user_id}) trong giải đấu này?`
      )
    ) {
      return;
    }

    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const revokeV = ++refereeRevokeVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;

    refereeRevokeInFlightRef.current = ref.assignment_id;
    setRefereeRevokingId(ref.assignment_id);
    setRefereesError("");
    setRefereesNotice("");
    try {
      const revoked = await request<RefereeAssignment>(
        `/tournaments/${tid}/referees/${ref.assignment_id}`,
        { method: "DELETE" },
        startingToken
      );
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeRevokeVersion.current !== revokeV
      ) {
        return;
      }
      const nextPage =
        !refereesIncludeRevoked && referees.length === 1 && refereesPage > 0 ? refereesPage - 1 : refereesPage;
      setRefereesPage(nextPage);
      setRefereesNotice(`Đã thu hồi quyền trọng tài của ${revoked.username}.`);
      await loadTournamentReferees(tid, refereesIncludeRevoked, nextPage, startingToken, version, sessionV);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        refereeRevokeVersion.current !== revokeV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      if (reason instanceof RequestError && reason.status === 409) {
        // Per W47-01 contract: 409 on revoke means already revoked -> treat as done and refresh list.
        setRefereesNotice(`Quyền trọng tài của ${ref.username} đã được thu hồi trước đó. Đã tải lại danh sách.`);
        await Promise.all([
          loadTournamentReferees(tid, refereesIncludeRevoked, refereesPage, startingToken, version, sessionV),
          loadTournamentCapabilities(tid, startingToken, version, sessionV),
        ]);
        return;
      }
      setRefereesError((reason as Error).message || "Không thể thu hồi quyền trọng tài.");
      if (reason instanceof RequestError && reason.status === 403) {
        await loadTournamentCapabilities(tid, startingToken, version, sessionV);
      } else if (reason instanceof RequestError && reason.status === 404) {
        await loadTournamentReferees(tid, refereesIncludeRevoked, refereesPage, startingToken, version, sessionV);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV &&
        refereeRevokeVersion.current === revokeV
      ) {
        refereeRevokeInFlightRef.current = null;
        setRefereeRevokingId(null);
      }
    }
  };

  const retryTournamentCapabilities = async (tournament: Tournament) => {
    const version = tournamentViewVersion.current;
    const currentSession = sessionVersion.current;
    const currentToken = token;
    const caps = await loadTournamentCapabilities(tournament.tournament_id, currentToken, version, currentSession);
    if (tournamentViewVersion.current !== version || sessionVersion.current !== currentSession || token !== currentToken) return;
    if (currentToken && caps?.can_manage) {
      void loadTournamentReferees(tournament.tournament_id, refereesIncludeRevoked, refereesPage, currentToken, version, currentSession);
    }
    let teamsToCheck = approvedTeams;
    if (teamsToCheck.length === 0) {
      const approvedData = await loadApprovedTeams(tournament.tournament_id, approvedTeamsPage, version);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== currentSession || token !== currentToken) return;
      teamsToCheck = approvedData.list;
    }
    if (currentToken && teamsToCheck.length > 0 && (caps?.can_manage || caps?.can_lock_roster)) {
      await loadApprovedTeamRosterStatuses(tournament.tournament_id, teamsToCheck, currentToken, version, currentSession);
    }
  };

  const reloadTournamentDetailsData = async (tournament: Tournament) => {
    const version = tournamentViewVersion.current;
    const currentSession = sessionVersion.current;
    const currentToken = token;
    setRegistrationError("");
    const managedTeams = await loadManagedTeamsForTournament(tournament.game_id, currentToken, version, currentSession);
    if (tournamentViewVersion.current !== version || sessionVersion.current !== currentSession || token !== currentToken) return;
    const [caps, approvedData] = await Promise.all([
      loadTournamentCapabilities(tournament.tournament_id, currentToken, version, currentSession),
      loadApprovedTeams(tournament.tournament_id, approvedTeamsPage, version),
      loadTournamentRegistrations(tournament.tournament_id, registrationStatusFilter, currentToken, version, managedTeams, registrationPage, currentSession),
      loadRosterLock(tournament.tournament_id, version),
      loadTournamentStages(tournament.tournament_id, version, currentSession),
      loadTournamentMatches(tournament.tournament_id, matchStageFilter, matchTeamFilter, matchStatusFilter, matchesPage, currentToken, version, currentSession),
      loadTournamentBracketAndStandings(tournament.tournament_id, currentToken, version, currentSession),
    ]);
    if (tournamentViewVersion.current !== version || sessionVersion.current !== currentSession || token !== currentToken) return;
    const effectiveCaps = caps ?? tournamentCapabilities;
    if (currentToken && effectiveCaps?.can_manage) {
      void loadTournamentReferees(tournament.tournament_id, refereesIncludeRevoked, refereesPage, currentToken, version, currentSession);
    }
    if (currentToken && approvedData?.list && (effectiveCaps?.can_manage || effectiveCaps?.can_lock_roster)) {
      await loadApprovedTeamRosterStatuses(tournament.tournament_id, approvedData.list, currentToken, version, currentSession);
    }
    if (activeRosterTeamIdRef.current) {
      await loadTeamRosterData(activeRosterTeamIdRef.current, version, rosterTeamVersion.current, false, currentSession);
    }
  };

  useEffect(() => {
    if (!selectedTournament) return;
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    resetRefereesState();
    if (!token) {
      setTournamentCapabilities(null);
      setCapabilityError("");
      setRegistrations([]);
      setAllTournamentRegistrations([]);
      setRegistrationTotal(0);
      setRegistrationPage(0);
      setManagedTeamsForTournament([]);
      setRegistrationError("");
      setRegistrationNotice("");
      resetRosterState();
      resetStagesAuthState();
      resetMatchesAuthState();
      resetBracketAuthState();
      setLockError("");
      setLockNotice("");
      setApprovedRosterStatuses({});
      void Promise.all([
        loadApprovedTeams(selectedTournament.tournament_id, approvedTeamsPage, version),
        loadRosterLock(selectedTournament.tournament_id, version),
        loadTournamentStages(selectedTournament.tournament_id, version, sessionV),
        loadTournamentMatches(
          selectedTournament.tournament_id,
          matchStageFilter,
          matchTeamFilter,
          matchStatusFilter,
          matchesPage,
          "",
          version,
          sessionV
        ),
        loadTournamentBracketAndStandings(
          selectedTournament.tournament_id,
          "",
          version,
          sessionV
        ),
      ]);
      return;
    }
    void (async () => {
      const managedTeams = await loadManagedTeamsForTournament(selectedTournament.game_id, token, version, sessionV);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      const [, caps, approvedData] = await Promise.all([
        loadTournamentRegistrations(selectedTournament.tournament_id, registrationStatusFilter, token, version, managedTeams, registrationPage, sessionV),
        loadTournamentCapabilities(selectedTournament.tournament_id, token, version, sessionV).then((loadedCaps) => {
          if (
            token &&
            loadedCaps?.can_manage &&
            tournamentViewVersion.current === version &&
            sessionVersion.current === sessionV
          ) {
            void loadTournamentReferees(selectedTournament.tournament_id, false, 0, token, version, sessionV);
          }
          return loadedCaps;
        }),
        loadApprovedTeams(selectedTournament.tournament_id, approvedTeamsPage, version),
        loadRosterLock(selectedTournament.tournament_id, version),
        loadTournamentStages(selectedTournament.tournament_id, version, sessionV),
        loadTournamentMatches(selectedTournament.tournament_id, matchStageFilter, matchTeamFilter, matchStatusFilter, matchesPage, token, version, sessionV),
        loadTournamentBracketAndStandings(selectedTournament.tournament_id, token, version, sessionV),
      ]);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      if (token && approvedData?.list && (caps?.can_manage || caps?.can_lock_roster)) {
        void loadApprovedTeamRosterStatuses(selectedTournament.tournament_id, approvedData.list, token, version, sessionV);
      }
      if (activeRosterTeamIdRef.current) {
        await loadTeamRosterData(activeRosterTeamIdRef.current, version, rosterTeamVersion.current, false, sessionV);
      }
    })();
  }, [token]);

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedTournament) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTourneyId = selectedTournament.tournament_id;
    const currentGameId = selectedTournament.game_id;
    const currentTourneyVersion = tournamentViewVersion.current;

    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationNotice("");
    const form = new FormData(event.currentTarget);
    const teamId = Number(form.get("team_id"));
    if (!teamId) {
      setRegistrationLoading(false);
      return;
    }
    try {
      await request<TournamentRegistrationItem>(`/tournaments/${currentTourneyId}/registrations`, {
        method: "POST",
        body: JSON.stringify({ team_id: teamId }),
      }, startingToken);

      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }

      setRegistrationNotice("Đã gửi đơn đăng ký thành công.");
      await Promise.all([
        loadTournamentRegistrations(currentTourneyId, registrationStatusFilter, startingToken, currentTourneyVersion, undefined, registrationPage, startingSession),
        loadManagedTeamsForTournament(currentGameId, startingToken, currentTourneyVersion, startingSession),
      ]);
    } catch (reason) {
      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRegistrationError((reason as Error).message);
    } finally {
      if (
        sessionVersion.current === startingSession &&
        tournamentViewVersion.current === currentTourneyVersion
      ) {
        setRegistrationLoading(false);
      }
    }
  };

  const cancelRegistration = async (registrationId: number) => {
    if (!token || !selectedTournament) return;
    if (!window.confirm("Bạn có chắc chắn muốn hủy đơn đăng ký này?")) return;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTourneyId = selectedTournament.tournament_id;
    const currentGameId = selectedTournament.game_id;
    const currentTourneyVersion = tournamentViewVersion.current;

    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationNotice("");
    try {
      await request<TournamentRegistrationItem>(`/tournaments/${currentTourneyId}/registrations/${registrationId}/cancel`, {
        method: "POST",
      }, startingToken);

      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }

      setRegistrationNotice("Đã hủy đơn đăng ký.");
      await Promise.all([
        loadTournamentRegistrations(currentTourneyId, registrationStatusFilter, startingToken, currentTourneyVersion, undefined, registrationPage, startingSession),
        loadManagedTeamsForTournament(currentGameId, startingToken, currentTourneyVersion, startingSession),
      ]);
    } catch (reason) {
      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRegistrationError((reason as Error).message);
    } finally {
      if (
        sessionVersion.current === startingSession &&
        tournamentViewVersion.current === currentTourneyVersion
      ) {
        setRegistrationLoading(false);
      }
    }
  };

  const decideRegistration = async (registrationId: number, status: "APPROVED" | "REJECTED") => {
    if (!token || !selectedTournament) return;
    let rejectionReason: string | undefined = undefined;
    if (status === "REJECTED") {
      const reason = window.prompt("Nhập lý do từ chối (tùy chọn, tối đa 500 ký tự):");
      if (reason === null) return;
      if (reason.trim()) rejectionReason = reason.trim().slice(0, 500);
    }
    const startingSession = sessionVersion.current;
    const startingToken = token;
    const currentTourneyId = selectedTournament.tournament_id;
    const currentTourneyVersion = tournamentViewVersion.current;

    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationNotice("");
    try {
      const body: { status: "APPROVED" | "REJECTED"; rejection_reason?: string } = { status };
      if (rejectionReason) body.rejection_reason = rejectionReason;
      await request<TournamentRegistrationItem>(`/tournaments/${currentTourneyId}/registrations/${registrationId}/decision`, {
        method: "POST",
        body: JSON.stringify(body),
      }, startingToken);

      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }

      setRegistrationNotice(status === "APPROVED" ? "Đã duyệt đơn đăng ký." : "Đã từ chối đơn đăng ký.");
      const [, approvedData, caps] = await Promise.all([
        loadTournamentRegistrations(currentTourneyId, registrationStatusFilter, startingToken, currentTourneyVersion, undefined, registrationPage, startingSession),
        loadApprovedTeams(currentTourneyId, approvedTeamsPage, currentTourneyVersion),
        loadTournamentCapabilities(currentTourneyId, startingToken, currentTourneyVersion, startingSession),
      ]);
      if (
        sessionVersion.current === startingSession &&
        token === startingToken &&
        tournamentViewVersion.current === currentTourneyVersion &&
        approvedData?.list &&
        (caps?.can_manage || caps?.can_lock_roster)
      ) {
        void loadApprovedTeamRosterStatuses(currentTourneyId, approvedData.list, startingToken, currentTourneyVersion, startingSession);
      }
    } catch (reason) {
      if (
        sessionVersion.current !== startingSession ||
        token !== startingToken ||
        tournamentViewVersion.current !== currentTourneyVersion
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setRegistrationError((reason as Error).message);
    } finally {
      if (
        sessionVersion.current === startingSession &&
        tournamentViewVersion.current === currentTourneyVersion
      ) {
        setRegistrationLoading(false);
      }
    }
  };

  const handleRegistrationFilterChange = async (status: string) => {
    setRegistrationStatusFilter(status);
    setRegistrationPage(0);
    if (!selectedTournament || !token) return;
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    await loadTournamentRegistrations(
      selectedTournament.tournament_id,
      status,
      token,
      version,
      undefined,
      0,
      sessionV,
      true
    );
  };

  const isSupportedBracketTeamCount = (count: number): boolean =>
    count >= 2 && count <= 64 && (count & (count - 1)) === 0;

  const isStageNonEmpty = (stageId: number): boolean =>
    (stageMatchCounts[stageId] ?? 0) > 0 || matches.some((m) => m.stage_id === stageId);

  useEffect(() => {
    if (!selectedTournament || !tournamentCapabilities?.can_manage || stages.length === 0) {
      setStageMatchCounts({});
      return;
    }
    const tid = selectedTournament.tournament_id;
    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    let cancelled = false;
    void (async () => {
      const counts: Record<number, number> = {};
      await Promise.all(
        stages.map(async (st) => {
          try {
            const res = await fetch(`${API}/tournaments/${tid}/matches?stage_id=${st.stage_id}&limit=1`);
            if (res.ok) {
              const totalHeader = res.headers.get("X-Total-Count");
              if (totalHeader !== null) {
                counts[st.stage_id] = Number(totalHeader);
              } else {
                const list = (await res.json()) as MatchItem[];
                counts[st.stage_id] = list.length;
              }
            }
          } catch {
            // fallback to matches state if fetch fails
          }
        })
      );
      if (cancelled || tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      setStageMatchCounts(counts);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedTournament?.tournament_id, tournamentCapabilities?.can_manage, stages, matchesTotal]);

  useEffect(() => {
    if (allApprovedTeams.length === 0) {
      if (bracketTeamOrder.length > 0) {
        bracketRequestVersion.current += 1;
        setBracketPreview(null);
        setBracketPreviewExpiresAt(null);
        setBracketTeamOrder([]);
      }
      return;
    }
    const nextById = new Map(allApprovedTeams.map((t) => [t.team_id, t]));
    const sameSet =
      bracketTeamOrder.length === allApprovedTeams.length &&
      bracketTeamOrder.every((t) => nextById.has(t.team_id));
    if (sameSet) {
      const updated = bracketTeamOrder.map((t) => nextById.get(t.team_id) ?? t);
      const changed = updated.some((t, idx) => t !== bracketTeamOrder[idx]);
      if (changed) {
        setBracketTeamOrder(updated);
      }
      return;
    }
    bracketRequestVersion.current += 1;
    setBracketPreview(null);
    setBracketPreviewExpiresAt(null);
    setBracketTeamOrder([...allApprovedTeams]);
  }, [allApprovedTeams]);

  useEffect(() => {
    if (stages.length === 0) {
      if (selectedBracketStageId !== "") {
        setSelectedBracketStageId("");
        bracketRequestVersion.current += 1;
        setBracketPreview(null);
        setBracketPreviewExpiresAt(null);
      }
      return;
    }
    const exists = stages.some((s) => String(s.stage_id) === selectedBracketStageId);
    if (!exists) {
      const preferredStage = stages.find((s) => !isStageNonEmpty(s.stage_id)) ?? stages[0];
      setSelectedBracketStageId(String(preferredStage.stage_id));
      bracketRequestVersion.current += 1;
      setBracketPreview(null);
      setBracketPreviewExpiresAt(null);
      return;
    }
    if (
      !userSelectedBracketStageRef.current &&
      bracketPreview === null &&
      isStageNonEmpty(Number(selectedBracketStageId))
    ) {
      const emptyStage = stages.find((s) => !isStageNonEmpty(s.stage_id));
      if (emptyStage && String(emptyStage.stage_id) !== selectedBracketStageId) {
        setSelectedBracketStageId(String(emptyStage.stage_id));
      }
    }
  }, [stages, selectedBracketStageId, stageMatchCounts, matches, bracketPreview]);

  const invalidateBracketPreview = (reasonNotice?: string) => {
    bracketRequestVersion.current += 1;
    if (bracketPreview !== null && reasonNotice) {
      setBracketNotice(reasonNotice);
    }
    setBracketPreview(null);
    setBracketPreviewExpiresAt(null);
  };

  const handleBracketStageChange = (nextStageId: string) => {
    userSelectedBracketStageRef.current = true;
    setSelectedBracketStageId(nextStageId);
    setBracketError("");
    invalidateBracketPreview("Stage đã thay đổi. Vui lòng xem lại preview trước khi tạo bracket.");
  };

  const handleMoveBracketTeam = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= bracketTeamOrder.length) return;
    setBracketTeamOrder((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
    setBracketError("");
    invalidateBracketPreview("Thứ tự đội đã thay đổi. Vui lòng xem lại preview trước khi tạo bracket.");
  };

  const handleResetBracketOrder = () => {
    setBracketTeamOrder([...allApprovedTeams]);
    setBracketError("");
    invalidateBracketPreview("Đã đặt lại thứ tự mặc định. Vui lòng xem lại preview trước khi tạo bracket.");
  };

  const handlePreviewBracket = async () => {
    if (!token || !selectedTournament) return;
    if (!selectedBracketStageId) {
      setBracketError("Vui lòng chọn vòng đấu (stage) trống để tạo bracket.");
      return;
    }
    if (!isSupportedBracketTeamCount(bracketTeamOrder.length)) {
      setBracketError(
        `Số đội đã duyệt hiện tại là ${bracketTeamOrder.length}. Chỉ hỗ trợ lũy thừa của 2 từ 2 đến 64 đội (2, 4, 8, 16, 32, 64).`
      );
      return;
    }

    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const reqVersion = ++bracketRequestVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;
    const stageIdNum = Number(selectedBracketStageId);
    const teamIds = bracketTeamOrder.map((t) => t.team_id);

    setBracketPreviewLoading(true);
    setBracketError("");
    setBracketNotice("");
    try {
      const data = await request<BracketPreviewRead>(
        `/tournaments/${tid}/bracket/preview`,
        {
          method: "POST",
          body: JSON.stringify({ stage_id: stageIdNum, team_ids: teamIds }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        bracketRequestVersion.current !== reqVersion
      ) {
        return;
      }
      setBracketPreview(data);
      setBracketPreviewExpiresAt(Date.now() + data.expires_in * 1000);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        bracketRequestVersion.current !== reqVersion
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setBracketPreview(null);
      setBracketPreviewExpiresAt(null);
      setBracketError((reason as Error).message || "Không thể xem trước bracket.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        await Promise.all([
          loadTournamentCapabilities(tid, startingToken, version, sessionV),
          loadTournamentMatches(tid, matchStageFilter, matchTeamFilter, matchStatusFilter, matchesPage, startingToken, version, sessionV),
          loadTournamentBracketAndStandings(tid, startingToken, version, sessionV),
        ]);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV &&
        bracketRequestVersion.current === reqVersion
      ) {
        setBracketPreviewLoading(false);
      }
    }
  };

  const handleCreateBracket = async () => {
    if (!token || !selectedTournament || !bracketPreview) return;
    if (bracketPreviewExpiresAt !== null && Date.now() >= bracketPreviewExpiresAt) {
      setBracketPreview(null);
      setBracketPreviewExpiresAt(null);
      setBracketError("Preview token đã hết hạn. Vui lòng bấm Xem trước cặp đấu lại.");
      return;
    }

    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;

    setBracketCreateLoading(true);
    setBracketError("");
    setBracketNotice("");
    try {
      const created = await request<BracketRead>(
        `/tournaments/${tid}/bracket`,
        {
          method: "POST",
          body: JSON.stringify({
            stage_id: bracketPreview.stage_id,
            team_ids: bracketPreview.team_ids,
            preview_token: bracketPreview.preview_token,
          }),
        },
        startingToken
      );
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV
      ) {
        return;
      }
      setCreatedBracket(created);
      setBracketData(created);
      setBracketPreview(null);
      setBracketPreviewExpiresAt(null);
      setBracketNotice(`Đã tạo bracket thành công (${created.matches.length} trận đấu).`);
      await Promise.all([
        loadTournamentCapabilities(tid, startingToken, version, sessionV),
        loadTournamentMatches(tid, matchStageFilter, matchTeamFilter, matchStatusFilter, 0, startingToken, version, sessionV),
        loadTournamentStages(tid, version, sessionV),
        loadTournamentBracketAndStandings(tid, startingToken, version, sessionV),
      ]);
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      if (reason instanceof RequestError && reason.status === 409) {
        setBracketPreview(null);
        setBracketPreviewExpiresAt(null);
      }
      setBracketError((reason as Error).message || "Không thể tạo bracket.");
      if (reason instanceof RequestError && reason.status === 409) {
        await Promise.all([
          loadTournamentCapabilities(tid, startingToken, version, sessionV),
          loadTournamentMatches(tid, matchStageFilter, matchTeamFilter, matchStatusFilter, matchesPage, startingToken, version, sessionV),
          loadTournamentStages(tid, version, sessionV),
          loadTournamentBracketAndStandings(tid, startingToken, version, sessionV),
        ]);
      } else if (reason instanceof RequestError && reason.status === 403) {
        await loadTournamentCapabilities(tid, startingToken, version, sessionV);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV
      ) {
        setBracketCreateLoading(false);
      }
    }
  };

  const viewTournament = async (tournamentId: number, chatTarget?: ChatOpenTarget) => {
    const version = ++tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    setError("");
    setNotice("");
    setRegistrationError("");
    setRegistrationNotice("");
    resetRosterState();
    resetStagesState();
    resetMatchesState();
    resetBracketState();
    resetRefereesState();
    tournamentDeleteVersion.current += 1;
    tournamentDeleteInFlightRef.current = false;
    setTournamentDeleteLoading(false);
    setTournamentDeleteError("");
    setAllApprovedTeamsLoading(true);
    setTournamentCapabilities(null);
    setCapabilityError("");
    setRosterLock(null);
    setLockLoading(false);
    setLockError("");
    setLockNotice("");
    setApprovedRosterStatuses({});
    setRosterStatusWarning("");
    setApprovedTeamsPage(0);
    setApprovedTeamsTotal(0);
    setAllApprovedTeams([]);
    setRegistrationPage(0);
    setRegistrationTotal(0);
    try {
      const tournament = await request<Tournament>(`/tournaments/${tournamentId}`);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      setSelectedTournament(tournament);

      const managedTeamsPromise = loadManagedTeamsForTournament(tournament.game_id, token, version, sessionV);
      const capsPromise = loadTournamentCapabilities(tournamentId, token, version, sessionV).then((caps) => {
        if (
          token &&
          caps?.can_manage &&
          tournamentViewVersion.current === version &&
          sessionVersion.current === sessionV
        ) {
          void loadTournamentReferees(tournamentId, false, 0, token, version, sessionV);
        }
        return caps;
      });
      const approvedPromise = loadApprovedTeams(tournamentId, 0, version);
      const lockPromise = loadRosterLock(tournamentId, version);
      const stagesPromise = loadTournamentStages(tournamentId, version, sessionV);
      const matchesPromise = loadTournamentMatches(tournamentId, "", "", "", 0, token, version, sessionV);
      const bracketPromise = loadTournamentBracketAndStandings(tournamentId, token, version, sessionV);

      const [managedTeams, caps, approvedData] = await Promise.all([
        managedTeamsPromise,
        capsPromise,
        approvedPromise,
        lockPromise,
        stagesPromise,
        matchesPromise,
        bracketPromise,
      ]);
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;

      if (chatTarget) {
        setPendingChatScroll({ target: chatTarget, viewVersion: version, sessionVersion: sessionV });
      }

      if (token && approvedData?.list && (caps?.can_manage || caps?.can_lock_roster)) {
        void loadApprovedTeamRosterStatuses(tournamentId, approvedData.list, token, version, sessionV);
      }

      await loadTournamentRegistrations(tournamentId, registrationStatusFilter, token, version, managedTeams, 0, sessionV);
    } catch (reason) {
      if (tournamentViewVersion.current !== version || sessionVersion.current !== sessionV) return;
      setError((reason as Error).message);
    }
  };

  const submitTournament = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setError("");
    setNotice("");
    setTournamentLoading(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = {
      name: form.get("name"), game_id: Number(form.get("game_id")),
      area_id: form.get("area_id") ? Number(form.get("area_id")) : null,
      format: form.get("format"), start_date: form.get("start_date"),
      end_date: form.get("end_date") || null, description: form.get("description") || null,
    };
    try {
      await request<Tournament>("/tournaments", { method: "POST", body: JSON.stringify(body) }, token);
      formElement.reset();
      await loadTournaments();
      setNotice("Đã tạo giải đấu mới.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setTournamentLoading(false);
    }
  };

  const changeTournamentStatus = async (status: string) => {
    if (!token || !selectedTournament) return;
    const currentTournamentId = selectedTournament.tournament_id;
    const currentTournamentVersion = tournamentViewVersion.current;
    const startingSession = sessionVersion.current;
    const startingToken = token;
    setTournamentLoading(true);
    setError("");
    try {
      const updated = await request<Tournament>(`/tournaments/${currentTournamentId}/status`, {
        method: "POST", body: JSON.stringify({ status }),
      }, startingToken);
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      setSelectedTournament(updated);
      if (status === "COMPLETED" || status === "CANCELLED") {
        setIsCreatingMatch(false);
        setEditingMatchId(null);
        setEditingSource(null);
        setEditingMatchEditableFields([]);
        setScoringMatchId(null);
        setScoringSource(null);
        setScoreTeam1Input("");
        setScoreTeam2Input("");
        setResultFormError("");
      }
      const currentMatches = matchesRef.current;
      const currentListVersion = matchesListVersion.current;
      const updatedCaps = await loadTournamentCapabilities(
        updated.tournament_id,
        startingToken,
        currentTournamentVersion,
        startingSession
      );
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession ||
        token !== startingToken
      ) {
        return;
      }
      if (updatedCaps?.can_manage) {
        await loadTournamentReferees(
          updated.tournament_id,
          refereesIncludeRevoked,
          refereesPage,
          startingToken,
          currentTournamentVersion,
          startingSession
        );
      }
      if (currentMatches.length > 0) {
        await loadMatchCapabilitiesForList(
          updated.tournament_id,
          currentMatches,
          startingToken,
          currentTournamentVersion,
          startingSession,
          currentListVersion
        );
      }
      await loadTournamentBracketAndStandings(
        updated.tournament_id,
        startingToken,
        currentTournamentVersion,
        startingSession
      );
      await loadRosterLock(updated.tournament_id, currentTournamentVersion);
      await loadTournaments();
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setNotice(`Đã chuyển trạng thái giải sang ${status}.`);
      }
    } catch (reason) {
      if (
        tournamentViewVersion.current !== currentTournamentVersion ||
        sessionVersion.current !== startingSession
      ) {
        return;
      }
      setError((reason as Error).message);
    } finally {
      if (
        tournamentViewVersion.current === currentTournamentVersion &&
        sessionVersion.current === startingSession
      ) {
        setTournamentLoading(false);
      }
    }
  };

  const updateTournament = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedTournament) return;
    setTournamentLoading(true);
    const form = new FormData(event.currentTarget);
    const nullableFields = ["end_date", "description", "area_id"];
    const editable = tournamentCapabilities?.editable_fields ?? [];
    const body: Record<string, string | number | null> = {};
    for (const [key, value] of form.entries()) {
      if (!editable.includes(key)) continue;
      if (value !== "") {
        body[key] = key === "game_id" || key === "area_id" ? Number(value) : String(value);
      } else if (nullableFields.includes(key)) {
        body[key] = null;
      }
    }
    try {
      const updated = await request<Tournament>(`/tournaments/${selectedTournament.tournament_id}`, {
        method: "PATCH", body: JSON.stringify(body),
      }, token);
      setSelectedTournament(updated);
      await loadTournamentCapabilities(updated.tournament_id, token, tournamentViewVersion.current, sessionVersion.current);
      await loadTournaments();
      setNotice("Đã cập nhật thông tin giải đấu.");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setTournamentLoading(false);
    }
  };

  const handleDeleteTournament = async () => {
    if (!token || !selectedTournament) return;
    if (tournamentDeleteInFlightRef.current || tournamentDeleteLoading) return;
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa giải đấu "${selectedTournament.name}"? Chỉ xóa được giải chưa phát sinh dữ liệu và thao tác không thể hoàn tác.`
      )
    ) {
      return;
    }

    const version = tournamentViewVersion.current;
    const sessionV = sessionVersion.current;
    const delV = ++tournamentDeleteVersion.current;
    const startingToken = token;
    const tid = selectedTournament.tournament_id;
    const deletedName = selectedTournament.name;

    tournamentDeleteInFlightRef.current = true;
    setTournamentDeleteLoading(true);
    setTournamentDeleteError("");
    try {
      await request(`/tournaments/${tid}`, { method: "DELETE" }, startingToken);
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        tournamentDeleteVersion.current !== delV
      ) {
        return;
      }
      closeTournamentDetail();
      setNotice(`Đã xóa giải đấu "${deletedName}" thành công.`);
      await loadTournaments();
    } catch (reason) {
      if (
        tournamentViewVersion.current !== version ||
        sessionVersion.current !== sessionV ||
        tournamentDeleteVersion.current !== delV
      ) {
        return;
      }
      if (reason instanceof RequestError && reason.status === 401) {
        handleAuthExpired();
        return;
      }
      setTournamentDeleteError((reason as Error).message || "Không thể xóa giải đấu.");
      if (reason instanceof RequestError && (reason.status === 403 || reason.status === 409)) {
        void loadTournamentCapabilities(tid, startingToken, version, sessionV);
      }
    } finally {
      if (
        tournamentViewVersion.current === version &&
        sessionVersion.current === sessionV &&
        tournamentDeleteVersion.current === delV
      ) {
        tournamentDeleteInFlightRef.current = false;
        setTournamentDeleteLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!pendingChatScroll) return;
    if (
      pendingChatScroll.viewVersion !== tournamentViewVersion.current ||
      pendingChatScroll.sessionVersion !== sessionVersion.current
    ) return;

    const target = pendingChatScroll.target === "bracket"
      ? tournamentBracketRef.current ?? tournamentDetailRef.current
      : tournamentDetailRef.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth" });
  }, [pendingChatScroll]);

  return (
    <>
      {/* Horizontal Top Navigation Bar */}
      <header className="ewc-navbar" aria-label="Thanh điều hướng chính">
        <div className="ewc-nav-left">
          <a className="ewc-logo-wrap navbar-brand-logo" href="#top" title="Nexus Arena">
            <span className="brand-mark">N</span>
            <span className="brand-text">
              <strong>NEXUS</strong>
              <span>ARENA</span>
            </span>
          </a>
        </div>

        <nav className="ewc-nav-center">
          <button
            type="button"
            className={`ewc-item ${activeNav === "home" ? "active" : ""}`}
            onClick={() => {
              setActiveNav("home");
              setShowGamesBar(false);
              setSelectedGameId(null);
              setTournamentGameFilter("");
              setTournamentPage(0);
              const el = document.getElementById("top");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            title="Trang chủ"
          >
            <span className="ewc-icon"><img src="/ewc/icon-home.png" alt="Home" /></span>
            <strong>{t.navHome}</strong>
          </button>

          <button
            type="button"
            className={`ewc-item ${activeNav === "play" || showGamesBar ? "active" : ""}`}
            onClick={() => {
              setActiveNav("play");
              setShowGamesBar((prev) => !prev);
            }}
            title="Play / Giải đấu"
          >
            <span className="ewc-icon"><img src="/ewc/icon-play.png" alt="Play" /></span>
            <strong>{t.navPlay}</strong>
            <span className="nav-chevron">{showGamesBar || activeNav === "play" ? "▴" : "▾"}</span>
          </button>

          <button
            type="button"
            className={`ewc-item ${activeNav === "team" ? "active" : ""}`}
            onClick={() => {
              setActiveNav("team");
              setShowGamesBar(false);
              const el = document.getElementById("teams");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            title="Team / Đội tuyển"
          >
            <span className="ewc-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <strong>{t.navTeam}</strong>
          </button>

          <button
            type="button"
            className={`ewc-item ${activeNav === "news" ? "active" : ""}`}
            onClick={() => {
              setActiveNav("news");
              setShowGamesBar(false);
              const el = document.getElementById("news");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            title="News / Tin tức"
          >
            <span className="ewc-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M18 14h-8" />
                <path d="M15 18h-5" />
                <path d="M10 6h8v4h-8V6Z" />
              </svg>
            </span>
            <strong>{t.navNews}</strong>
          </button>
        </nav>

        <div className="ewc-nav-right">
          <div className="ewc-lang-dropdown-wrapper">
            <button
              className="ewc-lang-block"
              type="button"
              title="Chọn ngôn ngữ / Select Language"
              onClick={() => setLangDropdownOpen((prev) => !prev)}
            >
              <span className="ewc-lang-flag">{currentLang.flag}</span>
              <strong>{currentLang.label}</strong>
              <span className="ewc-lang-caret">▾</span>
            </button>
            {langDropdownOpen && (
              <div className="ewc-lang-menu">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    className={`ewc-lang-item ${lang === item.code ? "is-active" : ""}`}
                    onClick={() => handleSelectLang(item.code)}
                  >
                    <span className="ewc-lang-flag">{item.flag}</span>
                    <span className="ewc-lang-label">{item.label}</span>
                    {lang === item.code && <span className="ewc-lang-check">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {user ? (
            <div
              className="ewc-user-block is-authenticated"
              title={`Tài khoản: ${user.username}`}
              onClick={() => setUserMenuOpen((prev) => !prev)}
              tabIndex={0}
              role="button"
              aria-label="Tài khoản người dùng"
            >
              <span className="ewc-avatar-wrap">
                <img src="/ewc/avatar.png" alt={user.username} className="ewc-avatar-img" />
              </span>
              <strong className="ewc-username">{user.username}</strong>

              {userMenuOpen && (
                <div className="ewc-user-dropdown" onClick={(e) => e.stopPropagation()}>
                  <div className="dropdown-user-info">
                    <strong>{user.username}</strong>
                    <span className="dropdown-role">{user.role}</span>
                    {user.email && <span className="dropdown-email">{user.email}</span>}
                  </div>
                  {adminCapabilities?.can_view_dashboard && (
                    <>
                      <hr className="dropdown-divider" />
                      <button
                        type="button"
                        className="dropdown-logout-btn dropdown-admin-btn"
                        data-testid="dropdown-admin-dashboard-btn"
                        onClick={() => {
                          setUserMenuOpen(false);
                          const el = document.getElementById("admin-dashboard");
                          if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        📊 Bảng điều khiển Quản trị
                      </button>
                    </>
                  )}
                  {adminCapabilities?.can_manage_roles && (
                    <>
                      <hr className="dropdown-divider" />
                      <button
                        type="button"
                        className="dropdown-logout-btn dropdown-admin-btn"
                        data-testid="dropdown-admin-roles-btn"
                        onClick={() => {
                          setUserMenuOpen(false);
                          const el = document.getElementById("admin-roles");
                          if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        🔑 Phân quyền hệ thống
                      </button>
                    </>
                  )}
                  {globalCapabilities?.can_manage_catalog && (
                    <>
                      <hr className="dropdown-divider" />
                      <button
                        type="button"
                        className="dropdown-logout-btn dropdown-admin-btn"
                        onClick={() => {
                          setUserMenuOpen(false);
                          const el = document.getElementById("catalog");
                          if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        ⚙ {t.catalogAdminBtn}
                      </button>
                    </>
                  )}
                  {globalCapabilities?.can_view_audit && (
                    <>
                      <hr className="dropdown-divider" />
                      <button
                        type="button"
                        className="dropdown-logout-btn dropdown-admin-btn"
                        onClick={() => {
                          setUserMenuOpen(false);
                          const el = document.getElementById("audit-logs");
                          if (el) el.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        📋 Nhật ký hoạt động
                      </button>
                    </>
                  )}
                  <hr className="dropdown-divider" />
                  <button
                    type="button"
                    className="dropdown-logout-btn"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                  >
                    {t.navLogout}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a
              href="#login"
              className="ewc-user-block sidebar-login"
              data-testid="sidebar-login"
              role="link"
              title={t.navAccount}
              onClick={(e) => {
                e.preventDefault();
                setError("");
                setNotice("");
                setAuthMode("login");
                setIsAuthModalOpen(true);
              }}
            >
              <span className="ewc-avatar-wrap">
                <img src="/ewc/avatar.png" alt="" className="ewc-avatar-img" />
              </span>
              <strong>{t.navLogin}</strong>
            </a>
          )}
        </div>
      </header>

      {/* Backdrop for Play Mega Menu */}
      {showGamesBar && (
        <div
          className="mega-menu-backdrop"
          onClick={() => {
            setShowGamesBar(false);
            setPublisherMenuOpen(false);
          }}
          aria-hidden="true"
        />
      )}

      {/* Play Mega Menu (As shown in the video) */}
      {showGamesBar && (
        <aside className="play-mega-menu" aria-label="Mega menu tựa game và nhà phát hành">
          {/* Top Bar: Publisher Switcher & Close button */}
          <div className="mega-menu-top">
            <div className="mega-publisher-select-box">
              <span className="mega-pub-label">{t.megaPublisher}</span>
              <div className="mega-pub-dropdown-wrapper">
                <button
                  type="button"
                  className={`mega-pub-btn-trigger ${publisherMenuOpen ? "active" : ""}`}
                  onClick={() => setPublisherMenuOpen((prev) => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={publisherMenuOpen}
                  aria-label="Chọn nhà phát hành"
                >
                  <span className="mega-pub-current-icon">
                    {selectedPublisherId === null ? (
                      <span className="mega-pub-globe">🌐</span>
                    ) : getPublisherLogo(selectedPublisherId) ? (
                      <img
                        src={getPublisherLogo(selectedPublisherId)!}
                        alt="Logo"
                        className="mega-pub-logo-img"
                      />
                    ) : (
                      "🎮"
                    )}
                  </span>
                  <span className="mega-pub-current-name">
                    {selectedPublisherId === null
                      ? t.megaAllPublishers
                      : publishers.find((p) => p.publisher_id === selectedPublisherId)?.name ?? "Chọn NPH"}
                  </span>
                  <span className="mega-pub-caret">{publisherMenuOpen ? "▲" : "▼"}</span>
                </button>

                {publisherMenuOpen && (
                  <div className="mega-pub-dropdown-popover" role="listbox">
                    <button
                      type="button"
                      className={`mega-pub-option ${selectedPublisherId === null ? "selected" : ""}`}
                      onClick={() => {
                        handleSelectPublisher(null);
                        setPublisherMenuOpen(false);
                      }}
                      role="option"
                      aria-selected={selectedPublisherId === null}
                    >
                      <span className="option-icon">🌐</span>
                      <div className="option-body">
                        <strong>Tất cả Nhà phát hành</strong>
                        <small>{t.megaAllGamesCount} ({games.length})</small>
                      </div>
                      {selectedPublisherId === null && <span className="option-check">✓</span>}
                    </button>

                    {publishers.map((pub) => {
                      const isSelected = selectedPublisherId === pub.publisher_id;
                      const count = games.filter((g) => gameMatchesPublisher(g, pub.publisher_id, publishers)).length;
                      const logo = getPublisherLogo(pub.name);
                      return (
                        <button
                          key={pub.publisher_id}
                          type="button"
                          className={`mega-pub-option ${isSelected ? "selected" : ""}`}
                          onClick={() => {
                            handleSelectPublisher(pub.publisher_id);
                            setPublisherMenuOpen(false);
                          }}
                          role="option"
                          aria-selected={isSelected}
                        >
                          <span className="option-icon">
                            {logo ? (
                              <img src={logo} alt={pub.name} className="mega-pub-popover-logo" />
                            ) : (
                              "🎮"
                            )}
                          </span>
                          <div className="option-body">
                            <strong>{pub.name}</strong>
                            <small>{count} {t.megaGamesSuffix}</small>
                          </div>
                          {isSelected && <span className="option-check">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              className="mega-menu-close"
              onClick={() => {
            setShowGamesBar(false);
            setPublisherMenuOpen(false);
          }}
              aria-label="Đóng menu"
            >
              ✕
            </button>
          </div>

          {/* Body: Multi-column navigation + Right showcase card */}
          <div className="mega-menu-body">
            {/* Column 1: TRÒ CHƠI */}
            <div className="mega-col mega-col-games">
              <span className="mega-col-title">{t.megaGames}</span>
              <div className="mega-items-list">
                {catalogLoading && displayedGames.length === 0 && (
                  <p className="muted catalog-loading-text">{t.catalogLoadingText}</p>
                )}
                {!catalogLoading && catalogReloadError && displayedGames.length === 0 && (
                  <div className="catalog-reload">
                    <p className="muted">{t.catalogSubtext}</p>
                    <button type="button" className="button secondary small" onClick={retryCatalogLoad} disabled={catalogLoading}>
                      {t.catalogReload}
                    </button>
                  </div>
                )}
                {displayedGames.map((game) => {
                  const isHovered = activePreviewGame?.slug === game.slug;
                  const isSelected = selectedGameId === game.game_id;
                  return (
                    <button
                      key={game.game_id}
                      type="button"
                      className={`mega-game-item ${isHovered ? "is-hovered" : ""} ${isSelected ? "is-selected" : ""}`}
                      onMouseEnter={() => setHoveredGameSlug(game.slug)}
                      onClick={() => {
                        if (game.publisher_id) {
                          handleSelectPublisher(game.publisher_id);
                        }
                        setSelectedGameId(game.game_id);
                        setTournamentGameFilter(String(game.game_id));
                        setTournamentPage(0);
                        setShowGamesBar(false);
                        const el = document.getElementById("tournaments");
                        if (el) el.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      <span className="mega-game-item-left">
                        {(getGameLogo(game.slug) || getGameLogo(game.name)) ? (
                          <span className="mega-game-logo-wrap">
                            <img
                              src={(getGameLogo(game.slug) || getGameLogo(game.name))!}
                              alt={game.name}
                              className="mega-game-logo"
                            />
                          </span>
                        ) : (
                          <span className="mega-item-badge">{getGameBadge(game.name)}</span>
                        )}
                        <span className="mega-item-name">{game.name}</span>
                      </span>
                      <span className="mega-item-arrow">→</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 2: ESPORTS & GIẢI ĐẤU */}
            <div className="mega-col mega-col-esports">
              <span className="mega-col-title">{t.megaEsports}</span>
              <div className="mega-items-list">
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setSelectedGameId(null);
                    setTournamentGameFilter("");
                    setTournamentPage(0);
                    setShowGamesBar(false);
                    const el = document.getElementById("tournaments");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaAllTournaments}</span>
                  <span className="mega-tag-mini">LIVE</span>
                </button>
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setTournamentStatusFilter("ONGOING");
                    setShowGamesBar(false);
                    const el = document.getElementById("tournaments");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaOngoing}</span>
                </button>
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setTournamentStatusFilter("UPCOMING");
                    setShowGamesBar(false);
                    const el = document.getElementById("tournaments");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaUpcoming}</span>
                </button>
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setTournamentStatusFilter("COMPLETED");
                    setShowGamesBar(false);
                    const el = document.getElementById("tournaments");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaCompleted}</span>
                </button>
              </div>
            </div>

            {/* Column 3: HỆ THỐNG / VẬN HÀNH */}
            <div className="mega-col mega-col-system">
              <span className="mega-col-title">{t.megaSystem}</span>
              <div className="mega-items-list">
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setShowGamesBar(false);
                    setActiveNav("team");
                    const el = document.getElementById("teams");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaManageTeams}</span>
                </button>
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setShowGamesBar(false);
                    setActiveNav("news");
                    const el = document.getElementById("news");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>{t.megaNews}</span>
                  <span className="mega-tag-mini" style={{ background: "rgba(34, 197, 94, 0.2)", color: "#4ade80", borderColor: "rgba(34, 197, 94, 0.4)" }}>MỚI</span>
                </button>
                {globalCapabilities?.can_manage_catalog && (
                  <button
                    type="button"
                    className="mega-link-item"
                    onClick={() => {
                      setShowGamesBar(false);
                      const el = document.getElementById("catalog");
                      if (el) el.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    <span>{t.megaCatalog}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="mega-link-item"
                  onClick={() => {
                    setShowGamesBar(false);
                    setNotice("Hệ thống giải đấu Nexus Arena phiên bản 2.0.");
                  }}
                >
                  <span>{t.megaRules}</span>
                </button>
              </div>
            </div>

            {/* Column 4: Dynamic Showcase Card (Video Reference) */}
            <div className="mega-col-preview">
              <div
                className="mega-preview-card"
                onClick={() => {
                  if (activePreviewGame) {
                    if (activePreviewGame.publisher_id) {
                      handleSelectPublisher(activePreviewGame.publisher_id);
                    }
                    setSelectedGameId(activePreviewGame.game_id);
                    setTournamentGameFilter(String(activePreviewGame.game_id));
                    setTournamentPage(0);
                  }
                  setShowGamesBar(false);
                  const el = document.getElementById("tournaments");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }}
                role="button"
                tabIndex={0}
                aria-label={`${t.megaExploreNow} ${getLocalizedGameName(activePreviewMeta.title, lang)}`}
              >
                <img
                  src={activePreviewMeta.coverImage}
                  alt={activePreviewMeta.title}
                  className="mega-preview-img"
                />
                <div className="mega-preview-card-overlay">
                  <div className="mega-preview-top">
                    <span className="mega-preview-pub">
                      {getPublisherLogo(activePreviewMeta.publisherName) && (
                        <img
                          src={getPublisherLogo(activePreviewMeta.publisherName)!}
                          alt={activePreviewMeta.publisherName}
                          className="preview-pub-logo"
                        />
                      )}
                      {activePreviewMeta.publisherName}
                    </span>
                    <span className="mega-preview-badge">{activePreviewMeta.badge}</span>
                  </div>
                  <div className="mega-preview-bottom">
                    <button
                      type="button"
                      className="button hero-cta mega-preview-cta"
                    >
                      {t.megaExploreNow} <span>↗</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      )}

      <main className="shell">
        <header className="hero" id="top">
          <div className="hero-content">
            <span className="eyebrow">{t.heroEyebrow}</span>
            <h1>{t.heroTitle1}<br /><em>{t.heroTitle2}</em></h1>
            <p>{t.heroDesc}</p>
            <div className="hero-actions">
              <a className="button hero-cta" href="#tournaments">
                {t.heroCta} <span>↗</span>
              </a>
              <span className="hero-date">{t.heroDate}</span>
            </div>
          </div>
        </header>

        {!isAuthModalOpen && (error || notice) && <div className={`${error ? "message error" : "message success"}${error?.startsWith("Không thể tải catalog") ? " catalog-error" : ""}`}>
          <p>{error || notice}</p>
          {error === "Không thể kiểm tra phiên đăng nhập. Hãy thử lại." && <button className="link-button" onClick={() => {
            setError("");
            setAuthCheckAttempt((attempt) => attempt + 1);
          }}>{t.retry}</button>}
        </div>}

        {user && (
          <section className="auth-layout user-profile-layout" id="auth-section">
            <section className="panel auth-panel">
              <div className="panel-title">
                <h2>{t.profileTitle}</h2>
              </div>
              <div className="profile">
                <p><strong>{user.username}</strong></p>
                <p>{user.email ?? t.profileVerifiedEmail} · {t.profileRole}: {user.role}</p>
                <p className="muted">{t.profileSessionNote}</p>
                <div style={{ marginTop: "14px" }}>
                  <button type="button" className="button secondary small" onClick={logout}>{t.navLogout}</button>
                </div>
              </div>
            </section>
          </section>
        )}
    <section id="tournaments" className="tournament-zone">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {selectedGameId
              ? `${t.tournamentsEyebrowGame} ${getLocalizedGameName(games.find((g) => g.game_id === selectedGameId)?.name ?? "", lang).toUpperCase()}`
              : t.tournamentsEyebrowAll}
          </span>
          <h2>
            {selectedGameId
              ? `${t.tournamentsHeadingGame} ${getLocalizedGameName(games.find((g) => g.game_id === selectedGameId)?.name ?? "", lang)}`
              : t.tournamentsHeadingOngoing}
          </h2>
          <p>
            {selectedGameId
              ? `${t.tournamentsSubGame} (${getLocalizedGameName(games.find((g) => g.game_id === selectedGameId)?.name ?? "", lang)})`
              : t.tournamentsSubAll}
          </p>
        </div>
        <span className="section-count">{tournamentTotal} {t.tournamentCountBadge}</span>
      </div>

      {/* When in Play and no game is selected yet, show Game Picker Cards */}
      {activeNav === "play" && selectedGameId === null && (
        <div className="play-game-picker">
          <div className="picker-header">
            <div className="picker-header-text">
              <span className="eyebrow">{t.pickerHeaderEyebrow}</span>
              <h3>{t.pickerTitle}</h3>
              <p>
                {selectedPublisherId !== null
                  ? `Đang hiển thị các tựa game của nhà phát hành: ${publishers.find((p) => p.publisher_id === selectedPublisherId)?.name}`
                  : t.pickerSub}
              </p>
            </div>

            {/* Publisher Filter in Picker */}
            <div className="picker-publisher-filter">
              <span className="picker-filter-label">{t.pickerPublisherLabel}</span>
              <div className="picker-pub-select-wrapper">
                {selectedPublisherId !== null && getPublisherLogo(selectedPublisherId) && (
                  <img
                    src={getPublisherLogo(selectedPublisherId)!}
                    alt="Logo NPH"
                    className="picker-select-current-logo"
                  />
                )}
                <select
                  className="picker-pub-select"
                  aria-label="Lọc theo nhà phát hành"
                  value={selectedPublisherId ?? ""}
                  onChange={(e) => handleSelectPublisher(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">{t.pickerAllPubOption} ({games.length} game)</option>
                  {publishers.map((pub) => {
                    const count = games.filter((g) => gameMatchesPublisher(g, pub.publisher_id, publishers)).length;
                    return (
                      <option key={pub.publisher_id} value={pub.publisher_id}>
                        {pub.name} ({count} game)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {catalogLoading && displayedGames.length === 0 && (
            <p className="muted catalog-loading-text">{t.catalogLoadingText}</p>
          )}
          {!catalogLoading && catalogReloadError && displayedGames.length === 0 && (
            <div className="catalog-reload">
              <p className="muted">{t.catalogSubtext}</p>
              <button type="button" className="button secondary small" onClick={retryCatalogLoad} disabled={catalogLoading}>
                {t.catalogReload}
              </button>
            </div>
          )}
          <div className="picker-grid">
            {displayedGames.map((g) => {
              const pub = publishers.find((p) => p.publisher_id === g.publisher_id);
              return (
                <button
                  key={g.game_id}
                  type="button"
                  className="picker-card"
                  onClick={() => {
                    if (g.publisher_id) {
                      setSelectedPublisherId(g.publisher_id);
                    }
                    setSelectedGameId(g.game_id);
                    setTournamentGameFilter(String(g.game_id));
                    setTournamentPage(0);
                    const el = document.getElementById("tournaments");
                    if (el) el.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <div className="picker-badge">
                    {(getGameLogo(g.slug) || getGameLogo(g.name)) ? (
                      <span className="picker-game-logo-wrap">
                        <img
                          src={(getGameLogo(g.slug) || getGameLogo(g.name))!}
                          alt={g.name}
                          className="picker-game-logo"
                        />
                      </span>
                    ) : (
                      getGameBadge(g.name)
                    )}
                  </div>
                  <div className="picker-info">
                    <strong>
                      {(getGameLogo(g.slug) || getGameLogo(g.name)) && (
                        <img
                          src={(getGameLogo(g.slug) || getGameLogo(g.name))!}
                          alt=""
                          className="picker-title-logo"
                        />
                      )}
                      {g.name}
                    </strong>
                    <span className="picker-pub-tag">
                      {getPublisherLogo(pub?.name) && (
                        <img
                          src={getPublisherLogo(pub?.name)!}
                          alt={pub?.name}
                          className="picker-pub-tag-logo"
                        />
                      )}
                      NPH: {pub?.name ?? "Esports"}
                    </span>
                    <span className="picker-action-link">{t.pickerViewTournaments}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Game Banner */}
      {selectedGameId !== null && (
        <div className="active-game-banner">
          <div className="active-game-badge">
            {(getGameLogo(games.find((g) => g.game_id === selectedGameId)?.slug) || getGameLogo(games.find((g) => g.game_id === selectedGameId)?.name)) ? (
              <span className="active-game-logo-wrap">
                <img
                  src={(getGameLogo(games.find((g) => g.game_id === selectedGameId)?.slug) || getGameLogo(games.find((g) => g.game_id === selectedGameId)?.name))!}
                  alt="Active game logo"
                  className="active-game-banner-logo"
                />
              </span>
            ) : (
              getGameBadge(games.find((g) => g.game_id === selectedGameId)?.name ?? "")
            )}
          </div>
          <div className="active-game-meta">
            <span className="active-game-label">
              {getPublisherLogo(games.find((g) => g.game_id === selectedGameId)?.publisher_id) && (
                <img
                  src={getPublisherLogo(games.find((g) => g.game_id === selectedGameId)?.publisher_id)!}
                  alt="Publisher logo"
                  className="active-game-pub-logo"
                />
              )}
              {t.pickerActiveDiscipline} · {publishers.find((p) => p.publisher_id === games.find((g) => g.game_id === selectedGameId)?.publisher_id)?.name?.toUpperCase() ?? "PLAY ARENA"}
            </span>
            <h3>
              {(getGameLogo(games.find((g) => g.game_id === selectedGameId)?.slug) || getGameLogo(games.find((g) => g.game_id === selectedGameId)?.name)) && (
                <img
                  src={(getGameLogo(games.find((g) => g.game_id === selectedGameId)?.slug) || getGameLogo(games.find((g) => g.game_id === selectedGameId)?.name))!}
                  alt=""
                  className="active-game-heading-logo"
                />
              )}
              {getLocalizedGameName(games.find((g) => g.game_id === selectedGameId)?.name ?? "", lang)}
            </h3>
            <p>
              {t.pickerShowingTournamentsFor} ({publishers.find((p) => p.publisher_id === games.find((g) => g.game_id === selectedGameId)?.publisher_id)?.name ?? "NPH"}).
            </p>
          </div>
          <button
            type="button"
            className="button secondary small active-game-reset"
            onClick={() => {
              setSelectedGameId(null);
              setTournamentGameFilter("");
              setTournamentAreaFilter("");
              setTournamentPage(0);
            }}
          >
            {t.pickerResetBtn}
          </button>
        </div>
      )}
            <div className="tournament-toolbar">
        <label>{t.allGamesFilter}<select
            aria-label="Bộ lọc giải đấu"
            value={tournamentGameFilter}
            onChange={(event) => {
              setTournamentPage(0);
              const val = event.target.value;
              setTournamentGameFilter(val);
              let nextArea = tournamentAreaFilter;
              if (val) {
                const found = games.find((g) => String(g.game_id) === val);
                setSelectedGameId(found ? found.game_id : null);
                if (found && found.publisher_id) {
                  setSelectedPublisherId(found.publisher_id);
                }
                if (tournamentAreaFilter && found) {
                  const currentAreaObj = areas.find(
                    (a) => String(a.area_id) === tournamentAreaFilter || a.code === tournamentAreaFilter
                  );
                  if (currentAreaObj && !isAreaMatchingGame(currentAreaObj, found)) {
                    nextArea = "";
                    setTournamentAreaFilter("");
                  }
                }
              } else {
                setSelectedGameId(null);
              }
              void loadTournaments(0, val, tournamentStatusFilter, nextArea);
            }}
          ><option value="">{t.allGamesFilter}</option>{games.map((game) => <option key={game.game_id} value={game.game_id}>{getLocalizedGameName(game.name, lang)}</option>)}</select></label>
        <label>{t.allStatusesFilter}<select value={tournamentStatusFilter} onChange={(event) => { setTournamentPage(0); setTournamentStatusFilter(event.target.value); void loadTournaments(0, tournamentGameFilter, event.target.value, tournamentAreaFilter); }}><option value="">{t.allStatusesFilter}</option><option value="UPCOMING">{t.statusUpcoming}</option><option value="ONGOING">{t.statusOngoing}</option><option value="COMPLETED">{t.statusCompleted}</option><option value="CANCELLED">{t.statusCancelled}</option></select></label>
        <label>{t.allAreasFilter}<select value={tournamentAreaFilter} onChange={(event) => { setTournamentPage(0); setTournamentAreaFilter(event.target.value); void loadTournaments(0, tournamentGameFilter, tournamentStatusFilter, event.target.value); }}><option value="">{t.allAreasFilter}</option>{tournamentAvailableAreas.map((area) => <option key={area.area_id} value={area.area_id}>{area.flag ? `${area.flag} ` : ""}{area.code} — {getLocalizedRegionCountry(area.code, area.country ?? area.name, lang)}</option>)}</select></label>
        <button className="button secondary" onClick={() => void loadTournaments()} disabled={tournamentLoading}>↻ {t.btnRefresh}</button>
      </div>
      {tournamentError && <div className="inline-error"><span>{tournamentError}</span><button className="link-button" onClick={() => void loadTournaments()}>{t.retry}</button></div>}
      {tournamentLoading && <div className="loading-state"><span className="spinner" /> {t.loadingTournaments}</div>}
      {!tournamentLoading && !tournamentError && tournaments.length === 0 && <div className="empty-state"><strong>{t.emptyTournamentsTitle}</strong><span>{t.emptyTournamentsSub}</span></div>}
      <div className="tournament-grid">{tournaments.map((tournament) => {
        const game = games.find((item) => item.game_id === tournament.game_id);
        const cardGameSlug = getGameCanonicalSlug(game ?? null) || "default";
        const cardGameLogo = getGameLogo(game?.slug || game?.name);
        return <article className={`tournament-card card-game-${cardGameSlug}`} data-tournament-id={tournament.tournament_id} key={tournament.tournament_id} onClick={() => void viewTournament(tournament.tournament_id)}>
          <div className="card-topline"><span className={`status status-${tournament.status.toLowerCase()}`}>{tournament.status === "UPCOMING" ? t.statusCardUpcoming : tournament.status === "ONGOING" ? t.statusCardOngoing : tournament.status === "COMPLETED" ? t.statusCardCompleted : t.statusCardCancelled}</span><span className="tournament-id">#T{String(tournament.tournament_id).padStart(3, "0")}</span></div>
          <h3>{tournament.name}</h3><p className="game-label">{cardGameLogo && <img src={cardGameLogo} alt="" className="card-game-icon" />}{game ? getLocalizedGameName(game.name, lang) : "Esports"} <span>·</span> {tournament.format.replace("_", " ")}</p>
          <div className="card-meta"><span>{t.cardDatePrefix} {new Date(tournament.start_date).toLocaleDateString(t.locale)}</span><span>{tournament.end_date ? `→ ${new Date(tournament.end_date).toLocaleDateString(t.locale)}` : t.cardOpenEnd}</span></div>
          <button className="card-link" onClick={(event) => { event.stopPropagation(); void viewTournament(tournament.tournament_id); }}>{t.cardViewDetails}</button>
        </article>;
      })}</div>
      {tournamentTotal > 6 && <div className="pagination"><button className="button secondary" disabled={tournamentPage === 0 || tournamentLoading} onClick={() => setTournamentPage((page) => page - 1)}>← {t.pagePrev}</button><span>{t.pageLabel} {tournamentPage + 1} / {Math.ceil(tournamentTotal / 6)}</span><button className="button secondary" disabled={(tournamentPage + 1) * 6 >= tournamentTotal || tournamentLoading} onClick={() => setTournamentPage((page) => page + 1)}>{t.pageNext} →</button></div>}
      {globalCapabilityError && <div className="error-banner"><span>{globalCapabilityError}</span><button className="button secondary" onClick={() => void loadGlobalCapabilities()}>{t.retry}</button></div>}

            {globalCapabilities?.can_create_tournament && <details className="tournament-create"><summary><span>+</span> {t.btnCreateTournament}</summary><form onSubmit={submitTournament} className="tournament-form">
        <label>{t.tcNameLabel}<input name="name" placeholder={t.tcNamePlaceholder} minLength={3} maxLength={150} required /></label><label>{t.tcGameLabel}<select name="game_id" defaultValue="" required onChange={(e) => setCreateTournamentGameId(e.target.value)}><option value="" disabled>{t.tcGameSelect}</option>{games.filter((game) => game.game_id > 0).map((game) => <option key={game.game_id} value={game.game_id}>{getLocalizedGameName(game.name, lang)}</option>)}</select></label><label>{t.tcFormatLabel}<select name="format" defaultValue="SINGLE_ELIM"><option value="SINGLE_ELIM">Single Elimination</option><option value="DOUBLE_ELIM">Double Elimination</option><option value="ROUND_ROBIN">Round Robin</option></select></label><label>{t.tcStartLabel}<input name="start_date" type="date" required /></label><label>{t.tcEndLabel}<input name="end_date" type="date" /></label><label>{t.tcAreaLabel}<select name="area_id" defaultValue=""><option value="">{t.tcAreaGlobal}</option>{createFormAreas.map((area) => <option key={area.area_id} value={area.area_id}>{area.name}</option>)}</select></label><label className="wide-field">{t.tcDescLabel}<textarea name="description" maxLength={2000} placeholder={t.tcDescPlaceholder} /></label><button className="button" disabled={tournamentLoading}>{t.tcSubmitBtn}</button>
      </form></details>}
      {selectedTournament && <div className="tournament-detail" ref={tournamentDetailRef}>
        <div className="detail-header"><div><span className="eyebrow">{t.detailTitle}</span><h3>{selectedTournament.name}</h3><p>{games.find((game) => game.game_id === selectedTournament.game_id)?.name ?? "Game"} · {selectedTournament.format.replace("_", " ")}</p></div><button className="link-button" onClick={closeTournamentDetail}>{t.detailClose}</button></div>
                <div className="detail-stats">
          <div><span>{t.detailStatus}</span><strong className={`status status-${selectedTournament.status.toLowerCase()}`}>{selectedTournament.status}</strong></div>
          <div><span>{t.detailRoster}</span><strong className={tournamentCapabilities?.roster_locked || rosterLock?.locked ? "status status-completed" : "status status-upcoming"}>{tournamentCapabilities?.roster_locked || rosterLock?.locked ? t.detailRosterLocked : t.detailRosterUnlocked}</strong></div>
          <div><span>{t.detailStartDate}</span><strong>{new Date(selectedTournament.start_date).toLocaleDateString(t.locale)}</strong></div>
          <div><span>{t.detailArea}</span><strong>{areas.find((area) => area.area_id === selectedTournament.area_id)?.name ?? t.detailGlobalArea}</strong></div>
        </div>
        {selectedTournament.description && <p className="detail-description">{selectedTournament.description}</p>}
        {capabilityError && <div className="error-banner" data-testid="capability-error-banner"><span>{capabilityError}</span><button className="button secondary" onClick={() => void retryTournamentCapabilities(selectedTournament)}>{t.retry}</button></div>}
                {tournamentCapabilities?.can_manage && <div className="manage-panel">
          <div className="panel-title"><h4>{t.detailOpsTitle}</h4></div>
          {selectedTournament.status === "UPCOMING" && (
            <div className="start-conditions-box">
              {tournamentCapabilities.roster_locked || rosterLock?.locked ? (
                <div className="condition-item met">
                  <span className="condition-icon">✓</span>
                  <span>{t.detailRosterLockedNotice}{rosterLock?.locked_at ? ` (${new Date(rosterLock.locked_at).toLocaleString(t.locale)})` : ""}. Đã đủ điều kiện khóa để bắt đầu giải đấu.</span>
                </div>
              ) : (
                <div className="condition-item unmet">
                  <span className="condition-icon">⚠️</span>
                  <div>
                    <strong>{t.detailConditionsTitle}</strong>
                    <p>{t.detailConditionsHelp}</p>
                    {rosterStatusWarning && (
                      <p className="condition-warning-detail text-warning" data-testid="roster-status-warning">
                        ⚠️ {rosterStatusWarning}{" "}
                        <button
                          type="button"
                          className="link-button"
                          onClick={() =>
                            void loadApprovedTeamRosterStatuses(
                              selectedTournament.tournament_id,
                              approvedTeams,
                              token,
                              tournamentViewVersion.current,
                              sessionVersion.current
                            )
                          }
                        >
                          {t.retry}
                        </button>
                      </p>
                    )}
                    {approvedTeams.length === 0 ? (
                      <p className="condition-warning-detail text-warning">{t.detailNoApprovedTeamsWarning}</p>
                    ) : (
                      (() => {
                        const missing = approvedTeams.filter(
                          (t) => approvedRosterStatuses[t.team_id]?.loaded && !approvedRosterStatuses[t.team_id]?.hasPlayer
                        );
                        if (missing.length > 0) {
                          return (
                            <p className="condition-warning-detail text-warning">
                              ⚠️ {t.detailMissingPlayersWarning}: <strong>{missing.map((t) => t.name).join(", ")}</strong>. Cần bổ sung PLAYER trước khi khóa.
                            </p>
                          );
                        }
                        const allLoaded = approvedTeams.every((t) => approvedRosterStatuses[t.team_id]?.loaded);
                        if (allLoaded && approvedTeams.length > 0) {
                          return (
                            <p className="condition-warning-detail text-success">
                              {t.detailRosterReady}
                            </p>
                          );
                        }
                        return null;
                      })()
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {selectedTournament.status === "UPCOMING" && (
            <div className="roster-lock-controls">
              {tournamentCapabilities.can_lock_roster && !(tournamentCapabilities.roster_locked || rosterLock?.locked) && (
                <div className="lock-prompt">
                  <button
                    type="button"
                    className="button warning"
                    disabled={lockLoading || tournamentLoading}
                    onClick={() => void handleLockRoster()}
                  >
                    {lockLoading ? <><span className="spinner" /> {t.detailLockingRoster}</> : t.detailLockRosterBtn}
                  </button>
                </div>
              )}
              {lockError && (
                <div className="error-banner">
                  <span>{lockError}</span>
                  <button type="button" className="button secondary" onClick={() => void handleLockRoster()}>{t.retry}</button>
                </div>
              )}
              {lockNotice && <div className="notice-banner">{lockNotice}</div>}
            </div>
          )}
          <div className="status-actions">{tournamentCapabilities.allowed_status_transitions.map((status) => <button className="button secondary" key={status} disabled={tournamentLoading} onClick={() => void changeTournamentStatus(status)}>{t.statusChangeTo} {status}</button>)}</div>{tournamentCapabilities.can_update && tournamentCapabilities.editable_fields.length > 0 && (
          <form className="tournament-form edit-form" onSubmit={updateTournament}>
            {tournamentCapabilities.editable_fields.includes("name") && (
              <label>Tên giải đấu<input name="name" defaultValue={selectedTournament.name} minLength={3} maxLength={150} required /></label>
            )}
            {tournamentCapabilities.editable_fields.includes("game_id") && (
              <label>Tựa game<select name="game_id" defaultValue={selectedTournament.game_id} required>
                {games.filter((game) => game.game_id > 0).map((game) => <option key={game.game_id} value={game.game_id}>{getLocalizedGameName(game.name, lang)}</option>)}
              </select></label>
            )}
            {tournamentCapabilities.editable_fields.includes("format") && (
              <label>Thể thức<select name="format" defaultValue={selectedTournament.format}>
                <option value="SINGLE_ELIM">Single Elimination</option>
                <option value="DOUBLE_ELIM">Double Elimination</option>
                <option value="ROUND_ROBIN">Round Robin</option>
              </select></label>
            )}
            {tournamentCapabilities.editable_fields.includes("start_date") && (
              <label>Bắt đầu<input name="start_date" type="date" defaultValue={selectedTournament.start_date.slice(0, 10)} required /></label>
            )}
            {tournamentCapabilities.editable_fields.includes("end_date") && (
              <label>Kết thúc<input name="end_date" type="date" defaultValue={selectedTournament.end_date ? selectedTournament.end_date.slice(0, 10) : ""} /></label>
            )}
            {tournamentCapabilities.editable_fields.includes("area_id") && (
              <label>Khu vực<select name="area_id" defaultValue={selectedTournament.area_id ?? ""}>
                <option value="">Toàn cầu</option>
                {areas.map((area) => <option key={area.area_id} value={area.area_id}>{area.name}</option>)}
              </select></label>
            )}
            {tournamentCapabilities.editable_fields.includes("description") && (
              <label className="wide-field">Mô tả<textarea name="description" maxLength={2000} defaultValue={selectedTournament.description ?? ""} /></label>
            )}
            <button className="button" disabled={tournamentLoading}>Lưu thay đổi</button>
          </form>
        )}
          <div className="tournament-delete-box">
            {tournamentDeleteError && (
              <div className="error-banner" data-testid="tournament-delete-error-banner">
                {tournamentDeleteError}
              </div>
            )}
            {tournamentCapabilities.can_delete ? (
              <button
                type="button"
                className="button secondary small danger-link"
                data-testid="tournament-delete-btn"
                disabled={tournamentDeleteLoading || tournamentLoading}
                onClick={() => void handleDeleteTournament()}
              >
                {tournamentDeleteLoading ? "Đang xóa giải..." : "Xóa giải đấu"}
              </button>
            ) : (
              <p className="muted small-text" data-testid="tournament-delete-unavailable-reason">
                Giải đấu đã phát sinh dữ liệu hoặc không ở trạng thái UPCOMING — không thể xóa (dùng Hủy giải nếu cần).
              </p>
            )}
          </div>
        </div>}

        {(tournamentCapabilities?.can_manage || Boolean(refereesError) || Boolean(refereeFormError) || Boolean(refereesNotice)) && (
          <div className="referees-section" data-testid="tournament-referees-section">
            <div className="section-header">
              <div>
                <h4>
                  Quản lý Trọng tài ({refereesTotal} {refereesIncludeRevoked ? "phân quyền" : "đang hiệu lực"})
                </h4>
                <p className="muted small-text">
                  Phân công và thu hồi trọng tài trong phạm vi giải đấu này. Thông tin email không được hiển thị.
                </p>
              </div>
              {tournamentCapabilities?.can_manage && (
                <div className="referees-header-actions">
                  <label className="referees-toggle-label">
                    <input
                      type="checkbox"
                      data-testid="referees-include-revoked-toggle"
                      checked={refereesIncludeRevoked}
                      disabled={refereesLoading}
                      onChange={(e) => void handleRefereesIncludeRevokedChange(e.target.checked)}
                    />
                    <span>Hiện lịch sử đã thu hồi</span>
                  </label>
                  {refereesLoading && referees.length > 0 && (
                    <span className="matches-refreshing-indicator" data-testid="referees-refreshing-indicator">
                      <span className="spinner" /> Đang cập nhật...
                    </span>
                  )}
                  <button
                    type="button"
                    className="button secondary small"
                    data-testid="referees-reload-btn"
                    disabled={refereesLoading}
                    onClick={() =>
                      void loadTournamentReferees(
                        selectedTournament.tournament_id,
                        refereesIncludeRevoked,
                        refereesPage,
                        token,
                        tournamentViewVersion.current,
                        sessionVersion.current
                      )
                    }
                  >
                    Tải lại
                  </button>
                </div>
              )}
            </div>

            {refereesNotice && (
              <div className="notice-banner" data-testid="referees-notice-banner">
                {refereesNotice}
              </div>
            )}

            {refereesError && (
              <div className="error-banner" data-testid="referees-error-banner">
                <span>{refereesError}</span>
                {tournamentCapabilities?.can_manage && (
                  <button
                    type="button"
                    className="button secondary small"
                    data-testid="referees-retry-btn"
                    onClick={() =>
                      void loadTournamentReferees(
                        selectedTournament.tournament_id,
                        refereesIncludeRevoked,
                        refereesPage,
                        token,
                        tournamentViewVersion.current,
                        sessionVersion.current
                      )
                    }
                  >
                    Thử lại
                  </button>
                )}
              </div>
            )}

            {!tournamentCapabilities?.can_manage ? (
              <>
                {refereeFormError && (
                  <div className="error-banner" data-testid="referee-form-error-banner">
                    {refereeFormError}
                  </div>
                )}
                <p className="muted small-text" data-testid="referee-grant-unavailable-reason">
                  Bạn không còn quyền quản lý trọng tài của giải đấu này.
                </p>
              </>
            ) : !tournamentCapabilities.can_manage_referees ? (
              <>
                {refereeFormError && (
                  <div className="error-banner" data-testid="referee-form-error-banner">
                    {refereeFormError}
                  </div>
                )}
                <p className="warning-banner" data-testid="referee-grant-unavailable-reason">
                  Giải đấu đã kết thúc hoặc bị hủy — không thể cấp thêm trọng tài mới. Bạn vẫn có thể xem danh sách và thu hồi trọng tài đang hiệu lực.
                </p>
              </>
            ) : (
              <div className="referee-grant-panel" data-testid="referee-grant-panel">
                <form
                  className="referee-search-form"
                  noValidate
                  onSubmit={(e) => void handleSearchRefereeCandidates(e)}
                  data-testid="referee-user-search-form"
                >
                  <label className="referee-search-field">
                    <span>Tìm người dùng (theo username hoặc họ tên, không lộ email)</span>
                    <div className="referee-search-row">
                      <input
                        type="text"
                        name="referee_search_query"
                        data-testid="referee-user-search-input"
                        placeholder="Nhập tối thiểu 2 ký tự, ví dụ: demo_referee..."
                        maxLength={100}
                        value={refereeSearchQuery}
                        onChange={(e) => setRefereeSearchQuery(e.target.value)}
                        disabled={refereeSearchLoading || refereeGrantLoading}
                      />
                      <button
                        type="submit"
                        className="button secondary small"
                        data-testid="referee-user-search-btn"
                        disabled={refereeSearchLoading || refereeGrantLoading}
                      >
                        {refereeSearchLoading ? <><span className="spinner" /> Đang tìm...</> : "Tìm người dùng"}
                      </button>
                    </div>
                  </label>
                </form>

                {refereeSearchError && (
                  <div className="error-banner" data-testid="referee-search-error-banner">
                    <span>{refereeSearchError}</span>
                    <button
                      type="button"
                      className="button secondary small"
                      data-testid="referee-search-retry-btn"
                      onClick={() => void handleSearchRefereeCandidates()}
                    >
                      Thử lại
                    </button>
                  </div>
                )}

                {refereeSearchLoading && (
                  <div className="loading-state" data-testid="referee-search-loading">
                    <span className="spinner" /> Đang tìm kiếm người dùng...
                  </div>
                )}

                {refereeSearchSubmitted && !refereeSearchLoading && !refereeSearchError && refereeCandidates.length === 0 && (
                  <p className="muted small-text" data-testid="referee-search-empty">
                    Không tìm thấy người dùng nào khớp với từ khóa &ldquo;{refereeSearchQuery.trim()}&rdquo;.
                  </p>
                )}

                {refereeCandidates.length > 0 && (
                  <div className="referee-candidate-list" data-testid="referee-candidate-list">
                    {refereeCandidates.map((cand) => {
                      const isSelected = selectedRefereeCandidate?.user_id === cand.user_id;
                      const isSelf = user?.id === cand.user_id;
                      const isAlreadyActiveRef = referees.some((r) => r.active && r.user_id === cand.user_id);
                      return (
                        <div
                          key={cand.user_id}
                          className={`referee-candidate-item ${isSelected ? "is-selected" : ""}`}
                          data-testid={`referee-candidate-item-${cand.user_id}`}
                        >
                          <div className="referee-candidate-info">
                            <strong>{cand.username}</strong>
                            {cand.real_name && <span className="muted small-text">· {cand.real_name}</span>}
                            <span className="referee-id-pill">ID #{cand.user_id}</span>
                            {isSelf && <span className="referee-id-pill">Bạn</span>}
                            {isAlreadyActiveRef && (
                              <span className="referee-status-badge status-active">Đã là trọng tài</span>
                            )}
                          </div>
                          <button
                            type="button"
                            className="button secondary small"
                            data-testid={`referee-candidate-select-${cand.user_id}`}
                            disabled={refereeGrantLoading}
                            onClick={() => handleSelectRefereeCandidate(cand)}
                          >
                            {isSelected ? "Đã chọn" : "Chọn"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form
                  className="referee-grant-form"
                  noValidate
                  onSubmit={(e) => void handleGrantReferee(e)}
                  data-testid="referee-grant-form"
                >
                  {refereeFormError && (
                    <div className="error-banner" data-testid="referee-form-error-banner">
                      {refereeFormError}
                    </div>
                  )}

                  {selectedRefereeCandidate && (
                    <div className="referee-selected-pill" data-testid="referee-selected-candidate">
                      <span>
                        Ứng viên đã chọn: <strong>{selectedRefereeCandidate.username}</strong>
                        {selectedRefereeCandidate.real_name ? ` (${selectedRefereeCandidate.real_name})` : ""} — ID #{selectedRefereeCandidate.user_id}
                      </span>
                      <button
                        type="button"
                        className="link-button"
                        disabled={refereeGrantLoading}
                        onClick={() => {
                          setSelectedRefereeCandidate(null);
                          setRefereeUserIdInput("");
                        }}
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  )}

                  <div className="referee-grant-row">
                    <label className="referee-userid-field">
                      <span>User ID trọng tài <span className="required">*</span></span>
                      <input
                        type="text"
                        inputMode="numeric"
                        name="referee_user_id"
                        data-testid="referee-user-id-input"
                        placeholder="Chọn từ tìm kiếm hoặc nhập User ID..."
                        value={refereeUserIdInput}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setRefereeUserIdInput(nextVal);
                          if (selectedRefereeCandidate && String(selectedRefereeCandidate.user_id) !== nextVal.trim()) {
                            setSelectedRefereeCandidate(null);
                          }
                        }}
                        disabled={refereeGrantLoading}
                      />
                    </label>
                    <button
                      type="submit"
                      className="button small"
                      data-testid="referee-grant-submit-btn"
                      disabled={refereeGrantLoading}
                    >
                      {refereeGrantLoading ? <><span className="spinner" /> Đang cấp quyền...</> : "+ Cấp trọng tài"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {tournamentCapabilities?.can_manage && (
              ((!refereesLoaded && !refereesError) || (refereesLoading && referees.length === 0)) ? (
                <div className="loading-state" data-testid="referees-loading">
                  <span className="spinner" /> Đang tải danh sách trọng tài...
                </div>
              ) : referees.length === 0 ? (
                !refereesError ? (
                  <p className="muted" data-testid="referees-empty">
                    {refereesIncludeRevoked
                      ? "Giải đấu chưa có lịch sử phân quyền trọng tài nào."
                      : "Giải đấu chưa có trọng tài nào đang hiệu lực."}
                  </p>
                ) : null
              ) : (
                <>
                  <div className="referee-list" data-testid="referees-list">
                    {referees.map((ref) => (
                      <div
                        key={ref.assignment_id}
                        className={`referee-card ${ref.active ? "is-active" : "is-revoked"}`}
                        data-testid={`referee-row-${ref.assignment_id}`}
                        data-assignment-id={ref.assignment_id}
                        data-user-id={ref.user_id}
                        data-active={String(ref.active)}
                      >
                        <div className="referee-card-info">
                          <div className="referee-card-title">
                            <strong>{ref.username}</strong>
                            {ref.real_name && <span className="muted small-text">({ref.real_name})</span>}
                            <span className="referee-id-pill">ID #{ref.user_id}</span>
                            <span
                              className={`referee-status-badge ${ref.active ? "status-active" : "status-revoked"}`}
                              data-testid={`referee-status-${ref.assignment_id}`}
                            >
                              {ref.active ? "Đang hiệu lực" : "Đã thu hồi"}
                            </span>
                          </div>
                          <p className="referee-card-meta muted small-text">
                            Mã phân quyền #{ref.assignment_id} · Cấp lúc: {formatRefereeTimestamp(ref.granted_at)}
                            {ref.revoked_at ? ` · Thu hồi lúc: ${formatRefereeTimestamp(ref.revoked_at)}` : ""}
                          </p>
                        </div>
                        {ref.active && (
                          <div className="referee-card-actions">
                            <button
                              type="button"
                              className="button secondary small danger-link"
                              data-testid={`referee-revoke-btn-${ref.assignment_id}`}
                              disabled={refereeRevokingId !== null}
                              onClick={() => void handleRevokeReferee(ref)}
                            >
                              {refereeRevokingId === ref.assignment_id ? "Đang thu hồi..." : "Thu hồi"}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {refereesTotal > REFEREES_PER_PAGE && (
                    <div className="pagination-controls" data-testid="referees-pagination">
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={refereesPage === 0 || refereesLoading}
                        onClick={() => void handleRefereesPageChange(refereesPage - 1)}
                      >
                        ‹ {t.pagePrev}
                      </button>
                      <span className="pagination-info">
                        Trang {refereesPage + 1} / {Math.max(1, Math.ceil(refereesTotal / REFEREES_PER_PAGE))} (Tổng {refereesTotal} phân quyền)
                      </span>
                      <button
                        type="button"
                        className="button secondary small"
                        disabled={refereesPage >= Math.ceil(refereesTotal / REFEREES_PER_PAGE) - 1 || refereesLoading}
                        onClick={() => void handleRefereesPageChange(refereesPage + 1)}
                      >
                        {t.pageNext} ›
                      </button>
                    </div>
                  )}
                </>
              )
            )}
          </div>
        )}

        <div className="stages-section" data-testid="tournament-stages-section">
          <div className="section-header">
            <div>
              <h4>Vòng đấu / Giai đoạn ({stages.length})</h4>
              <p className="muted small-text">Các vòng đấu theo thứ tự diễn ra trong giải.</p>
            </div>
            {tournamentCapabilities?.can_manage_stages && !isCreatingStage && (
              <button
                type="button"
                className="button small"
                onClick={() => {
                  setIsCreatingStage(true);
                  setNewStageName("");
                  setNewStageOrder(String(stages.length > 0 ? Math.max(...stages.map((s) => s.sequence_order)) + 1 : 1));
                  setStageFormError("");
                }}
              >
                + Thêm vòng đấu
              </button>
            )}
          </div>

          {stagesNotice && <div className="notice-banner">{stagesNotice}</div>}
          {stagesError && (
            <div className="error-banner">
              <span>{stagesError}</span>
              <button
                type="button"
                className="button secondary small"
                onClick={() => void loadTournamentStages(selectedTournament.tournament_id, tournamentViewVersion.current, sessionVersion.current)}
              >
                Thử lại
              </button>
            </div>
          )}

          {isCreatingStage && (
            <form className="stage-form create-form" onSubmit={(e) => void handleCreateStage(e)} data-testid="stage-create-form">
              <h5>Thêm vòng đấu mới</h5>
              {stageFormError && <div className="error-banner">{stageFormError}</div>}
              <div className="form-grid">
                <label>
                  Tên vòng đấu <span className="required">*</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="Ví dụ: Vòng bảng, Tứ kết, Chung kết..."
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    disabled={stageActionLoading}
                  />
                </label>
                <label>
                  Thứ tự (#) <span className="required">*</span>
                  <input
                    type="number"
                    required
                    min="1"
                    value={newStageOrder}
                    onChange={(e) => setNewStageOrder(e.target.value)}
                    disabled={stageActionLoading}
                  />
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="button small" disabled={stageActionLoading}>
                  {stageActionLoading ? <><span className="spinner" /> Đang thêm...</> : "Lưu vòng đấu"}
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={stageActionLoading}
                  onClick={() => {
                    setIsCreatingStage(false);
                    setStageFormError("");
                  }}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {stagesLoading ? (
            <div className="loading-state">
              <span className="spinner" /> Đang tải danh sách vòng đấu...
            </div>
          ) : stages.length === 0 ? (
            <p className="muted">Giải đấu chưa có vòng đấu nào được thiết lập.</p>
          ) : (
            <div className="stage-list" data-testid="stage-list">
              {stages.map((stage, index) => {
                const isEditing = editingStageId === stage.stage_id;
                return (
                  <div
                    className={`stage-card ${isEditing ? "editing" : ""}`}
                    key={stage.stage_id}
                    data-stage-id={stage.stage_id}
                    data-sequence-order={stage.sequence_order}
                  >
                    {isEditing ? (
                      <form
                        className="stage-inline-edit"
                        onSubmit={(e) => void handleUpdateStage(stage.stage_id, e)}
                        data-testid={`stage-edit-form-${stage.stage_id}`}
                      >
                        {stageFormError && <div className="error-banner">{stageFormError}</div>}
                        <div className="form-grid">
                          <label>
                            Tên vòng đấu
                            <input
                              type="text"
                              required
                              maxLength={80}
                              value={editingStageName}
                              onChange={(e) => setEditingStageName(e.target.value)}
                              disabled={stageActionLoading}
                            />
                          </label>
                          <label>
                            Thứ tự (#)
                            <input
                              type="number"
                              required
                              min="1"
                              value={editingStageOrder}
                              onChange={(e) => setEditingStageOrder(e.target.value)}
                              disabled={stageActionLoading}
                            />
                          </label>
                        </div>
                        <div className="form-actions">
                          <button type="submit" className="button small" disabled={stageActionLoading}>
                            {stageActionLoading ? "Đang lưu..." : "Lưu"}
                          </button>
                          <button
                            type="button"
                            className="button secondary small"
                            disabled={stageActionLoading}
                            onClick={() => {
                              setEditingStageId(null);
                              setStageFormError("");
                            }}
                          >
                            Hủy
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="stage-row">
                        <div className="stage-info">
                          <span className="stage-badge">#{stage.sequence_order}</span>
                          <strong className="stage-name">{stage.name}</strong>
                        </div>
                        {tournamentCapabilities?.can_manage_stages && (
                          <div className="stage-actions">
                            <button
                              type="button"
                              className="button secondary small"
                              title="Chuyển lên"
                              disabled={index === 0 || stageActionLoading}
                              onClick={() => void handleMoveStage(index, "up")}
                            >
                              ▲ Lên
                            </button>
                            <button
                              type="button"
                              className="button secondary small"
                              title="Chuyển xuống"
                              disabled={index === stages.length - 1 || stageActionLoading}
                              onClick={() => void handleMoveStage(index, "down")}
                            >
                              ▼ Xuống
                            </button>
                            <button
                              type="button"
                              className="button secondary small"
                              disabled={stageActionLoading}
                              onClick={() => {
                                setEditingStageId(stage.stage_id);
                                setNewStageName("");
                                setNewStageOrder("");
                                setEditingStageName(stage.name);
                                setEditingStageOrder(String(stage.sequence_order));
                                setStageFormError("");
                              }}
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="button secondary small danger-link"
                              disabled={stageActionLoading}
                              onClick={() => void handleDeleteStage(stage)}
                            >
                              Xóa
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {(tournamentCapabilities?.can_manage || Boolean(bracketError) || Boolean(bracketNotice)) && (
          <div className="bracket-create-section" data-testid="tournament-bracket-create-section">
            <div className="section-header">
              <div>
                <h4>Khởi tạo Bracket loại trực tiếp</h4>
                <p className="muted small-text">
                  Chọn một stage trống, sắp xếp thứ tự đội đã duyệt (ghép cặp liền kề vòng 1) và xem trước trước khi tạo.
                </p>
              </div>
            </div>

            {bracketNotice && (
              <div className="notice-banner" data-testid="bracket-notice-banner">
                {bracketNotice}
              </div>
            )}
            {bracketError && (
              <div className="error-banner" data-testid="bracket-error-banner">
                {bracketError}
              </div>
            )}

            {!tournamentCapabilities?.can_manage ? (
              <p className="muted small-text" data-testid="bracket-unavailable-reason">
                Bạn không còn quyền quản lý giải đấu để khởi tạo bracket.
              </p>
            ) : !tournamentCapabilities.can_create_bracket ? (
              <p className="muted small-text" data-testid="bracket-unavailable-reason">
                {createdBracket
                  ? `Giải đấu đã có bracket (#${createdBracket.bracket_id}: ${createdBracket.team_count} đội, ${createdBracket.round_count} vòng, ${createdBracket.matches.length} trận).`
                  : selectedTournament.format !== "SINGLE_ELIM"
                    ? "Chỉ hỗ trợ khởi tạo bracket tự động cho thể thức Loại trực tiếp (SINGLE_ELIM)."
                    : selectedTournament.status !== "UPCOMING"
                      ? "Chỉ có thể tạo bracket khi giải đấu ở trạng thái Sắp diễn ra (UPCOMING)."
                      : !(tournamentCapabilities.roster_locked || rosterLock?.locked)
                        ? "Cần khóa đội hình (roster) của giải đấu trước khi khởi tạo bracket."
                        : "Giải đấu đã có bracket, không thể tạo thêm."}
              </p>
            ) : (
              <div className="bracket-builder" data-testid="bracket-builder">
                <div className="bracket-stage-row">
                  <label>
                    Chọn vòng đấu (Stage trống) <span className="required">*</span>
                    <select
                      data-testid="bracket-stage-select"
                      value={selectedBracketStageId}
                      onChange={(e) => handleBracketStageChange(e.target.value)}
                      disabled={bracketPreviewLoading || bracketCreateLoading || stages.length === 0}
                    >
                      {stages.length === 0 ? (
                        <option value="">Chưa có vòng đấu nào</option>
                      ) : (
                        stages.map((st) => (
                          <option key={st.stage_id} value={String(st.stage_id)}>
                            #{st.sequence_order} - {st.name}{isStageNonEmpty(st.stage_id) ? " (đã có trận)" : ""}
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                </div>

                {stages.length === 0 ? (
                  <p className="warning-banner" data-testid="bracket-no-stage-reason">
                    Giải đấu chưa có vòng đấu (stage) nào. Hãy tạo ít nhất một stage trống ở mục trên để tạo bracket.
                  </p>
                ) : stages.every((st) => isStageNonEmpty(st.stage_id)) ? (
                  <p className="warning-banner" data-testid="bracket-no-empty-stage-reason">
                    Tất cả vòng đấu hiện có đều đã có trận đấu. Hãy tạo một stage trống mới ở mục Quản lý vòng đấu trước khi khởi tạo bracket.
                  </p>
                ) : null}

                {(allApprovedTeamsLoading && bracketTeamOrder.length === 0) || (allApprovedTeams.length > 0 && bracketTeamOrder.length === 0) ? (
                  <div className="loading-state" data-testid="bracket-teams-loading">
                    <span className="spinner" /> Đang tải toàn bộ danh sách đội đã duyệt ({approvedTeamsTotal} đội)...
                  </div>
                ) : allApprovedTeamsError ? (
                  <div className="error-banner" data-testid="bracket-teams-error">
                    <span>{allApprovedTeamsError}</span>
                    <button
                      type="button"
                      className="button secondary small"
                      data-testid="bracket-retry-teams-btn"
                      onClick={() => void retryLoadAllApprovedTeams()}
                    >
                      Thử lại
                    </button>
                  </div>
                ) : bracketTeamOrder.length === 0 ? (
                  <p className="muted" data-testid="bracket-empty-teams">
                    Chưa có đội nào được duyệt trong giải đấu.
                  </p>
                ) : (
                  <>
                    <div className="bracket-order-header">
                      <span className="muted small-text">
                        Tổng số đội đã duyệt: <strong>{bracketTeamOrder.length}</strong> đội.
                      </span>
                      <button
                        type="button"
                        className="button secondary small"
                        data-testid="bracket-reset-order-btn"
                        disabled={bracketPreviewLoading || bracketCreateLoading}
                        onClick={handleResetBracketOrder}
                      >
                        Đặt lại thứ tự
                      </button>
                    </div>

                    {!isSupportedBracketTeamCount(bracketTeamOrder.length) && (
                      <div className="warning-banner" data-testid="bracket-invalid-count-reason">
                        Số lượng đội đã duyệt hiện tại là {bracketTeamOrder.length}. W46 chỉ hỗ trợ số đội là lũy thừa của 2 từ 2 đến 64 (2, 4, 8, 16, 32, 64); chưa hỗ trợ bye.
                      </div>
                    )}

                    <ol className="bracket-team-order-list" data-testid="bracket-team-order-list">
                      {bracketTeamOrder.map((tm, idx) => (
                        <li
                          key={tm.team_id}
                          className="bracket-team-order-item"
                          data-testid={`bracket-team-row-${tm.team_id}`}
                        >
                          <div className="bracket-team-order-info">
                            <span className="bracket-seed-badge">#{idx + 1}</span>
                            <strong>{tm.name}</strong>
                            <span className="muted small-text">[{tm.tag}]</span>
                            <span className="muted small-text">· Cặp {Math.floor(idx / 2) + 1}</span>
                          </div>
                          <div className="bracket-team-order-actions">
                            <button
                              type="button"
                              className="button secondary small"
                              data-testid={`bracket-team-up-${tm.team_id}`}
                              disabled={idx === 0 || bracketPreviewLoading || bracketCreateLoading}
                              onClick={() => handleMoveBracketTeam(idx, "up")}
                            >
                              ▲ Lên
                            </button>
                            <button
                              type="button"
                              className="button secondary small"
                              data-testid={`bracket-team-down-${tm.team_id}`}
                              disabled={idx === bracketTeamOrder.length - 1 || bracketPreviewLoading || bracketCreateLoading}
                              onClick={() => handleMoveBracketTeam(idx, "down")}
                            >
                              ▼ Xuống
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>

                    <div className="form-actions">
                      <button
                        type="button"
                        className="button"
                        data-testid="bracket-preview-btn"
                        disabled={
                          bracketPreviewLoading ||
                          bracketCreateLoading ||
                          !selectedBracketStageId ||
                          !isSupportedBracketTeamCount(bracketTeamOrder.length)
                        }
                        onClick={() => void handlePreviewBracket()}
                      >
                        {bracketPreviewLoading ? <><span className="spinner" /> Đang xem trước...</> : "Xem trước cặp đấu (Preview)"}
                      </button>
                    </div>
                  </>
                )}

                {bracketPreview && (() => {
                  const previewTeamNameMap = new Map(bracketPreview.teams.map((t) => [t.team_id, t.name]));
                  return (
                    <div className="bracket-preview-panel" data-testid="bracket-preview-panel">
                      <h5>Xem trước cấu trúc Bracket</h5>
                      <p className="muted small-text">
                        {bracketPreview.team_count} đội · {bracketPreview.round_count} vòng · {bracketPreview.matches.length} trận đấu sẽ được tạo.
                        {bracketPreviewExpiresAt !== null && (
                          <> · <span data-testid="bracket-preview-expiry">Preview có hiệu lực đến {new Date(bracketPreviewExpiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span></>
                        )}
                      </p>
                      <ul className="bracket-preview-pairs" data-testid="bracket-preview-pairs">
                        {bracketPreview.matches
                          .filter((m) => m.round_index === 1)
                          .map((m) => {
                            const t1Name = m.team1_id ? (previewTeamNameMap.get(m.team1_id) ?? `Team #${m.team1_id}`) : "TBD";
                            const t2Name = m.team2_id ? (previewTeamNameMap.get(m.team2_id) ?? `Team #${m.team2_id}`) : "TBD";
                            return (
                              <li key={`${m.round_index}-${m.position}`} data-testid={`bracket-preview-pair-${m.position}`}>
                                <strong>Trận {m.position} (Vòng 1):</strong> {t1Name} <span className="muted">vs</span> {t2Name}
                              </li>
                            );
                          })}
                      </ul>
                      <div className="form-actions">
                        <button
                          type="button"
                          className="button"
                          data-testid="bracket-create-confirm-btn"
                          disabled={bracketCreateLoading || bracketPreviewLoading}
                          onClick={() => void handleCreateBracket()}
                        >
                          {bracketCreateLoading ? <><span className="spinner" /> Đang tạo bracket...</> : "Xác nhận tạo bracket"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {(selectedTournament.format === "SINGLE_ELIM" || bracketData !== null || bracketViewLoading || Boolean(bracketViewError)) && (
          <div className="bracket-view-section" data-testid="tournament-bracket-section" ref={tournamentBracketRef}>
            <div className="section-header">
              <div>
                <h4>Nhánh đấu Loại trực tiếp (Bracket)</h4>
                <p className="muted small-text">
                  {bracketData
                    ? `Vòng đấu: ${bracketData.matches[0]?.match.stage_name ?? stages.find((st) => st.stage_id === bracketData.stage_id)?.name ?? `#${bracketData.stage_id}`} · ${bracketData.team_count} đội · ${bracketData.round_count} vòng · ${bracketData.matches.length} trận`
                    : "Sơ đồ nhánh đấu và bảng xếp hạng loại trực tiếp cập nhật theo thời gian thực."}
                </p>
              </div>
              <div className="match-header-actions">
                {(bracketViewLoading || bracketStandingsLoading) && bracketData !== null && (
                  <span className="matches-refreshing-indicator" data-testid="bracket-refreshing-indicator">
                    <span className="spinner" /> Đang cập nhật...
                  </span>
                )}
                <button
                  type="button"
                  className="button secondary small"
                  data-testid="bracket-reload-btn"
                  disabled={bracketViewLoading || bracketStandingsLoading}
                  onClick={() =>
                    void loadTournamentBracketAndStandings(
                      selectedTournament.tournament_id,
                      token,
                      tournamentViewVersion.current,
                      sessionVersion.current
                    )
                  }
                >
                  Tải lại
                </button>
              </div>
            </div>

            {bracketViewError ? (
              <div className="error-banner" data-testid="bracket-view-error">
                <span>{bracketViewError}</span>
                <button
                  type="button"
                  className="button secondary small"
                  data-testid="bracket-view-retry-btn"
                  onClick={() =>
                    void loadTournamentBracketAndStandings(
                      selectedTournament.tournament_id,
                      token,
                      tournamentViewVersion.current,
                      sessionVersion.current
                    )
                  }
                >
                  Thử lại
                </button>
              </div>
            ) : null}

            {bracketViewLoading && !bracketData ? (
              <div className="loading-state" data-testid="bracket-view-loading">
                <span className="spinner" /> Đang tải sơ đồ nhánh đấu...
              </div>
            ) : !bracketData ? (
              !bracketViewError ? (
                <p className="muted" data-testid="bracket-view-empty">
                  Giải đấu chưa khởi tạo nhánh đấu (bracket).
                </p>
              ) : null
            ) : (
              <>
                <div className="bracket-tree-scroll" data-testid="bracket-tree-scroll">
                  <div className="bracket-tree" data-testid="bracket-tree">
                    {Array.from({ length: bracketData.round_count }, (_, idx) => idx + 1).map((roundIdx) => {
                      const roundNodes = bracketData.matches
                        .filter((node) => node.round_index === roundIdx)
                        .sort((a, b) => a.position - b.position);
                      const roundLabel =
                        roundIdx === bracketData.round_count
                          ? `Vòng ${roundIdx} (Chung kết)`
                          : roundIdx === bracketData.round_count - 1 && bracketData.round_count >= 3
                            ? `Vòng ${roundIdx} (Bán kết)`
                            : roundIdx === bracketData.round_count - 2 && bracketData.round_count >= 4
                              ? `Vòng ${roundIdx} (Tứ kết)`
                              : `Vòng ${roundIdx}`;
                      return (
                        <div
                          className="bracket-round-column"
                          key={roundIdx}
                          data-testid={`bracket-round-${roundIdx}`}
                          data-round-index={roundIdx}
                        >
                          <div className="bracket-round-header" data-testid={`bracket-round-header-${roundIdx}`}>
                            <strong>{roundLabel}</strong>
                            <span className="muted small-text">{roundNodes.length} trận</span>
                          </div>
                          <div className="bracket-round-nodes">
                            {roundNodes.map((node) => {
                              const m = node.match;
                              const matchCaps = matchCapabilitiesMap[m.match_id];
                              const isEditing = editingMatchId === m.match_id && editingSource === "bracket";
                              const isScoring = scoringMatchId === m.match_id && scoringSource === "bracket";
                              const canStartMatch = Boolean(token && matchCaps?.can_start && m.team1 && m.team2);
                              const canSubmitMatchResult = Boolean(token && matchCaps?.can_submit_result);
                              const canUpdateMatch = Boolean(
                                token && matchCaps?.can_update && matchCaps.editable_fields.includes("scheduled_at")
                              );
                              const showCompletedResult = m.status === "COMPLETED" && m.result !== null;
                              const isTeam1Winner =
                                showCompletedResult && m.team1 !== null && m.result!.winner_id === m.team1.team_id;
                              const isTeam2Winner =
                                showCompletedResult && m.team2 !== null && m.result!.winner_id === m.team2.team_id;

                              const rawPreviewS1 = scoreTeam1Input.trim();
                              const rawPreviewS2 = scoreTeam2Input.trim();
                              const isPreviewValidInts =
                                isScoring &&
                                /^\d+$/.test(rawPreviewS1) &&
                                /^\d+$/.test(rawPreviewS2) &&
                                Number.isSafeInteger(Number(rawPreviewS1)) &&
                                Number.isSafeInteger(Number(rawPreviewS2));
                              const previewS1 = isPreviewValidInts ? Number(rawPreviewS1) : null;
                              const previewS2 = isPreviewValidInts ? Number(rawPreviewS2) : null;

                              return (
                                <div
                                  className={`bracket-node-card status-${m.status.toLowerCase()} ${isEditing || isScoring ? "editing" : ""}`}
                                  key={m.match_id}
                                  data-testid={`bracket-node-${m.match_id}`}
                                  data-match-id={m.match_id}
                                  data-round-index={node.round_index}
                                  data-position={node.position}
                                  data-match-status={m.status}
                                >
                                  <div className="bracket-node-top">
                                    <span className="bracket-node-pos">
                                      V{node.round_index} · Trận #{node.position}
                                    </span>
                                    <span
                                      className={`match-status-badge status-${m.status.toLowerCase()}`}
                                      data-testid={`bracket-node-status-${m.match_id}`}
                                    >
                                      {m.status}
                                    </span>
                                  </div>

                                  <div className="bracket-node-schedule" data-testid={`bracket-node-schedule-${m.match_id}`}>
                                    🕒 {formatMatchLocalSchedule(m.scheduled_at)}
                                  </div>

                                  <div className="bracket-node-slots">
                                    <div
                                      className={`bracket-slot-row ${isTeam1Winner ? "is-winner" : ""} ${m.team1 === null ? "is-tbd" : ""}`}
                                      data-testid={`bracket-node-slot1-${m.match_id}`}
                                    >
                                      <span className="bracket-slot-label">Slot 1</span>
                                      <span className="bracket-slot-team">
                                        {m.team1 ? (
                                          <strong>{m.team1.name}</strong>
                                        ) : (
                                          <span className="bracket-tbd-badge" data-testid={`bracket-node-tbd-1-${m.match_id}`}>
                                            TBD (Chưa xác định)
                                          </span>
                                        )}
                                      </span>
                                      <span className="bracket-slot-score" data-testid={`bracket-node-score1-${m.match_id}`}>
                                        {showCompletedResult ? m.result!.score_team1 : "-"}
                                      </span>
                                      {isTeam1Winner && (
                                        <span className="match-winner-badge" data-testid={`bracket-node-winner-${m.match_id}`}>
                                          🏆 Thắng
                                        </span>
                                      )}
                                    </div>

                                    <div
                                      className={`bracket-slot-row ${isTeam2Winner ? "is-winner" : ""} ${m.team2 === null ? "is-tbd" : ""}`}
                                      data-testid={`bracket-node-slot2-${m.match_id}`}
                                    >
                                      <span className="bracket-slot-label">Slot 2</span>
                                      <span className="bracket-slot-team">
                                        {m.team2 ? (
                                          <strong>{m.team2.name}</strong>
                                        ) : (
                                          <span className="bracket-tbd-badge" data-testid={`bracket-node-tbd-2-${m.match_id}`}>
                                            TBD (Chưa xác định)
                                          </span>
                                        )}
                                      </span>
                                      <span className="bracket-slot-score" data-testid={`bracket-node-score2-${m.match_id}`}>
                                        {showCompletedResult ? m.result!.score_team2 : "-"}
                                      </span>
                                      {isTeam2Winner && (
                                        <span className="match-winner-badge" data-testid={`bracket-node-winner-${m.match_id}`}>
                                          🏆 Thắng
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="bracket-node-dest" data-testid={`bracket-node-next-${m.match_id}`}>
                                    {node.next_round !== null && node.next_position !== null && node.next_slot !== null ? (
                                      <span>
                                        ➔ Thắng vào Vòng {node.next_round} · Trận #{node.next_position} (Slot {node.next_slot}
                                        {node.next_match_id !== null ? `, Trận ID #${node.next_match_id}` : ""})
                                      </span>
                                    ) : (
                                      <span>🏆 Trận chung kết tranh vô địch</span>
                                    )}
                                  </div>

                                  {(canStartMatch || canSubmitMatchResult || canUpdateMatch) && (
                                    <div className="bracket-node-actions" data-testid={`bracket-node-actions-${m.match_id}`}>
                                      {canStartMatch && (
                                        <button
                                          type="button"
                                          className="button small"
                                          data-testid={`bracket-start-btn-${m.match_id}`}
                                          disabled={matchActionLoading}
                                          onClick={() => void handleStartMatch(m)}
                                        >
                                          Bắt đầu
                                        </button>
                                      )}
                                      {canSubmitMatchResult && !isScoring && (
                                        <button
                                          type="button"
                                          className="button small"
                                          data-testid={`bracket-result-btn-${m.match_id}`}
                                          disabled={matchActionLoading}
                                          onClick={() => {
                                            setIsCreatingMatch(false);
                                            setMatchFormError("");
                                            setEditingMatchId(null);
                                            setEditingSource(null);
                                            setEditingMatchEditableFields([]);
                                            setEditMatchFormError("");
                                            setScoringSource("bracket");
                                            setScoringMatchId(m.match_id);
                                            setScoreTeam1Input("");
                                            setScoreTeam2Input("");
                                            setResultFormError("");
                                          }}
                                        >
                                          Nhập kết quả
                                        </button>
                                      )}
                                      {canUpdateMatch && !isEditing && (
                                        <button
                                          type="button"
                                          className="button secondary small"
                                          data-testid={`bracket-schedule-btn-${m.match_id}`}
                                          disabled={matchActionLoading}
                                          onClick={() => {
                                            setIsCreatingMatch(false);
                                            setMatchFormError("");
                                            setScoringMatchId(null);
                                            setScoringSource(null);
                                            setScoreTeam1Input("");
                                            setScoreTeam2Input("");
                                            setResultFormError("");
                                            setEditingSource("bracket");
                                            setEditingMatchId(m.match_id);
                                            setEditingMatchEditableFields(matchCaps ? [...matchCaps.editable_fields] : ["scheduled_at"]);
                                            setEditMatchStageId(String(m.stage_id));
                                            setEditMatchRoundNo(String(m.round_no));
                                            setEditMatchTeam1Id(m.team1 ? String(m.team1.team_id) : "");
                                            setEditMatchTeam2Id(m.team2 ? String(m.team2.team_id) : "");
                                            setEditMatchScheduledAt(toDatetimeLocalInputValue(m.scheduled_at));
                                            setEditMatchFormError("");
                                          }}
                                        >
                                          Đổi lịch
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {isEditing && (
                                    <form
                                      className="bracket-inline-form"
                                      noValidate
                                      onSubmit={(e) => void handleUpdateMatch(m, e)}
                                      data-testid={`bracket-schedule-form-${m.match_id}`}
                                    >
                                      <h6>Đổi lịch thi đấu trận #{m.match_id}</h6>
                                      {editMatchFormError && (
                                        <div className="error-banner" data-testid={`bracket-schedule-error-${m.match_id}`}>
                                          {editMatchFormError}
                                        </div>
                                      )}
                                      <label className="wide-field">
                                        Giờ thi đấu ({getLocalTimezoneLabelForInput(editMatchScheduledAt, m.scheduled_at)})
                                        <div className="match-schedule-input-row">
                                          <input
                                            type="datetime-local"
                                            name="scheduled_at"
                                            value={editMatchScheduledAt}
                                            onChange={(e) => setEditMatchScheduledAt(e.target.value)}
                                            disabled={matchActionLoading}
                                          />
                                          {editMatchScheduledAt && (
                                            <button
                                              type="button"
                                              className="button secondary small"
                                              disabled={matchActionLoading}
                                              onClick={() => setEditMatchScheduledAt("")}
                                            >
                                              Xóa lịch
                                            </button>
                                          )}
                                        </div>
                                      </label>
                                      <div className="form-actions">
                                        <button type="submit" className="button small" disabled={matchActionLoading}>
                                          {matchActionLoading ? "Đang lưu..." : "Lưu lịch"}
                                        </button>
                                        <button
                                          type="button"
                                          className="button secondary small"
                                          disabled={matchActionLoading}
                                          onClick={() => {
                                            setEditingMatchId(null);
                                            setEditingSource(null);
                                            setEditingMatchEditableFields([]);
                                            setEditMatchFormError("");
                                          }}
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    </form>
                                  )}

                                  {isScoring && (
                                    <form
                                      className="bracket-inline-form"
                                      noValidate
                                      onSubmit={(e) => void handleSubmitMatchResult(m, e)}
                                      data-testid={`bracket-result-form-${m.match_id}`}
                                    >
                                      <h6>Nhập kết quả trận #{m.match_id}</h6>
                                      {resultFormError && (
                                        <div className="error-banner" data-testid={`bracket-result-error-${m.match_id}`}>
                                          {resultFormError}
                                        </div>
                                      )}
                                      <div className="match-result-grid">
                                        <label>
                                          Tỉ số {m.team1?.name ?? "Đội 1"} <span className="required">*</span>
                                          <input
                                            type="number"
                                            name="score_team1"
                                            min="0"
                                            step="1"
                                            placeholder="0"
                                            value={scoreTeam1Input}
                                            onChange={(e) => setScoreTeam1Input(e.target.value)}
                                            disabled={matchActionLoading}
                                          />
                                        </label>
                                        <label>
                                          Tỉ số {m.team2?.name ?? "Đội 2"} <span className="required">*</span>
                                          <input
                                            type="number"
                                            name="score_team2"
                                            min="0"
                                            step="1"
                                            placeholder="0"
                                            value={scoreTeam2Input}
                                            onChange={(e) => setScoreTeam2Input(e.target.value)}
                                            disabled={matchActionLoading}
                                          />
                                        </label>
                                      </div>
                                      {previewS1 !== null && previewS2 !== null && (
                                        <div
                                          className={`match-winner-preview ${
                                            previewS1 === previewS2 ? "is-draw-warning" : "is-winner-confirmed"
                                          }`}
                                          data-testid={`bracket-result-winner-preview-${m.match_id}`}
                                        >
                                          {previewS1 === previewS2 ? (
                                            <span>⚠️ Không hỗ trợ kết quả hòa: tỉ số hai đội phải khác nhau.</span>
                                          ) : (
                                            <span>
                                              Xác nhận đội thắng:{" "}
                                              <strong>
                                                🏆{" "}
                                                {previewS1 > previewS2
                                                  ? m.team1?.name ?? "Đội 1"
                                                  : m.team2?.name ?? "Đội 2"}
                                              </strong>{" "}
                                              ({previewS1} - {previewS2})
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      <div className="form-actions">
                                        <button type="submit" className="button small" disabled={matchActionLoading}>
                                          {matchActionLoading ? "Đang lưu..." : "Xác nhận & Lưu kết quả"}
                                        </button>
                                        <button
                                          type="button"
                                          className="button secondary small"
                                          disabled={matchActionLoading}
                                          onClick={() => {
                                            setScoringMatchId(null);
                                            setScoringSource(null);
                                            setScoreTeam1Input("");
                                            setScoreTeam2Input("");
                                            setResultFormError("");
                                          }}
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    </form>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bracket-standings-panel" data-testid="bracket-standings-panel">
                  <div className="bracket-standings-header">
                    <div>
                      <h5>Bảng xếp hạng Nhánh đấu</h5>
                      {bracketStandings && (
                        <p className="muted small-text" data-testid="bracket-standings-description">
                          {bracketStandings.status === "FINAL"
                            ? "Bảng xếp hạng chính thức: Trận chung kết đã hoàn tất, đã xác định nhà vô địch và thứ hạng toàn giải."
                            : bracketStandings.status === "CANCELLED"
                              ? "Giải đấu đã hủy: Dữ liệu kết quả lịch sử trước khi hủy giải vẫn được giữ nguyên."
                              : "Bảng xếp hạng tạm thời: Giải đang thi đấu, các đội chưa bị loại đang chờ kết quả các vòng tiếp theo."}
                        </p>
                      )}
                    </div>
                    {bracketStandings && (
                      <span
                        className={`standings-status-badge status-${bracketStandings.status.toLowerCase()}`}
                        data-testid="bracket-standings-status-badge"
                        data-standings-status={bracketStandings.status}
                      >
                        {bracketStandings.status === "FINAL"
                          ? "Chính thức (Đã chốt chung kết)"
                          : bracketStandings.status === "CANCELLED"
                            ? "Đã hủy (Lịch sử)"
                            : "Tạm thời (Đang thi đấu)"}
                      </span>
                    )}
                  </div>

                  {bracketStandingsError ? (
                    <div className="error-banner" data-testid="bracket-standings-error">
                      <span>{bracketStandingsError}</span>
                      <button
                        type="button"
                        className="button secondary small"
                        data-testid="bracket-standings-retry-btn"
                        onClick={() =>
                          void loadTournamentBracketStandings(
                            selectedTournament.tournament_id,
                            tournamentViewVersion.current,
                            sessionVersion.current
                          )
                        }
                      >
                        Thử lại
                      </button>
                    </div>
                  ) : bracketStandingsLoading && !bracketStandings ? (
                    <div className="loading-state" data-testid="bracket-standings-loading">
                      <span className="spinner" /> Đang tải bảng xếp hạng...
                    </div>
                  ) : bracketStandings && bracketStandings.items.length > 0 ? (
                    (() => {
                      const rankCounts = new Map<number, number>();
                      for (const item of bracketStandings.items) {
                        if (item.rank !== null) {
                          rankCounts.set(item.rank, (rankCounts.get(item.rank) ?? 0) + 1);
                        }
                      }
                      return (
                        <div className="bracket-standings-table-wrap">
                          <table className="bracket-standings-table" data-testid="bracket-standings-table">
                            <thead>
                              <tr>
                                <th>Hạng</th>
                                <th>Đội tuyển</th>
                                <th>Trạng thái</th>
                                <th>Số trận</th>
                                <th>Thắng</th>
                                <th>Thua</th>
                              </tr>
                            </thead>
                            <tbody>
                              {bracketStandings.items.map((item) => {
                                const isTied = item.rank !== null && (rankCounts.get(item.rank) ?? 0) > 1;
                                const rankLabel =
                                  item.rank === null
                                    ? bracketStandings.status === "CANCELLED"
                                      ? "Chưa xếp hạng"
                                      : "Đang thi đấu"
                                    : item.rank === 1
                                      ? "🏆 #1 (Vô địch)"
                                      : item.rank === 2
                                        ? "🥈 #2 (Á quân)"
                                        : isTied
                                          ? `Đồng hạng #${item.rank}`
                                          : `#${item.rank}`;
                                const teamStateLabel =
                                  item.rank === 1
                                    ? "Vô địch"
                                    : item.rank === 2
                                      ? "Á quân"
                                      : item.rank !== null
                                        ? `Dừng bước (Hạng #${item.rank})`
                                        : bracketStandings.status === "CANCELLED"
                                          ? "Giải đã hủy"
                                          : "Còn trong nhánh đấu";
                                return (
                                  <tr
                                    key={item.team.team_id}
                                    data-testid={`bracket-standing-row-${item.team.team_id}`}
                                    data-team-id={item.team.team_id}
                                    data-rank={item.rank ?? "active"}
                                  >
                                    <td data-testid={`bracket-standing-rank-${item.team.team_id}`}>
                                      <strong>{rankLabel}</strong>
                                    </td>
                                    <td data-testid={`bracket-standing-team-${item.team.team_id}`}>
                                      <strong>{item.team.name}</strong>
                                    </td>
                                    <td data-testid={`bracket-standing-state-${item.team.team_id}`}>
                                      <span className="muted small-text">{teamStateLabel}</span>
                                    </td>
                                    <td data-testid={`bracket-standing-played-${item.team.team_id}`}>
                                      {item.matches_played}
                                    </td>
                                    <td data-testid={`bracket-standing-wins-${item.team.team_id}`}>
                                      {item.wins}
                                    </td>
                                    <td data-testid={`bracket-standing-losses-${item.team.team_id}`}>
                                      {item.losses}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()
                  ) : (
                    <p className="muted" data-testid="bracket-standings-empty">
                      Chưa có dữ liệu bảng xếp hạng nhánh đấu.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <div className="matches-section" data-testid="tournament-matches-section">
          <div className="section-header">
            <div>
              <h4>Trận đấu &amp; Lịch thi đấu ({matchesTotal})</h4>
              <p className="muted small-text">
                Thời gian thi đấu hiển thị theo múi giờ địa phương (
                {getLocalTimezoneLabelForInput(
                  isCreatingMatch ? newMatchScheduledAt : editingMatchId !== null ? editMatchScheduledAt : "",
                  matches.find((m) => Boolean(m.scheduled_at))?.scheduled_at ?? selectedTournament.start_date ?? null
                )}
                ).
              </p>
            </div>
            <div className="match-header-actions">
              {matchesLoading && matches.length > 0 && (
                <span className="matches-refreshing-indicator" data-testid="matches-refreshing-indicator">
                  <span className="spinner" /> Đang cập nhật...
                </span>
              )}
              {tournamentCapabilities?.can_manage &&
                !tournamentCapabilities?.can_manage_matches &&
                (selectedTournament.status === "UPCOMING" || selectedTournament.status === "ONGOING") &&
                !(tournamentCapabilities?.roster_locked || rosterLock?.locked) && (
                  <span className="muted small-text match-lock-hint">
                    Khóa đội hình giải đấu để bắt đầu tạo và xếp lịch trận đấu.
                  </span>
                )}
              {tournamentCapabilities?.can_manage_matches && !isCreatingMatch && (
                <button
                  type="button"
                  className="button small"
                  onClick={() => {
                    setIsCreatingMatch(true);
                    setEditingMatchId(null);
                    setEditingMatchEditableFields([]);
                    setEditMatchFormError("");
                    setScoringMatchId(null);
                    setScoreTeam1Input("");
                    setScoreTeam2Input("");
                    setResultFormError("");
                    setNewMatchStageId(stages[0] ? String(stages[0].stage_id) : "");
                    setNewMatchRoundNo("1");
                    setNewMatchTeam1Id(allApprovedTeams[0] ? String(allApprovedTeams[0].team_id) : "");
                    setNewMatchTeam2Id(allApprovedTeams[1] ? String(allApprovedTeams[1].team_id) : "");
                    setNewMatchScheduledAt("");
                    setMatchFormError("");
                  }}
                >
                  + Tạo trận đấu
                </button>
              )}
            </div>
          </div>

          <div className="matches-filters" data-testid="matches-filters">
            <label>
              Vòng đấu
              <select
                name="match_stage_filter"
                aria-label="Lọc theo vòng đấu"
                value={matchStageFilter}
                disabled={matchesLoading}
                onChange={(e) => void handleMatchFilterChange(e.target.value, matchTeamFilter, matchStatusFilter)}
              >
                <option value="">Tất cả vòng đấu</option>
                {stages.map((st) => (
                  <option key={st.stage_id} value={String(st.stage_id)}>
                    #{st.sequence_order} - {st.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Đội tuyển
              <select
                name="match_team_filter"
                aria-label="Lọc theo đội tuyển"
                value={matchTeamFilter}
                disabled={matchesLoading}
                onChange={(e) => void handleMatchFilterChange(matchStageFilter, e.target.value, matchStatusFilter)}
              >
                <option value="">Tất cả đội tuyển</option>
                {allApprovedTeams.map((tm) => (
                  <option key={tm.team_id} value={String(tm.team_id)}>
                    {tm.name} (#{tm.tag})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trạng thái trận
              <select
                name="match_status_filter"
                aria-label="Lọc theo trạng thái trận"
                value={matchStatusFilter}
                disabled={matchesLoading}
                onChange={(e) => void handleMatchFilterChange(matchStageFilter, matchTeamFilter, e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="PENDING">PENDING (Sắp diễn ra)</option>
                <option value="ONGOING">ONGOING (Đang diễn ra)</option>
                <option value="COMPLETED">COMPLETED (Đã kết thúc)</option>
                <option value="CANCELLED">CANCELLED (Đã hủy)</option>
              </select>
            </label>
            {(matchStageFilter || matchTeamFilter || matchStatusFilter) && (
              <button
                type="button"
                className="button secondary small match-filter-reset"
                disabled={matchesLoading}
                onClick={() => void handleMatchFilterChange("", "", "")}
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {matchesNotice && <div className="notice-banner">{matchesNotice}</div>}
          {matchesError && (
            <div className="error-banner" data-testid="matches-error-banner">
              <span>{matchesError}</span>
              <button
                type="button"
                className="button secondary small"
                onClick={() =>
                  void loadTournamentMatches(
                    selectedTournament.tournament_id,
                    matchStageFilter,
                    matchTeamFilter,
                    matchStatusFilter,
                    matchesPage,
                    token,
                    tournamentViewVersion.current,
                    sessionVersion.current
                  )
                }
              >
                Thử lại
              </button>
            </div>
          )}

          {isCreatingMatch && (
            <form
              className="match-form create-form"
              noValidate
              onSubmit={(e) => void handleCreateMatch(e)}
              data-testid="match-create-form"
            >
              <h5>Tạo trận đấu mới</h5>
              {matchFormError && <div className="error-banner">{matchFormError}</div>}
              {(stages.length === 0 || allApprovedTeams.length < 2) && (
                <p className="muted small-text text-warning">
                  Lưu ý: Giải đấu cần có ít nhất 1 vòng đấu và 2 đội đã duyệt (APPROVED) để tạo trận đấu.
                </p>
              )}
              <div className="match-form-grid">
                <label>
                  Vòng đấu <span className="required">*</span>
                  <select
                    name="stage_id"
                    value={newMatchStageId}
                    onChange={(e) => setNewMatchStageId(e.target.value)}
                    disabled={matchActionLoading}
                  >
                    <option value="">-- Chọn vòng đấu --</option>
                    {stages.map((st) => (
                      <option key={st.stage_id} value={String(st.stage_id)}>
                        #{st.sequence_order} - {st.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Thứ tự trận (Round #) <span className="required">*</span>
                  <input
                    type="number"
                    name="round_no"
                    min="1"
                    step="1"
                    placeholder="Ví dụ: 1"
                    value={newMatchRoundNo}
                    onChange={(e) => setNewMatchRoundNo(e.target.value)}
                    disabled={matchActionLoading}
                  />
                </label>
                <label>
                  Đội 1 <span className="required">*</span>
                  <select
                    name="team1_id"
                    value={newMatchTeam1Id}
                    onChange={(e) => setNewMatchTeam1Id(e.target.value)}
                    disabled={matchActionLoading}
                  >
                    <option value="">-- Chọn Đội 1 --</option>
                    {allApprovedTeams.map((tm) => (
                      <option key={tm.team_id} value={String(tm.team_id)}>
                        {tm.name} (#{tm.tag})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Đội 2 <span className="required">*</span>
                  <select
                    name="team2_id"
                    value={newMatchTeam2Id}
                    onChange={(e) => setNewMatchTeam2Id(e.target.value)}
                    disabled={matchActionLoading}
                  >
                    <option value="">-- Chọn Đội 2 --</option>
                    {allApprovedTeams.map((tm) => (
                      <option key={tm.team_id} value={String(tm.team_id)}>
                        {tm.name} (#{tm.tag})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="wide-field">
                  Giờ thi đấu ({getLocalTimezoneLabelForInput(newMatchScheduledAt, selectedTournament.start_date)})
                  <input
                    type="datetime-local"
                    name="scheduled_at"
                    value={newMatchScheduledAt}
                    onChange={(e) => setNewMatchScheduledAt(e.target.value)}
                    disabled={matchActionLoading}
                  />
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="button small" disabled={matchActionLoading}>
                  {matchActionLoading ? <><span className="spinner" /> Đang lưu...</> : "Lưu trận đấu"}
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  disabled={matchActionLoading}
                  onClick={() => {
                    setIsCreatingMatch(false);
                    setMatchFormError("");
                  }}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {matchesLoading && matches.length === 0 ? (
            <div className="loading-state">
              <span className="spinner" /> Đang tải danh sách trận đấu...
            </div>
          ) : matches.length === 0 ? (
            <p className="muted" data-testid="matches-empty-state">
              {matchStageFilter || matchTeamFilter || matchStatusFilter
                ? "Không có trận đấu nào khớp với bộ lọc hiện tại."
                : "Giải đấu chưa có trận đấu nào được xếp lịch."}
            </p>
          ) : (
            <>
              <div className="match-list" data-testid="match-list">
                {matches.map((match) => {
                  const isEditing = editingMatchId === match.match_id && editingSource !== "bracket";
                  const isScoring = scoringMatchId === match.match_id && scoringSource !== "bracket";
                  const matchCaps = matchCapabilitiesMap[match.match_id];
                  const editableMatchFields =
                    matchCaps && matchCaps.editable_fields.length > 0
                      ? matchCaps.editable_fields
                      : isEditing
                        ? editingMatchEditableFields
                        : [];
                  const canUpdateMatch = Boolean(
                    token && matchCaps?.can_update && matchCaps.editable_fields.length > 0
                  );
                  const canDeleteMatch = Boolean(token && matchCaps?.can_delete);
                  const canStartMatch = Boolean(token && matchCaps?.can_start);
                  const canSubmitMatchResult = Boolean(token && matchCaps?.can_submit_result);
                  const canCancelMatch = Boolean(token && matchCaps?.can_cancel);
                  const hasAnyMatchActions =
                    canStartMatch ||
                    canSubmitMatchResult ||
                    canUpdateMatch ||
                    canCancelMatch ||
                    canDeleteMatch;
                  const showCompletedResult = match.status === "COMPLETED" && match.result !== null;
                  const isTeam1Winner =
                    showCompletedResult && match.team1 !== null && match.result!.winner_id === match.team1.team_id;
                  const isTeam2Winner =
                    showCompletedResult && match.team2 !== null && match.result!.winner_id === match.team2.team_id;

                  const rawPreviewS1 = scoreTeam1Input.trim();
                  const rawPreviewS2 = scoreTeam2Input.trim();
                  const isPreviewValidInts =
                    isScoring &&
                    /^\d+$/.test(rawPreviewS1) &&
                    /^\d+$/.test(rawPreviewS2) &&
                    Number.isSafeInteger(Number(rawPreviewS1)) &&
                    Number.isSafeInteger(Number(rawPreviewS2));
                  const previewS1 = isPreviewValidInts ? Number(rawPreviewS1) : null;
                  const previewS2 = isPreviewValidInts ? Number(rawPreviewS2) : null;

                  return (
                    <div
                      className={`match-card ${isEditing || isScoring ? "editing" : ""}`}
                      key={match.match_id}
                      data-testid={`match-card-${match.match_id}`}
                      data-match-id={match.match_id}
                      data-match-status={match.status}
                    >
                      {isEditing ? (
                        <form
                          className="match-inline-edit"
                          noValidate
                          onSubmit={(e) => void handleUpdateMatch(match, e)}
                          data-testid={`match-edit-form-${match.match_id}`}
                        >
                          <h5>Chỉnh sửa trận đấu #{match.match_id}</h5>
                          {editMatchFormError && <div className="error-banner">{editMatchFormError}</div>}
                          <div className="match-form-grid">
                            {editableMatchFields.includes("stage_id") && (
                              <label>
                                Vòng đấu <span className="required">*</span>
                                <select
                                  name="stage_id"
                                  value={editMatchStageId}
                                  onChange={(e) => setEditMatchStageId(e.target.value)}
                                  disabled={matchActionLoading}
                                >
                                  <option value="">-- Chọn vòng đấu --</option>
                                  {stages.map((st) => (
                                    <option key={st.stage_id} value={String(st.stage_id)}>
                                      #{st.sequence_order} - {st.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {editableMatchFields.includes("round_no") && (
                              <label>
                                Thứ tự trận (Round #) <span className="required">*</span>
                                <input
                                  type="number"
                                  name="round_no"
                                  min="1"
                                  step="1"
                                  value={editMatchRoundNo}
                                  onChange={(e) => setEditMatchRoundNo(e.target.value)}
                                  disabled={matchActionLoading}
                                />
                              </label>
                            )}
                            {editableMatchFields.includes("team1_id") && (
                              <label>
                                Đội 1 <span className="required">*</span>
                                <select
                                  name="team1_id"
                                  value={editMatchTeam1Id}
                                  onChange={(e) => setEditMatchTeam1Id(e.target.value)}
                                  disabled={matchActionLoading}
                                >
                                  <option value="">-- Chọn Đội 1 --</option>
                                  {match.team1 && !allApprovedTeams.some((tm) => tm.team_id === match.team1!.team_id) && (
                                    <option value={String(match.team1.team_id)}>
                                      {match.team1.name}
                                    </option>
                                  )}
                                  {allApprovedTeams.map((tm) => (
                                    <option key={tm.team_id} value={String(tm.team_id)}>
                                      {tm.name} (#{tm.tag})
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {editableMatchFields.includes("team2_id") && (
                              <label>
                                Đội 2 <span className="required">*</span>
                                <select
                                  name="team2_id"
                                  value={editMatchTeam2Id}
                                  onChange={(e) => setEditMatchTeam2Id(e.target.value)}
                                  disabled={matchActionLoading}
                                >
                                  <option value="">-- Chọn Đội 2 --</option>
                                  {match.team2 && !allApprovedTeams.some((tm) => tm.team_id === match.team2!.team_id) && (
                                    <option value={String(match.team2.team_id)}>
                                      {match.team2.name}
                                    </option>
                                  )}
                                  {allApprovedTeams.map((tm) => (
                                    <option key={tm.team_id} value={String(tm.team_id)}>
                                      {tm.name} (#{tm.tag})
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {editableMatchFields.includes("scheduled_at") && (
                              <label className="wide-field">
                                Giờ thi đấu ({getLocalTimezoneLabelForInput(editMatchScheduledAt, match.scheduled_at)})
                                <div className="match-schedule-input-row">
                                  <input
                                    type="datetime-local"
                                    name="scheduled_at"
                                    value={editMatchScheduledAt}
                                    onChange={(e) => setEditMatchScheduledAt(e.target.value)}
                                    disabled={matchActionLoading}
                                  />
                                  {editMatchScheduledAt && (
                                    <button
                                      type="button"
                                      className="button secondary small"
                                      disabled={matchActionLoading}
                                      onClick={() => setEditMatchScheduledAt("")}
                                    >
                                      Xóa lịch
                                    </button>
                                  )}
                                </div>
                              </label>
                            )}
                          </div>
                          <div className="form-actions">
                            <button type="submit" className="button small" disabled={matchActionLoading}>
                              {matchActionLoading ? "Đang lưu..." : "Lưu"}
                            </button>
                            <button
                              type="button"
                              className="button secondary small"
                              disabled={matchActionLoading}
                              onClick={() => {
                                setEditingMatchId(null);
                                setEditingSource(null);
                                setEditingMatchEditableFields([]);
                                setEditMatchFormError("");
                              }}
                            >
                              Hủy
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="match-row">
                            <div className="match-meta-top">
                              <div className="match-badges">
                                <span className="match-stage-badge">{match.stage_name}</span>
                                <span className="match-round-badge">Round #{match.round_no}</span>
                                <span className={`match-status-badge status-${match.status.toLowerCase()}`}>
                                  {match.status}
                                </span>
                              </div>
                              <span className="match-schedule" data-testid={`match-schedule-${match.match_id}`}>
                                🕒 {formatMatchLocalSchedule(match.scheduled_at)}
                              </span>
                            </div>

                            <div className="match-body-row">
                              <div className="match-teams-versus">
                                <div className={`match-team-side team-left ${isTeam1Winner ? "is-winner" : ""}`}>
                                  <strong className="match-team-name">
                                    {match.team1?.name ?? "Chưa xác định"}
                                  </strong>
                                  {isTeam1Winner && (
                                    <span className="match-winner-badge" data-testid={`match-winner-${match.match_id}`}>
                                      🏆 Thắng
                                    </span>
                                  )}
                                </div>

                                <div className="match-versus-box">
                                  {showCompletedResult ? (
                                    <span className="match-score" data-testid={`match-score-${match.match_id}`}>
                                      {match.result!.score_team1} - {match.result!.score_team2}
                                    </span>
                                  ) : (
                                    <span className="match-vs">VS</span>
                                  )}
                                </div>

                                <div className={`match-team-side team-right ${isTeam2Winner ? "is-winner" : ""}`}>
                                  <strong className="match-team-name">
                                    {match.team2?.name ?? "Chưa xác định"}
                                  </strong>
                                  {isTeam2Winner && (
                                    <span className="match-winner-badge" data-testid={`match-winner-${match.match_id}`}>
                                      🏆 Thắng
                                    </span>
                                  )}
                                </div>
                              </div>

                              {hasAnyMatchActions && (
                                <div className="match-actions" data-testid={`match-actions-${match.match_id}`}>
                                  {canStartMatch && (
                                    <button
                                      type="button"
                                      className="button small"
                                      data-testid={`match-start-btn-${match.match_id}`}
                                      disabled={matchActionLoading}
                                      onClick={() => void handleStartMatch(match)}
                                    >
                                      Bắt đầu
                                    </button>
                                  )}
                                  {canSubmitMatchResult && !isScoring && (
                                    <button
                                      type="button"
                                      className="button small"
                                      data-testid={`match-result-btn-${match.match_id}`}
                                      disabled={matchActionLoading}
                                      onClick={() => {
                                        setIsCreatingMatch(false);
                                        setMatchFormError("");
                                        setEditingMatchId(null);
                                        setEditingSource(null);
                                        setEditingMatchEditableFields([]);
                                        setEditMatchFormError("");
                                        setScoringSource("list");
                                        setScoringMatchId(match.match_id);
                                        setScoreTeam1Input("");
                                        setScoreTeam2Input("");
                                        setResultFormError("");
                                      }}
                                    >
                                      Nhập kết quả
                                    </button>
                                  )}
                                  {canUpdateMatch && (
                                    <button
                                      type="button"
                                      className="button secondary small"
                                      data-testid={`match-edit-btn-${match.match_id}`}
                                      disabled={matchActionLoading}
                                      onClick={() => {
                                        setIsCreatingMatch(false);
                                        setMatchFormError("");
                                        setScoringMatchId(null);
                                        setScoringSource(null);
                                        setScoreTeam1Input("");
                                        setScoreTeam2Input("");
                                        setResultFormError("");
                                        setEditingSource("list");
                                        setEditingMatchId(match.match_id);
                                        setEditingMatchEditableFields(matchCaps ? [...matchCaps.editable_fields] : []);
                                        setEditMatchStageId(String(match.stage_id));
                                        setEditMatchRoundNo(String(match.round_no));
                                        setEditMatchTeam1Id(match.team1 ? String(match.team1.team_id) : "");
                                        setEditMatchTeam2Id(match.team2 ? String(match.team2.team_id) : "");
                                        setEditMatchScheduledAt(toDatetimeLocalInputValue(match.scheduled_at));
                                        setEditMatchFormError("");
                                      }}
                                    >
                                      Sửa
                                    </button>
                                  )}
                                  {canCancelMatch && (
                                    <button
                                      type="button"
                                      className="button secondary small danger-link"
                                      data-testid={`match-cancel-btn-${match.match_id}`}
                                      disabled={matchActionLoading}
                                      onClick={() => void handleCancelMatch(match)}
                                    >
                                      Hủy trận
                                    </button>
                                  )}
                                  {canDeleteMatch && (
                                    <button
                                      type="button"
                                      className="button secondary small danger-link"
                                      data-testid={`match-delete-btn-${match.match_id}`}
                                      disabled={matchActionLoading}
                                      onClick={() => void handleDeleteMatch(match)}
                                    >
                                      Xóa
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {isScoring && (
                            <form
                              className="match-inline-result-form"
                              noValidate
                              onSubmit={(e) => void handleSubmitMatchResult(match, e)}
                              data-testid={`match-result-form-${match.match_id}`}
                            >
                              <h5>Nhập kết quả trận đấu #{match.match_id}</h5>
                              {resultFormError && (
                                <div className="error-banner" data-testid={`match-result-error-${match.match_id}`}>
                                  {resultFormError}
                                </div>
                              )}
                              <div className="match-result-grid">
                                <label>
                                  Tỉ số {match.team1?.name ?? "Đội 1"} <span className="required">*</span>
                                  <input
                                    type="number"
                                    name="score_team1"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={scoreTeam1Input}
                                    onChange={(e) => setScoreTeam1Input(e.target.value)}
                                    disabled={matchActionLoading}
                                  />
                                </label>
                                <label>
                                  Tỉ số {match.team2?.name ?? "Đội 2"} <span className="required">*</span>
                                  <input
                                    type="number"
                                    name="score_team2"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={scoreTeam2Input}
                                    onChange={(e) => setScoreTeam2Input(e.target.value)}
                                    disabled={matchActionLoading}
                                  />
                                </label>
                              </div>
                              {previewS1 !== null && previewS2 !== null && (
                                <div
                                  className={`match-winner-preview ${
                                    previewS1 === previewS2 ? "is-draw-warning" : "is-winner-confirmed"
                                  }`}
                                  data-testid={`match-result-winner-preview-${match.match_id}`}
                                >
                                  {previewS1 === previewS2 ? (
                                    <span>⚠️ W45 không hỗ trợ kết quả hòa: tỉ số hai đội phải khác nhau.</span>
                                  ) : (
                                    <span>
                                      Xác nhận đội thắng:{" "}
                                      <strong>
                                        🏆{" "}
                                        {previewS1 > previewS2
                                          ? match.team1?.name ?? "Đội 1"
                                          : match.team2?.name ?? "Đội 2"}
                                      </strong>{" "}
                                      ({previewS1} - {previewS2})
                                    </span>
                                  )}
                                </div>
                              )}
                              <div className="form-actions">
                                <button type="submit" className="button small" disabled={matchActionLoading}>
                                  {matchActionLoading ? "Đang lưu..." : "Xác nhận & Lưu kết quả"}
                                </button>
                                <button
                                  type="button"
                                  className="button secondary small"
                                  disabled={matchActionLoading}
                                  onClick={() => {
                                    setScoringMatchId(null);
                                    setScoringSource(null);
                                    setScoreTeam1Input("");
                                    setScoreTeam2Input("");
                                    setResultFormError("");
                                  }}
                                >
                                  Hủy
                                </button>
                              </div>
                            </form>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {matchesTotal > MATCHES_PER_PAGE && (
                <div className="pagination-controls" data-testid="matches-pagination">
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={matchesPage === 0 || matchesLoading}
                    onClick={() => void handleMatchesPageChange(matchesPage - 1)}
                  >
                    ‹ {t.pagePrev}
                  </button>
                  <span className="pagination-info">
                    Trang {matchesPage + 1} / {Math.max(1, Math.ceil(matchesTotal / MATCHES_PER_PAGE))} (Tổng {matchesTotal} trận)
                  </span>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={matchesPage >= Math.ceil(matchesTotal / MATCHES_PER_PAGE) - 1 || matchesLoading}
                    onClick={() => void handleMatchesPageChange(matchesPage + 1)}
                  >
                    {t.pageNext} ›
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="approved-teams-section">
          <h4>Đội tuyển tham gia ({approvedTeamsTotal})</h4>
          {approvedTeams.length === 0 ? (
            <p className="muted">Chưa có đội tuyển nào được nhận vào giải.</p>
          ) : (
            <>
              <div className="approved-teams-grid">
                {approvedTeams.map((team) => (
                  <div className="approved-team-card" data-team-id={team.team_id} key={team.team_id}>
                    <div className="team-basic-info">
                      <strong>{team.name}</strong>
                      <span className="tag">#{team.tag}</span>
                      {approvedRosterStatuses[team.team_id]?.loaded &&
                        !(tournamentCapabilities?.roster_locked || rosterLock?.locked) && (
                          approvedRosterStatuses[team.team_id]?.hasPlayer ? (
                            <span className="status-badge ready">Đã có PLAYER</span>
                          ) : (
                            <span className="status-badge missing-player">Chưa có PLAYER</span>
                          )
                        )}
                    </div>
                    <button
                      type="button"
                      className="link-button roster-btn"
                      onClick={() => void openTeamRoster(team.team_id, team.name, team.tag)}
                    >
                      {selectedRosterTeam?.team_id === team.team_id ? "Đóng đội hình ▲" : "Đội hình ▼"}
                    </button>
                  </div>
                ))}
              </div>

              {approvedTeamsTotal > APPROVED_TEAMS_PER_PAGE && (
                <div className="pagination-controls" data-testid="approved-teams-pagination">
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={approvedTeamsPage === 0}
                    onClick={() => void handleApprovedTeamsPageChange(approvedTeamsPage - 1)}
                  >
                    ‹ {t.pagePrev}
                  </button>
                  <span className="pagination-info">
                    Trang {approvedTeamsPage + 1} / {Math.max(1, Math.ceil(approvedTeamsTotal / APPROVED_TEAMS_PER_PAGE))} (Tổng {approvedTeamsTotal} đội)
                  </span>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={approvedTeamsPage >= Math.ceil(approvedTeamsTotal / APPROVED_TEAMS_PER_PAGE) - 1}
                    onClick={() => void handleApprovedTeamsPageChange(approvedTeamsPage + 1)}
                  >
                    {t.pageNext} ›
                  </button>
                </div>
              )}
            </>
          )}

          {selectedRosterTeam && (
            <div className="team-roster-panel" data-team-id={selectedRosterTeam.team_id}>
              <div className="panel-header">
                <div>
                  <span className="eyebrow">TOURNAMENT ROSTER</span>
                  <h5>
                    Đội hình: {selectedRosterTeam.name}
                    {selectedRosterTeam.tag && <span className="tag"> #{selectedRosterTeam.tag}</span>}
                  </h5>
                </div>
                <div className="header-badges">
                  {rosterData?.locked || rosterLock?.locked || tournamentCapabilities?.roster_locked ? (
                    <span className="status status-completed">{t.detailLockedStatus}</span>
                  ) : (
                    <span className="status status-upcoming">{t.detailDraftStatus}</span>
                  )}
                  <button
                    type="button"
                    className="link-button"
                    onClick={resetRosterState}
                  >
                    Đóng ×
                  </button>
                </div>
              </div>

              {rosterLoading && (
                <div className="loading-state">
                  <span className="spinner" /> Đang tải dữ liệu đội hình...
                </div>
              )}

              {rosterError && (
                <div className="error-banner">
                  <span>{rosterError}</span>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => void loadTeamRosterData(selectedRosterTeam.team_id, tournamentViewVersion.current)}
                  >
                    Thử lại
                  </button>
                </div>
              )}

              {rosterNotice && <div className="notice-banner">{rosterNotice}</div>}

              {!rosterLoading && (rosterData || !rosterError) && (
                <>
                  {!Boolean(rosterData?.locked || rosterLock?.locked || tournamentCapabilities?.roster_locked) &&
                  selectedTournament.status === "UPCOMING" &&
                  rosterCapabilities?.can_edit_roster ? (
                    <div className="roster-editor">
                      <div className="editor-heading">
                        <strong>Danh sách tuyển thủ tham gia giải đấu:</strong>
                        <span className="muted">
                          (Yêu cầu tối thiểu 1 tuyển thủ PLAYER để đủ điều kiện khóa giải)
                        </span>
                      </div>

                      {rosterDraftMembers.length === 0 ? (
                        <p className="muted empty-roster-msg">Chưa có tuyển thủ nào trong đội hình tham dự.</p>
                      ) : (
                        <div className="roster-members-list">
                          {rosterDraftMembers.map((m) => {
                            const displayName =
                              m.display_name ??
                              m.username ??
                              teamEligibleMembers.find((em) => em.user_id === m.user_id)?.username ??
                              `User #${m.user_id}`;
                            return (
                              <div className="roster-member-row" key={m.user_id}>
                                <div className="member-name-role">
                                  <strong>{displayName}</strong>
                                  <span className={`role-badge role-${m.role_in_team.toLowerCase()}`}>
                                    {m.role_in_team === "PLAYER" ? "Chính thức (PLAYER)" : "Dự bị (SUBSTITUTE)"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="link-button danger-link"
                                  disabled={rosterSaving}
                                  onClick={() => removeMemberFromRosterDraft(m.user_id)}
                                >
                                  Gỡ khỏi đội hình
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {teamEligibleMembers.filter((em) => !rosterDraftMembers.some((m) => m.user_id === em.user_id)).length > 0 && (
                        <div className="add-member-form">
                          <label>
                            Thêm tuyển thủ từ danh sách đội:
                            <select
                              value=""
                              onChange={(e) => {
                                const uid = Number(e.target.value);
                                if (uid) {
                                  addMemberToRosterDraft(uid);
                                }
                              }}
                            >
                              <option value="" disabled>-- Chọn thành viên để thêm --</option>
                              {teamEligibleMembers
                                .filter((em) => !rosterDraftMembers.some((m) => m.user_id === em.user_id))
                                .map((em) => (
                                  <option key={em.user_id} value={em.user_id}>
                                    {em.username} ({em.role})
                                  </option>
                                ))}
                            </select>
                          </label>
                        </div>
                      )}

                      {teamEligibleMembers.length === 0 && (
                        <p className="muted small-text">
                          Đội chưa có thành viên PLAYER hoặc SUBSTITUTE đang hoạt động nào. Hãy thêm tuyển thủ vào đội tuyển trước.
                        </p>
                      )}

                      <div className="roster-save-actions">
                        <button
                          type="button"
                          className="button"
                          disabled={rosterSaving}
                          onClick={() => void saveRoster()}
                        >
                          {rosterSaving ? <><span className="spinner" /> Đang lưu...</> : "Lưu đội hình"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="roster-viewer">
                      {(!rosterData?.members || rosterData.members.length === 0) ? (
                        <p className="muted">{t.detailRosterNoPlayers}</p>
                      ) : (
                        <div className="roster-members-grid">
                          {rosterData.members.map((m) => (
                            <div className="roster-member-card" key={m.user_id}>
                              <strong>{m.display_name ?? `User #${m.user_id}`}</strong>
                              <span className={`role-badge role-${m.role_in_team.toLowerCase()}`}>
                                {m.role_in_team === "PLAYER" ? "Chính thức (PLAYER)" : "Dự bị (SUBSTITUTE)"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </> 
              )}
            </div>
          )}
        </div>

        {selectedTournament.status === "UPCOMING" && tournamentCapabilities?.roster_locked === false && token && (
          (() => {
            const availableTeams = managedTeamsForTournament.filter(
              (team) => !allTournamentRegistrations.some((r) => r.team_id === team.team_id)
            );
            return availableTeams.length > 0 ? (
              <form className="registration-form" onSubmit={submitRegistration}>
                <h4>{t.regFormTitle}</h4>
                <div className="form-row">
                  <label>
                    Chọn đội tuyển
                    <select name="team_id" required defaultValue={availableTeams[0].team_id}>
                      {availableTeams.map((team) => (
                        <option key={team.team_id} value={team.team_id}>
                          {team.name} (#{team.tag})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="button" disabled={registrationLoading}>{t.regSubmitBtn}</button>
                </div>
              </form>
            ) : null;
          })()
        )}

        {selectedTournament.status === "UPCOMING" && (tournamentCapabilities?.roster_locked || rosterLock?.locked) && token && (
          <div className="info-banner" style={{ marginTop: "16px" }}>
            {t.regRosterLockedNotice}
          </div>
        )}

        {(registrations.length > 0 || tournamentCapabilities?.can_review_registrations || registrationError) && (
          <div className="registrations-section">
            {(tournamentCapabilities?.roster_locked || rosterLock?.locked) && selectedTournament.status === "UPCOMING" && (
              <div className="info-banner">
                {t.regRosterLockedReviewNotice}
              </div>
            )}
            <div className="section-header">
              <h4>{t.regListTitle} ({registrationTotal})</h4>
              {tournamentCapabilities?.can_review_registrations && (
                <select
                  className="filter-select"
                  value={registrationStatusFilter}
                  onChange={(e) => handleRegistrationFilterChange(e.target.value)}
                >
                  <option value="">{t.allStatusesFilter}</option>
                  <option value="PENDING">{t.regStatusPending} (PENDING)</option>
                  <option value="APPROVED">{t.regStatusApproved} (APPROVED)</option>
                  <option value="REJECTED">{t.regStatusRejected} (REJECTED)</option>
                  <option value="CANCELLED">{t.regStatusCancelled} (CANCELLED)</option>
                </select>
              )}
            </div>

            {registrationError && (
              <div className="error-banner">
                <span>{registrationError}</span>
                <button className="button secondary" onClick={() => void reloadTournamentDetailsData(selectedTournament)}>{t.retry}</button>
              </div>
            )}
            {registrationNotice && <div className="notice-banner">{registrationNotice}</div>}

            {registrations.length === 0 ? (
              <p className="muted">{t.regEmpty}</p>
            ) : (
              <>
                <div className="registration-list">
                {registrations.map((reg) => {
                  const teamName = teams.find((t) => t.team_id === reg.team_id)?.name ??
                                   managedTeamsForTournament.find((t) => t.team_id === reg.team_id)?.name ??
                                   `Đội #${reg.team_id}`;
                  const teamTag = teams.find((t) => t.team_id === reg.team_id)?.tag ??
                                  managedTeamsForTournament.find((t) => t.team_id === reg.team_id)?.tag;
                  const isMyManagedTeam = managedTeamsForTournament.some((t) => t.team_id === reg.team_id);
                  const canReview = tournamentCapabilities?.can_review_registrations;

                  return (
                    <div className="registration-card" data-registration-id={reg.registration_id} data-team-id={reg.team_id} key={reg.registration_id}>
                      <div className="reg-info">
                        <strong>{teamName} {teamTag && <span className="tag">#{teamTag}</span>}</strong>
                        <span className={`reg-badge reg-badge-${reg.status.toLowerCase()}`}>{reg.status}</span>
                        <p className="reg-meta">
                          {t.regSubmittedPrefix}: {new Date(reg.submitted_at).toLocaleString(t.locale)}
                          {reg.rejection_reason && <span className="reg-reason"> · {t.regReasonPrefix}: {reg.rejection_reason}</span>}
                        </p>
                      </div>
                      <div className="reg-actions">
                        {canReview && reg.status === "PENDING" && selectedTournament.status === "UPCOMING" && (
                          <>
                            {tournamentCapabilities?.can_approve_registrations && (
                            <button
                              className="button small"
                              disabled={registrationLoading}
                              onClick={() => void decideRegistration(reg.registration_id, "APPROVED")}
                            >
                              Duyệt
                            </button>
                            )}
                            <button
                              className="button secondary small danger"
                              disabled={registrationLoading}
                              onClick={() => void decideRegistration(reg.registration_id, "REJECTED")}
                            >
                              Từ chối
                            </button>
                          </>
                        )}
                        {isMyManagedTeam && reg.status === "PENDING" && selectedTournament.status === "UPCOMING" && (
                          <button
                            className="button secondary small danger"
                            disabled={registrationLoading}
                            onClick={() => void cancelRegistration(reg.registration_id)}
                          >
                            Hủy đơn
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {registrationTotal > REGISTRATIONS_PER_PAGE && (
                <div className="pagination-controls" data-testid="registrations-pagination">
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={registrationPage === 0 || registrationLoading}
                    onClick={() => void handleRegistrationPageChange(registrationPage - 1)}
                  >
                    ‹ {t.pagePrev}
                  </button>
                  <span className="pagination-info">
                    Trang {registrationPage + 1} / {Math.max(1, Math.ceil(registrationTotal / REGISTRATIONS_PER_PAGE))} (Tổng {registrationTotal} {t.regTotalSuffix})
                  </span>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={registrationPage >= Math.ceil(registrationTotal / REGISTRATIONS_PER_PAGE) - 1 || registrationLoading}
                    onClick={() => void handleRegistrationPageChange(registrationPage + 1)}
                  >
                    {t.pageNext} ›
                  </button>
                </div>
              )}
            </>
          )}
          </div>
        )}

        <AuditLogSection
          apiBase={API}
          mode="tournament"
          tournamentId={selectedTournament.tournament_id}
          token={token}
          canView={Boolean(token && tournamentCapabilities?.can_view_audit)}
          prefix="tournament-audit"
          title="Nhật ký hoạt động giải đấu"
          subtitle="Lịch sử thay đổi thuộc giải đấu này (chỉ đọc, mới nhất trước, đã ẩn dữ liệu nhạy cảm)."
          onAuthExpired={handleAuthExpired}
          onPermissionDenied={() => {
            void loadTournamentCapabilities(
              selectedTournament.tournament_id,
              token,
              tournamentViewVersion.current,
              sessionVersion.current
            );
          }}
        />
      </div>}
    </section>

    {/* Competition Regions Section */}
    

    {/* News & Updates Section */}
    <section className="panel news-panel" id="news">
      <div className="panel-title">
        <div>
          <span className="auth-overline">{t.newsBadge}</span>
          <h2>{t.newsTitle}</h2>
        </div>
        <span>{t.newsLiveUpdates}</span>
      </div>
      <p className="section-subtext">
        {t.newsSub}
      </p>

      <div className="news-grid">
        {newsArticles.map((article) => (
          <article
            key={article.id}
            className="news-card"
            onClick={() => setSelectedNewsArticle(article)}
            role="button"
            tabIndex={0}
          >
            <div className="news-thumb-wrap">
              <img src={article.image} alt={article.title} className="news-thumb-img" />
              <span className={`news-category-badge tag-${article.categorySlug}`}>
                {article.category}
              </span>
              <span className="news-date-badge">{article.date}</span>
            </div>
            <div className="news-body">
              <h3 className="news-title">{article.title}</h3>
              <p className="news-summary">{article.summary}</p>
              <div className="news-footer">
                <span className="news-author">{t.newsBy} {article.author}</span>
                <span className="news-read-more">{t.newsReadMore}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>

    {user && (
      <AdminDashboardSection
        apiBase={API}
        token={token}
        canView={Boolean(token && adminCapabilities?.can_view_dashboard)}
        capabilities={adminCapabilities}
        onAuthExpired={handleAuthExpired}
        onPermissionDenied={() => {
          void loadGlobalCapabilities();
          void loadAdminCapabilities(token);
        }}
        onNavigateSection={(sectionId) => {
          const el = document.getElementById(sectionId);
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }}
        onFilterTournamentsByStatus={(status) => {
          setSelectedGameId(null);
          setTournamentGameFilter("");
          setTournamentAreaFilter("");
          setTournamentStatusFilter(status);
          setTournamentPage(0);
          const el = document.getElementById("tournaments");
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }}
        onOpenTournament={(tid) => {
          void viewTournament(tid);
          setTimeout(() => {
            const detailEl =
              document.querySelector(".tournament-detail") ??
              document.getElementById("tournaments");
            if (detailEl) detailEl.scrollIntoView({ behavior: "smooth" });
          }, 80);
        }}
        refreshSignal={adminRefreshSignal}
      />
    )}

    {user && <section className="panel catalog-panel" id="catalog">
      <div className="panel-title"><h2>{t.catalogTitle}</h2></div>
      {globalCapabilityError && <div className="error-banner"><span>{globalCapabilityError}</span><button className="button secondary" onClick={() => void loadGlobalCapabilities()}>{t.retry}</button></div>}
      {!globalCapabilityError && !globalCapabilities?.can_manage_catalog && <p className="muted">Bạn chưa được cấp quyền quản lý publisher, game và khu vực.</p>}
      {globalCapabilities?.can_manage_catalog && <>
        <div className="catalog-forms">
          <form onSubmit={submitPublisher}>
            <h3>Publisher</h3>
            <label>Tên publisher<input name="name" minLength={2} maxLength={120} required /></label>
            <button className="button" disabled={catalogLoading}>{t.catalogAddPub}</button>
          </form>
          <form onSubmit={submitGame}>
            <h3>Game</h3>
            <label>Tên game<input name="name" maxLength={120} required /></label>
            <label>Slug<input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={120} required /></label>
            <label>Publisher<select name="publisher_id" defaultValue="" required><option value="" disabled>Chọn publisher</option>{publishers.map((publisher) => <option key={publisher.publisher_id} value={publisher.publisher_id}>{publisher.name}</option>)}</select></label>
            <button className="button" disabled={catalogLoading}>{t.catalogAddGame}</button>
          </form>
          <form onSubmit={submitArea}>
            <h3>Khu vực</h3>
            <label>Tên khu vực<input name="name" minLength={2} maxLength={120} required /></label>
            <label>Mã<input name="code" minLength={2} pattern="[A-Z0-9]+(?:-[A-Z0-9]+)*" maxLength={30} required /></label>
            <label>Khu vực cha<select name="parent_id" defaultValue=""><option value="">Không có</option>{areas.map((area) => <option key={area.area_id} value={area.area_id}>{area.code} · {area.name}</option>)}</select></label>
            <button className="button" disabled={catalogLoading}>{t.catalogAddArea}</button>
          </form>
        </div>
        {catalogLoading && <p className="muted catalog-loading-text">{t.catalogLoadingText}</p>}
        {catalogReloadError && <div className="catalog-reload">
          <p>{t.catalogSubtext}</p>
          <button className="button secondary" onClick={retryCatalogLoad} disabled={catalogLoading}>{t.catalogReload}</button>
        </div>}
        <div className="catalog-lists">
          <div><h3>Publishers</h3>{publishers.map((publisher) => {
            const logo = getPublisherLogo(publisher.name);
            return (
              <p className="catalog-item" key={publisher.publisher_id}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  {logo && <img src={logo} alt={publisher.name} className="catalog-pub-logo" />}
                  {publisher.name}
                </span>
                <span><button className="link-button" onClick={() => editCatalogItem("publishers", publisher)}>{t.stageEditBtn}</button><button className="link-button danger-link" onClick={() => deleteCatalogItem("publishers", publisher.publisher_id, publisher.name)}>{t.stageDeleteBtn}</button></span>
              </p>
            );
          })}</div>
          <div><h3>Games</h3>{games.map((game) => {
            const gLogo = getGameLogo(game.slug || game.name);
            return (
              <p className="catalog-item" key={game.game_id}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  {gLogo && <img src={gLogo} alt="" className="catalog-game-logo" />}
                  {game.name} <small>({game.slug})</small>
                </span>
                <span><button className="link-button" onClick={() => editCatalogItem("games", game)}>{t.stageEditBtn}</button><button className="link-button danger-link" onClick={() => deleteCatalogItem("games", game.game_id, game.name)}>{t.stageDeleteBtn}</button></span>
              </p>
            );
          })}</div>
          <div><h3>Khu vực</h3>{areas.map((area) => <p className="catalog-item" key={area.area_id}><span>{area.name} <small>({area.code})</small></span><span><button className="link-button" onClick={() => editCatalogItem("areas", area)}>{t.stageEditBtn}</button><button className="link-button danger-link" onClick={() => deleteCatalogItem("areas", area.area_id, area.name)}>{t.stageDeleteBtn}</button></span></p>)}</div>
        </div>
      </>}
    </section>}
    {user && (
      <AdminRoleAssignmentsSection
        apiBase={API}
        token={token}
        canManageRoles={Boolean(token && adminCapabilities?.can_manage_roles)}
        onAuthExpired={handleAuthExpired}
        onPermissionDenied={() => {
          void loadGlobalCapabilities();
          void loadAdminCapabilities(token);
        }}
        onRolesChanged={() => {
          setAdminRefreshSignal((prev) => prev + 1);
          void loadGlobalCapabilities();
          void loadAdminCapabilities(token);
        }}
      />
    )}
    {user && (
      <AuditLogSection
        apiBase={API}
        mode="admin"
        token={token}
        canView={Boolean(token && globalCapabilities?.can_view_audit)}
        prefix="admin-audit"
        title="Nhật ký hoạt động hệ thống (ADMIN)"
        subtitle="Toàn bộ nhật ký kiểm toán hệ thống (chỉ đọc, mới nhất trước, đã lọc email/mật khẩu/token)."
        onAuthExpired={handleAuthExpired}
        onPermissionDenied={() => {
          void loadGlobalCapabilities();
          void loadAdminCapabilities(token);
        }}
        refreshSignal={adminRefreshSignal}
      />
    )}
    <section className="panel teams-panel" id="teams">
      <div className="panel-title"><h2>{t.teamsTitle}</h2><span>{teams.length} {t.teamsCount}</span></div>
      {user ? <form className="team-form" onSubmit={createTeam}>
        <label>{t.teamNameLabel}<input name="name" placeholder="Phoenix Gaming" minLength={2} maxLength={100} required /></label>
        <label>{t.teamTagLabel}<input name="tag" placeholder="PHX" minLength={2} maxLength={10} pattern="[A-Za-z0-9]+" required /></label>
        <label>{t.teamGameLabel}<select name="game_id" defaultValue="" required><option value="" disabled>{t.teamGameSelectPlaceholder}</option>{games.filter((game) => game.game_id > 0).map((game) => <option key={game.game_id} value={game.game_id}>{getLocalizedGameName(game.name, lang)}</option>)}</select></label>
        <button className="button" disabled={loading}>{t.teamCreateBtn}</button>
      </form> : <p className="muted">{t.teamLoginRequired}</p>}
      {teams.length === 0 ? <p className="muted">{t.teamEmpty}</p> : <div className="team-list">{teams.map((team) => {
        const teamGame = games.find((game) => game.game_id === team.game_id);
        const teamGameLogo = getGameLogo(teamGame?.slug || teamGame?.name);
        const teamGameSlug = getGameCanonicalSlug(teamGame ?? null) || "default";
        return <article className={`team-card card-game-${teamGameSlug}`} data-team-id={team.team_id} key={team.team_id}>
          <div className="team-card-body">
            <div className="team-card-top">
              <span className="team-tag-pill">#{team.tag}</span>
              {teamGameLogo && <img src={teamGameLogo} alt="" className="team-card-logo" />}
            </div>
            <h3>{team.name}</h3>
            <p className="team-card-meta">#{team.tag} · {teamGame?.name ?? "Game"}</p>
          </div>
          <button className="link-button team-card-btn" onClick={() => viewTeam(team.team_id)}>{t.teamViewBtn}</button>
        </article>;
      })}</div>}
      {selectedTeam && <div className="team-detail">
      <div className="panel-title">
        <h3>{selectedTeam.name} <span>#{selectedTeam.tag}</span></h3>
        <div className="team-detail-header-actions">
          {teamCapabilities?.can_update && !isEditingTeam && (
            <button
              type="button"
              className="button secondary small"
              data-testid="team-edit-open-btn"
              onClick={openTeamEditForm}
            >
              Sửa thông tin đội
            </button>
          )}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              teamViewVersion.current += 1;
              setSelectedTeam(null);
              setTeamCapabilities(null);
              setTeamCapabilityError("");
              resetTeamEditState();
            }}
          >
            {t.teamCloseBtn}
          </button>
        </div>
      </div>
        <div className="team-profile-meta" data-testid="team-profile-meta">
          <span>
            <strong>Tựa game:</strong>{" "}
            {games.find((game) => game.game_id === selectedTeam.game_id)?.name ?? `Game #${selectedTeam.game_id}`}
          </span>
          <span>
            <strong>Tổ chức:</strong>{" "}
            {selectedTeam.organization_id !== null
              ? organizations.find((org) => org.organization_id === selectedTeam.organization_id)?.name ??
                `Tổ chức #${selectedTeam.organization_id}`
              : "Độc lập (chưa gắn tổ chức)"}
          </span>
          {selectedTeam.logo_url && (
            <span>
              <strong>Logo URL:</strong>{" "}
              <a href={selectedTeam.logo_url} target="_blank" rel="noreferrer" className="team-logo-link">
                {selectedTeam.logo_url}
              </a>
            </span>
          )}
        </div>
        {teamCapabilityError && (
          <div className="error-banner">
            <span>{teamCapabilityError}</span>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                void loadTeamCapabilities(selectedTeam.team_id, token, teamViewVersion.current, sessionVersion.current)
              }
            >
              {t.retry}
            </button>
          </div>
        )}
        {teamEditNotice && (
          <div className="notice-banner" data-testid="team-edit-notice-banner">
            {teamEditNotice}
          </div>
        )}
        {teamEditError && (
          <div className="error-banner" data-testid="team-edit-error-banner">
            {teamEditError}
          </div>
        )}
        {isEditingTeam && teamCapabilities?.can_update && (
          <form
            className="team-edit-form"
            noValidate
            onSubmit={(e) => void handleUpdateTeam(e)}
            data-testid="team-edit-form"
          >
            <h4>Cập nhật hồ sơ đội tuyển</h4>
            <div className="team-edit-grid">
              <label>
                Tên đội (cập nhật) <span className="required">*</span>
                <input
                  type="text"
                  name="edit_team_name"
                  data-testid="team-edit-name-input"
                  maxLength={100}
                  value={editTeamName}
                  disabled={teamEditLoading || !(teamCapabilities.editable_fields ?? []).includes("name")}
                  onChange={(e) => setEditTeamName(e.target.value)}
                />
              </label>
              <label>
                Tag đội <span className="required">*</span>
                <input
                  type="text"
                  name="edit_team_tag"
                  data-testid="team-edit-tag-input"
                  maxLength={10}
                  value={editTeamTag}
                  disabled={teamEditLoading || !(teamCapabilities.editable_fields ?? []).includes("tag")}
                  onChange={(e) => setEditTeamTag(e.target.value)}
                />
              </label>
              <label className="wide-field">
                URL Logo (để trống để xóa logo)
                <input
                  type="url"
                  name="edit_team_logo_url"
                  data-testid="team-edit-logo-input"
                  maxLength={255}
                  placeholder="https://example.com/logo.png"
                  value={editTeamLogoUrl}
                  disabled={teamEditLoading || !(teamCapabilities.editable_fields ?? []).includes("logo_url")}
                  onChange={(e) => setEditTeamLogoUrl(e.target.value)}
                />
              </label>
              <label>
                Tựa game (cập nhật)
                <select
                  name="edit_team_game_id"
                  data-testid="team-edit-game-select"
                  value={editTeamGameId}
                  disabled={teamEditLoading || !(teamCapabilities.editable_fields ?? []).includes("game_id")}
                  onChange={(e) => setEditTeamGameId(e.target.value)}
                >
                  {games
                    .filter((game) => game.game_id > 0)
                    .map((game) => (
                      <option key={game.game_id} value={String(game.game_id)}>
                        {getLocalizedGameName(game.name, lang)}
                      </option>
                    ))}
                </select>
                {!(teamCapabilities.editable_fields ?? []).includes("game_id") && (
                  <small className="muted team-field-lock-hint" data-testid="team-game-locked-hint">
                    Không thể đổi tựa game khi đội đang có đăng ký giải chưa kết thúc hoặc đã thi đấu với đội hình khóa.
                  </small>
                )}
              </label>
              <label>
                Tổ chức (Organization)
                <select
                  name="edit_team_organization_id"
                  data-testid="team-edit-org-select"
                  value={editTeamOrgId}
                  disabled={teamEditLoading || !(teamCapabilities.editable_fields ?? []).includes("organization_id")}
                  onChange={(e) => setEditTeamOrgId(e.target.value)}
                >
                  <option value="">Độc lập (không thuộc tổ chức)</option>
                  {organizations.map((org) => (
                    <option key={org.organization_id} value={String(org.organization_id)}>
                      {org.name}
                    </option>
                  ))}
                </select>
                {!(teamCapabilities.editable_fields ?? []).includes("organization_id") && (
                  <small className="muted team-field-lock-hint" data-testid="team-org-locked-hint">
                    Không thể đổi tổ chức lúc này (cần quyền quản lý tổ chức và không có đăng ký giải đang mở).
                  </small>
                )}
              </label>
            </div>
            <div className="form-actions">
              <button
                type="submit"
                className="button small"
                data-testid="team-edit-save-btn"
                disabled={teamEditLoading}
              >
                {teamEditLoading ? <><span className="spinner" /> Đang lưu...</> : "Lưu thay đổi đội"}
              </button>
              <button
                type="button"
                className="button secondary small"
                data-testid="team-edit-cancel-btn"
                disabled={teamEditLoading}
                onClick={() => {
                  setIsEditingTeam(false);
                  setTeamEditError("");
                }}
              >
                Hủy
              </button>
            </div>
          </form>
        )}
        {canManageSelectedTeam && <form className="member-form" onSubmit={addMember}>
          <label>{t.authUsername}<input name="username" placeholder={t.teamUsernamePlaceholder} maxLength={50} required /></label>
          <label>{t.teamRoleLabel}<select name="role_in_team" defaultValue="PLAYER"><option value="MANAGER">MANAGER</option><option value="COACH">COACH</option><option value="PLAYER">PLAYER</option><option value="SUBSTITUTE">SUBSTITUTE</option></select></label>
          <button className="button" disabled={memberLoading}>{t.teamAddMemberBtn}</button>
        </form>}
        <h4>{t.teamMembersTitle} ({selectedTeam.members.length})</h4>
        {selectedTeam.members.length === 0 ? <p className="muted">{t.teamNoMembers}</p> : <div className="member-list">{selectedTeam.members.map((member) => <div className={`member-row ${member.status === "ENDED" ? "ended" : ""}`} key={member.membership_id}>
          <div>
            <strong>{member.username}</strong>
            <p>{member.role} · {member.status === "ACTIVE" ? t.teamActiveStatus : t.teamLeftStatus} · {t.teamJoinedPrefix} {member.joined_date}{member.left_date ? ` · Rời đội ${member.left_date}` : ""}</p>
          </div>
          {user && <div className="member-actions">
            {canManageSelectedTeam && member.status === "ACTIVE" && <select aria-label={`Vị trí của ${member.username}`} value={member.role} disabled={memberLoading} onChange={(event) => updateMemberRole(member.membership_id, event.target.value)}>
              <option value="MANAGER">MANAGER</option><option value="COACH">COACH</option><option value="PLAYER">PLAYER</option><option value="SUBSTITUTE">SUBSTITUTE</option>
            </select>}
            {member.status === "ACTIVE" && (canManageSelectedTeam || member.user_id === user.id) && <button className="link-button danger-link" disabled={memberLoading} onClick={() => endMembership(member)}>{member.user_id === user.id ? "Rời đội" : "Kết thúc"}</button>}
          </div>}
        </div>)}</div>}
      </div>}

      <div className="organizations-section" data-testid="organizations-section">
        <div className="section-header">
          <div>
            <h3>Tổ chức Esports ({organizations.length})</h3>
            <p className="muted small-text">
              Danh sách tổ chức công khai. ADMIN có thể tạo mới; ADMIN hoặc quản lý tổ chức có thể đổi tên.
            </p>
          </div>
          <button
            type="button"
            className="button secondary small"
            data-testid="organizations-reload-btn"
            disabled={organizationsLoading}
            onClick={() => void loadOrganizations()}
          >
            Tải lại
          </button>
        </div>

        {orgNotice && (
          <div className="notice-banner" data-testid="org-notice-banner">
            {orgNotice}
          </div>
        )}
        {organizationsError && (
          <div className="error-banner" data-testid="organizations-error-banner">
            <span>{organizationsError}</span>
            <button type="button" className="button secondary small" onClick={() => void loadOrganizations()}>
              Thử lại
            </button>
          </div>
        )}

        {orgCreateError && (
          <div className="error-banner" data-testid="org-create-error-banner">
            {orgCreateError}
          </div>
        )}

        {globalCapabilities?.can_create_organization && (
          <form
            className="org-create-form"
            noValidate
            onSubmit={(e) => void handleCreateOrganization(e)}
            data-testid="org-create-form"
          >
            <div className="referee-grant-row">
              <label className="referee-userid-field">
                <span>Tên tổ chức mới <span className="required">*</span></span>
                <input
                  type="text"
                  name="new_org_name"
                  data-testid="org-create-name-input"
                  placeholder="Ví dụ: Nexus Esports Organization"
                  maxLength={150}
                  value={newOrgName}
                  disabled={orgCreateLoading}
                  onChange={(e) => setNewOrgName(e.target.value)}
                />
              </label>
              <button
                type="submit"
                className="button small"
                data-testid="org-create-submit-btn"
                disabled={orgCreateLoading}
              >
                {orgCreateLoading ? "Đang tạo..." : "+ Tạo tổ chức"}
              </button>
            </div>
          </form>
        )}

        {organizationsLoading && organizations.length === 0 ? (
          <div className="loading-state" data-testid="organizations-loading">
            <span className="spinner" /> Đang tải danh sách tổ chức...
          </div>
        ) : organizations.length === 0 ? (
          !organizationsError ? (
            <p className="muted" data-testid="organizations-empty">
              Chưa có tổ chức nào.
            </p>
          ) : null
        ) : (
          <div className="org-list" data-testid="organization-list">
            {organizations.map((org) => (
              <div
                key={org.organization_id}
                className={`org-card ${selectedOrg?.organization_id === org.organization_id ? "is-selected" : ""}`}
                data-testid={`org-card-${org.organization_id}`}
              >
                <div>
                  <strong>{org.name}</strong>
                  <span className="referee-id-pill" style={{ marginLeft: "8px" }}>
                    #{org.organization_id}
                  </span>
                </div>
                <button
                  type="button"
                  className="button secondary small"
                  data-testid={`org-view-btn-${org.organization_id}`}
                  onClick={() => void viewOrganization(org.organization_id)}
                >
                  Xem tổ chức
                </button>
              </div>
            ))}
          </div>
        )}

        {orgDetailError && (
          <div className="error-banner" data-testid="org-detail-error-banner">
            {orgDetailError}
          </div>
        )}

        {orgDetailLoading && (
          <div className="loading-state" data-testid="org-detail-loading">
            <span className="spinner" /> Đang tải chi tiết tổ chức...
          </div>
        )}

        {selectedOrg && !orgDetailLoading && (
          <div className="org-detail-panel" data-testid="org-detail-panel">
            <div className="panel-title">
              <h4>
                Tổ chức: {selectedOrg.name} <span className="muted small-text">(#{selectedOrg.organization_id})</span>
              </h4>
              <div className="team-detail-header-actions">
                {orgCapabilities?.can_update && !isEditingOrg && (
                  <button
                    type="button"
                    className="button secondary small"
                    data-testid="org-edit-open-btn"
                    onClick={() => {
                      setEditOrgName(selectedOrg.name);
                      setOrgUpdateError("");
                      setIsEditingOrg(true);
                    }}
                  >
                    Đổi tên tổ chức
                  </button>
                )}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    orgViewVersion.current += 1;
                    setSelectedOrg(null);
                    setOrgCapabilities(null);
                    setIsEditingOrg(false);
                    setOrgUpdateError("");
                  }}
                >
                  Đóng ×
                </button>
              </div>
            </div>

            {orgUpdateError && (
              <div className="error-banner" data-testid="org-edit-error-banner">
                {orgUpdateError}
              </div>
            )}

            {isEditingOrg && orgCapabilities?.can_update && (
              <form
                className="org-edit-form"
                noValidate
                onSubmit={(e) => void handleUpdateOrganization(e)}
                data-testid="org-edit-form"
              >
                <div className="referee-grant-row">
                  <label className="referee-userid-field">
                    <span>Tên tổ chức (cập nhật) <span className="required">*</span></span>
                    <input
                      type="text"
                      name="edit_org_name"
                      data-testid="org-edit-name-input"
                      maxLength={150}
                      value={editOrgName}
                      disabled={orgUpdateLoading}
                      onChange={(e) => setEditOrgName(e.target.value)}
                    />
                  </label>
                  <button
                    type="submit"
                    className="button small"
                    data-testid="org-edit-save-btn"
                    disabled={orgUpdateLoading}
                  >
                    {orgUpdateLoading ? "Đang lưu..." : "Lưu tên tổ chức"}
                  </button>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={orgUpdateLoading}
                    onClick={() => {
                      setIsEditingOrg(false);
                      setOrgUpdateError("");
                    }}
                  >
                    Hủy
                  </button>
                </div>
              </form>
            )}

            <p className="muted small-text">Đội trực thuộc ({selectedOrg.teams.length}):</p>
            {selectedOrg.teams.length === 0 ? (
              <p className="muted small-text">Chưa có đội nào thuộc tổ chức này.</p>
            ) : (
              <ul className="org-teams-list" data-testid="org-teams-list">
                {selectedOrg.teams.map((tm) => (
                  <li key={tm.team_id}>
                    <strong>{tm.name}</strong> <span className="tag">#{tm.tag}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  </main>

  {/* Auth Modal (Sign In / Register Popup Dialog) */}
  {isAuthModalOpen && (
    <div
      className="auth-modal-overlay"
      onClick={() => setIsAuthModalOpen(false)}
    >
      <div
        className="auth-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-dialog-title"
      >
        <button
          type="button"
          className="auth-modal-close"
          onClick={() => setIsAuthModalOpen(false)}
          aria-label="Đóng"
        >
          ✕
        </button>
        <div className="auth-kicker">
          <span className="auth-status-dot" /> NEXUS IDENTITY <span>SECURE ACCESS</span>
        </div>
        <div className="panel-title" style={{ marginBottom: "16px" }}>
          <div>
            <span className="auth-overline">
              {authMode === "login" ? t.authWelcomeBack : t.authJoinArena}
            </span>
            <h2 id="auth-modal-dialog-title" style={{ margin: 0 }}>
              {authMode === "login" ? t.authLoginTitle : t.authRegisterTitle}
            </h2>
          </div>
          
        </div>

        {(error || notice) && (
          <div className={`message ${error ? "error" : "success"}`} style={{ marginBottom: "16px" }}>
            <p>{error || notice}</p>
          </div>
        )}

        <form onSubmit={submitAuth} className="auth-form" style={{ marginTop: 0 }}>
          {authMode === "register" && (
            <>
              <label>
                {t.authFullName}
                <input name="real_name" maxLength={100} placeholder={t.authFullNamePlaceholder} />
              </label>
              <label>
                {t.authEmail}
                <input name="email" type="email" required placeholder="you@arena.gg" />
              </label>
            </>
          )}
          <label>
            {t.authUsername}
            <input
              name="username"
              minLength={3}
              maxLength={50}
              required
              placeholder={t.authUsernamePlaceholder}
              autoComplete="username"
              autoFocus
            />
          </label>
          <label>
            {t.authPassword}
            <input
              name="password"
              type="password"
              minLength={8}
              maxLength={128}
              required
              placeholder={t.authPasswordHint}
              autoComplete={authMode === "login" ? "current-password" : "new-password"}
            />
          </label>
          <button className="button" disabled={loading} style={{ width: "100%", marginTop: "8px" }}>
            {loading ? t.authProcessing : authMode === "login" ? t.authBtnLogin : t.authBtnRegister}
          </button>
          <div style={{ textAlign: "center", marginTop: "12px" }}>
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setError("");
                setNotice("");
                setAuthMode(authMode === "login" ? "register" : "login");
              }}
            >
              {authMode === "login" ? t.authSwitchToRegister : t.authSwitchToLogin}
            </button>
          </div>
        </form>
      </div>
    </div>
  )}

  {/* News Article Detail Modal */}
  {selectedNewsArticle && (
    <div
      className="auth-modal-overlay"
      onClick={() => setSelectedNewsArticle(null)}
    >
      <div
        className="auth-modal-card news-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="news-modal-title"
      >
        <button
          type="button"
          className="auth-modal-close"
          onClick={() => setSelectedNewsArticle(null)}
          aria-label={t.newsClose || "Đóng"}
        >
          ✕
        </button>
        <div className="news-modal-header">
          <div className="news-modal-badges">
            <span className={`news-category-badge tag-${selectedNewsArticle.categorySlug}`}>
              {selectedNewsArticle.category}
            </span>
            <span className="news-modal-date">{selectedNewsArticle.date} · {selectedNewsArticle.author}</span>
          </div>
          <h2 id="news-modal-title" className="news-modal-title">
            {selectedNewsArticle.title}
          </h2>
        </div>
        <div className="news-modal-hero">
          <img
            src={selectedNewsArticle.image}
            alt={selectedNewsArticle.title}
            className="news-modal-img"
          />
        </div>
        <div className="news-modal-content">
          <p className="news-modal-lead">{selectedNewsArticle.summary}</p>
          <p className="news-modal-body">{selectedNewsArticle.content}</p>
        </div>
        <div className="news-modal-footer">
          <button
            type="button"
            className="button secondary"
            onClick={() => setSelectedNewsArticle(null)}
          >
            Đóng bài viết
          </button>
        </div>
      </div>
    </div>
  )}

  <ChatWidget apiBase={API} onOpenTournament={viewTournament} />
  </>);
}
