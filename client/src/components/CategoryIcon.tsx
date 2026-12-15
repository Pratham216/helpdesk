import { AppWindow, CircleHelp, KeyRound, Monitor, Receipt, Wifi } from "lucide-react";
import type { Category } from "../lib/types";

export const CATEGORY_ICON: Record<Category, typeof Monitor> = {
  hardware: Monitor,
  software: AppWindow,
  network: Wifi,
  access: KeyRound,
  billing: Receipt,
  other: CircleHelp,
};
