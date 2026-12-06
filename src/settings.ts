// The app's settings, read once at launch. Users change them under Apps → Now Block → Setup,
// or in the bar's web interface; the app can't change them.

import { device } from "@shared/device";
import type { NotionConfig } from "./notion";
import { parseDatabaseId } from "./notion";

/** "version" in settings.json. */
const SETTINGS_VERSION = 1;

export interface Settings {
  notion: NotionConfig;
  /** Work round and rest lengths, minutes. Rest 0: no rests. */
  workMinutes: number;
  restMinutes: number;
  refreshMinutes: number;
  hour12: boolean;
  backScreen: "status" | "task" | "off";
  chime: boolean;
}

export const DEFAULTS: Settings = {
  notion: { token: "", databaseId: "", dateProp: "Date", doneProp: "Done", estimateProp: "", doneValue: "Done" },
  workMinutes: 25,
  restMinutes: 5,
  refreshMinutes: 5,
  hour12: true,
  backScreen: "status",
  chime: true,
};

const str = (v: unknown, fallback: string) => (typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : fallback);

const int = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback;

export async function loadSettings(appId: string): Promise<Settings> {
  const { version, values } = await device.AppsSettingsGet({ app_id: appId });
  if (version !== SETTINGS_VERSION || !values) return DEFAULTS;
  const v = values as Record<string, unknown>;
  const d = DEFAULTS;
  return {
    notion: {
      token: str(v.notion_token, ""),
      databaseId: parseDatabaseId(str(v.database, "")) ?? "",
      dateProp: str(v.date_property, d.notion.dateProp) || d.notion.dateProp,
      doneProp: str(v.done_property, d.notion.doneProp) || d.notion.doneProp,
      estimateProp: str(v.estimate_property, ""),
      doneValue: str(v.done_value, d.notion.doneValue) || d.notion.doneValue,
    },
    workMinutes: int(v.work_minutes, d.workMinutes, 5, 90),
    restMinutes: int(v.rest_minutes, d.restMinutes, 0, 30),
    refreshMinutes: typeof v.refresh_minutes === "number" ? v.refresh_minutes : d.refreshMinutes,
    hour12: v.time_format !== "24h",
    backScreen: v.back_screen === "task" || v.back_screen === "off" ? v.back_screen : "status",
    chime: v.chime !== false,
  };
}
