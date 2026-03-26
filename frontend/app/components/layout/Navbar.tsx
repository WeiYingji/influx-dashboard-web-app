import logo from "assets/logo.png";
import {LogOut, Menu, Search, User} from "lucide-react";
import {LuSettings} from "react-icons/lu";
import {useAuth} from "~/hooks/useAuth";
import {config} from "~/lib/config";
import {Button} from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

function LogoIcon() {
  return <img className="w-14 h-14 rounded-[20px] border border-black" src={logo} />;
}

export function Navbar() {
  const {user, isAuthenticated, logout, setShowLoginModal} = useAuth();

  const handleLoginClick = () => {
    setShowLoginModal(true);
  };

  const handleLogout = () => {
    logout();
  };

  return (
    <header className="h-18 bg-[#1a1d29] border-b border-[#1f2437] flex items-center justify-between px-2 w-full">
      {/* Left section - Logo and Search */}
      <div className="flex items-center gap-4 flex-1">
        <Button variant="ghost" size="icon" className="md:hidden text-white hover:bg-[#1f2437]">
          <Menu className="w-5 h-5" />
        </Button>

        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="w-[3.75rem] h-[3.75rem] flex items-center justify-center">
            <LogoIcon />
          </div>
        </div>

        {/* Search Bar*/}
        <div className="hidden md:flex items-center flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search anything here"
              className="w-full pl-10 pr-4 py-2 bg-[#1f2437] border border-[#2a2f3f] text-white placeholder-gray-400 rounded-[1.25rem] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>
      </div>

      {/* Right section - Actions and profile */}
      <div className="flex items-center gap-12">
        {/* Search button for mobile */}
        <Button variant="ghost" size="icon" className="md:hidden text-[#7D849F] hover:bg-white">
          <Search className="w-5 h-5" />
        </Button>

        {/* Version display */}
        {config.version && (
          <div className="text-xs text-gray-400 bg-[#1f2437] px-2 py-1 rounded-md border border-[#2a2f3f]">
            version: {config.version}
          </div>
        )}

        {/* Settings */}
        <Button variant="ghost" size="icon" className="text-white hover:bg-white">
          <LuSettings color="#7D849F" />
        </Button>

        {/* User Info */}
        {isAuthenticated ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div className="flex items-center gap-3 px-3 cursor-pointer hover:opacity-80">
                <div className="w-[3.125rem] h-[3.125rem] rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                  <User className="w-4 h-4 text-white" />
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-base font-medium text-white">{user?.influxUserName}</div>
                </div>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={handleLogout}>
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button onClick={handleLoginClick} className="border border-white text-white">
            Login
          </Button>
        )}
      </div>
    </header>
  );
}
