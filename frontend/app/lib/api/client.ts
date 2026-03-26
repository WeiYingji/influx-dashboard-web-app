import axios from "axios";
import {config, validateConfig} from "~/lib/config";

// Validate configuration on import
validateConfig();

// Create axios instance with default configuration
export const apiClient = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor to add auth token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("auth_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (import.meta.env.VITE_RUN_INTEGRATION === "true") {
      config.headers.Authorization = `Bearer ${import.meta.env.VITE_TEST_JWT}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor to handle auth errors
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Clear token and redirect to login
      localStorage.removeItem("auth_token");
      localStorage.removeItem("user");
      // if user authenticate, it will not redirect to login page
      if (error?.config?.url?.includes?.("/auth/login")) {
        return;
      }
      window.location.href = "/";
    }
    return Promise.reject(error);
  },
);
