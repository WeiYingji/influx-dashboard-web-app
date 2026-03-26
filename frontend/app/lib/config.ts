// Configuration utility for environment variables

interface Config {
  apiBaseUrl: string;
  isDevelopment: boolean;
  isProduction: boolean;
  version?: string;
}

// Get environment variable with fallback
const getEnvVar = (key: string, fallback: string): string => {
  // For client-side
  if (typeof window !== "undefined") {
    return (import.meta.env as Record<string, string>)[key] || fallback;
  }
  // For server-side (if needed)
  return process.env[key] || fallback;
};

export const config: Config = {
  apiBaseUrl: getEnvVar("VITE_API_BASE_URL", ""),
  isDevelopment: getEnvVar("VITE_NODE_ENV", "development") === "development",
  isProduction: getEnvVar("VITE_NODE_ENV", "development") === "production",
  version: getEnvVar("VITE_VERSION", ""),
};

// Validate required environment variables
export const validateConfig = (): void => {
  if (!config.apiBaseUrl) {
    throw new Error("API_BASE_URL is required but not provided");
  }
};
