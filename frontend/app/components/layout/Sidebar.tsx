import {Bookmark, Database, HelpCircle} from "lucide-react";
import {useEffect, useState} from "react";
import {FiPlusCircle} from "react-icons/fi";
import {HiChartBar, HiHome} from "react-icons/hi2";
import {useLocation, useNavigate} from "react-router";
import {Button} from "../ui/button";

function ProjectsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M6 20C5.45 20 4.97933 19.8043 4.588 19.413C4.19667 19.0217 4.00067 18.5507 4 18V6C4 5.45 4.196 4.97933 4.588 4.588C4.98 4.19667 5.45067 4.00067 6 4H18C18.55 4 19.021 4.196 19.413 4.588C19.805 4.98 20.0007 5.45067 20 6V18C20 18.55 19.8043 19.021 19.413 19.413C19.0217 19.805 18.5507 20.0007 18 20H6ZM6 18H11V15H6V18ZM13 18H18V15H13V18ZM0 16V2C0 1.45 0.196 0.979333 0.588 0.588C0.98 0.196667 1.45067 0.000666667 2 0H16V2H2V16H0ZM6 13H11V10H6V13ZM13 13H18V10H13V13ZM6 8H18V6H6V8Z"
        fill="currentColor"
      />
    </svg>
  );
}

const initialSidebarItems = [
  {icon: HiHome, label: "Home", id: "home", path: "/"},
  {icon: FiPlusCircle, label: "Add", id: "add", path: "/add"},
  {icon: Database, label: "Database", id: "database", path: "/database"},
  {icon: HiChartBar, label: "Analytics", id: "analytics", path: "/analytics"},
  {icon: ProjectsIcon, label: "Projects", id: "projects", path: "/projects"},
  {icon: HelpCircle, label: "Help", id: "help", path: "/help"},
  {icon: Bookmark, label: "Bookmarks", id: "bookmarks", path: "/bookmarks"},
];

export function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeItem, setActiveItem] = useState("");

  // Sync active item with current route
  useEffect(() => {
    const currentItem = initialSidebarItems.find((item) => item.path === location.pathname);
    if (currentItem) {
      setActiveItem(currentItem.id);
    }
  }, [location.pathname]);

  const handleItemClick = (itemId: string, path: string) => {
    setActiveItem(itemId);
    navigate(path);
  };
  return (
    <div className="w-18 bg-[#1a1d29] border-r border-[#1f2437] flex flex-col h-full">
      {/* Navigation items */}
      <nav className="flex-1 flex flex-col items-center py-6 gap-6">
        {initialSidebarItems.map((item) => (
          <div key={item.id} className="relative">
            <Button
              variant="ghost"
              size="icon"
              className={`
                w-12 h-12 rounded-lg transition-all duration-200
                ${activeItem === item.id ? "text-white" : "text-[#7d849f] hover:bg-white"}
              `}
              onClick={() => handleItemClick(item.id, item.path)}
            >
              <item.icon className="w-5 h-5" />
            </Button>
          </div>
        ))}
      </nav>
    </div>
  );
}
