import type {ReactNode} from "react";
import {createContext, useEffect, useState} from "react";
import {AuthAPI, type User} from "~/lib/api";

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  showLoginModal: boolean;
  setShowLoginModal: (show: boolean) => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({children}: {children: ReactNode}) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Check for existing authentication on app load
  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Check if we have a token in localStorage
        const token = localStorage.getItem("auth_token");
        if (token) {
          // If we have a token, try to get the user data
          const currentUser = AuthAPI.getCurrentUser();
          if (currentUser) {
            setUser(currentUser);
            // Don't show login modal if we have valid authentication
            setShowLoginModal(false);
          } else {
            // Token exists but no user data, clear invalid auth
            AuthAPI.logout();
          }
        }
      } catch {
        // Clear invalid auth data
        AuthAPI.logout();
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      const response = await AuthAPI.login({username, password});

      // Update user state with the response user data
      setUser(response.data.user);
      setShowLoginModal(false);
      return true;
    } catch {
      return false;
    } finally {
      setIsLoading(false);
    }
  };
  const logout = () => {
    try {
      AuthAPI.logout();
      setUser(null);
    } catch {
      // Force clear state even if API call fails
      setUser(null);
    }
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    showLoginModal,
    setShowLoginModal,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
