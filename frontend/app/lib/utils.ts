import {clsx, type ClassValue} from "clsx";
import {twMerge} from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function findUniqueName(baseName: string, existingNames: readonly string[]): string {
  const base = baseName.trim();
  if (!base) {
    return base;
  }

  const normalizedBase = base.toLowerCase();
  const pattern = new RegExp(`^${escapeRegExp(base)}(?:\\s*\\((\\d+)\\))?$`, "i");

  let hasBase = false;
  let maxSuffix = 0;

  existingNames.forEach((name) => {
    const trimmed = name.trim();
    const match = trimmed.match(pattern);

    if (match) {
      if (match[1]) {
        const suffix = Number.parseInt(match[1], 10);
        if (!Number.isNaN(suffix)) {
          maxSuffix = Math.max(maxSuffix, suffix);
        }
      } else {
        hasBase = true;
      }
    } else if (trimmed.toLowerCase() === normalizedBase) {
      hasBase = true;
    }
  });

  const nextSuffix = hasBase || maxSuffix > 0 ? maxSuffix + 1 : 0;
  return nextSuffix === 0 ? base : `${base} (${nextSuffix})`;
}
