import {apiClient} from "./client";
import type {LoginRequest, LoginResponse, User} from "./types";

export class AuthAPI {
  static async login(credentials: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await apiClient.post<LoginResponse>("/auth/login", credentials);

      // Store token and user data - handle both token and access_token
      const token = response.data.data.token;
      if (token) {
        localStorage.setItem("auth_token", token);
      }

      // Store user data from response
      const user: User = response.data.data.user;
      localStorage.setItem("user", JSON.stringify(user));

      return response.data;
    } catch {
      throw new Error("Login failed. Please check your credentials.");
    }
  }

  static logout(): void {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("user");
  }

  static isAuthenticated(): boolean {
    return !!localStorage.getItem("auth_token");
  }

  static getCurrentUser(): User | null {
    const userData = localStorage.getItem("user");
    if (userData) {
      try {
        return JSON.parse(userData) as User;
      } catch {
        return null;
      }
    }
    return null;
  }
}
